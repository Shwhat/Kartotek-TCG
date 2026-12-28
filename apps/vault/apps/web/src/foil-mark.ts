// ---------- the foil star: newer foils print a star between the set code and the language, other cards a dot ----------

/** One character read, with its place in the picture it was read from. */
export type Glyph = { text: string; left: number; top: number; right: number; bottom: number };
export type Gray = { data: ArrayLike<number>; width: number; height: number };

const LANGUAGES = "EN|DE|FR|IT|ES|SP|PT|JA|JP|KO|KR|RU|CS|CT|PH";
const STARS = /[★☆✩✪✫✬✭✮✯✰⭐⋆]/;
const MARK_LINE = new RegExp(`^(?:.*[^A-Z0-9])?([A-Z0-9]{3,5})([^A-Z0-9]{0,4})(${LANGUAGES})(?![A-Z0-9])`);

/** Whether a line has a set code and a language, so that the mark between them can be looked at. */
export const hasMarkPlace = (glyphs: Glyph[]) => MARK_LINE.test(textOf(inOrder(glyphs)));

const inOrder = (glyphs: Glyph[]) => glyphs.filter((glyph) => glyph.text.trim()).sort((a, b) => a.left - b.left);
// one character for each glyph, so that places in the text are places in the list
const textOf = (letters: Glyph[]) => letters.map((glyph) => (STARS.test(glyph.text) ? "★" : [...glyph.text][0]!)).join("");

/** A star is nearly as tall as the letters beside it; a dot is about half as tall or less. */
const STAR_HEIGHT = 0.66;
const DOT_HEIGHT = 0.58;

/**
 * Whether one line of the info text carries the foil star: true for a star, false for a dot, undefined when the line has
 * no set code and language or the mark is unclear. The mark is measured in the picture, because text recognition
 * reads the star as many different characters.
 */
export function foilMark(glyphs: Glyph[], picture: Gray): boolean | undefined {
  const letters = inOrder(glyphs);
  const match = MARK_LINE.exec(textOf(letters));
  if (!match) return undefined;
  if (STARS.test(match[2]!)) return true;
  const languageAt = match.index + match[0].length - match[3]!.length;
  const setEnd = languageAt - match[2]!.length;
  const code = letters.slice(setEnd - match[1]!.length, setEnd);
  const language = letters.slice(languageAt, languageAt + match[3]!.length);
  const tops = [...code, ...language].map((glyph) => glyph.top).sort((a, b) => a - b);
  const bottoms = [...code, ...language].map((glyph) => glyph.bottom).sort((a, b) => a - b);
  const top = tops[tops.length >> 1]!, bottom = bottoms[bottoms.length >> 1]!;
  const tall = bottom - top;
  const left = Math.ceil(code.at(-1)!.right) + 1, right = Math.floor(language[0]!.left) - 1;
  // too small to tell, or no mark between the two
  if (tall < 8 || right - left < tall * 0.35) return undefined;
  const at = (x: number, y: number) => picture.data[Math.max(0, Math.min(picture.height - 1, y)) * picture.width + Math.max(0, Math.min(picture.width - 1, x))]!;
  const y0 = Math.round(top - tall * 0.2), y1 = Math.round(bottom + tall * 0.2);
  const around: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = left; x < right; x++) around.push(at(x, y));
  const ground = [...around].sort((a, b) => a - b)[around.length >> 1]!;
  // how much the letters stand out, as the measure for what is ink
  let ink = 0;
  for (let y = Math.round(top); y <= bottom; y++) for (let x = Math.round(code[0]!.left); x <= code.at(-1)!.right; x++) ink = Math.max(ink, Math.abs(at(x, y) - ground));
  if (ink < 40) return undefined;
  let first = -1, last = -1, count = 0;
  for (let y = y0, index = 0; y <= y1; y++) {
    let row = 0;
    for (let x = left; x < right; x++, index++) if (Math.abs(around[index]! - ground) > ink * 0.45) row++;
    if (!row) continue;
    count += row;
    if (first < 0) first = y;
    last = y;
  }
  if (first < 0 || count < 4) return undefined;
  const height = (last - first + 1) / (tall + 1);
  return height >= STAR_HEIGHT && height <= 1.25 ? true : height <= DOT_HEIGHT ? false : undefined;
}
