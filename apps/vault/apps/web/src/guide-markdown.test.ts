import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./guide-markdown";
describe("guide rendering security", () => {
  it("escapes raw tags", () => {
    expect(renderMarkdown("<img src=x onerror=alert(1)>")).not.toContain("<img");
  });
  it("rejects executable and protocol-relative links", () => {
    for (const url of ["javascript:alert", "data:text/html,x", "//example.invalid", "/\\example.invalid"]) {
      expect(renderMarkdown("[test](" + url + ")")).not.toContain("<a ");
    }
  });
  it("escapes attribute delimiters and isolates external links", () => {
    const html = renderMarkdown('[test](https://example.invalid/"onmouseover="x)');
    expect(html).toContain("&quot;");
    expect(html).not.toContain('"onmouseover="');
    expect(html).toContain('rel="noopener noreferrer"');
  });
  it("preserves ordinary internal links and formatting", () => {
    expect(renderMarkdown("[**Guide**](/about/overview)")).toContain('<a href="/about/overview"><b>Guide</b></a>');
  });
  it("advances past a malformed table line", () => {
    expect(renderMarkdown("| stray line\n\n# Next")).toContain("Next</h1>");
  });
});
