// ---------- Word files into notes pages: headings, text, lists, tables, links, pictures and footnotes ----------
// A .docx file is a zip of XML files. Its text is rebuilt as plain HTML, which the notes editor then turns into a page.
import { strFromU8, unzipSync } from "fflate";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const V = "urn:schemas-microsoft-com:vml";
const PICTURES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
/** The most a file may unpack to, so a small zip cannot fill the memory. */
const UNPACKED_LIMIT = 300 * 1024 * 1024;

export type WordPage = { html: string; pictures: Array<{ path: string; type: string; bytes: Uint8Array }> };

const kids = (node: Element | null | undefined, name?: string) => (node ? [...node.children].filter((child) => !name || (child.namespaceURI === W && child.localName === name)) : []);
const kid = (node: Element | null | undefined, name: string) => kids(node, name)[0] ?? null;
const val = (node: Element | null | undefined) => node?.getAttributeNS(W, "val") ?? null;
const on = (node: Element | null) => !!node && !["0", "false", "off", "none"].includes(val(node) ?? "1");

type Style = { basedOn: string | null; name: string; level: number | null; list: { id: string; depth: number } | null };
type Paragraph = { tag: string; list: { ordered: boolean; depth: number } | null; content: DocumentFragment; pictures: HTMLElement[] };

export function readWord(bytes: Uint8Array): WordPage {
  let unpacked = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      if (!/^word\/(document|styles|numbering|footnotes|endnotes)\.xml$|^word\/_rels\/(document|footnotes|endnotes)\.xml\.rels$|^word\/media\//.test(file.name)) return false;
      unpacked += file.originalSize;
      if (unpacked > UNPACKED_LIMIT) throw new Error("The Word file is too large to read.");
      return true;
    },
  });
  const xml = (name: string) => {
    const data = files[name];
    if (!data) return null;
    const parsed = new DOMParser().parseFromString(strFromU8(data), "application/xml");
    return parsed.querySelector("parsererror") ? null : parsed.documentElement;
  };
  const body = kid(xml("word/document.xml"), "body");
  if (!body) throw new Error("This Word file could not be read.");

  const linksOf = (name: string) => new Map([...(xml(name)?.children ?? [])].map((item) => [item.getAttribute("Id") ?? "", { target: item.getAttribute("Target") ?? "", external: item.getAttribute("TargetMode") === "External" }]));
  const relations = linksOf("word/_rels/document.xml.rels");
  const noteRelations: Record<string, typeof relations> = { footnote: linksOf("word/_rels/footnotes.xml.rels"), endnote: linksOf("word/_rels/endnotes.xml.rels") };

  // ---------- styles and list numbering ----------

  const listOf = (properties: Element | null) => {
    const numbering = kid(properties, "numPr");
    const id = val(kid(numbering, "numId"));
    return numbering ? { id, depth: Number(val(kid(numbering, "ilvl")) ?? 0) } : null;
  };
  const styles = new Map<string, Style>();
  for (const style of kids(xml("word/styles.xml"), "style")) {
    const properties = kid(style, "pPr");
    const outline = val(kid(properties, "outlineLvl"));
    const list = listOf(properties);
    styles.set(style.getAttributeNS(W, "styleId") ?? "", {
      basedOn: val(kid(style, "basedOn")), name: (val(kid(style, "name")) ?? "").toLowerCase(), level: outline === null ? null : Number(outline), list: list?.id ? { id: list.id, depth: list.depth } : null,
    });
  }
  /** Looks something up in a style and the styles it is based on. */
  const fromStyle = <T>(id: string | null, read: (style: Style) => T | null): T | null => {
    const seen = new Set<string>();
    for (let at = id; at && !seen.has(at);) {
      seen.add(at);
      const style = styles.get(at);
      if (!style) return null;
      const found = read(style);
      if (found !== null) return found;
      at = style.basedOn;
    }
    return null;
  };
  const numbering = xml("word/numbering.xml");
  const formats = new Map(kids(numbering, "abstractNum").map((item) => [item.getAttributeNS(W, "abstractNumId") ?? "",
    new Map(kids(item, "lvl").map((level) => [Number(level.getAttributeNS(W, "ilvl")), val(kid(level, "numFmt")) ?? "decimal"]))]));
  const lists = new Map(kids(numbering, "num").map((item) => [item.getAttributeNS(W, "numId") ?? "", formats.get(val(kid(item, "abstractNumId")) ?? "")]));

  // ---------- text ----------

  const page = document.implementation.createHTMLDocument("");
  const pictures = new Map<string, WordPage["pictures"][number]>();
  const notes: Array<{ kind: "footnote" | "endnote"; id: string }> = [];

  const pictureOf = (target: string | undefined): HTMLElement | null => {
    if (!target) return null;
    const path = target.startsWith("/") ? target.slice(1) : `word/${target.replace(/^\.\//, "")}`;
    const type = PICTURES[path.split(".").pop()!.toLowerCase()];
    if (!type || !files[path]) return null;
    // the file's own names can hold characters an address cannot
    const known = pictures.get(path) ?? { path: `word-picture-${pictures.size + 1}`, type, bytes: files[path]! };
    pictures.set(path, known);
    const picture = page.createElement("img");
    picture.setAttribute("src", known.path);
    return picture;
  };

  type Run = { bold: boolean; italic: boolean; strike: boolean };
  /** Adds the text of a paragraph, link or run to a parent. Pictures are gathered, as they stand between paragraphs. */
  const inline = (node: Element, into: Node, found: HTMLElement[], links: typeof relations, plain: boolean) => {
    for (const child of kids(node)) {
      if (child.namespaceURI !== W) {
        if (child.localName === "AlternateContent") {
          const choice = child.children[0];
          if (choice) inline(choice, into, found, links, plain);
        }
        continue;
      }
      switch (child.localName) {
        case "r": run(child, into, found, links, plain); break;
        case "hyperlink": {
          const target = links.get(child.getAttributeNS(R, "id") ?? "");
          if (target?.external && /^(https?|mailto):/i.test(target.target)) {
            const link = page.createElement("a");
            link.setAttribute("href", target.target);
            inline(child, link, found, links, plain);
            if (link.textContent) into.appendChild(link);
          } else inline(child, into, found, links, plain);
          break;
        }
        case "ins": case "smartTag": case "sdtContent": case "fldSimple": case "sdt": case "customXml": case "moveTo": inline(child, into, found, links, plain); break;
        default: // deleted text, bookmarks and settings hold nothing to show
      }
    }
  };
  const run = (node: Element, into: Node, found: HTMLElement[], links: typeof relations, plain: boolean) => {
    const properties = kid(node, "rPr");
    if (on(kid(properties, "vanish"))) return;
    const look: Run = { bold: !plain && on(kid(properties, "b")), italic: !plain && on(kid(properties, "i")), strike: on(kid(properties, "strike")) || on(kid(properties, "dstrike")) };
    const pieces = page.createDocumentFragment();
    let text = "";
    const flush = () => { if (text) pieces.append(text); text = ""; };
    for (const child of [...node.children]) {
      if (child.localName === "AlternateContent") {
        for (const blip of [...child.getElementsByTagNameNS(A, "blip")].slice(0, 1)) {
          const picture = pictureOf(links.get(blip.getAttributeNS(R, "embed") ?? "")?.target);
          if (picture) found.push(picture);
        }
        // the text of a text box follows the paragraph it is anchored to
        const box = child.children[0]?.getElementsByTagNameNS(W, "txbxContent")[0];
        if (box) for (const paragraph of kids(box, "p")) { if (text) text += " "; for (const inner of kids(paragraph, "r")) for (const words of kids(inner, "t")) text += words.textContent ?? ""; }
        continue;
      }
      if (child.namespaceURI !== W) continue;
      if (child.localName === "t") text += child.textContent ?? "";
      else if (child.localName === "tab") text += " ";
      else if (child.localName === "noBreakHyphen") text += "-";
      else if (child.localName === "br" && !["page", "column"].includes(child.getAttributeNS(W, "type") ?? "") || child.localName === "cr") {
        if (plain) text += " ";
        else { flush(); pieces.append(page.createElement("br")); }
      } else if (child.localName === "drawing" || child.localName === "pict" || child.localName === "object") {
        const ids = [...[...child.getElementsByTagNameNS(A, "blip")].map((blip) => blip.getAttributeNS(R, "embed")), ...[...child.getElementsByTagNameNS(V, "imagedata")].map((image) => image.getAttributeNS(R, "id"))];
        for (const id of ids) {
          const picture = pictureOf(links.get(id ?? "")?.target);
          if (picture) found.push(picture);
        }
      } else if (child.localName === "footnoteReference" || child.localName === "endnoteReference") {
        notes.push({ kind: child.localName === "footnoteReference" ? "footnote" : "endnote", id: child.getAttributeNS(W, "id") ?? "" });
        text += ` (note ${notes.length})`;
      }
    }
    flush();
    if (!pieces.childNodes.length) return;
    let target: Node = into;
    // spaces alone are not marked: "** **" would show its stars
    if (pieces.textContent?.trim()) {
      for (const [wanted, tag] of [[look.bold, "strong"], [look.italic, "em"], [look.strike, "s"]] as const) {
        if (!wanted) continue;
        // neighbouring runs with the same look join, so one word split in two stays one word
        const last = target.lastChild;
        target = last && last.nodeName.toLowerCase() === tag ? last : target.appendChild(page.createElement(tag));
      }
    }
    target.appendChild(pieces);
  };

  const paragraphOf = (node: Element, links: typeof relations): Paragraph => {
    const properties = kid(node, "pPr");
    const style = val(kid(properties, "pStyle"));
    const name = fromStyle(style, (item) => (/^(heading [1-9]|title|subtitle|(intense )?quote)$/.test(item.name) ? item.name : null));
    const outline = val(kid(properties, "outlineLvl")) ?? fromStyle(style, (item) => item.level);
    const heading = name?.startsWith("heading") ? Number(name.slice(8)) : outline !== null && Number(outline) < 9 ? Number(outline) + 1 : null;
    const tag = name === "title" ? "h1" : heading ? `h${Math.min(3, heading)}` : name?.includes("quote") ? "blockquote" : "p";
    const own = listOf(properties);
    const listed = own ? { id: own.id ?? fromStyle(style, (item) => item.list)?.id ?? null, depth: own.depth } : fromStyle(style, (item) => item.list);
    const levels = listed?.id && listed.id !== "0" ? lists.get(listed.id) : undefined;
    const format = levels?.get(listed!.depth) ?? "bullet";
    const content = page.createDocumentFragment();
    const found: HTMLElement[] = [];
    inline(node, content, found, links, tag.startsWith("h"));
    // numbered headings stay headings
    return { tag, list: levels && tag === "p" && format !== "none" ? { ordered: format !== "bullet", depth: listed!.depth } : null, content, pictures: found };
  };

  // ---------- paragraphs, lists and tables ----------

  const blocks = (node: Element, into: HTMLElement, links: typeof relations) => {
    let open: Array<{ list: HTMLElement; depth: number }> = [];
    for (const child of kids(node)) {
      if (child.namespaceURI !== W) continue;
      if (child.localName === "sdt" || child.localName === "customXml" || child.localName === "ins") {
        open = [];
        blocks(child.localName === "sdt" ? kid(child, "sdtContent") ?? child : child, into, links);
      } else if (child.localName === "tbl") {
        open = [];
        table(child, into, links);
      } else if (child.localName === "p") {
        const paragraph = paragraphOf(child, links);
        const empty = !paragraph.content.textContent?.trim();
        if (!empty && paragraph.list) {
          const { ordered, depth } = paragraph.list;
          while (open.length && open[open.length - 1]!.depth > depth) open.pop();
          let last = open[open.length - 1];
          if (last && last.depth === depth && (last.list.tagName === "OL") !== ordered) { open.pop(); last = open[open.length - 1]; }
          if (!last || last.depth < depth) {
            const list = page.createElement(ordered ? "ol" : "ul");
            (last ? last.list.lastElementChild ?? last.list : into).appendChild(list);
            last = { list, depth };
            open.push(last);
          }
          const item = page.createElement("li");
          const text = page.createElement("p");
          text.append(paragraph.content);
          item.append(text);
          last.list.append(item);
        } else if (!empty) {
          open = [];
          const block = page.createElement(paragraph.tag);
          if (paragraph.tag === "blockquote") {
            const text = page.createElement("p");
            text.append(paragraph.content);
            block.append(text);
          } else block.append(paragraph.content);
          into.append(block);
        }
        if (paragraph.pictures.length) open = [];
        into.append(...paragraph.pictures);
      }
    }
  };

  const table = (node: Element, into: HTMLElement, links: typeof relations) => {
    const found: HTMLElement[] = [];
    const rows = kids(node, "tr").map((row) => kids(row).flatMap((item) => (item.localName === "sdt" ? kids(kid(item, "sdtContent"), "tc") : item.localName === "tc" ? [item] : [])).flatMap((cell) => {
      const properties = kid(cell, "tcPr");
      const content = page.createDocumentFragment();
      const merge = kid(properties, "vMerge");
      if (!merge || val(merge) === "restart") {
        // a cell of a notes table is one line: its paragraphs are joined
        for (const paragraph of [...cell.getElementsByTagNameNS(W, "p")]) {
          const line = page.createDocumentFragment();
          inline(paragraph, line, found, links, false);
          for (const stop of [...line.querySelectorAll("br")]) stop.replaceWith(" ");
          if (!line.textContent?.trim()) continue;
          if (content.childNodes.length) content.append(" ");
          content.append(line);
        }
      }
      // a wide cell is followed by empty ones, so the columns stay in line
      const wide = Math.min(50, Math.max(1, Number(val(kid(properties, "gridSpan")) ?? 1) || 1));
      return [content, ...Array.from({ length: wide - 1 }, () => page.createDocumentFragment())];
    }));
    const width = Math.max(0, ...rows.map((row) => row.length));
    // a table with one cell is a box around text
    if (rows.length === 1 && width === 1) {
      into.append(...found);
      const cell = kids(kids(node, "tr")[0], "tc")[0];
      if (cell) blocks(cell, into, links);
      return;
    }
    if (width) {
      const element = page.createElement("table");
      const inside = page.createElement("tbody");
      rows.forEach((row, index) => {
        const line = page.createElement("tr");
        for (let column = 0; column < width; column += 1) {
          const cell = page.createElement(index === 0 ? "th" : "td");
          const text = page.createElement("p");
          if (row[column]) text.append(row[column]!);
          cell.append(text);
          line.append(cell);
        }
        inside.append(line);
      });
      element.append(inside);
      into.append(element);
    }
    into.append(...found);
  };

  blocks(body, page.body, relations);
  if (notes.length) {
    const heading = page.createElement("h2");
    heading.textContent = "Notes";
    const list = page.createElement("ol");
    const texts = { footnote: xml("word/footnotes.xml"), endnote: xml("word/endnotes.xml") };
    // a note can hold a reference of its own, which would go on for ever: only the ones in the text are listed
    for (const note of [...notes]) {
      const item = page.createElement("li");
      const text = page.createElement("p");
      const source = kids(texts[note.kind], note.kind).find((element) => element.getAttributeNS(W, "id") === note.id);
      for (const paragraph of kids(source, "p")) {
        if (text.childNodes.length) text.append(" ");
        inline(paragraph, text, [], noteRelations[note.kind]!, false);
      }
      item.append(text);
      list.append(item);
    }
    page.body.append(heading, list);
  }
  return { html: page.body.innerHTML, pictures: [...pictures.values()] };
}
