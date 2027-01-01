import { describe, expect, it } from "vitest";
import { readCatalog, readEgg, suggestLayout } from "./mse";
import { fontKey } from "./local-fonts";

const base = { position: "0", number: 7, card_name: "River", type: "Creature -- Bird", set: "FAN", cost: "{U}",
  color_identity: "U", rarity: "mythic rare", pt: "1/2", rules_text: "Flying" };
const files = (...names: string[]) => names.map(name => new File([], name));
const pack = (...cards: unknown[]) => JSON.stringify({ name: "Fans", cards });

describe("Egg import", () => {
  it("associates pictures by position, keeps collector numbers and pairs double faces", () => {
    const next = { ...base, position: 5, number: "8a", card_name2: "Lake", type2: "Land", shape: "double faced" };
    const plan = readEgg(pack(base, next), files("5_back.jpg", "0.png", "5_front.jpg", "icon.png"));
    expect(plan.cards[0]).toMatchObject({ collectorNumber: "7", rarity: "mythic", identity: ["U"],
      front: { name: "River", power: "1", toughness: "2", typeLine: "Creature — Bird" } });
    expect(plan.cards[1]?.back?.name).toBe("Lake");
    expect(plan.cards[1]?.backPicture?.name).toBe("5_back.jpg");
    expect(plan.icon?.name).toBe("icon.png");
  });
  it("keeps two halves on one image", () => {
    const plan = readEgg(pack({ ...base, shape: "split", card_name2: "Tide", type2: "Instant" }), files("0.jpg"));
    expect(plan.cards[0]).toMatchObject({ front: { kind: "split", split: { name: "Tide" } }, back: null });
  });
  it("rejects incomplete or ambiguous imports before writing", () => {
    expect(() => readEgg(pack(base), [])).toThrow(/picture/);
    expect(() => readEgg(pack(base), files("0.jpg", "0.png"))).toThrow(/Duplicate/);
    expect(() => readEgg(pack(base, { ...base, position: 2 }), files("0.jpg", "2.jpg"))).toThrow(/collector/);
    expect(() => readEgg(pack({ ...base, shape: "double faced" }), files("0_front.jpg"))).toThrow(/Missing/);
    expect(() => readEgg(pack({ ...base, position: "../0" }), files("0.png"))).toThrow(/position/);
  });
});

it("only maps known native layouts from an inventory", () => {
  const style = { name: "Test", package: "magic-m15-showcase-planeswalker.mse-style", group: "magic", dependencies: ["magic.mse-game"] };
  const catalog = readCatalog(JSON.stringify({ format: "kartotek-mse-index", sources: [{ styles: [style], fonts: [{ path: "Test.ttf" }] }] }));
  expect(suggestLayout(catalog.styles[0]!)).toEqual({ style: "showcase", kind: "planeswalker" });
  expect(catalog.fonts).toEqual(["Test.ttf"]);
  expect(() => readCatalog(pack(base))).toThrow();
});

it("rejects invalid font headers and identifies a reimport even after renaming", () => {
  const bytes = new Uint8Array(24);
  expect(() => fontKey("bad.ttf", bytes)).toThrow();
  bytes.set([119, 79, 70, 50]);
  expect(fontKey("A.woff2", bytes)).toBe(fontKey("B.WOFF2", bytes));
  expect(() => fontKey("bad.exe", bytes)).toThrow();
});
