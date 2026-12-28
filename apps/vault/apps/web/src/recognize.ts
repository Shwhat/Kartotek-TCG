// ---------- text recognition: reads the name line and the info line from the card in the camera guide ----------
import { isApp, native, type TextLine } from "./android/platform";
import { foilMark, type Glyph } from "./foil-mark";
import { drawPart, partWidth, type Quad, quadOf } from "./straighten";
type OcrWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;

/** foil: whether the info line carries the foil star, when that could be told. */
export type ReadText = { lines: string[]; info: string; foil?: boolean };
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

/** The gray levels of a canvas, for measuring the foil star. */
function grayCanvas(canvas: HTMLCanvasElement) {
  const data = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data;
  return { width: canvas.width, height: canvas.height, data: Uint8Array.from({ length: canvas.width * canvas.height }, (_, index) => Math.round(0.299 * data[index * 4]! + 0.587 * data[index * 4 + 1]! + 0.114 * data[index * 4 + 2]!)) };
}

/** The foil mark in any of the lines read from a canvas. */
function foilIn(lines: Glyph[][], canvas: HTMLCanvasElement): boolean | undefined {
  if (!lines.some((line) => line.length > 4)) return undefined;
  const gray = grayCanvas(canvas);
  return lines.map((line) => foilMark(line, gray)).find((found) => found !== undefined);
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

/** Part of the card as a JPEG for the phone's text recognition, no wider than a limit; small parts can be enlarged. */
function picture(source: HTMLVideoElement, quad: Quad, part: Box, limit: number, enlarge = 1) {
  const canvas = drawPart(source, quad, part, Math.min(limit, partWidth(quad, part) * enlarge));
  return { part, canvas, image: canvas.toDataURL("image/jpeg", 0.9).replace(/^data:[^,]*,/, "") };
}

/**
 * The Android app: a picture of the card and a margin around it goes to the phone's text recognition for the name, and a
 * close-up of the bottom edge, as sharp as the camera gives it, for the small info line. Each line read is sorted into
 * the name line or the info line by where it sits on the card.
 */
export async function readOnPhone(source: HTMLVideoElement, card: Box, mode: ReadMode = "card", tilted: Quad | null = null): Promise<ReadText | null> {
  const target = mode === "card" && tilted ? tilted : quadOf(mode === "small"
    ? { x: card.x + (card.width * (1 - SMALL_CARD)) / 2, y: card.y + (card.height * (1 - SMALL_CARD)) / 2, width: card.width * SMALL_CARD, height: card.height * SMALL_CARD }
    : card);
  // a smaller card is looked for in the whole outline and the margin around it
  const margin = mode === "card" ? 0.08 : mode === "wide" ? 0.2 : (1.4 / SMALL_CARD - 1) / 2;
  const slack = mode === "card" ? 0.03 : 0.12;
  const whole = picture(source, target, { x: -margin, y: -margin, width: 1 + 2 * margin, height: 1 + 2 * margin }, 1280);
  const close = picture(source, target, { x: -0.06, y: 0.84 - slack, width: 0.82, height: 0.2 + 2 * slack }, 1400, 2);
  const read = async ({ part, canvas, image }: typeof whole, symbols = false) => {
    const { lines } = await native().recognize({ image, ...(symbols ? { symbols } : {}) });
    return lines.map((line: TextLine) => ({
      text: line.text, symbols: line.symbols ?? [],
      x: part.x + (line.left / canvas.width) * part.width,
      y: part.y + ((line.top + line.bottom) / 2 / canvas.height) * part.height,
    }));
  };
  const [all, bottom] = await Promise.all([read(whole), read(close, true)]);
  const text = sortLines(all, mode);
  const foil = foilIn(bottom.map((line) => line.symbols), close.canvas);
  // the close-up is the better read; the whole picture stands in when nothing was found in it
  const info = sortLines(bottom, mode).info;
  return { ...text, ...(/\d/.test(info) ? { info } : {}), ...(foil === undefined ? {} : { foil }) };
}

/** Sorts lines (positions as fractions of the card) into the name line near the top and the info line at the bottom left. */
export function sortLines(lines: Array<{ text: string; x: number; y: number }>, mode: ReadMode = "card"): ReadText {
  const slack = mode === "card" ? 0 : 0.12;
  const ordered = [...lines].sort((a, b) => a.y - b.y);
  const name = ordered.filter((line) => line.y > -0.06 - slack && line.y < 0.16 + slack && line.x < 0.8).map((line) => line.text.trim().replace(/\s+/g, " "));
  const info = ordered.filter((line) => line.y > 0.84 - Math.max(0.03, slack) && line.y < 1.04 + Math.max(0.03, slack) && line.x < 0.65).map((line) => line.text).join("\n");
  return { lines: name.filter((line) => line.length >= 3).slice(0, 8), info: info.slice(0, 300) };
}
