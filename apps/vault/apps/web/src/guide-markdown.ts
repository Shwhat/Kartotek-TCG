const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(text: string): string {
  const format = (value: string) => escapeHtml(value).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const out: string[] = [];
  let offset = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    out.push(format(text.slice(offset, match.index)));
    const label = format(match[1]!);
    const href = match[2]!;
    let safe = false;
    const external = /^https?:\/\//i.test(href);
    try {
      const parsed = new URL(href, "https://guide.invalid");
      safe = !/[\u0000-\u0020\u007f\\]/.test(href) && (external
        ? ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password
        : href.startsWith("/") && !href.startsWith("//") && parsed.origin === "https://guide.invalid");
    } catch { /* invalid destination */ }
    out.push(safe ? '<a href="' + escapeHtml(href) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : "") + '>' + label + '</a>' : label);
    offset = match.index! + match[0].length;
  }
  out.push(format(text.slice(offset)));
  return out.join("");
}

const splitRow = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

/** A small Markdown renderer for the guide: headings, paragraphs, lists, tables, bold, code and links. */
export function renderMarkdown(source: string): string {
  const lines = source.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let index = 0;
  let headingIndex = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) { index += 1; continue; }
    const heading = /^(#{1,4}) (.+)$/.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      out.push(`<h${level} id="guide-section-${headingIndex++}">${inline(heading[2]!)}</h${level}>`);
      index += 1;
      continue;
    }
    if (line.trim().startsWith("|") && (lines[index + 1] ?? "").trim().match(/^\|?\s*:?-{2,}/)) {
      const head = splitRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && (lines[index] ?? "").trim().startsWith("|")) {
        rows.push(splitRow(lines[index]!));
        index += 1;
      }
      out.push(`<table><thead><tr>${head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${
        rows.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(line)) {
      const ordered = /^\s*\d+\. /.test(line);
      const items: string[] = [];
      while (index < lines.length && /^\s*([-*]|\d+\.) /.test(lines[index] ?? "")) {
        let item = (lines[index] ?? "").replace(/^\s*([-*]|\d+\.) /, "");
        index += 1;
        while (index < lines.length && /^\s{2,}\S/.test(lines[index] ?? "") && !/^\s*([-*]|\d+\.) /.test(lines[index] ?? "")) {
          item += ` ${(lines[index] ?? "").trim()}`;
          index += 1;
        }
        items.push(`<li>${inline(item)}</li>`);
      }
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && (lines[index] ?? "").trim() && !/^(#{1,4} |\s*([-*]|\d+\.) |\|)/.test(lines[index] ?? "")) {
      paragraph.push((lines[index] ?? "").trim());
      index += 1;
    }
    if (!paragraph.length) { paragraph.push(line); index += 1; }
    out.push(`<p>${inline(paragraph.join(" "))}</p>`);
  }
  return out.join("\n");
}
