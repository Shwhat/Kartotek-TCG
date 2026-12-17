import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const ts = createRequire(process.cwd() + "/package.json")("typescript") as typeof import("typescript");
const source = readFileSync("apps/web/src/notes-html-policy.ts", "utf8");
const moduleText = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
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
