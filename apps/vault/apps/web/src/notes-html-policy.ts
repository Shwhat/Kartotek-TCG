// Security boundary for HTML imported into the notes editor.
const TAGS = new Set("a abbr article b blockquote br caption code dd del div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img li main mark ol p pre s section small span strong sub sup table tbody td th thead tfoot tr u ul".split(" "));
const RASTER = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2}$/i;
export function safeNoteImage(source: string): boolean {
  if (RASTER.test(source)) return true;
  if (/^mv-local:/i.test(source)) {
    try {
      const path = decodeURIComponent(source.slice("mv-local:".length));
      return !!path && !/[:\\\u0000-\u001f\u007f]/.test(path) && !path.startsWith("/") && !path.split("/").includes("..");
    } catch { return false; }
  }
  try {
    const url = new URL(source);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
export function restrictNoteMarkup(doc: Document): void {
  for (const element of [...doc.body.querySelectorAll("*")]) {
    if (element.namespaceURI !== "http://www.w3.org/1999/xhtml" || !TAGS.has(element.localName)) {
      element.remove();
      continue;
    }
    const tag = element.localName;
    for (const attr of [...element.attributes]) {
      const name = attr.name.toLowerCase();
      const allowed = name === "title" ||
        (tag === "a" && name === "href") ||
        (tag === "img" && ["src", "alt"].includes(name)) ||
        (["td", "th"].includes(tag) && ["colspan", "rowspan"].includes(name)) ||
        (tag === "ol" && name === "start");
      if (!allowed) element.removeAttribute(attr.name);
    }
    if (tag === "img" && !safeNoteImage(element.getAttribute("src") ?? "")) element.remove();
    if (tag === "a") {
      try {
        const url = new URL(element.getAttribute("href") ?? "");
        if (!["http:", "https:", "mailto:"].includes(url.protocol) || url.username || url.password) element.removeAttribute("href");
      } catch { element.removeAttribute("href"); }
    }
  }
}
