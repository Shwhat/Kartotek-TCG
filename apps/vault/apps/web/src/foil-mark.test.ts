import { describe, expect, it } from "vitest";
import { foilMark, type Glyph } from "./foil-mark";

const TALL = 20;
/** "XYZ" and "EN" as solid letters 20 high, with a mark of some height between them. */
function line(mark: number, code = "XYZ", language = "EN", light = false) {
  const width = 200, height = 40;
  const data = new Uint8Array(width * height).fill(light ? 30 : 230);
  const glyphs: Glyph[] = [];
  const box = (left: number, top: number, right: number, bottom: number) => {
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) data[y * width + x] = light ? 220 : 20;
  };
  let left = 10;
  const write = (text: string) => { for (const letter of text) { box(left, 10, left + 11, 10 + TALL); glyphs.push({ text: letter, left, top: 10, right: left + 11, bottom: 10 + TALL }); left += 14; } };
  write(code);
  if (mark) box(left + 6, 10 + Math.round((TALL - mark) / 2), left + 6 + mark, 10 + Math.round((TALL + mark) / 2));
  left += 34;
  write(language);
  return { glyphs, picture: { data, width, height } };
}
const read = (...args: Parameters<typeof line>) => { const { glyphs, picture } = line(...args); return foilMark(glyphs, picture); };

describe("foilMark", () => {
  it("tells a star from a dot by its height, in dark and in light print", () => {
    expect(read(17)).toBe(true);
    expect(read(8)).toBe(false);
    expect(read(17, "XYZ", "EN", true)).toBe(true);
    expect(read(8, "XYZ", "DE", true)).toBe(false);
  });

  it("does not guess without a mark, a set and a language", () => {
    expect(read(0)).toBeUndefined();
    expect(read(13)).toBeUndefined();
    expect(read(17, "XYZ", "QQ")).toBeUndefined();
    expect(foilMark([], { data: [], width: 0, height: 0 })).toBeUndefined();
  });

  it("measures the mark when it was read as another character, and trusts a star that was read as one", () => {
    const { glyphs, picture } = line(8);
    const mark = { left: 60, top: 14, right: 68, bottom: 24 };
    expect(foilMark([...glyphs, { text: "*", ...mark }], picture)).toBe(false);
    expect(foilMark([...glyphs, { text: "★", ...mark }], picture)).toBe(true);
  });
});
