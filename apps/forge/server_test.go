package main

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const svgSym = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10H0z"/></svg>`

// fakeUpstream serves a small mtg-vectors tarball, a Scryfall set list and one Scryfall icon.
func fakeUpstream(t *testing.T, fail *atomic.Bool) *httptest.Server {
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	add := func(name, body string) {
		tw.WriteHeader(&tar.Header{Name: "Investigamer-mtg-vectors-abc/" + name, Mode: 0o644, Size: int64(len(body)), Typeflag: tar.TypeReg})
		tw.Write([]byte(body))
	}
	add("svg/optimized/set/NEO/C.svg", svgSym)
	add("svg/optimized/set/NEO/R.svg", svgSym)
	add("svg/optimized/set/CONF/C.svg", svgSym)
	add("svg/optimized/set/../../evil.svg", svgSym)
	add("svg/optimized/watermark/plains.svg", svgSym)
	add("data/set/alias.yml", "# aliases\nCON: CONF\n")
	add("data/set/routes.yml", "PNEO: NEO\n")
	add("README.md", "ignored")
	tw.Close()
	gz.Close()
	tarball := buf.Bytes()
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if fail.Load() {
			http.Error(w, "down", http.StatusServiceUnavailable)
			return
		}
		switch {
		case strings.HasSuffix(r.URL.Path, "/tarball"):
			w.Write(tarball)
		case r.URL.Path == "/sets":
			ic := func(c string) string { return srv.URL + "/icons/" + c + ".svg?123" }
			json.NewEncoder(w).Encode(map[string]any{"data": []map[string]any{
				{"code": "neo", "name": "Kamigawa: Neon Dynasty", "released_at": "2022-02-18", "set_type": "expansion", "card_count": 512, "icon_svg_uri": ic("neo")},
				{"code": "pneo", "name": "Kamigawa: Neon Dynasty Promos", "released_at": "2022-02-18", "set_type": "promo", "icon_svg_uri": ic("default")},
				{"code": "con", "name": "Conflux", "released_at": "2009-02-06", "set_type": "expansion", "icon_svg_uri": ic("con")},
				{"code": "zzt", "name": "Icon Only", "released_at": "2026-10-01", "set_type": "expansion", "icon_svg_uri": ic("zzt")},
				{"code": "zzn", "name": "No Symbol", "released_at": "2026-10-02", "set_type": "expansion", "icon_svg_uri": ic("zzn")},
			}})
		case r.URL.Path == "/symbology":
			json.NewEncoder(w).Encode(map[string]any{"data": []map[string]any{
				{"symbol": "{B}", "english": "one black mana", "svg_uri": srv.URL + "/mana/B.svg", "represents_mana": true, "colors": []string{"B"}},
				{"symbol": "{W/U}", "english": "one white or blue mana", "svg_uri": srv.URL + "/mana/WU.svg", "represents_mana": true, "colors": []string{"W", "U"}},
				{"symbol": "{T}", "english": "tap this permanent", "svg_uri": srv.URL + "/mana/T.svg", "represents_mana": false},
				{"symbol": "{½}", "english": "one-half generic mana", "svg_uri": srv.URL + "/mana/H.svg", "represents_mana": true},
			}})
		case strings.HasPrefix(r.URL.Path, "/mana/"):
			w.Write([]byte(svgSym))
		case r.URL.Path == "/icons/zzt.svg":
			w.Write([]byte(svgSym))
		default:
			http.NotFound(w, r)
		}
	}))
	return srv
}

func testServer(t *testing.T, signup bool) (*server, *httptest.Server, *httptest.Server, *atomic.Bool) {
	defaultIter = 1000 // fast password hashing in tests
	fail := &atomic.Bool{}
	up := fakeUpstream(t, fail)
	t.Cleanup(up.Close)
	// Original collaborative suite explicitly opts into trusted shared deletion.
	cfg := config{Data: t.TempDir(), Signup: signup, SharedUploadDeletion: true, Secure: "auto", VectorsRepo: "x/y", GitHubAPI: up.URL, ScryfallAPI: up.URL}
	s, err := newServer(cfg)
	if err != nil {
		t.Fatal(err)
	}
	ts := httptest.NewServer(s.routes())
	t.Cleanup(ts.Close)
	return s, ts, up, fail
}

func client(t *testing.T) *http.Client {
	jar, _ := cookiejar.New(nil)
	return &http.Client{Jar: jar}
}

func call(t *testing.T, c *http.Client, method, url, body string) (int, string) {
	req, _ := http.NewRequest(method, url, strings.NewReader(body))
	req.Header.Set("X-TopLabel", "1")
	req.Header.Set("Content-Type", "application/json")
	res, err := c.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return res.StatusCode, string(b)
}

func waitRefresh(t *testing.T, s *server) RefreshStatus {
	for i := 0; i < 200; i++ {
		st := s.lib.Status()
		if !st.Running {
			return st
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatal("refresh did not finish")
	return RefreshStatus{}
}

func TestFirstAccountAndSignupOff(t *testing.T) {
	_, ts, _, _ := testServer(t, false)
	a := client(t)
	if code, body := call(t, a, "GET", ts.URL+"/api/config", ""); code != 200 || !strings.Contains(body, `"firstUser":true`) || !strings.Contains(body, `"signup":true`) {
		t.Fatalf("config before the first account: %d %s", code, body)
	}
	if code, body := call(t, a, "POST", ts.URL+"/api/signup", `{"name":"devon","password":"password123"}`); code != 200 {
		t.Fatalf("first account: %d %s", code, body)
	}
	if code, _ := call(t, client(t), "POST", ts.URL+"/api/signup", `{"name":"other","password":"password123"}`); code != 403 {
		t.Fatalf("second account with sign-up off: got %d", code)
	}
	if code, _ := call(t, client(t), "POST", ts.URL+"/api/login", `{"name":"devon","password":"wrong-password"}`); code != 401 {
		t.Fatalf("wrong password: got %d", code)
	}
	b := client(t)
	if code, _ := call(t, b, "POST", ts.URL+"/api/login", `{"name":"DEVON","password":"password123"}`); code != 200 {
		t.Fatalf("sign in: got %d", code)
	}
	if code, body := call(t, b, "GET", ts.URL+"/api/me", ""); code != 200 || !strings.Contains(body, "devon") {
		t.Fatalf("me: %d %s", code, body)
	}
}

func TestAuthRequiredAndCSRF(t *testing.T) {
	_, ts, _, _ := testServer(t, true)
	c := client(t)
	for _, u := range []string{"/api/library", "/api/data/prefs.json", "/api/library/set/NEO/C.svg"} {
		if code, _ := call(t, c, "GET", ts.URL+u, ""); code != 401 {
			t.Fatalf("%s without sign-in: got %d", u, code)
		}
	}
	res, _ := c.Get(ts.URL + "/")
	if res.Request.URL.Path != "/login" {
		t.Fatalf("app page without sign-in should go to /login, went to %s", res.Request.URL.Path)
	}
	req, _ := http.NewRequest("POST", ts.URL+"/api/signup", strings.NewReader(`{"name":"devon","password":"password123"}`))
	res, _ = c.Do(req)
	if res.StatusCode != 403 {
		t.Fatalf("POST without the X-TopLabel header: got %d", res.StatusCode)
	}
}

func TestDataFiles(t *testing.T) {
	_, ts, _, _ := testServer(t, true)
	a, b := client(t), client(t)
	call(t, a, "POST", ts.URL+"/api/signup", `{"name":"alice","password":"password123"}`)
	call(t, b, "POST", ts.URL+"/api/signup", `{"name":"bob","password":"password123"}`)
	if code, _ := call(t, a, "PUT", ts.URL+"/api/data/labels.json", `[{"id":"l1"}]`); code != 200 {
		t.Fatalf("write labels: %d", code)
	}
	if _, body := call(t, b, "GET", ts.URL+"/api/data/labels.json", ""); body != "null" {
		t.Fatalf("labels are per user, bob saw %s", body)
	}
	call(t, a, "PUT", ts.URL+"/api/data/arrangements.json", `[{"id":"a1"}]`)
	if _, body := call(t, b, "GET", ts.URL+"/api/data/arrangements.json", ""); !strings.Contains(body, "a1") {
		t.Fatalf("arrangements are shared, bob saw %s", body)
	}
	if code, _ := call(t, a, "PUT", ts.URL+"/api/data/users.json", `[]`); code != 404 {
		t.Fatalf("files outside the allow list: got %d", code)
	}
	if code, _ := call(t, a, "PUT", ts.URL+"/api/data/prefs.json", `not json`); code != 400 {
		t.Fatalf("invalid JSON: got %d", code)
	}
}

func TestRefreshBuildsTheIndex(t *testing.T) {
	s, ts, _, _ := testServer(t, true)
	c := client(t)
	call(t, c, "POST", ts.URL+"/api/signup", `{"name":"devon","password":"password123"}`)
	if !s.lib.Empty() {
		t.Fatal("library should start empty")
	}
	if code, body := call(t, c, "POST", ts.URL+"/api/library/refresh", ""); code != 200 {
		t.Fatalf("refresh: %d %s", code, body)
	}
	if st := waitRefresh(t, s); st.Error != "" {
		t.Fatalf("refresh failed: %s", st.Error)
	}
	ix := s.lib.Index()
	got := map[string]string{}
	for _, st := range ix.Sets {
		got[st.Code] = st.Src + ":" + st.Folder
	}
	want := map[string]string{"NEO": "vectors:NEO", "PNEO": "vectors:NEO", "CON": "vectors:CONF", "ZZT": "scryfall:", "ZZN": "none:"}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("%s: want %s, got %s", k, v, got[k])
		}
	}
	if len(ix.Watermarks) != 1 || ix.Watermarks[0] != "plains" {
		t.Errorf("watermarks: %v", ix.Watermarks)
	}
	if ix.Meta.Symbols != 3 || ix.Meta.Icons != 1 {
		t.Errorf("meta: %+v", ix.Meta)
	}
	if _, err := os.Stat(filepath.Join(s.cfg.Data, "evil.svg")); err == nil {
		t.Error("a path outside the library was written")
	}
	if code, body := call(t, c, "GET", ts.URL+"/api/library/set/NEO/R.svg", ""); code != 200 || !strings.Contains(body, "<svg") {
		t.Errorf("symbol file: %d %s", code, body)
	}
	for _, u := range []string{"/api/library/set/NEO/..%2F..%2Fusers.json", "/api/library/set/NEO/C.txt", "/api/library/icon/zzn.svg"} {
		if code, _ := call(t, c, "GET", ts.URL+u, ""); code != 404 {
			t.Errorf("%s: want 404, got %d", u, code)
		}
	}
	if got := []string{}; true {
		for _, m := range ix.Mana {
			got = append(got, m.Code)
		}
		if strings.Join(got, ",") != "B,WU" {
			t.Errorf("mana: %v", got)
		}
	}
	if code, body := call(t, c, "GET", ts.URL+"/api/library/mana/WU.svg", ""); code != 200 || !strings.Contains(body, "<svg") {
		t.Errorf("mana file: %d", code)
	}
	if code, body := call(t, c, "GET", ts.URL+"/api/library", ""); code != 200 || !strings.Contains(body, `"fonts":[`) || !strings.Contains(body, `"ready":true`) {
		t.Errorf("library index: %d %.200s", code, body)
	}
}

func TestFailedRefreshKeepsTheLibrary(t *testing.T) {
	s, _, _, fail := testServer(t, true)
	s.lib.StartRefresh()
	if st := waitRefresh(t, s); st.Error != "" {
		t.Fatalf("first refresh: %s", st.Error)
	}
	before := len(s.lib.Index().Sets)
	fail.Store(true)
	if !s.lib.StartRefresh() {
		t.Fatal("refresh did not start")
	}
	st := waitRefresh(t, s)
	if st.Error == "" || !strings.Contains(st.Error, "GitHub") {
		t.Fatalf("want a GitHub error, got %q", st.Error)
	}
	if n := len(s.lib.Index().Sets); n != before || n == 0 {
		t.Fatalf("library changed after a failed refresh: %d sets, was %d", n, before)
	}
	ents, _ := os.ReadDir(filepath.Join(s.cfg.Data, "library"))
	for _, e := range ents {
		if e.Name() != "current" {
			t.Errorf("leftover folder %s", e.Name())
		}
	}
}

func TestFontsAndPage(t *testing.T) {
	_, ts, _, _ := testServer(t, true)
	res, err := http.Get(ts.URL + "/fonts/comic-neue/700.woff")
	if err != nil || res.StatusCode != 200 || res.Header.Get("Content-Type") != "font/woff" {
		t.Fatalf("font: %v %v", err, res)
	}
	res, _ = http.Get(ts.URL + "/fonts/..%2Fassets/fonts.json")
	if res.StatusCode != 404 {
		t.Fatalf("font path escape: got %d", res.StatusCode)
	}
	page := assemble()
	if !strings.Contains(page, "APP_VERSION = '"+version()+"'") || strings.Contains(page, "/*JS*/") || strings.Contains(page, "/*CSS*/") {
		t.Fatal("the assembled page is incomplete")
	}
	if !strings.Contains(page, `<script id="clipper-source">`) || strings.Contains(page, "/*CLIPPER*/") ||
		strings.Count(page, "ClipperLib.version = '6.4.2.2'") != 1 {
		t.Fatal("the assembled page must include one reusable Clipper source")
	}
	if fmt.Sprint(version()) == "?" {
		t.Fatal("version not found")
	}
}

func TestUploads(t *testing.T) {
	_, ts, _, _ := testServer(t, true)
	a, b := client(t), client(t)
	call(t, a, "POST", ts.URL+"/api/signup", `{"name":"alice","password":"password123"}`)
	call(t, b, "POST", ts.URL+"/api/signup", `{"name":"bob","password":"password123"}`)
	if code, body := call(t, a, "POST", ts.URL+"/api/uploads?kind=svg&name=Bad", "not an image"); code != 400 || !strings.Contains(body, "not an SVG") {
		t.Fatalf("bad svg: %d %s", code, body)
	}

	if code, body := call(t, a, "POST", ts.URL+"/api/uploads?kind=font&name=X", "wOF2xxxxxxxx"); code != 400 || !strings.Contains(body, "WOFF2") {
		t.Fatalf("woff2: %d %s", code, body)
	}

	code, body := call(t, a, "POST", ts.URL+"/api/uploads?kind=svg&name=Star.svg", svgSym)
	var up Upload
	if code != 200 || json.Unmarshal([]byte(body), &up) != nil || up.Name != "Star" || up.By != "alice" {
		t.Fatalf("upload: %d %s", code, body)
	}
	if _, body := call(t, b, "GET", ts.URL+"/api/uploads", ""); !strings.Contains(body, up.ID) {
		t.Fatalf("uploads are shared, bob saw %s", body)
	}
	if code, body := call(t, b, "GET", ts.URL+"/api/uploads/"+up.File, ""); code != 200 || body != svgSym {
		t.Fatalf("serve: %d %s", code, body)
	}
	if code, _ := call(t, b, "GET", ts.URL+"/api/uploads/..%2f..%2fusers.json", ""); code != 404 {
		t.Fatalf("bad id: %d", code)
	}
	if code, _ := call(t, b, "DELETE", ts.URL+"/api/uploads/"+up.ID, ""); code != 200 {
		t.Fatalf("delete: %d", code)
	}
	if _, body := call(t, a, "GET", ts.URL+"/api/uploads", ""); strings.TrimSpace(body) != "[]" {
		t.Fatalf("after delete: %s", body)
	}
}

func TestCardImageUploadsAreRefused(t *testing.T) {
	srv, ts, _, _ := testServer(t, true)
	a := client(t)
	call(t, a, "POST", ts.URL+"/api/signup", `{"name":"alice","password":"password123"}`)
	var data bytes.Buffer
	if err := png.Encode(&data, image.NewRGBA(image.Rect(0, 0, 2, 3))); err != nil {
		t.Fatal(err)
	}
	if code, _ := call(t, a, "POST", ts.URL+"/api/uploads?kind=image&name=Card", data.String()); code != 400 {
		t.Fatalf("card image upload accepted: %d", code)
	}
	// a card image uploaded by an earlier version can still be downloaded and deleted
	old := Upload{ID: newID(), Kind: "image", Name: "Old card", Size: data.Len(), By: "alice", Added: time.Now().UTC()}
	old.File = old.ID + ".png"
	if err := writeAtomic(filepath.Join(srv.st.uploadsDir(), old.File), data.Bytes()); err != nil {
		t.Fatal(err)
	}
	if err := srv.st.writeUploads([]Upload{old}); err != nil {
		t.Fatal(err)
	}
	res, err := a.Get(ts.URL + "/api/uploads/" + old.File)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != 200 || res.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("old card image download: %d %s", res.StatusCode, res.Header.Get("Content-Type"))
	}
	if code, _ := call(t, a, "DELETE", ts.URL+"/api/uploads/"+old.ID, ""); code != 200 {
		t.Fatalf("old card image delete: %d", code)
	}
}

func TestSecureUploadDefaults(t *testing.T) {
	s, ts, _, _ := testServer(t,true)
	s.cfg.SharedUploadDeletion = false
	a,b := client(t),client(t)
	call(t,a,"POST",ts.URL+"/api/signup",`{"name":"alice","password":"password123"}`)
	call(t,b,"POST",ts.URL+"/api/signup",`{"name":"bob","password":"password123"}`)
	for _, bad := range []string{
		`<html><svg/></html>`, `<svg><script>bad</script></svg>`, `<svg onload="bad()"/>`,
		`<svg><foreignObject/></svg>`, `<svg><use href="https://example.invalid/a.svg#x"/></svg>`,
		`<!DOCTYPE svg><svg/>`, `<svg><path style="fill:url(https://example.invalid/a)"/></svg>`,
		`<svg/><svg/>`, `<svg><path></svg>`,
	} {
		if code,_:=call(t,a,"POST",ts.URL+"/api/uploads?kind=svg&name=bad",bad); code!=400 {t.Fatalf("unsafe SVG accepted: %d",code)}
	}
	code,body:=call(t,a,"POST",ts.URL+"/api/uploads?kind=svg&name=good",svgSym)
	var up Upload
	if code!=200 || json.Unmarshal([]byte(body),&up)!=nil || !up.CanDelete {t.Fatalf("safe SVG upload: %d %s",code,body)}
	if code,body:=call(t,b,"GET",ts.URL+"/api/uploads/"+up.File,"");code!=200 || body!=svgSym {t.Fatal("shared read changed")}
	if code,_:=call(t,b,"DELETE",ts.URL+"/api/uploads/"+up.ID,"");code!=403 {t.Fatalf("cross-user deletion: %d",code)}
	if code,_:=call(t,a,"DELETE",ts.URL+"/api/uploads/"+up.ID,"");code!=200 {t.Fatalf("owner deletion: %d",code)}
}
func TestSVGGeometryAndProviderBoundaries(t *testing.T) {
	for _, good := range []string{`<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="p" d="M0 0L1 1"/></defs><use href="#p"/></svg>`,`<svg><path fill="url(#gradient)" d="M0 0"/></svg>`} {
		if err:=validSVG([]byte(good));err!=nil {t.Fatal(err)}
	}
	l:=&Library{cfg:config{GitHubAPI:"https://api.github.com",ScryfallAPI:"https://api.scryfall.com"}}
	for _,bad:=range []string{"http://api.github.com/a","https://api.github.com.example.invalid/a","https://127.0.0.1/a","https://api.github.com:444/a","https://a@api.github.com/a"} {
		if _,err:=l.get(bad);err==nil || !strings.Contains(err.Error(),"refused") {t.Fatalf("untrusted provider accepted: %s",bad)}
	}
}
func TestArchiveEntryBudget(t *testing.T) {
	var buf bytes.Buffer
	gz:=gzip.NewWriter(&buf)
	tw:=tar.NewWriter(gz)
	for i:=0;i<=maxArchiveEntries;i++ {
		if err:=tw.WriteHeader(&tar.Header{Name:fmt.Sprintf("ignored/%d",i),Mode:0644,Typeflag:tar.TypeReg});err!=nil {t.Fatal(err)}
	}
	if err:=tw.Close();err!=nil {t.Fatal(err)};if err:=gz.Close();err!=nil {t.Fatal(err)}
	if _,_,_,err:=extractVectors(bytes.NewReader(buf.Bytes()),t.TempDir(),func(int){});err==nil || !strings.Contains(err.Error(),"limits") {t.Fatalf("archive limit: %v",err)}
}

func TestResourceBudgets(t *testing.T) {
	for _, bad := range []string{
		`<svg><g id="a"><use href="#a"/></g></svg>`,
		`<svg><g id="a"><use href="#b"/></g><g id="b"><use href="#a"/></g></svg>`,
		`<svg>`+strings.Repeat("<g>",65)+strings.Repeat("</g>",65)+"</svg>",
	} {if validSVG([]byte(bad))==nil {t.Fatal("unbounded SVG accepted")}}
	var repeated strings.Builder
	repeated.WriteString(`<svg><defs><path id="p" d="M0 0 `+strings.Repeat("L1 1 ",20000)+`"/></defs>`)
	for i:=0;i<100;i++ {repeated.WriteString(`<use href="#p"/>`)}
	repeated.WriteString("</svg>")
	if validSVG([]byte(repeated.String()))==nil {t.Fatal("expanded SVG budget bypass")}
	if _,err:=fontExt([]byte("wOFFxxxxxxxx"));err==nil {t.Fatal("truncated WOFF accepted")}
	if _,err:=fontExt([]byte("OTTOxxxxxxxx"));err==nil {t.Fatal("truncated OTF accepted")}
	if _,err:=fontExt([]byte{0,1,0,0,0,1,0,0,0,0,0,0});err==nil {t.Fatal("truncated TTF accepted")}
	font,err:=assets.ReadFile("assets/fonts/anton/400.woff");if err!=nil {t.Fatal(err)}
	if ext,err:=fontExt(font);ext!=".woff"||err!=nil {t.Fatalf("valid WOFF rejected: %s %v",ext,err)}
}
