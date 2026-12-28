import { describe, expect, it } from "vitest";
import { clearWinner, compareCard, type Likeness, looksDifferent, rankPrintings, resize, type Thumb, thumbFrom } from "./art-match";

/** A made-up card picture: a border, and smooth color shapes that depend on the seed. */
function picture(seed: number, width = 32, height = 45, border = 20): Thumb {
  const pixels: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const edge = x < 2 || y < 2 || x >= width - 2 || y >= height - 2;
    for (let plane = 0; plane < 3; plane++) pixels.push(edge ? border : 128 + 110 * Math.sin((x * (seed + plane)) / 9 + seed) * Math.cos((y * (seed + 2 * plane)) / 11));
    pixels.push(255);
  }
  return thumbFrom(pixels, width, height);
}

/** The card as a camera sees it: smaller, off center, dimmer and in warm light, on a gray table. */
function seen(card: Thumb, scale: number, left: number, top: number): Thumb {
  const small = resize(card, Math.round(32 * scale), Math.round(45 * scale));
  const view = thumbFrom(new Array(45 * 63 * 4).fill(90), 45, 63);
  view.planes.forEach((plane, color) => {
    for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) {
      plane[(y + top) * 45 + x + left] = small.planes[color]![y * small.width + x]! * (0.8 - color * 0.15) + 15;
    }
  });
  return view;
}

describe("artScore", () => {
  it("finds the printing whose picture is in view, off center and in other light", () => {
    for (const [scale, left, top] of [[0.96, 5, 8], [0.88, 11, 3], [0.84, 2, 18]] as const) {
      const view = seen(picture(3), scale, left, top);
      const right = compareCard(view, picture(3)).whole;
      expect(right).toBeGreaterThan(0.85);
      for (const other of [1, 2, 4, 5]) expect(compareCard(view, picture(other)).whole).toBeLessThan(right - 0.2);
    }
  });

  it("tells a white border from a black one", () => {
    const view = seen(picture(3, 32, 45, 240), 0.96, 5, 8);
    expect(compareCard(view, picture(3, 32, 45, 240)).whole).toBeGreaterThan(compareCard(view, picture(3, 32, 45, 10)).whole);
  });
});

describe("rankPrintings", () => {
  const cards = ["a", "b", "c", "d"].map((id) => ({ id }));
  const order = (likely?: string[], scores?: Array<[string, number]>) => rankPrintings(cards, likely, new Map(scores?.map(([id, value]) => [id, { whole: value, art: value }]))).map((card) => card.id).join("");

  it("puts the printings that fit the text first, then those that look alike, and otherwise keeps the order", () => {
    expect(order()).toBe("abcd");
    expect(order(["c", "b"])).toBe("cbad");
    expect(order([], [["d", 0.9], ["b", 0.4]])).toBe("dbac");
    expect(order(["c", "b"], [["d", 0.9], ["b", 0.4]])).toBe("bcda");
  });
});

describe("deciding by picture", () => {
  const like = (value: number, art = value): Likeness => ({ whole: value, art });
  const cards = ["a", "b", "c"].map((id) => ({ id }));
  const winner = (...scores: Array<Likeness | null>) => clearWinner(cards, new Map(scores.flatMap((score, index) => (score ? [[cards[index]!.id, score]] : []))))?.id;

  it("picks a printing only with a high likeness and a clear lead over every other", () => {
    expect(winner(like(0.85), like(0.5), like(0.3))).toBe("a");
    expect(winner(like(0.85), like(0.8), like(0.3))).toBeUndefined();
    expect(winner(like(0.5), like(0.1), like(0.1))).toBeUndefined();
    expect(winner(like(0.85), like(0.5), null)).toBeUndefined();
  });

  it("sees another card behind the same frame", () => {
    const view = seen(picture(3), 0.96, 5, 8);
    expect(looksDifferent(compareCard(view, picture(3)))).toBe(false);
    expect(looksDifferent(like(0.6, 0))).toBe(true);
    expect(looksDifferent(null)).toBe(false);
  });
});
