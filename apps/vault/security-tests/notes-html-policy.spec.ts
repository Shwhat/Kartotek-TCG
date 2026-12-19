import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const moduleText = readFileSync("security-tests/generated/notes-html-policy.js", "utf8");
test("notes policy strips executable markup and preserves safe content", async ({ page }) => {
  await page.route("**/*", route => route.abort());
  const result = await page.evaluate(async (code) => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try {
      const { restrictNoteMarkup } = await import(url);
      const doc = new DOMParser().parseFromString('<p onclick="alert(1)">safe</p><img src="javascript:alert(1)"><img src="data:image/svg+xml;base64,PHN2Zz4="><svg onload="alert(1)"></svg><a href="javascript:alert(1)" onmouseover="alert(1)">bad</a><a href="https://example.invalid/">good</a><img src="mv-local:../secret"><img src="mv-local:images/card.png">', "text/html");
      restrictNoteMarkup(doc);
      return doc.body.innerHTML;
    } finally { URL.revokeObjectURL(url); }
  }, moduleText);
  expect(result).not.toMatch(/onclick|onmouseover|javascript:|<svg|image\/svg|secret/);
  expect(result).toContain("<p>safe</p>");
  expect(result).toContain('href="https://example.invalid/"');
  expect(result).toContain('src="mv-local:images/card.png"');
});

test("whole-page imports retain nested article text and filter its descendants", async ({ page }) => {
  const html = await page.evaluate(async (code) => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try {
      const { restrictNoteMarkup } = await import(url);
      const doc = new DOMParser().parseFromString(
        '<main><article onclick="bad()"><section style="display:none"><h1>Sideboard</h1>' +
        '<p>Keep the counterspells.</p><script>bad()</script></section></article></main>', "text/html");
      restrictNoteMarkup(doc);
      return doc.body.innerHTML;
    } finally { URL.revokeObjectURL(url); }
  }, moduleText);
  expect(html).toBe("<main><article><section><h1>Sideboard</h1><p>Keep the counterspells.</p></section></article></main>");
});
