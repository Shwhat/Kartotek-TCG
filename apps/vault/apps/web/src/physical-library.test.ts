import { describe, expect, it } from "vitest";
import {
  defaultTaxonomy, EMPTY_LIBRARY_FILTERS, entryCallNumber, homeRole, matchesLibrary, orderedTaxonomy, roleIds, shelfOrder,
  type LibraryCollection, type LibraryEntry,
} from "./physical-library";

const entry: LibraryEntry = {
  id: "sage", oracle_id: "o-sage", name: "Reclamation Sage", set_code: "tst", set_name: "Test", collector_number: "1",
  rarity: "uncommon", image_url: null, colors: "G", color_identity: "G", mana_cost: "{2}{G}", mana_value: 3,
  type_line: "Creature - Elf Shaman", oracle_text: "When Reclamation Sage enters the battlefield, you may destroy target artifact or enchantment.",
  quantity: 3, foil: 0, condition: "NM", language: "en", trade: 0, price_usd: null, price_usd_foil: null, price_usd_etched: null,
  collection_id: "one", collection_name: "Bulk", library: {
    classification: { roles: ["320", "640"], primaryMode: "auto", primaryId: null, staple: false, revision: 1 },
    locations: [{ label: "Green drawer", quantity: 2 }], revision: 1,
  },
};
const collection: LibraryCollection = { id: "one", name: "Bulk", ownerId: 1, canEdit: true, shared: false, revision: 0, taxonomy: defaultTaxonomy() };

describe("physical Library browsing", () => {
  it("matches any role and its category, source collection, identity and recorded place", () => {
    expect(matchesLibrary(entry, { ...EMPTY_LIBRARY_FILTERS, role: "640", collection: "one", identity: "BG", text: "drawer" })).toBe(true);
    expect(matchesLibrary(entry, { ...EMPTY_LIBRARY_FILTERS, role: "300" })).toBe(true);
    expect(matchesLibrary(entry, { ...EMPTY_LIBRARY_FILTERS, role: "210" })).toBe(false);
    expect(matchesLibrary(entry, { ...EMPTY_LIBRARY_FILTERS, identity: "U" })).toBe(false);
    expect(matchesLibrary(entry, { ...EMPTY_LIBRARY_FILTERS, collection: "two" })).toBe(false);
  });

  it("keeps intentional unclassified overrides and restores suggestions with null", () => {
    const unclassified = { ...entry, library: { ...entry.library, classification: { ...entry.library.classification, roles: [] } } };
    expect(roleIds(unclassified)).toEqual([]);
    expect(matchesLibrary(unclassified, { ...EMPTY_LIBRARY_FILTERS, role: "unclassified" })).toBe(true);
    expect(homeRole(unclassified)).toBeNull();
    const automatic = { ...entry, library: { ...entry.library, classification: { ...entry.library.classification, roles: null } } };
    expect(roleIds(automatic)).toContain("320");
  });

  it("matches compact multicolor metadata", () => {
    const multicolor = { ...entry, colors: "WUBG", rarity: "mythic", type_line: "Legendary Creature - Angel" };
    expect(matchesLibrary(multicolor, { ...EMPTY_LIBRARY_FILTERS, color: "M" })).toBe(true);
  });

  it("uses card types rather than subtype words for creature filtering", () => {
    const noncreature = { ...entry, type_line: "Artifact\u2013Creature" };
    expect(matchesLibrary(noncreature, { ...EMPTY_LIBRARY_FILTERS, type: "N" })).toBe(true);
    expect(matchesLibrary(noncreature, { ...EMPTY_LIBRARY_FILTERS, type: "C" })).toBe(false);
  });

  it("changes suggested dividers without changing primary role identity or recorded locations", () => {
    const customized = { ...collection, taxonomy: collection.taxonomy.map((node) => node.id === "320" ? { ...node, code: "350", order: 30 } : node) };
    expect(homeRole(entry)).toBe("320");
    expect(entryCallNumber(entry, collection)).toBe("320 REC TST 1");
    expect(entryCallNumber(entry, customized)).toBe("350 REC TST 1");
    expect(entry.library.locations).toEqual([{ label: "Green drawer", quantity: 2 }]);
    const manual = { ...entry, library: { ...entry.library, classification: { ...entry.library.classification, primaryMode: "manual" as const, primaryId: "640" } } };
    expect(homeRole(manual)).toBe("640");
    expect(entryCallNumber(manual, customized)).toBe("640 REC TST 1");
  });

  it("shelves by class, cutter, set and collector number, with unclassified cards last", () => {
    const card = (id: string, role: string | null, name: string, set_code: string, collector_number = "1", collection_id = "one"): LibraryEntry => ({
      ...entry, id, name, set_code, collector_number, collection_id,
      library: { ...entry.library, classification: { ...entry.library.classification, roles: role ? [role] : [] } },
    });
    const recoded: LibraryCollection = { ...collection, id: "two", taxonomy: collection.taxonomy.map((node) => node.id === "530" ? { ...node, code: "505" } : node) };
    const shelf = shelfOrder([
      card("none", null, "Aardvark", "aaa"), card("strike", "530", "Lightning Strike", "m10", "50"), card("bolt-m11", "530", "Lightning Bolt", "m11"),
      card("bolt-146", "530", "Lightning Bolt", "m10", "146"), card("bolt-9", "530", "Lightning Bolt", "m10", "9"),
      card("ring", "010", "The One Ring", "ltr"), card("sol", "010", "Sol Ring", "c21"), card("recoded", "530", "Zap", "inv", "1", "two"),
    ], new Map([["one", collection], ["two", recoded]]));
    expect(shelf.map((item) => item.id)).toEqual(["ring", "sol", "recoded", "bolt-9", "strike", "bolt-146", "bolt-m11", "none"]);
  });

  it("keeps display ordering independent of mutable decimal codes", () => {
    const initial = defaultTaxonomy();
    const categories = initial.filter((node) => node.parentId === null);
    const first = categories[0]!;
    const second = categories[1]!;
    const reordered = initial.map((node) => node.id === first.id ? { ...node, order: second.order } : node.id === second.id ? { ...node, order: first.order } : node);
    expect(orderedTaxonomy(reordered)[0]?.id).toBe(second.id);
    expect(reordered.find((node) => node.id === first.id)?.code).toBe(first.code);
    const recoded = initial.map((node) => node.id === first.id ? { ...node, code: "900" } : node);
    expect(orderedTaxonomy(recoded)[0]?.id).toBe(first.id);
  });
});
