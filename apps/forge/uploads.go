package main

// Uploaded symbols and fonts, shared by every account on the server. Card images uploaded by earlier versions
// can still be listed, downloaded and deleted, but no new ones are accepted.
// Files live in <data>/shared/uploads/<id>.<ext>; the list is <data>/shared/uploads/uploads.json.

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"encoding/xml"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

const (
	maxSVGUpload  = 2 << 20
	maxFontUpload = 8 << 20
)

type Upload struct {
	ID    string    `json:"id"`
	Kind  string    `json:"kind"` // svg or font; image for card images uploaded by earlier versions
	Name  string    `json:"name"`
	File  string    `json:"file"`
	Size  int       `json:"size"`
	By    string    `json:"by"`
	OwnerID string `json:"ownerId,omitempty"`
	CanDelete bool `json:"canDelete,omitempty"`
	Added time.Time `json:"added"`
}

var uploadID = regexp.MustCompile(`^[a-f0-9]{24}$`)

func (s *Store) uploadsDir() string { return filepath.Join(s.dir, "shared", "uploads") }

func (s *Store) Uploads() []Upload {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.readUploads()
}

func (s *Store) readUploads() []Upload {
	var list []Upload
	b, err := os.ReadFile(filepath.Join(s.uploadsDir(), "uploads.json"))
	if err == nil {
		json.Unmarshal(b, &list)
	}
	if list == nil {
		list = []Upload{}
	}
	return list
}

func (s *Store) writeUploads(list []Upload) error {
	sort.Slice(list, func(i, j int) bool { return strings.ToLower(list[i].Name) < strings.ToLower(list[j].Name) })
	b, _ := json.MarshalIndent(list, "", "  ")
	return writeAtomic(filepath.Join(s.uploadsDir(), "uploads.json"), b)
}

// fontExt tells a font file by its first bytes; WOFF2 is refused because the program cannot read it.
func fontExt(b []byte) (string, error) {
	if len(b) < 4 {
		return "", errors.New("The file is not a font.")
	}
	switch string(b[:4]) {
	case "wOFF":
		if !boundedFont(b,true) {return "",errors.New("The file is not a font.")}; return ".woff", nil
	case "wOF2":
		return "", errors.New("WOFF2 fonts cannot be used. Upload the TTF, OTF or WOFF file of the font.")
	case "OTTO":
		if !boundedFont(b,false) {return "",errors.New("The file is not a font.")}; return ".otf", nil
	case "true", "\x00\x01\x00\x00":
		if !boundedFont(b,false) {return "",errors.New("The file is not a font.")}; return ".ttf", nil
	}
	return "", errors.New("The file is not a font. Upload a TTF, OTF or WOFF file.")
}

// Reject malformed table directories and unbounded WOFF expansion before client parsing.
// This is a structural budget, not a complete OpenType sanitizer.
func boundedFont(b []byte, woff bool) bool {
	if len(b)<12 {return false}
	u16:=func(i int) int {return int(binary.BigEndian.Uint16(b[i:i+2]))}
	u32:=func(i int) uint64 {return uint64(binary.BigEndian.Uint32(b[i:i+4]))}
	n, start, stride:=u16(4),12,16
	if woff {if len(b)<44 || u32(8)!=uint64(len(b)) || u32(16)>32<<20 {return false}; n,start,stride=u16(12),44,20}
	if n<1 || n>256 || start+n*stride>len(b) {return false}
	var total uint64
	for i:=0;i<n;i++ {
		p:=start+i*stride; off,size,expanded:=u32(p+8),u32(p+12),u32(p+12)
		if woff {off,size,expanded=u32(p+4),u32(p+8),u32(p+12)}
		if off<uint64(start+n*stride) || off+size>uint64(len(b)) || size>expanded || expanded>32<<20 {return false}
		total+=expanded; if total>32<<20 {return false}
	}
	return true
}

// Accept geometry-only SVG; no active elements, external references or document directives.
func validSVG(b []byte) error {
	bad := errors.New("The file is not an SVG image.")
	d := xml.NewDecoder(bytes.NewReader(b))
	const svgNS = "http://www.w3.org/2000/svg"
	const xlinkNS = "http://www.w3.org/1999/xlink"
	const xmlnsNS = "xmlns"
	elements := map[string]bool{"svg":true,"g":true,"path":true,"rect":true,"circle":true,"ellipse":true,"line":true,"polyline":true,"polygon":true,"defs":true,"use":true,"symbol":true,"clipPath":true,"mask":true,"linearGradient":true,"radialGradient":true,"stop":true,"title":true,"desc":true}
	localRef := regexp.MustCompile(`^#[A-Za-z_][A-Za-z0-9_.:-]*$`)
	localURL := regexp.MustCompile(`(?i)url\(\s*#[A-Za-z_][A-Za-z0-9_.:-]*\s*\)`)
	type node struct { children []int; refs []string; cost int }
	nodes := []node{}
	ids := map[string]int{}
	stack := []int{}
	depth, count := 0, 0
	root, closed := false, false
	for {
		token, err := d.Token()
		if err == io.EOF { break }
		if err != nil { return bad }
		switch t := token.(type) {
		case xml.StartElement:
			if closed || !elements[t.Name.Local] || (t.Name.Space != "" && t.Name.Space != svgNS) { return bad }
			if !root { if t.Name.Local != "svg" { return bad }; root = true }
			depth++; count++
			if depth > 64 || count > 20000 { return bad }
			idx := len(nodes); nodes = append(nodes,node{cost:1})
			if len(stack)>0 { parent:=stack[len(stack)-1]; nodes[parent].children=append(nodes[parent].children,idx) }
			stack=append(stack,idx)
			for _, at := range t.Attr {
				key, v := strings.ToLower(at.Name.Local), strings.TrimSpace(at.Value)
				if at.Name.Space == xmlnsNS || (at.Name.Space == "" && key == "xmlns") { continue }
				if strings.HasPrefix(key,"on") || key == "base" || key == "src" || (at.Name.Space != "" && at.Name.Space != xlinkNS && at.Name.Space != "http://www.w3.org/XML/1998/namespace") { return bad }
				if key == "href" { if !localRef.MatchString(v) { return bad }; nodes[idx].refs=append(nodes[idx].refs,v[1:]); continue }
				if key == "id" { if _,exists:=ids[v];exists {return bad}; ids[v]=idx; continue }
				if key == "class" { continue }
				if len(v)>262144 {return bad}
				nodes[idx].cost += len(v)
				for _, ref := range localURL.FindAllString(v,-1) { name:=strings.TrimSpace(ref[strings.Index(ref,"#")+1:len(ref)-1]); nodes[idx].refs=append(nodes[idx].refs,name) }
				lower := strings.ToLower(v)
				if strings.ContainsAny(v,"\\@") || strings.Contains(lower,"javascript:") || strings.Contains(lower,"data:") || strings.Contains(lower,"http:") || strings.Contains(lower,"https:") || strings.Contains(lower,"//") || strings.Contains(strings.ToLower(localURL.ReplaceAllString(v,"")),"url") || strings.Contains(lower,"expression(") { return bad }
			}
		case xml.EndElement:
			depth--; stack=stack[:len(stack)-1]; if depth == 0 { closed = true }
		case xml.CharData:
			if depth == 0 && strings.TrimSpace(string(t)) != "" { return bad }
		case xml.Directive:
			return bad
		case xml.ProcInst:
			if t.Target != "xml" || root { return bad }
		}
	}
	if !root || !closed || depth != 0 { return bad }
	// Bound expanded geometry, not just the XML size. Memoized DAG cost detects cycles.
	const budget = 4 << 20
	state := make([]uint8,len(nodes)); costs := make([]int,len(nodes))
	var visit func(int,int) (int,bool)
	visit = func(i,level int) (int,bool) {
		if level>64 || state[i]==1 {return 0,false}; if state[i]==2 {return costs[i],true}
		state[i]=1; total:=nodes[i].cost
		add:=func(j int) bool {c,ok:=visit(j,level+1); if !ok || c>budget-total {return false}; total+=c; return true}
		for _,j:=range nodes[i].children {if !add(j) {return 0,false}}
		for _,ref:=range nodes[i].refs {if j,ok:=ids[ref];ok && !add(j) {return 0,false}}
		if total>budget {return 0,false}; state[i]=2;costs[i]=total;return total,true
	}
	if _,ok:=visit(0,0);!ok {return bad}
	return nil
}

func (s *Store) AddUpload(kind, name, by, ownerID string, b []byte) (Upload, error) {
	name = strings.TrimSpace(name)
	name = strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(name, ".svg"), ".ttf"), ".otf"), ".woff"), ".SVG")
	if name == "" {
		name = "Upload"
	}
	if len([]rune(name)) > 60 {
		name = string([]rune(name)[:60])
	}
	var ext string
	switch kind {
	case "svg":
		if len(b) > maxSVGUpload {
			return Upload{}, errors.New("The SVG is larger than 2 MB.")
		}
		if err := validSVG(b); err != nil {
			return Upload{}, err
		}
		ext = ".svg"
	case "font":
		if len(b) > maxFontUpload {
			return Upload{}, errors.New("The font is larger than 8 MB.")
		}
		e, err := fontExt(b)
		if err != nil {
			return Upload{}, err
		}
		ext = e
	default:
		return Upload{}, errors.New("Unknown upload kind.")
	}
	u := Upload{ID: newID(), Kind: kind, Name: name, Size: len(b), By: by, OwnerID: ownerID, Added: time.Now().UTC()}
	u.File = u.ID + ext
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := writeAtomic(filepath.Join(s.uploadsDir(), u.File), b); err != nil {
		return Upload{}, err
	}
	list := append(s.readUploads(), u)
	return u, s.writeUploads(list)
}

func (s *Store) UploadFile(id string) (Upload, []byte, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, u := range s.readUploads() {
		if u.ID == id {
			b, err := os.ReadFile(filepath.Join(s.uploadsDir(), u.File))
			return u, b, err
		}
	}
	return Upload{}, nil, errNotFound
}

var errUploadForbidden = errors.New("Only the uploader may delete this upload.")

func canDeleteUpload(up Upload, userID string, shared bool) bool {
	return shared || (up.OwnerID != "" && up.OwnerID == userID)
}

func (s *Store) DeleteUpload(id, userID string, shared bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := s.readUploads()
	for i, u := range list {
		if u.ID == id {
			if !canDeleteUpload(u, userID, shared) { return errUploadForbidden }
			os.Remove(filepath.Join(s.uploadsDir(), u.File))
			return s.writeUploads(append(list[:i], list[i+1:]...))
		}
	}
	return errNotFound
}

// ---------- routes ----------

func (s *server) uploadRoutes(m *http.ServeMux) {
	m.HandleFunc("GET /api/uploads", s.auth(func(w http.ResponseWriter, r *http.Request, u *User) {
		list := s.st.Uploads()
		for i := range list { list[i].CanDelete = canDeleteUpload(list[i], u.ID, s.cfg.SharedUploadDeletion); list[i].OwnerID = "" }
		sendJSON(w, list)
	}))
	m.HandleFunc("POST /api/uploads", s.auth(func(w http.ResponseWriter, r *http.Request, u *User) {
		b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, int64(maxBody)))
		if err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				sendErr(w, http.StatusRequestEntityTooLarge, "Upload is too large.")
			} else {
				sendErr(w, http.StatusBadRequest, "Could not read the upload.")
			}
			return
		}
		up, err := s.st.AddUpload(r.URL.Query().Get("kind"), r.URL.Query().Get("name"), u.Name, u.ID, b)
		if err != nil {
			sendErr(w, http.StatusBadRequest, err.Error())
			return
		}
		up.CanDelete = true; up.OwnerID = ""
		sendJSON(w, up)
	}))
	m.HandleFunc("GET /api/uploads/{id}", s.auth(func(w http.ResponseWriter, r *http.Request, u *User) {
		id := strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(strings.TrimSuffix(r.PathValue("id"), ".svg"), ".ttf"), ".otf"), ".woff"), ".png"), ".jpg")
		if !uploadID.MatchString(id) {
			sendErr(w, http.StatusNotFound, "not found")
			return
		}
		up, b, err := s.st.UploadFile(id)
		if err != nil {
			sendErr(w, http.StatusNotFound, "not found")
			return
		}
		ct := map[string]string{".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg"}[filepath.Ext(up.File)]
		w.Header().Set("Content-Type", ct)
		w.Header().Set("Cache-Control", "private, max-age=300")
		w.Header().Set("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
		w.Write(b)
	}))
	m.HandleFunc("DELETE /api/uploads/{id}", s.auth(func(w http.ResponseWriter, r *http.Request, u *User) {
		if !uploadID.MatchString(r.PathValue("id")) {
			sendErr(w, http.StatusNotFound, "not found"); return
		}
		err := s.st.DeleteUpload(r.PathValue("id"), u.ID, s.cfg.SharedUploadDeletion)
		if errors.Is(err, errUploadForbidden) { sendErr(w, http.StatusForbidden, err.Error()); return }
		if err != nil {
			sendErr(w, http.StatusNotFound, "not found")
			return
		}
		sendJSON(w, map[string]bool{"ok": true})
	}))
}
