// ---------- text recognition: reads the name line and the info line from the card in the camera guide ----------
import { isApp, native, type TextLine } from "./android/platform";
import { foilMark, type Glyph, hasMarkPlace } from "./foil-mark";
import { drawPart, partWidth, type Quad, quadOf } from "./straighten";
type OcrWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;

/** foil: whether the info line carries the foil star, when that could be told. pictureTime: how long drawing the picture took. */
export type ReadText = { lines: string[]; info: string; foil?: boolean; pictureTime?: number };
export type Box = { x: number; y: number; width: number; height: number };

/** Card proportions (63 x 88 mm). */
export const CARD_RATIO = 63 / 88;

/** Space kept clear at each side of the view for the button column on the right (scanned list, light, settings). */
export const GUIDE_SIDE = 64;

/** Where the card guide sits in a view of the given size: centered, filling most of the height, clear of the button column. */
export function guideBox(viewWidth: number, viewHeight: number, side = GUIDE_SIDE): Box {
  const height = Math.min(viewHeight * 0.84, Math.min(viewWidth * 0.86, viewWidth - 2 * side) / CARD_RATIO);
  const width = height * CARD_RATIO;
  return { x: (viewWidth - width) / 2, y: (viewHeight - height) / 2, width, height };
}

/** The guide in video pixels, for a video drawn with object-fit: cover into a view of the given size. */
export function guideInVideo(videoWidth: number, videoHeight: number, viewWidth: number, viewHeight: number): Box {
  const scale = Math.max(viewWidth / videoWidth, viewHeight / videoHeight);
  const offsetX = (viewWidth - videoWidth * scale) / 2;
  const offsetY = (viewHeight - videoHeight * scale) / 2;
  const guide = guideBox(viewWidth, viewHeight);
  return { x: (guide.x - offsetX) / scale, y: (guide.y - offsetY) / scale, width: guide.width / scale, height: guide.height / scale };
}

// parts of the card, as fractions of the card: the title bar (with room for a card held a little high or low)
// and the info line at the bottom left with the collector number and set code (after the copyright line on older cards)
const NAME_PART = { x: 0.04, y: 0.015, width: 0.76, height: 0.125 };
const INFO_PART = { x: 0.02, y: 0.87, width: 0.7, height: 0.115 };
// overlapping narrow strips around the top and bottom, for a card held larger, smaller or off center
// (one large area with a lot of empty table in it hides the text from the reader)
const NAME_STRIPS = [-0.14, -0.06, 0.02, 0.1].map((y) => ({ x: -0.06, y, width: 1, height: 0.13 }));
const INFO_STRIPS = [0.8, 0.88, 0.96].map((y) => ({ x: -0.06, y, width: 0.75, height: 0.11 }));
// a card held well inside the outline: about this size, centered
const SMALL_CARD = 0.62;

/** Which areas a read uses: the card's own lines, wider areas around them, or those of a smaller card in the middle. */
export type ReadMode = "card" | "wide" | "small";

/** Copies part of the image into a canvas, enlarged, in gray with the contrast stretched. */
export function prepare(source: CanvasImageSource, card: Box, part: Box, outWidth: number, limit?: { width: number; height: number }): HTMLCanvasElement {
  let sx = card.x + part.x * card.width;
  let sy = card.y + part.y * card.height;
  let sw = part.width * card.width;
  let sh = part.height * card.height;
  if (limit) {
    // keep the area inside the picture
    const right = Math.min(limit.width, sx + sw);
    const bottom = Math.min(limit.height, sy + sh);
    sx = Math.max(0, sx);
    sy = Math.max(0, sy);
    sw = Math.max(1, right - sx);
    sh = Math.max(1, bottom - sy);
  }
  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = Math.max(1, Math.round((outWidth * sh) / sw));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return canvas;
  context.drawImage(source, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return clarify(canvas);
}

/** Turns a picture of text into dark text on light, in gray with the contrast stretched. */
function clarify(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return canvas;
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const histogram = new Uint32Array(256);
  for (let index = 0; index < data.length; index += 4) {
    const gray = Math.round(0.299 * data[index]! + 0.587 * data[index + 1]! + 0.114 * data[index + 2]!);
    data[index] = gray;
    histogram[gray]!++;
  }
  // stretch between the 2nd and 98th percentile so faint text on dark or light frames gets full contrast
  const pixels = data.length / 4;
  let low = 0;
  let high = 255;
  for (let total = 0; low < 255 && (total += histogram[low]!) < pixels * 0.02;) low++;
  for (let total = 0; high > 0 && (total += histogram[high]!) < pixels * 0.02;) high--;
  const span = Math.max(1, high - low);
  let sum = 0;
  for (let index = 0; index < data.length; index += 4) {
    const value = Math.max(0, Math.min(255, ((data[index]! - low) * 255) / span));
    data[index] = value;
    sum += value;
  }
  // light text on a dark title bar (borderless and showcase frames) is turned into dark text on light
  const invert = sum / pixels < 110;
  for (let index = 0; index < data.length; index += 4) {
    const value = invert ? 255 - data[index]! : data[index]!;
    data[index] = data[index + 1] = data[index + 2] = value;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

declare global {
  interface Window {
    /** Browser tests replace text recognition with this function. */
    __manaVaultScanText?: () => ReadText | null | Promise<ReadText | null>;
  }
}

let worker: OcrWorker | null = null;
let loading: Promise<OcrWorker> | null = null;

/** Starts the text recognition engine once. Its files are served by ManaWorks Vault itself (folder /ocr). */
export function loadRecognizer(): Promise<unknown> {
  // the Android app reads text with the phone's own text recognition, which needs no files
  if (window.__manaVaultScanText || isApp()) return Promise.resolve();
  if (worker) return Promise.resolve(worker);
  loading ??= (async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const base = `${window.location.origin}/ocr`;
    const created = await createWorker("eng", OEM.LSTM_ONLY, { workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, gzip: true });
    await created.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
    worker = created;
    return created;
  })().catch((reason: unknown) => {
    loading = null;
    throw reason;
  });
  return loading;
}

export async function stopRecognizer() {
  const current = worker;
  worker = null;
  loading = null;
  await current?.terminate();
}

const linesOf = (text: string) => text.split(/\r?\n/).map((line) => line.trim().replace(/\s+/g, " ")).filter((line) => line.length >= 3);

/** The gray levels of one strip of a canvas, from top to bottom. */
function grayStrip(canvas: HTMLCanvasElement, top: number, height: number) {
  const data = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, top, canvas.width, height).data;
  const gray = new Uint8Array(canvas.width * height);
  for (let index = 0, from = 0; index < gray.length; index++, from += 4) gray[index] = Math.round(0.299 * data[from]! + 0.587 * data[from + 1]! + 0.114 * data[from + 2]!);
  return { width: canvas.width, height, data: gray };
}

/** The foil mark in any of the lines read from a canvas. Only lines with a set code and a language are looked at. */
function foilIn(lines: Glyph[][], canvas: HTMLCanvasElement): boolean | undefined {
  for (const line of lines) {
    if (line.length <= 4 || !hasMarkPlace(line)) continue;
    const high = Math.min(...line.map((glyph) => glyph.top)), low = Math.max(...line.map((glyph) => glyph.bottom));
    const top = Math.max(0, Math.floor(high - (low - high) / 2)), bottom = Math.min(canvas.height, Math.ceil(low + (low - high) / 2));
    if (bottom <= top) continue;
    const found = foilMark(line.map((glyph) => ({ ...glyph, top: glyph.top - top, bottom: glyph.bottom - top })), grayStrip(canvas, top, bottom - top));
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * Reads the name and info lines from the card in the guide. tilted: the card's corners when it was found away from the
 * outline; the first areas are then read from the card drawn upright, the wider ones still from the outline.
 */
export async function readCard(source: HTMLVideoElement, card: Box, mode: ReadMode = "card", tilted: Quad | null = null): Promise<ReadText | null> {
  if (window.__manaVaultScanText) return window.__manaVaultScanText();
  if (isApp()) return readOnPhone(source, card, mode, tilted);
  if (!worker) await loadRecognizer();
  if (!worker) return null;
  const limit = { width: source.videoWidth, height: source.videoHeight };
  if (mode === "small") {
    card = {
      x: card.x + (card.width * (1 - SMALL_CARD)) / 2, y: card.y + (card.height * (1 - SMALL_CARD)) / 2,
      width: card.width * SMALL_CARD, height: card.height * SMALL_CARD,
    };
  }
  let foil: boolean | undefined;
  const read = async (parts: Box[], marks = false) => {
    let text = "";
    for (const part of parts) {
      const canvas = tilted && mode === "card" ? clarify(drawPart(source, tilted, part, 1000)) : prepare(source, card, part, 1000, limit);
      const { data } = await worker!.recognize(canvas, {}, { text: true, blocks: marks });
      text += `${data.text}\n`;
      if (marks) foil ??= foilIn((data.blocks ?? []).flatMap((block) => block.paragraphs).flatMap((item) => item.lines)
        .map((line) => line.words.flatMap((word) => word.symbols).map((symbol) => ({ text: symbol.text, left: symbol.bbox.x0, top: symbol.bbox.y0, right: symbol.bbox.x1, bottom: symbol.bbox.y1 }))), canvas);
    }
    return text;
  };
  const name = await read(mode === "card" ? [NAME_PART] : NAME_STRIPS);
  const info = await read(mode === "card" ? [tilted ? { ...INFO_PART, height: 0.15 } : INFO_PART] : INFO_STRIPS, true);
  return { lines: linesOf(name).slice(0, 8), info: info.slice(0, 300), ...(foil === undefined ? {} : { foil }) };
}

// the space between the two parts of the picture, so that their lines are not read as one
const GAP = 32;

/**
 * The Android app: the top of the card, for the name, and a close-up of its bottom edge, as sharp as the camera gives it,
 * for the small info line, go to the phone's text recognition as one picture. The rules text and the artwork between them
 * are left out, because every line and every pixel takes the phone time. Each line read is sorted into the name line or
 * the info line by where it sits on the card.
 */
export async function readOnPhone(source: HTMLVideoElement, card: Box, mode: ReadMode = "card", tilted: Quad | null = null): Promise<ReadText | null> {
  const started = performance.now();
  const target = mode === "card" && tilted ? tilted : quadOf(mode === "small"
    ? { x: card.x + (card.width * (1 - SMALL_CARD)) / 2, y: card.y + (card.height * (1 - SMALL_CARD)) / 2, width: card.width * SMALL_CARD, height: card.height * SMALL_CARD }
    : card);
  // these reach a little past the places where sortLines looks for lines
  const near = mode === "card";
  const namePart = near ? { x: -0.08, y: -0.08, width: 1.16, height: 0.35 } : { x: -0.2, y: -0.22, width: 1.4, height: 0.54 };
  const infoPart = near ? { x: -0.06, y: 0.81, width: 0.82, height: 0.26 } : { x: -0.06, y: 0.72, width: 0.82, height: 0.44 };
  const name = drawPart(source, target, namePart, Math.min(near ? 900 : 1100, partWidth(target, namePart)));
  // enlarged when the camera gives less than this, which is about what its sharpest video shows of a card
  const info = drawPart(source, target, infoPart, Math.min(1100, partWidth(target, infoPart) * 2));
  const both = document.createElement("canvas");
  both.width = Math.max(name.width, info.width);
  both.height = name.height + GAP + info.height;
  const context = both.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.fillStyle = "#808080";
  context.fillRect(0, 0, both.width, both.height);
  context.drawImage(name, 0, 0);
  const infoTop = name.height + GAP;
  context.drawImage(info, 0, infoTop);
  const image = both.toDataURL("image/jpeg", 0.9).replace(/^data:[^,]*,/, "");
  const pictureTime = Math.round(performance.now() - started);
  const { lines } = await native().recognize({ image, symbols: true });
  const placed = lines.map((line: TextLine) => {
    const middle = (line.top + line.bottom) / 2;
    const low = middle > name.height + GAP / 2;
    const [part, canvas, top] = low ? [infoPart, info, infoTop] : [namePart, name, 0];
    return { text: line.text, low, symbols: line.symbols ?? [], x: part.x + (line.left / canvas.width) * part.width, y: part.y + ((middle - top) / canvas.height) * part.height };
  });
  const foil = foilIn(placed.filter((line) => line.low).map((line) => line.symbols), both);
  return { ...sortLines(placed, mode), pictureTime, ...(foil === undefined ? {} : { foil }) };
}

/** Sorts lines (positions as fractions of the card) into the name line near the top and the info line at the bottom left. */
export function sortLines(lines: Array<{ text: string; x: number; y: number }>, mode: ReadMode = "card"): ReadText {
  const slack = mode === "card" ? 0 : 0.12;
  const ordered = [...lines].sort((a, b) => a.y - b.y);
  // the name of a card held a little low is still above the artwork's middle, where there is no other text
  const name = ordered.filter((line) => line.y > -0.06 - slack && line.y < (mode === "card" ? 0.22 : 0.28) && line.x < 0.8).map((line) => line.text.trim().replace(/\s+/g, " "));
  const info = ordered.filter((line) => line.y > 0.84 - Math.max(0.03, slack) && line.y < 1.04 + Math.max(0.03, slack) && line.x < 0.65).map((line) => line.text).join("\n");
  return { lines: name.filter((line) => line.length >= 3).slice(0, 8), info: info.slice(0, 300) };
}
