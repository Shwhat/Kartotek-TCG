// ---------- picture comparison: ranks a card's printings by how much their pictures look like the card in view ----------
import { fetchFile } from "./api";
import type { Box } from "./recognize";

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
function alikeAt(view: Thumb, card: Thumb, left: number, top: number): number {
  const count = card.width * card.height;
  let total = 0;
  for (let plane = 0; plane < 3; plane++) {
    const a = view.planes[plane]!, b = card.planes[plane]!;
    let sumA = 0, sumB = 0, squareA = 0, squareB = 0, cross = 0;
    for (let y = 0, at = 0; y < card.height; y++) {
      for (let x = 0, from = (top + y) * view.width + left; x < card.width; x++, at++, from++) {
        const p = a[from]!, q = b[at]!;
        sumA += p; sumB += q; squareA += p * p; squareB += q * q; cross += p * q;
      }
    }
    const spread = (squareA - (sumA * sumA) / count) * (squareB - (sumB * sumB) / count);
    if (spread > 1e-6) total += (cross - (sumA * sumB) / count) / Math.sqrt(spread);
  }
  return total / 3;
}

/** The best likeness of a card picture anywhere in the view, over a few sizes. */
export function artScore(view: Thumb, card: Thumb): number {
  let best = -1;
  for (const scale of SCALES) {
    const sized = resize(card, Math.round(CARD_WIDTH * scale), Math.round(CARD_HEIGHT * scale));
    const maxLeft = view.width - sized.width;
    const maxTop = view.height - sized.height;
    if (maxLeft < 0 || maxTop < 0) continue;
    let at = { left: 0, top: 0, score: -1 };
    const look = (left: number, top: number) => {
      const score = alikeAt(view, sized, left, top);
      if (score > at.score) at = { left, top, score };
    };
    // every second place first, then the places around the best one
    for (let top = 0; top <= maxTop; top += 2) for (let left = 0; left <= maxLeft; left += 2) look(left, top);
    const { left, top } = at;
    for (let y = Math.max(0, top - 1); y <= Math.min(maxTop, top + 1); y++) for (let x = Math.max(0, left - 1); x <= Math.min(maxLeft, left + 1); x++) look(x, y);
    best = Math.max(best, at.score);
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

/** The card in the outline with some room around it, for comparing with printings. */
export function viewThumb(source: CanvasImageSource, card: Box): Thumb | null {
  const width = Math.round(CARD_WIDTH * (1 + 2 * ROOM));
  const height = Math.round(CARD_HEIGHT * (1 + 2 * ROOM));
  const image = shrink(source, { x: card.x - card.width * ROOM, y: card.y - card.height * ROOM, width: card.width * (1 + 2 * ROOM), height: card.height * (1 + 2 * ROOM) }, width, height);
  return image && thumbFrom(image.data, width, height);
}

/** A small gray picture of the outline, for noticing that the card was swapped. */
export function grayView(source: CanvasImageSource, card: Box): Float32Array | null {
  const image = shrink(source, card, 16, 22);
  if (!image) return null;
  return Float32Array.from({ length: 16 * 22 }, (_, index) => 0.299 * image.data[index * 4]! + 0.587 * image.data[index * 4 + 1]! + 0.114 * image.data[index * 4 + 2]!);
}

// ---------- the printings' pictures ----------
const COMPARE_LIMIT = 60;
const COMPARE_MS = 3000;
const KEEP = 600;
const pictures = new Map<string, Thumb>();
// a server from before small pictures were offered sends full-size ones, which are too slow to compare
let offersSmall = true;

async function pictureOf(card: { id: string; custom?: number | boolean }): Promise<Thumb | null> {
  const kept = pictures.get(card.id);
  if (kept) return kept;
  const response = await fetchFile(`/api/card-images/${encodeURIComponent(card.id)}?size=small`);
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
  pictures.set(card.id, thumb);
  return thumb;
}

/**
 * How much each printing's picture looks like the card in view, by printing id. Printings whose picture did not arrive
 * in time, or at all (no connection), are left out.
 */
export async function compareArt(view: Thumb | null, cards: Array<{ id: string; custom?: number | boolean }>): Promise<Map<string, number>> {
  const scores = new Map<string, number>();
  if (!view || cards.length < 2 || !offersSmall) return scores;
  const waiting = cards.slice(0, COMPARE_LIMIT);
  let stopped = false;
  const worker = async () => {
    for (let card = waiting.shift(); card && !stopped && offersSmall; card = waiting.shift()) {
      try {
        const picture = await pictureOf(card);
        if (picture && !stopped) scores.set(card.id, artScore(view, picture));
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

/** Printings with those that fit the text read first, and within both groups those that look most like the card first. */
export function rankPrintings<C extends { id: string }>(cards: C[], likely: string[] = [], scores: Map<string, number> = new Map()): C[] {
  const fits = (card: C) => (likely.includes(card.id) ? 1 : 0);
  // printings without a score keep their order after those with one
  const score = (card: C) => scores.get(card.id) ?? -2;
  const place = (card: C) => { const at = likely.indexOf(card.id); return at < 0 ? likely.length : at; };
  return cards.map((card, index) => ({ card, index }))
    .sort((a, b) => fits(b.card) - fits(a.card) || score(b.card) - score(a.card) || place(a.card) - place(b.card) || a.index - b.index)
    .map((item) => item.card);
}
