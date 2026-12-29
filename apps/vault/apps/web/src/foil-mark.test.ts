import { describe, expect, it } from "vitest";
import { foilMark, type Glyph } from "./foil-mark";

const TALL = 20;
/** "XYZ" and "EN" as letters 20 high, with a mark between them; shift: how far off the places given for the letters are. */
function line(mark: "star" | "dot" | "bar" | null, code = "XYZ", language = "EN", light = false, shift = 0) {
  const width = 200, height = 40;
  const data = new Uint8Array(width * height).fill(light ? 30 : 230);
  const glyphs: Glyph[] = [];
  const box = (left: number, top: number, right: number, bottom: number) => {
    // strokes 3 wide around an empty middle, like an O
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (x < left + 3 || x >= right - 3 || y < top + 3 || y >= bottom - 3) data[y * width + x] = light ? 220 : 20;
  };
  let left = 10;
  const write = (text: string) => { for (const letter of text) { box(left, 10, left + 11, 10 + TALL); glyphs.push({ text: letter, left: left + shift, top: 10 - shift, right: left + 11 + shift, bottom: 10 + TALL + shift }); left += 14; } };
  write(code);
  for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
    const away = Math.hypot(x, y), turn = (Math.atan2(x, -y) / (Math.PI * 2) * 5 + 5) % 1;
    // from a point (0) to the notch between two points (0.5) and back
    const edge = mark === "star" ? 10.5 - 13 * Math.min(turn, 1 - turn) : mark === "dot" ? 4.7 : 0;
    if (mark === "bar" ? Math.abs(x) <= 1 : away <= edge) data[(20 + y) * width + left + 14 + x] = light ? 220 : 20;
  }
  left += 34;
  write(language);
  return { glyphs, picture: { data, width, height } };
}
const read = (...args: Parameters<typeof line>) => { const { glyphs, picture } = line(...args); return foilMark(glyphs, picture); };

describe("foilMark", () => {
  it("tells a star from a dot, in dark and in light print", () => {
    expect(read("star")).toBe(true);
    expect(read("dot")).toBe(false);
    expect(read("star", "XYZ", "EN", true)).toBe(true);
    expect(read("dot", "XYZ", "DE", true)).toBe(false);
  });

  it("is not misled when the places given for the letters are a little off", () => {
    for (const shift of [-3, -2, 2, 3]) {
      expect(read("dot", "XYZ", "EN", true, shift)).toBe(false);
      expect(read("star", "XYZ", "EN", true, shift)).toBe(true);
      expect(read(null, "XYZ", "EN", true, shift)).toBeUndefined();
    }
  });

  it("does not guess without a mark, a set and a language", () => {
    expect(read(null)).toBeUndefined();
    expect(read("bar")).toBeUndefined();
    expect(read("star", "XYZ", "QQ")).toBeUndefined();
    expect(foilMark([], { data: [], width: 0, height: 0 })).toBeUndefined();
  });

  it("measures the mark whatever character it was read as", () => {
    for (const text of ["*", "★", "•"]) {
      for (const mark of ["star", "dot"] as const) {
        const { glyphs, picture } = line(mark);
        expect(foilMark([...glyphs, { text, left: 60, top: 14, right: 68, bottom: 24 }], picture)).toBe(mark === "star");
      }
    }
  });
});
