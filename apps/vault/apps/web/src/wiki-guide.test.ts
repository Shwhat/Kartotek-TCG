import { describe, expect, it } from "vitest";
import { parseCardQuery } from "../../server/src/card-search";
import { compileQuery } from "./query-match";
import { nameCutter } from "../../server/src/physical-library-model";
import { FORMAT_GUIDES } from "./format-guide";
import { findGuides, WIKI_GUIDES } from "./wiki-guide";

const bodyOf = (slug: string) => WIKI_GUIDES.find((page) => page.slug === slug)!.body;
const aboutPages = Object.keys(import.meta.glob("./about/*.md")).map((path) => path.replace(/^.*\/\d+-/, "").replace(/\.md$/, ""));

describe("Using Kartotek in the Wiki", () => {
  it("links only to pages that exist", () => {
    const guides = WIKI_GUIDES.map((page) => `guide:${page.slug}`);
    const known = [...guides, ...FORMAT_GUIDES.map((format) => `formats:${format.id}`), "formats:all", "brackets:rules", "brackets:estimate", "brackets:cards"];
    for (const page of WIKI_GUIDES) for (const [, href] of page.body.matchAll(/\]\(([^)]+)\)/g)) {
      if (href!.startsWith("/about/")) expect(aboutPages, page.slug).toContain(href!.slice("/about/".length));
      else expect(known, page.slug).toContain(new URL(href!, "https://guide.invalid").searchParams.get("item"));
    }
  });

  it("has search examples that Kartotek can read", () => {
    const examples = bodyOf("search-syntax").split("\n").filter((line) => line.startsWith("| ") && !/^\| (Filter|To|To find) \|/.test(line))
      .map((line) => /`([^`]+)` \|$/.exec(line)?.[1]);
    expect(examples.length).toBeGreaterThan(40);
    const isPromoType = (word: string) => word === "surgefoil";
    for (const example of examples) {
      expect(example).toBeTruthy();
      expect(() => parseCardQuery(example!, { userId: 1, isPromoType }), example).not.toThrow();
    }
    expect(() => compileQuery("t:goblin c:r mv<=2")).not.toThrow();
  });

  it("names every filter of the full guide", async () => {
    const full = Object.values(import.meta.glob("./about/05-card-search.md", { query: "?raw", import: "default", eager: true }))[0] as string;
    const filters = full.slice(full.indexOf("| Filter | Matches |"), full.indexOf("### Search messages")).split("\n").filter((line) => line.startsWith("| `"));
    expect(filters.length).toBeGreaterThan(25);
    const keys = filters.flatMap((line) => [...line.split(" | ")[0]!.matchAll(/`([a-z]+)[:`]/g)].map((match) => match[1]!));
    const page = bodyOf("search-syntax");
    for (const key of new Set(keys)) expect(page, key).toMatch(new RegExp(`\`${key}(:|\`|<=|=)`));
  });

  it("shows the Library's classes and call numbers in shelf order", () => {
    const body = bodyOf("filing-cards");
    expect(body).toContain("| 500 | Threats and win conditions | 510\u00a0Combat Finishers");
    expect(body).not.toContain("{{");
    const rows = [...body.matchAll(/^\| `(\d{3}) (\w{3}) (\w+) (\d+)` \| ([^|]+) \|/gm)];
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.slice(1, 5).join(" "))).toEqual(rows.map((row) => row.slice(1, 5).join(" ")).sort());
    for (const row of rows) expect(nameCutter(row[5]!)).toBe(row[2]);
  });

  it("finds a page once, by the words on it", () => {
    expect(findGuides("dewey").map((hit) => hit.slug)).toEqual(["filing-cards"]);
    expect(new Set(findGuides("card").map((hit) => hit.slug)).size).toBe(findGuides("card").length);
    expect(findGuides("search syntax")[0]!.slug).toBe("search-syntax");
  });
});
