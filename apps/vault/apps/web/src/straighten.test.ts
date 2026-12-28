import { describe, expect, it } from "vitest";
import { findCard, looksLikeCard, needsStraightening, onCard, type Point, type Quad, quadOf, SEARCH_HEIGHT, SEARCH_WIDTH } from "./straighten";

const expected = { x: SEARCH_WIDTH / 7, y: SEARCH_HEIGHT / 7, width: SEARCH_WIDTH / 1.4, height: SEARCH_HEIGHT / 1.4 };

/** The outline turned by degrees, moved and scaled; lean makes the top narrower, as for a card tipped away. */
function held(degrees: number, dx = 0, dy = 0, scale = 1, lean = 0): Quad {
  const turn = (degrees * Math.PI) / 180;
  const cx = expected.x + expected.width / 2 + dx, cy = expected.y + expected.height / 2 + dy;
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]): Point => {
    const x = (u * expected.width * scale * (v < 0 ? 1 - lean : 1)) / 2, y = (v * expected.height * scale) / 2;
    return { x: cx + x * Math.cos(turn) - y * Math.sin(turn), y: cy + x * Math.sin(turn) + y * Math.cos(turn) };
  }) as Quad;
}

/** A gray picture of a card on a table: its border, a frame inside it, an art box and some noise. */
function table(quad: Quad, border = 25, ground = 120): Float32Array {
  const picture = Float32Array.from({ length: SEARCH_WIDTH * SEARCH_HEIGHT }, (_, index) => ground + ((index * 7919) % 13) - 6);
  for (let v = 0; v <= 1; v += 1 / 500) for (let u = 0; u <= 1; u += 1 / 400) {
    const { x, y } = onCard(quad, u, v);
    const inner = u > 0.05 && u < 0.95 && v > 0.035 && v < 0.93;
    const art = u > 0.08 && u < 0.92 && v > 0.12 && v < 0.55;
    const at = Math.round(y) * SEARCH_WIDTH + Math.round(x);
    if (x >= 0 && x < SEARCH_WIDTH - 1 && at >= 0 && at < picture.length) picture[at] = art ? 90 + 60 * Math.sin(u * 19) * Math.cos(v * 23) : inner ? 190 : border;
  }
  return picture;
}
const worst = (found: Quad | null, real: Quad) => (found ? Math.max(...real.map((corner, index) => Math.hypot(corner.x - found[index]!.x, corner.y - found[index]!.y))) : Infinity);

describe("findCard", () => {
  it("finds a turned, shifted, smaller or tipped card within about three hundredths of its width", () => {
    for (const real of [held(0), held(6), held(-8), held(3, 9, -7), held(0, 0, 0, 0.85), held(4, 3, 3, 0.95, 0.06)]) {
      expect(worst(findCard(table(real), SEARCH_WIDTH, SEARCH_HEIGHT, expected), real)).toBeLessThan(4);
    }
  });

  it("finds the edge of a white border too, on a dark or light table", () => {
    const real = held(5, 2, 4);
    expect(worst(findCard(table(real, 245, 60), SEARCH_WIDTH, SEARCH_HEIGHT, expected), real)).toBeLessThan(4);
    expect(worst(findCard(table(real, 20, 220), SEARCH_WIDTH, SEARCH_HEIGHT, expected), real)).toBeLessThan(4);
  });

  it("finds nothing on an empty table", () => {
    const empty = Float32Array.from({ length: SEARCH_WIDTH * SEARCH_HEIGHT }, (_, index) => 120 + ((index * 7919) % 13));
    expect(findCard(empty, SEARCH_WIDTH, SEARCH_HEIGHT, expected)).toBeNull();
  });
});

describe("corners", () => {
  it("knows a card from other shapes, and when it fits the outline", () => {
    expect(looksLikeCard(held(7))).toBe(true);
    expect(looksLikeCard(quadOf({ x: 0, y: 0, width: 80, height: 80 }))).toBe(false);
    expect(needsStraightening(held(0.5), expected)).toBe(false);
    expect(needsStraightening(held(4), expected)).toBe(true);
  });

  it("maps places on a tipped card to its corners", () => {
    const quad = held(4, 0, 0, 1, 0.1);
    ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).forEach(([u, v], index) => {
      expect(onCard(quad, u, v).x).toBeCloseTo(quad[index]!.x);
      expect(onCard(quad, u, v).y).toBeCloseTo(quad[index]!.y);
    });
  });
});
