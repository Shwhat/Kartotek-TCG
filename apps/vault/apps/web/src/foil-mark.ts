// ---------- the foil star: newer foils print a star between the set code and the language, other cards a dot ----------

/** One character read, with its place in the picture it was read from. */
export type Glyph = { text: string; left: number; top: number; right: number; bottom: number };
export type Gray = { data: ArrayLike<number>; width: number; height: number };

const LANGUAGES = "EN|DE|FR|IT|ES|SP|PT|JA|JP|KO|KR|RU|CS|CT|PH";
const MARK_LINE = new RegExp(`^(?:.*[^A-Z0-9])?([A-Z0-9]{3,5})([^A-Z0-9]{0,4})(${LANGUAGES})(?![A-Z0-9])`);

/** Whether a line has a set code and a language, so that the mark between them can be looked at. */
export const hasMarkPlace = (glyphs: Glyph[]) => MARK_LINE.test(textOf(inOrder(glyphs)));

const inOrder = (glyphs: Glyph[]) => glyphs.filter((glyph) => glyph.text.trim()).sort((a, b) => a.left - b.left);
// one character for each glyph, so that places in the text are places in the list
const textOf = (letters: Glyph[]) => letters.map((glyph) => [...glyph.text][0]!).join("");

/**
 * How far the ink of a mark lies from its middle on average (root mean square), as a part of the height of the letters.
 * A star reaches out nearly as far as the letters are tall; a dot is small and compact. Unlike a mark's height or shape,
 * this changes little in a blurred picture.
 */
const STAR_REACH = 0.228;
const DOT_REACH = 0.212;
/** The least ink of a star, as a part of a square as tall as the letters. */
const STAR_INK = 0.25;

/**
 * Whether one line of the info text carries the foil star: true for a star, false for a dot, undefined when the line has
 * no set code and language or the mark is unclear. The mark is always measured in the picture, because text recognition
 * reads stars and dots as many different characters, and its places for letters are not exact.
 */
export function foilMark(glyphs: Glyph[], picture: Gray): boolean | undefined {
  const letters = inOrder(glyphs);
  const match = MARK_LINE.exec(textOf(letters));
  if (!match) return undefined;
  const languageAt = match.index + match[0].length - match[3]!.length;
  const setEnd = languageAt - match[2]!.length;
  const code = letters.slice(setEnd - match[1]!.length, setEnd);
  const beside = letters.slice(languageAt, languageAt + match[3]!.length);
  const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!;
  const boxTop = middle([...code, ...beside].map((glyph) => glyph.top)), boxBottom = middle([...code, ...beside].map((glyph) => glyph.bottom));
  const high = boxBottom - boxTop;
  const left = Math.max(0, Math.floor(code[0]!.left)), right = Math.min(picture.width, Math.ceil(beside.at(-1)!.right));
  const top = Math.max(0, Math.floor(boxTop - high * 0.25)), bottom = Math.min(picture.height, Math.ceil(boxBottom + high * 0.25));
  const width = right - left, height = bottom - top;
  if (high < 8 || width < high || height < 8) return undefined;

  // how much each place stands out from the ground, from 0 to 1
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) values[y * width + x] = picture.data[(top + y) * picture.width + left + x]!;
  const sorted = Float32Array.from(values).sort();
  const ground = sorted[sorted.length >> 1]!;
  const low = sorted[Math.floor(sorted.length * 0.02)]!, light = sorted[Math.floor(sorted.length * 0.98)]!;
  const contrast = Math.abs(light - ground) > Math.abs(low - ground) ? light - ground : low - ground;
  if (Math.abs(contrast) < 40) return undefined;
  for (let index = 0; index < values.length; index++) values[index] = Math.max(0, Math.min(1, (values[index]! - ground) / contrast));

  // the letters' real height, from the rows with ink in the set code
  const codeEnd = Math.min(width, Math.round(code.at(-1)!.right) - left);
  const rows: number[] = [];
  for (let y = 0; y < height; y++) {
    let ink = 0;
    for (let x = 0; x < codeEnd; x++) ink += values[y * width + x]!;
    rows.push(ink);
  }
  const usual = Math.max(...rows) * 0.35;
  const inked = rows.map((ink) => ink >= usual);
  const tall = inked.lastIndexOf(true) - inked.indexOf(true) + 1;
  if (tall < 8) return undefined;

  // columns without ink part the mark from the letters beside it, wherever the letters were said to be
  const column = (x: number) => { let most = 0; for (let y = 0; y < height; y++) most = Math.max(most, values[y * width + x]!); return most; };
  const from = Math.max(0, codeEnd - Math.round(tall * 0.35)), to = Math.min(width, Math.round(beside[0]!.left) - left + Math.round(tall * 0.35));
  const runs: Array<{ start: number; end: number }> = [];
  let start = -1;
  for (let x = from; x <= to; x++) {
    const ink = x < to && column(x) > 0.38;
    if (ink && start < 0) start = x;
    if (!ink && start >= 0) {
      // ink that goes on past either end belongs to a letter
      if (start > from && x < to) runs.push({ start, end: x });
      start = -1;
    }
  }
  const marks = runs.filter((run) => run.end - run.start >= tall * 0.2);
  if (marks.length !== 1) return undefined;
  const [mark] = marks;
  const x0 = Math.max(from, mark!.start - 1), x1 = Math.min(to, mark!.end + 1);
  let ink = 0, sumX = 0, sumY = 0, squares = 0, first = height, last = -1;
  for (let y = 0; y < height; y++) for (let x = x0; x < x1; x++) {
    const value = values[y * width + x]!;
    if (value < 0.2) continue;
    if (value > 0.38) { first = Math.min(first, y); last = y; }
    ink += value; sumX += value * x; sumY += value * y; squares += value * (x * x + y * y);
  }
  // a star and a dot are as wide as they are tall; a letter or a piece of one is not
  const across = mark!.end - mark!.start, down = last - first + 1;
  if (!ink || across / down > 1.5 || down / across > 1.5 || down > tall * 1.3) return undefined;
  const reach = Math.sqrt(Math.max(0, squares / ink - (sumX / ink) ** 2 - (sumY / ink) ** 2)) / tall;
  return reach >= STAR_REACH && ink / tall ** 2 >= STAR_INK ? true : reach <= DOT_REACH ? false : undefined;
}
