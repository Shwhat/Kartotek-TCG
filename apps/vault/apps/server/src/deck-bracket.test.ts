import { describe, expect, it } from "vitest";
import { estimateBracket, GAME_CHANGERS } from "./deck-bracket.js";

const deck = (names: string[], zone = "main", oracle_text = "") => names.map((name) => ({ name, zone, oracle_text }));
const estimate = (names: string[]) => estimateBracket("commander", deck(names))!;

describe("Commander bracket estimate", () => {
  it("holds the 59 Game Changers of the official list, each once", () => {
    expect(GAME_CHANGERS).toHaveLength(59);
    expect(new Set(GAME_CHANGERS).size).toBe(59);
  });

  it("is only for Commander decks with cards in the main deck or commander zone", () => {
    expect(estimateBracket("modern", deck(["Rhystic Study"]))).toBeNull();
    expect(estimateBracket("commander", [])).toBeNull();
    expect(estimateBracket("commander", deck(["Armageddon"], "maybeboard"))).toBeNull();
    expect(estimateBracket("commander", [...deck(["Forest"]), ...deck(["Armageddon"], "sideboard")])).toEqual({ bracket: 2, reasons: [] });
  });

  it("goes up with the number of Game Changers", () => {
    const slow = ["Rhystic Study", "Smothering Tithe", "Farewell", "Cyclonic Rift", "Gamble", "Entomb", "Humility"];
    expect(estimate(["Sol Ring", "Forest"]).bracket).toBe(2);
    expect(estimate(slow.slice(0, 1)).bracket).toBe(3);
    expect(estimate(slow.slice(0, 3)).bracket).toBe(3);
    expect(estimate(slow.slice(0, 4)).bracket).toBe(4);
    expect(estimate(slow.slice(0, 6)).bracket).toBe(4);
    expect(estimate(slow).bracket).toBe(5);
  });

  it("counts fast mana apart from the other Game Changers", () => {
    expect(estimate(["Mana Vault"])).toEqual({ bracket: 4, reasons: [
      { kind: "fast_mana", bracket: 4, cards: ["Mana Vault"] }, { kind: "game_changers", bracket: 3, cards: ["Mana Vault"] },
    ] });
    expect(estimate(["Mana Vault", "Chrome Mox", "Mox Opal"]).bracket).toBe(4);
    expect(estimate(["Mana Vault", "Chrome Mox", "Mox Opal", "Mox Amber"]).bracket).toBe(5);
  });

  it("finds two-card combos and mass land denial, by front face too", () => {
    expect(estimate(["Sanguine Bond"]).bracket).toBe(2);
    expect(estimate(["Sanguine Bond", "Exquisite Blood"])).toEqual({ bracket: 4, reasons: [{ kind: "combo", bracket: 4, cards: ["Exquisite Blood", "Sanguine Bond"] }] });
    expect(estimate(["Winter Orb"]).bracket).toBe(5);
    expect(estimate(["Boom // Bust"]).bracket).toBe(5);
    expect(estimate(["Tergrid, God of Fright // Tergrid's Lantern"]).reasons[0]?.kind).toBe("game_changers");
  });

  it("allows one extra turn card, and does not count cards that stop extra turns", () => {
    const warp = { name: "Time Warp", zone: "main", oracle_text: "Target player takes an extra turn after this one." };
    const walk = { name: "Temporal Manipulation", zone: "main", oracle_text: "Take an extra turn after this one." };
    const stop = { name: "Stranglehold", zone: "main", oracle_text: "If an opponent would begin an extra turn, that player skips that turn instead." };
    expect(estimateBracket("commander", [warp, stop])!.bracket).toBe(2);
    expect(estimateBracket("commander", [warp, walk])).toEqual({ bracket: 4, reasons: [{ kind: "extra_turns", bracket: 4, cards: ["Temporal Manipulation", "Time Warp"] }] });
  });
});
