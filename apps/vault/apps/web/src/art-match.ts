// ---------- picture comparison: ranks a card's printings by how much their pictures look like the card in view ----------
import { fetchFile } from "./api";
import type { Box } from "./recognize";
import { drawPart, findCard, needsStraightening, type Quad, SEARCH_HEIGHT, SEARCH_ROOM, SEARCH_WIDTH } from "./straighten";

/** A small color picture, one plane after another (red, green, blue). */
export type Thumb = { width: number; height: number; planes: [Float32Array, Float32Array, Float32Array] };

// the size at which a card is compared, and the room kept around it in the camera picture for a card held off center
const CARD_WIDTH = 32;
const CARD_HEIGHT = 45;
const ROOM = 0.2;
const SCALES = [0.8, 0.88, 0.96, 1.04];

export function thumbFrom(pixels: ArrayLike<number>, width: number, height: number): Thumb {
  const planes: Thumb["planes"] = [new Float32Array(width * height), new Float32Array(width * height), new Float32Array(width * height)];
  for (let index = 0; index < width * height; index++) for (let plane = 0; plane < 3; plane++) planes[plane]![index] = pixels[index * 4 + plane]!;
  return { width, height, planes };
}

/** A picture in another size, with neighboring pixels blended. */
export function resize(thumb: Thumb, width: number, height: number): Thumb {
  const planes = thumb.planes.map((plane) => {
    const out = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      const sy = Math.max(0, Math.min(thumb.height - 1, ((y + 0.5) * thumb.height) / height - 0.5));
      const y0 = Math.floor(sy), y1 = Math.min(thumb.height - 1, y0 + 1), fy = sy - y0;
      for (let x = 0; x < width; x++) {
        const sx = Math.max(0, Math.min(thumb.width - 1, ((x + 0.5) * thumb.width) / width - 0.5));
        const x0 = Math.floor(sx), x1 = Math.min(thumb.width - 1, x0 + 1), fx = sx - x0;
        const top = plane[y0 * thumb.width + x0]! * (1 - fx) + plane[y0 * thumb.width + x1]! * fx;
        const bottom = plane[y1 * thumb.width + x0]! * (1 - fx) + plane[y1 * thumb.width + x1]! * fx;
        out[y * width + x] = top * (1 - fy) + bottom * fy;
      }
    }
    return out;
  }) as Thumb["planes"];
  return { width, height, planes };
}

/** How alike the card and the part of the view at (left, top) are, from -1 to 1. Each color is compared by itself, so tinted light matters little. */
function alikeAt(view: Thumb, card: Thumb, left: number, top: number, part = { x0: 0, y0: 0, x1: card.width, y1: card.height }, colors = [0, 1, 2]): number {
  const count = (part.x1 - part.x0) * (part.y1 - part.y0);
  let total = 0;
  for (const plane of colors) {
    const a = view.planes[plane]!, b = card.planes[plane]!;
    let sumA = 0, sumB = 0, squareA = 0, squareB = 0, cross = 0;
    for (let y = part.y0; y < part.y1; y++) {
      for (let x = part.x0, at = y * card.width + x, from = (top + y) * view.width + left + x; x < part.x1; x++, at++, from++) {
        const p = a[from]!, q = b[at]!;
        sumA += p; sumB += q; squareA += p * p; squareB += q * q; cross += p * q;
      }
    }
    const spread = (squareA - (sumA * sumA) / count) * (squareB - (sumB * sumB) / count);
    if (spread > 1e-6) total += (cross - (sumA * sumB) / count) / Math.sqrt(spread);
  }
  return total / colors.length;
}

/** How alike two cards are, from -1 to 1: over the whole card, and over the place of the artwork alone. */
export type Likeness = { whole: number; art: number };
/** One number for ranking: the frame tells reprints with the same art apart, the art tells the rest apart. */
export const overall = (likeness: Likeness) => (likeness.whole + likeness.art) / 2;

// These limits are careful guesses until they are checked against scans of real cards.
/** Artwork less alike than this is another card's. Frames and text boxes look alike on every card, so only the art counts. */
const OTHER_ART = 0.12;
/** The least likeness, and the least lead over the next printing, at which a picture alone decides the printing. */
const CLEAR_LIKENESS = 0.65;
const CLEAR_LEAD = 0.15;

export const looksDifferent = (likeness: Likeness | null | undefined) => !!likeness && likeness.art < OTHER_ART;

/** The first of the ranked printings when its picture clearly wins and every other printing was compared too. */
export function clearWinner<C extends { id: string }>(ranked: C[], scores: Map<string, Likeness>): C | null {
  const [first, ...rest] = ranked;
  const best = first && scores.get(first.id);
  if (!first || !best || overall(best) < CLEAR_LIKENESS || best.art < CLEAR_LIKENESS) return null;
  return rest.every((card) => { const other = scores.get(card.id); return !!other && overall(best) - overall(other) >= CLEAR_LEAD; }) ? first : null;
}

/** The best likeness of a card picture anywhere in the view, over a few sizes. */
export function compareCard(view: Thumb, card: Thumb): Likeness {
  let best: Likeness = { whole: -1, art: -1 };
  for (const scale of SCALES) {
    const sized = resize(card, Math.round(CARD_WIDTH * scale), Math.round(CARD_HEIGHT * scale));
    const maxLeft = view.width - sized.width;
    const maxTop = view.height - sized.height;
    if (maxLeft < 0 || maxTop < 0) continue;
    let at = { left: 0, top: 0, score: -1 };
    // the place is found in green alone, the color nearest to brightness, which takes a third of the time
    const look = (left: number, top: number) => {
      const score = alikeAt(view, sized, left, top, undefined, [1]);
      if (score > at.score) at = { left, top, score };
    };
    // every second place first, then the places around the best one
    for (let top = 0; top <= maxTop; top += 2) for (let left = 0; left <= maxLeft; left += 2) look(left, top);
    const { left, top } = at;
    for (let y = Math.max(0, top - 1); y <= Math.min(maxTop, top + 1); y++) for (let x = Math.max(0, left - 1); x <= Math.min(maxLeft, left + 1); x++) look(x, y);
    const whole = alikeAt(view, sized, at.left, at.top);
    if (whole <= best.whole) continue;
    const art = { x0: Math.round(sized.width * 0.1), x1: Math.round(sized.width * 0.9), y0: Math.round(sized.height * 0.13), y1: Math.round(sized.height * 0.54) };
    best = { whole, art: alikeAt(view, sized, at.left, at.top, art) };
  }
  return best;
}

/** Draws a picture in steps of half its size, so that a small copy keeps an average of the whole picture. */
function shrink(source: CanvasImageSource, from: Box, width: number, height: number): ImageData | null {
  let canvas = document.createElement("canvas");
  let w = Math.max(width, Math.min(Math.round(from.width), width * 8));
  let h = Math.max(height, Math.round((w * height) / width));
  canvas.width = w;
  canvas.height = h;
  let context = canvas.getContext("2d", { willReadFrequently: true });
  context?.drawImage(source, from.x, from.y, from.width, from.height, 0, 0, w, h);
  while (context && w > width) {
    const nextWidth = Math.max(width, Math.round(w / 2));
    const nextHeight = nextWidth === width ? height : Math.round(h / 2);
    const next = document.createElement("canvas");
    next.width = nextWidth;
    next.height = nextHeight;
    context = next.getContext("2d", { willReadFrequently: true });
    context?.drawImage(canvas, 0, 0, w, h, 0, 0, nextWidth, nextHeight);
    canvas = next;
    w = nextWidth;
    h = nextHeight;
  }
  return context?.getImageData(0, 0, width, height) ?? null;
}

/**
 * The corners of the card in view when it is tilted or away from the outline, or null when it fits the outline or no
 * clear card is found (the outline is used then).
 */
export function tiltedCard(source: CanvasImageSource, card: Box): Quad | null {
  const room = { x: card.x - card.width * SEARCH_ROOM, y: card.y - card.height * SEARCH_ROOM, width: card.width * (1 + 2 * SEARCH_ROOM), height: card.height * (1 + 2 * SEARCH_ROOM) };
  const image = shrink(source, room, SEARCH_WIDTH, SEARCH_HEIGHT);
  if (!image) return null;
  const scale = SEARCH_WIDTH / room.width;
  const expected = { x: (card.x - room.x) * scale, y: (card.y - room.y) * scale, width: card.width * scale, height: card.height * scale };
  const quad = findCard(grayOf(image), SEARCH_WIDTH, SEARCH_HEIGHT, expected);
  if (!quad || !needsStraightening(quad, expected)) return null;
  return quad.map((point) => ({ x: room.x + point.x / scale, y: room.y + point.y / scale })) as Quad;
}

function grayOf({ data, width, height }: ImageData): Float32Array {
  const gray = new Float32Array(width * height);
  for (let index = 0, from = 0; index < gray.length; index++, from += 4) gray[index] = 0.299 * data[from]! + 0.587 * data[from + 1]! + 0.114 * data[from + 2]!;
  return gray;
}

/** The card in the outline, or at the corners found, with some room around it, for comparing with printings. */
export function viewThumb(source: CanvasImageSource, card: Box, quad: Quad | null = null): Thumb | null {
  const width = Math.round(CARD_WIDTH * (1 + 2 * ROOM));
  const height = Math.round(CARD_HEIGHT * (1 + 2 * ROOM));
  if (quad) {
    const upright = drawPart(source, quad, { x: -ROOM, y: -ROOM, width: 1 + 2 * ROOM, height: 1 + 2 * ROOM }, width * 8);
    const small = shrink(upright, { x: 0, y: 0, width: upright.width, height: upright.height }, width, height);
    return small && thumbFrom(small.data, width, height);
  }
  const image = shrink(source, { x: card.x - card.width * ROOM, y: card.y - card.height * ROOM, width: card.width * (1 + 2 * ROOM), height: card.height * (1 + 2 * ROOM) }, width, height);
  return image && thumbFrom(image.data, width, height);
}

/** A small gray picture of the outline, for noticing that the card was swapped. */
export function grayView(source: CanvasImageSource, card: Box): Float32Array | null {
  const image = shrink(source, card, 16, 22);
  return image && grayOf(image);
}

// ---------- the printings' pictures ----------
const COMPARE_LIMIT = 60;
const COMPARE_MS = 2000;
const KEEP = 600;
const pictures = new Map<string, Thumb>();
// pictures on their way, so that one fetched ahead is not asked for twice
const coming = new Map<string, Promise<Thumb | null>>();
// a server from before small pictures were offered sends full-size ones, which are too slow to compare
let offersSmall = true;

async function pictureOf(card: { id: string; custom?: number | boolean }, back = false): Promise<Thumb | null> {
  const key = back ? `${card.id}:back` : card.id;
  const kept = pictures.get(key);
  if (kept) return kept;
  let fetched = coming.get(key);
  if (!fetched) {
    fetched = fetchPicture(card, key, back).finally(() => coming.delete(key));
    coming.set(key, fetched);
  }
  return fetched;
}

/** Fetches printings' pictures before they are needed, a few at a time so that other requests get through. ready: whether every picture came. */
export function fetchAhead(cards: Array<{ id: string; custom?: number | boolean }>): { stop: () => void; ready: Promise<boolean> } {
  const waiting = cards.slice(0, COMPARE_LIMIT);
  let complete = cards.length <= COMPARE_LIMIT;
  const worker = async () => {
    for (let card = waiting.shift(); card && offersSmall; card = waiting.shift()) if (!(await pictureOf(card))) complete = false;
  };
  const stop = () => {
    waiting.length = 0;
    complete = false;
  };
  const ready = Promise.all(Array.from({ length: 4 }, () => worker().catch(stop))).then(() => complete && offersSmall);
  return { stop, ready };
}

async function fetchPicture(card: { id: string; custom?: number | boolean }, key: string, back: boolean): Promise<Thumb | null> {
  const response = await fetchFile(`/api/card-images/${encodeURIComponent(card.id)}?size=small${back ? "&face=back" : ""}`);
  if (!response.ok) return null;
  if (!card.custom && response.headers.get("content-type")?.includes("png")) {
    offersSmall = false;
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  const bitmap = await createImageBitmap(await response.blob());
  const image = shrink(bitmap, { x: 0, y: 0, width: bitmap.width, height: bitmap.height }, CARD_WIDTH, CARD_HEIGHT);
  bitmap.close();
  if (!image) return null;
  const thumb = thumbFrom(image.data, CARD_WIDTH, CARD_HEIGHT);
  if (pictures.size >= KEEP) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, thumb);
  return thumb;
}

/**
 * How much each printing's picture looks like the card in view, by printing id. Printings whose picture did not arrive
 * in time, or at all (no connection), are left out.
 */
export async function compareArt(view: Thumb | null, cards: Array<{ id: string; custom?: number | boolean }>): Promise<Map<string, Likeness>> {
  const scores = new Map<string, Likeness>();
  if (!view || cards.length < 2 || !offersSmall) return scores;
  const waiting = cards.slice(0, COMPARE_LIMIT);
  let stopped = false;
  const worker = async () => {
    for (let card = waiting.shift(); card && !stopped && offersSmall; card = waiting.shift()) {
      try {
        const picture = await pictureOf(card);
        if (picture && !stopped) scores.set(card.id, compareCard(view, picture));
      } catch {
        // no connection, or a picture that cannot be read: the rest is not worth waiting for
        stopped = true;
      }
    }
  };
  let timer = 0;
  await Promise.race([
    Promise.all(Array.from({ length: 8 }, worker)),
    new Promise((done) => { timer = window.setTimeout(done, COMPARE_MS); }),
  ]);
  window.clearTimeout(timer);
  stopped = true;
  return new Map(scores);
}

/**
 * How much one card's picture looks like the card in view, or null when that cannot be told in time. A card with two
 * faces may show either one.
 */
export async function likenessOf(view: Thumb | null, card: { id: string; name: string; custom?: number | boolean }, wait = 1200): Promise<Likeness | null> {
  if (!view || !offersSmall) return null;
  const look = async () => {
    const front = await pictureOf(card);
    if (!front) return null;
    const likeness = compareCard(view, front);
    if (!looksDifferent(likeness) || !card.name.includes(" // ")) return likeness;
    const back = await pictureOf(card, true);
    const other = back && compareCard(view, back);
    return other && other.art > likeness.art ? other : likeness;
  };
  let timer = 0;
  try {
    return await Promise.race([look(), new Promise<null>((done) => { timer = window.setTimeout(() => done(null), wait); })]);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Printings with those that fit the text read first, and within both groups those that look most like the card first. */
export function rankPrintings<C extends { id: string }>(cards: C[], likely: string[] = [], scores: Map<string, Likeness> = new Map()): C[] {
  const fits = (card: C) => (likely.includes(card.id) ? 1 : 0);
  // printings without a score keep their order after those with one
  const score = (card: C) => { const found = scores.get(card.id); return found ? overall(found) : -2; };
  const place = (card: C) => { const at = likely.indexOf(card.id); return at < 0 ? likely.length : at; };
  return cards.map((card, index) => ({ card, index }))
    .sort((a, b) => fits(b.card) - fits(a.card) || score(b.card) - score(a.card) || place(a.card) - place(b.card) || a.index - b.index)
    .map((item) => item.card);
}
