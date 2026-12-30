import { describe, expect, it, vi } from "vitest";
import { searchCards } from "./android/catalog";
import { readSyntax, showSyntax } from "./filter-syntax";
import { matchesFilters, searchParams } from "./filters";
import { EMPTY_FILTERS, type Filters } from "./types";

vi.mock("./android/idb", () => ({
  idbSet: async () => undefined,
  idbGet: async (_store: string, key: string) => (key !== "catalog" ? undefined : {
    version: "1", formats: ["commander", "modern"], fields: ["id", "name", "type_line", "colors", "set_code", "set_name", "rarity", "legal"],
    rows: [["1", "Both", "Instant", "R", "fdn", "Foundations", "common", 3], ["2", "Commander only", "Instant", "R", "lea", "Limited Edition Alpha", "common", 1]],
  }),
}));

const filters = (change: Partial<Filters> = {}): Filters => ({ ...EMPTY_FILTERS, ...change });
/** The filters after typing in the field. */
const typed = (text: string, before = filters()) => filters({ ...before, ...readSyntax(text, before) });

describe("the Advanced search field and the filter boxes", () => {
  it("shows the term of each box", () => {
    expect(showSyntax(filters({ set: "FDN" }))).toBe("set:fdn");
    expect(showSyntax(filters({ type: "Creature", creature: "Elf", color: "R", rarity: "mythic", format: "commander" })))
      .toBe("t:Creature t:Elf c:r r:mythic f:commander");
    expect(showSyntax(filters({ text: "draw a card", artist: "Rebecca Guay", owned: "notowned", made: "foil", frame: "showcase", foilType: "surgefoil" })))
      .toBe('o:"draw a card" a:"Rebecca Guay" is:foil is:surgefoil is:showcase -is:owned');
    expect(showSyntax(filters({ mvMin: "2", mvMax: "4", powMin: "3", powMax: "3", yearMin: "20", priceMax: "1.50" }))).toBe("pow:3 usd<=1.5 mv>=2 mv<=4");
  });
  it("fills the boxes from typed terms", () => {
    expect(typed("set:fdn")).toEqual(filters({ set: "fdn" }));
    expect(typed("e:lea type:creature t:elf c:red r:m format:modern")).toEqual(
      filters({ set: "lea", type: "creature", creature: "elf", color: "R", rarity: "mythic", format: "modern" }));
    expect(typed('mv>=2 cmc<=4 pow=3 year>=2020 usd<5 o:"draw a card" not:owned is:full')).toEqual(
      filters({ mvMin: "2", mvMax: "4", powMin: "3", powMax: "3", yearMin: "2020", text: "draw a card", owned: "notowned", frame: "fullart", syntax: "usd<5" }));
    expect(typed("", filters({ set: "fdn", art: "cat" }))).toEqual(filters());
  });
  it("keeps what no box can show", () => {
    for (const text of ["(t:elf or t:goblin)", "set:fdn or set:lea", "-t:creature", "c:ur", "id:wubg", "is:reprint", "bolt", '!"Lightning Bolt"', "mv:odd", "set:", "o:/x/", "f:casual", "-(t:elf)", "set:fdn )"]) {
      expect(typed(text), text).toEqual(filters({ syntax: text }));
      expect(showSyntax(typed(text), "usd", text)).toBe(text);
    }
    expect(typed("(t:elf or t:goblin) set:fdn -c:r")).toEqual(filters({ set: "fdn", syntax: "(t:elf or t:goblin) -c:r" }));
    expect(typed("c:w c:u")).toEqual(filters({ color: "W", syntax: "c:u" }));
  });
  it("leaves the text alone while typing, letter by letter", () => {
    const text = 'e:lea  t:elf (c:r or c:g) o:"draw a card" t:druid mv=3 t:x ';
    let now = filters({ creature: "Goblin" });
    for (let end = 1; end <= text.length; end++) {
      const part = text.slice(0, end);
      now = typed(part, now);
      expect(showSyntax(now, "usd", part)).toBe(part);
    }
  });
  it("changes only the term of the box that changed", () => {
    const text = "bolt set:lea (t:elf or t:goblin) c:red";
    const now = typed(text);
    expect(showSyntax({ ...now, set: "fdn" }, "usd", text)).toBe("bolt set:fdn (t:elf or t:goblin) c:red");
    expect(showSyntax({ ...now, set: "" }, "usd", text)).toBe("bolt (t:elf or t:goblin) c:red");
    expect(showSyntax({ ...now, rarity: "rare" }, "usd", text)).toBe(`${text} r:rare`);
    expect(showSyntax({ ...now, syntax: "", set: "", color: "" }, "usd", text)).toBe("");
  });
  it("keeps alternatives and unfinished text apart from an added box", () => {
    const either = "t:elf or t:goblin";
    const shown = showSyntax({ ...typed(either), set: "fdn" }, "usd", either);
    expect(shown).toBe("(t:elf or t:goblin) set:fdn");
    expect(typed(shown)).toEqual(filters({ set: "fdn", syntax: "(t:elf or t:goblin)" }));
    expect(showSyntax({ ...typed('o:"draw'), set: "fdn" }, "usd", 'o:"draw')).toBe('set:fdn o:"draw');
  });
  it("matches a set by its code, or by its name when the text is too long for one", () => {
    const card = { name: "Bolt", set_code: "lea", set_name: "Limited Edition Alpha" };
    expect(matchesFilters(card, typed("set:alpha"))).toBe(true);
    expect(matchesFilters(card, typed("set:LEA"))).toBe(true);
    expect(matchesFilters({ ...card, set_code: "pal", set_name: "Arena League" }, typed("set:lea"))).toBe(false);
  });
  it("links the search box the same way and leaves card names alone", () => {
    const search = (text: string, before = filters()) => filters({ ...before, ...readSyntax(text, before, "usd", "query") });
    for (const text of ["Lightning Bolt", "Fire // Ice", "Circle of Protection: Red", "Jace, the Mind Sculptor", "Kongming, \"Sleeping Dragon\"", "Life or Death"]) {
      expect(search(text), text).toEqual(filters({ query: text }));
      expect(showSyntax(search(`${text} `), "usd", `${text} `, "query")).toBe(`${text} `);
    }
    const both = search("bolt set:fdn", filters({ syntax: "-t:creature", art: "cat" }));
    expect(both).toEqual(filters({ query: "bolt", set: "fdn", syntax: "-t:creature" }));
    expect(showSyntax(both)).toBe("-t:creature set:fdn");
    expect(showSyntax({ ...both, set: "", color: "R" }, "usd", "bolt set:fdn", "query")).toBe("bolt c:r");
  });
  it("finds the same cards on the phone without a connection", async () => {
    const names = async (text: string) => {
      const answer = await searchCards(searchParams(typed(text), 0, 60));
      return (Array.isArray(answer) ? answer : answer.cards).map((card) => card.name);
    };
    expect(await names("f:modern")).toEqual(["Both"]);
    expect(await names("f:commander c:r")).toEqual(["Both", "Commander only"]);
    expect(await names("set:alpha")).toEqual(["Commander only"]);
  });
});
