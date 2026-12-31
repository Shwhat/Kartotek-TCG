// Drawer labels: groups in shelf order, sizes that fit Forge drawers, and sheets.
import { describe, expect, it } from "vitest";
import { DEFAULT_LABELS, labelCards, labelDesign, labelFitsPage, labelGroups, labelPicture, labelSheet, labelSize, type PrintLabel, readLabels, typedLabels, withEdit, withPicture } from "./label-cards";
import { designLines } from "./label-design";
import { defaultTaxonomy, type LibraryCollection, type LibraryEntry } from "./physical-library";

const collection: LibraryCollection = { id: "c", name: "Binder", ownerId: 1, canEdit: true, shared: false, revision: 1, taxonomy: defaultTaxonomy() };
const entry = (name: string, role: string | null, colors: string, set: string, number: string, quantity = 1, places: Array<{ label: string; quantity: number }> = []): LibraryEntry => ({
  id: `${set}-${number}`, name, set_code: set, set_name: `Set ${set}`, collector_number: number, rarity: "common", image_url: null, colors, color_identity: colors, mana_cost: "", mana_value: 1,
  type_line: "Instant", custom: false, promo_types: null, oracle_text: null, quantity, foil: 0, condition: "NM", language: "en", proxy: false, collection_id: "c", collection_name: "Binder",
  library: { classification: { roles: role ? [role] : [], primaryMode: "auto", primaryId: null, staple: false, revision: 0 }, locations: places, revision: 0 },
} as unknown as LibraryEntry);
const entries = [
  entry("Opt", null, "U", "aaa", "10", 2), entry("Shock", "530", "R", "aaa", "9", 4, [{ label: "Box A", quantity: 3 }]),
  entry("Lightning Bolt", "530", "R", "bbb", "146", 1), entry("Counterspell", "340", "U", "aaa", "100", 3),
];

describe("drawer labels", () => {
  it("makes a label for each class in call number order, with the range on it", () => {
    const cards = labelCards(entries, [collection], { by: "class", then: "none", mains: true });
    expect(cards.map((card) => card.heading)).toEqual(["340 Counterspells", "530 Burn/Drain", "No class"]);
    expect(cards[1]).toMatchObject({ count: 5, range: "530 LIG BBB 146 to 530 SHO AAA 9", names: ["Lightning Bolt", "Shock"] });
  });

  it("puts a second order inside the first, with or without the main labels", () => {
    const both = labelCards(entries, [collection], { by: "category", then: "set", mains: true });
    expect(both.map((card) => card.heading)).toEqual(["300 Interaction and removal", "300 AAA Set aaa", "500 Threats and win conditions", "500 AAA Set aaa", "500 BBB Set bbb", "No class", "No class AAA Set aaa"]);
    expect(labelCards(entries, [collection], { by: "category", then: "set", mains: false }).every((card) => card.under)).toBe(true);
  });

  it("orders a set by number and counts only the copies in a location", () => {
    expect(labelCards(entries, [collection], { by: "set", then: "none", mains: true })[0]!.range).toBe("9 to 100");
    expect(labelCards(entries, [collection], { by: "location", then: "none", mains: true }).map((card) => [card.heading, card.count])).toEqual([["Box A", 3], ["No location", 7]]);
  });

  it("makes one label for every printing with its full call number", () => {
    expect(labelCards(entries, [collection], { by: "call", then: "set", mains: true }).map((card) => card.code)).toEqual(["340 COU AAA 100", "530 LIG BBB 146", "530 SHO AAA 9", "AAA 10"]);
  });

  it("is taller than the cards, upright and sideways, and stays under the room in a Forge drawer", () => {
    expect(labelSize(DEFAULT_LABELS)).toEqual({ width: 67, height: 100 });
    expect(labelSize({ ...DEFAULT_LABELS, direction: "sideways" })).toEqual({ width: 93, height: 74 });
    expect(labelSize({ ...DEFAULT_LABELS, fit: "toploader" })).toEqual({ width: 76, height: 107 });
    expect(labelSize({ ...DEFAULT_LABELS, fit: "toploader", direction: "sideways" })).toEqual({ width: 100, height: 83 });
  });

  it("turns the paper when more labels fit, and notices labels too large for it", () => {
    const sheet = DEFAULT_LABELS.sheet;
    const label = (id: string, width: number, height: number, count = 1): PrintLabel => ({ id, name: id, count, width, height, design: () => labelDesign(typedLabels(id)[0]!, DEFAULT_LABELS) });
    expect(labelGroups([label("a", 67, 100), label("b", 67, 100)], sheet)[0]!.layout.perPage).toBe(6);
    const wide = labelSheet(sheet, { width: 250, height: 60 });
    expect(wide.pageWidth).toBeCloseTo(279.4);
    expect(labelFitsPage(wide)).toBe(true);
    expect(labelFitsPage(labelSheet(sheet, { width: 300, height: 60 }))).toBe(false);
    // labels of another size get pages of their own
    expect(labelGroups([label("a", 67, 100), label("b", 93, 74), label("c", 67, 100, 7)], sheet).map((group) => group.layout.pages.length)).toEqual([2, 1]);
  });

  it("takes the picture chosen for a label first, then the one for every label or the rarest card behind it", () => {
    const withImages = entries.map((item) => ({ ...item, image_url: item.name === "Opt" ? null : `/${item.id}.jpg`, rarity: item.name === "Shock" ? "rare" : "common" }));
    const card = labelCards(withImages, [collection], { by: "class", then: "none", mains: true })[1]!;
    expect(labelPicture(card, DEFAULT_LABELS)).toBeNull();
    expect(labelPicture(card, { ...DEFAULT_LABELS, art: "cards" })).toEqual({ kind: "card", id: "aaa-9", name: "Shock" });
    const mine = { kind: "art" as const, id: "a1", name: "Dragon" };
    const one = { ...DEFAULT_LABELS, art: "one" as const, onePicture: mine };
    expect(labelPicture(card, one)).toEqual(mine);
    expect(labelPicture(card, { ...one, pictures: withPicture({}, card.id, null) })).toBeNull();
    expect(withPicture({ [card.id]: mine }, card.id, undefined)).toEqual({});
    expect(readLabels({ art: "one", onePicture: mine, artPlace: "whole", pictures: { x: mine, y: null, z: { kind: "url", id: "q" } } }))
      .toMatchObject({ art: "one", onePicture: mine, artPlace: "whole", pictures: { x: mine, y: null, z: null } });
  });

  it("keeps the id of a typed label when lines above it change", () => {
    expect(typedLabels("Burn\nTrade box\nBurn").map((card) => card.id)).toEqual(["typed:Burn", "typed:Trade box", "typed:Burn:1"]);
  });

  it("reads typed labels and saved settings", () => {
    expect(typedLabels("530 | Burn\n\nTrade box").map((card) => [card.code, card.title, card.heading])).toEqual([["530", "Burn", "530 Burn"], ["", "Trade box", "Trade box"]]);
    expect(readLabels({ by: "nope", rise: 900, bandColor: "red", names: false })).toMatchObject({ by: "class", rise: 40, bandColor: DEFAULT_LABELS.bandColor, parts: { ...DEFAULT_LABELS.parts, names: false } });
  });

  it("turns parts off on every label or on one, and changes the text of one", async () => {
    const [burn, box] = typedLabels("530 | Burn\nTrade box") as [ReturnType<typeof typedLabels>[number], ReturnType<typeof typedLabels>[number]];
    const settings = { ...DEFAULT_LABELS, parts: { ...DEFAULT_LABELS.parts, code: false }, edits: withEdit({}, burn.id, { on: { code: true }, text: { title: "Burn spells" } }) };
    const lines = async (card: typeof burn) => designLines(await labelDesign(card, settings));
    expect(await lines(burn)).toContain("Burn spells");
    expect((await lines(burn)).join(" ")).toContain("530");
    expect(await lines(box)).toEqual(["Trade box"]);
    expect(withEdit(settings.edits, burn.id, {})).toEqual({});
    expect(readLabels({ edits: settings.edits }).edits).toEqual(settings.edits);
  });
});
