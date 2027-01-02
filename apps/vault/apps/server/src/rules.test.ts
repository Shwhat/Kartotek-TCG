import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { buildApp } from "./app.js";
import type { NoteFetcher } from "./notes.js";
import { parseRules, searchRules } from "./rulebook.js";
import { RULES_PAGE, rulesFileOn } from "./rules.js";
import { sampleRules } from "./rules-sample.js";

const file = (date: string) => `https://media.wizards.com/2026/downloads/MagicCompRules ${date}.txt`;

it("reads sections, chapters, rules with examples, the glossary and the credits", () => {
  const book = parseRules(sampleRules("January 2, 2030").replace(/\n/g, "\r\n"));
  expect(book.effective).toBe("January 2, 2030");
  expect(book.introduction).toEqual(["Made-up introduction."]);
  expect(book.sections.map((section) => section.title)).toEqual(["Basics", "Pieces", "Turns", "Actions", "Extras"]);
  const chapter = book.sections[0]!.chapters[0]!;
  expect(chapter).toMatchObject({ number: "100", title: "Setup" });
  expect(chapter.rules.slice(0, 3)).toEqual([
    { number: "100.1", lines: ["Widgets are placed first. See rule 200.2a."] },
    { number: "100.1a", lines: ["A widget may be blue.", "Example: Ann places a blue widget."] },
    { number: "100.1b", lines: ["This one ends its number with a period."] },
  ]);
  expect(book.glossary[0]).toEqual({ term: "Gizmo", lines: ["1. A small widget.", "2. A large widget. See rule 100.1."] });
  expect(book.credits).toEqual(["Made-up credits."]);
});

it("finds the newest rules file on the page, only on the media site", () => {
  expect(rulesFileOn(`<a href="${file("20300102")}">TXT</a><a href="${file("20300301")}">TXT</a>`)).toBe(file("20300301").replace(" ", "%20"));
  expect(rulesFileOn(`{"url":"${file("20300102").replace(/\//g, "\\u002F")}"}`)).toBe(file("20300102").replace(" ", "%20"));
  expect(rulesFileOn(`<a href="https://example.com/MagicCompRules 20300102.txt">TXT</a>`)).toBeNull();
});

it("ranks a typed number and exact names first", () => {
  const book = parseRules(sampleRules("January 2, 2030"));
  expect(searchRules(book, "100.1a")[0]!.id).toBe("100.1a");
  expect(searchRules(book, "100")[0]!.id).toBe("100");
  expect(searchRules(book, "gizmo")[0]!.id).toBe("glossary:Gizmo");
  expect(searchRules(book, "blue widget").map((hit) => hit.id)).toContain("100.1a");
  expect(searchRules(book, "nothing like it")).toEqual([]);
});

it("downloads once, updates when Wizards names a new file and keeps the last good copy", async () => {
  const web = mkdtempSync(join(tmpdir(), "rules-test-"));
  let date = "20300102", body = sampleRules("January 2, 2030"), offline = false;
  const asked: string[] = [];
  const fetcher: NoteFetcher = async (url) => {
    asked.push(url);
    if (offline) throw new Error("The site was not found");
    return { url, type: "", bytes: Buffer.from(url === RULES_PAGE ? `<a href="${file(date)}">` : body) };
  };
  const app = await buildApp(new DatabaseSync(":memory:"), web, undefined, undefined, { requireSignIn: false, notesFetcher: fetcher, pictureDownloads: false, mtgjsonSchedule: false });
  const get = async (url: string) => (await app.inject(url)).json();
  const check = async () => (await app.inject({ method: "POST", url: "/api/rules/check" })).json();
  try {
    expect(asked).toEqual([]);
    expect((await app.inject("/api/rules/book")).statusCode).toBe(404);
    expect(await get("/api/rules")).toMatchObject({ ready: false, checking: false });
    expect(asked).toEqual([]);
    expect(await check()).toMatchObject({ ready: true, checking: false, error: null, effective: "January 2, 2030" });
    const files = () => asked.filter((url) => url !== RULES_PAGE).length;
    expect(files()).toBe(1);
    const before = asked.length;
    await get("/api/rules");
    expect(asked).toHaveLength(before);
    expect(await get("/api/rules/pages/100")).toMatchObject({ title: "100. Setup", section: "1. Basics" });
    expect((await app.inject("/api/rules/pages/999")).statusCode).toBe(404);
    expect(await get("/api/rules/book")).toMatchObject({ source: file("20300102").replace(" ", "%20"), book: parseRules(body) });
    await check();
    expect(asked).toHaveLength(before + 1);
    expect(files()).toBe(1); // the same file is not downloaded again
    date = "20300301"; body = "<html>Sorry</html>";
    expect(await check()).toMatchObject({ ready: true, effective: "January 2, 2030", error: expect.any(String) });
    body = sampleRules("March 1, 2030");
    expect(await check()).toMatchObject({ effective: "March 1, 2030", error: null });
    offline = true;
    expect(await check()).toMatchObject({ ready: true, effective: "March 1, 2030", error: "The site was not found" });
  } finally {
    await app.close();
    rmSync(web, { recursive: true, force: true });
  }
});
