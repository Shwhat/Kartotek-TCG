import { describe, expect, it } from "vitest";
import { findFormats, FORMAT_GUIDES } from "./format-guide";
import { FORMATS } from "./types";

describe("the format pages of the Wiki", () => {
  it("has one page for every format a deck can have", () => {
    expect(FORMAT_GUIDES.map((format) => format.deck).filter(Boolean).sort()).toEqual([...FORMATS].sort());
    expect(new Set(FORMAT_GUIDES.map((format) => format.id)).size).toBe(FORMAT_GUIDES.length);
  });
  it("links every page to its rules and its source", () => {
    for (const format of FORMAT_GUIDES) {
      expect(format.rules.length, format.title).toBeGreaterThan(0);
      expect(format.source[1], format.title).toMatch(/^https:\/\//);
      for (const [id] of format.rules) expect(id).toMatch(/^\d{3}(\.\d+[a-z]?)?$/);
    }
  });
  it("finds a format by name before others that mention it", () => {
    expect(findFormats("commander")[0]!.id).toBe("commander");
    expect(findFormats("signature spell").map((hit) => hit.id)).toEqual(["oathbreaker"]);
    expect(findFormats("nothing like it")).toEqual([]);
  });
});
