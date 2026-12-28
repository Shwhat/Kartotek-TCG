// ---------- finding a tilted or shifted card in the camera picture, and drawing parts of it upright ----------
import type { Box } from "./recognize";

export type Point = { x: number; y: number };
/** The corners of a card: top left, top right, bottom right, bottom left. */
export type Quad = [Point, Point, Point, Point];

const RATIO = 63 / 88;
/** How far from the outline an edge is looked for, as a fraction of the card's width. */
const REACH = 0.19;
/** Room around the outline in the picture that is searched, on every side, as a fraction of the card. */
export const SEARCH_ROOM = 0.2;
/** The size of the picture that is searched. */
export const SEARCH_WIDTH = 160;
export const SEARCH_HEIGHT = Math.round((SEARCH_WIDTH * 88) / 63);
/** An edge must stand out by this many gray levels on average. */
const FAINTEST = 4;

export const quadOf = (box: Box): Quad => [
  { x: box.x, y: box.y }, { x: box.x + box.width, y: box.y },
  { x: box.x + box.width, y: box.y + box.height }, { x: box.x, y: box.y + box.height },
];

type Line = { a: number; b: number; score: number };

/**
 * The strongest lines near one side of the outline. A line is given by where it crosses the start (a) and the end (b)
 * of that side. change: how fast the picture changes across the side, at along * alongStep + across * acrossStep.
 */
function linesNear(change: Float32Array, alongStep: number, acrossStep: number, from: number, to: number, expected: number, reach: number, limit: number): Line[] {
  const found: Line[] = [];
  const low = Math.max(1, Math.round(expected - reach)), high = Math.min(limit - 2, Math.round(expected + reach));
  const steps = 48;
  const rows = Int32Array.from({ length: steps + 1 }, (_, step) => Math.round(from + ((to - from) * step) / steps) * alongStep);
  const strength = (a: number, b: number) => {
    let total = 0;
    for (let step = 0; step <= steps; step++) {
      total += change[rows[step]! + Math.round(a + ((b - a) * step) / steps) * acrossStep]!;
    }
    return Math.abs(total) / (steps + 1);
  };
  // every second place first, which an edge cannot slip through, then the places around the strongest ones
  for (let a = low; a <= high; a += 2) for (let b = low; b <= high; b += 2) {
    const score = strength(a, b);
    if (score >= FAINTEST) found.push({ a, b, score });
  }
  found.sort((x, y) => y.score - x.score);
  const kept: Line[] = [];
  for (const line of found) {
    if (line.score < found[0]!.score * 0.3 || kept.length >= 6) break;
    if (kept.every((other) => Math.abs(other.a - line.a) + Math.abs(other.b - line.b) >= 5)) kept.push(line);
  }
  return kept.map((line) => {
    let best = line;
    for (let a = Math.max(low, line.a - 1); a <= Math.min(high, line.a + 1); a++) for (let b = Math.max(low, line.b - 1); b <= Math.min(high, line.b + 1); b++) {
      const score = strength(a, b);
      if (score > best.score) best = { a, b, score };
    }
    return best;
  }).sort((x, y) => y.score - x.score);
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether four corners can be a card held roughly facing the camera. */
export function looksLikeCard(quad: Quad): boolean {
  const [tl, tr, br, bl] = quad;
  const top = distance(tl, tr), right = distance(tr, br), bottom = distance(br, bl), left = distance(bl, tl);
  const near = (a: number, b: number, slack: number) => Math.abs(a - b) <= Math.max(a, b) * slack;
  if (!near(top, bottom, 0.14) || !near(left, right, 0.14)) return false;
  if (!near((top + bottom) / (left + right), RATIO, 0.08)) return false;
  return quad.every((corner, index) => {
    const before = quad[(index + 3) % 4]!, after = quad[(index + 1) % 4]!;
    const cos = ((before.x - corner.x) * (after.x - corner.x) + (before.y - corner.y) * (after.y - corner.y)) / (distance(before, corner) * distance(after, corner));
    return Math.abs(cos) < 0.14;
  });
}

/** The card's corners in a gray picture where it is expected at a box, or null when no clear card is found. */
export function findCard(gray: ArrayLike<number>, width: number, height: number, expected: Box): Quad | null {
  // how fast the picture changes from left to right and from top to bottom; a few very strong places do not make a line
  const acrossX = new Float32Array(width * height), acrossY = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) for (let x = 1, at = y * width + 1; x < width - 1; x++, at++) {
    acrossX[at] = Math.max(-24, Math.min(24, gray[at + 1]! - gray[at - 1]!));
    acrossY[at] = Math.max(-24, Math.min(24, gray[at + width]! - gray[at - width]!));
  }
  // the corners are rounded, so a line is followed between them
  const inset = expected.width * 0.12;
  const x0 = expected.x + inset, x1 = expected.x + expected.width - inset;
  const y0 = expected.y + inset, y1 = expected.y + expected.height - inset;
  const reach = expected.width * REACH;
  const left = linesNear(acrossX, width, 1, y0, y1, expected.x, reach, width);
  const right = linesNear(acrossX, width, 1, y0, y1, expected.x + expected.width, reach, width);
  const top = linesNear(acrossY, 1, width, x0, x1, expected.y, reach, height);
  const bottom = linesNear(acrossY, 1, width, x0, x1, expected.y + expected.height, reach, height);
  // where an upright line (x changes with y) and a level line (y changes with x) cross
  const cross = (upright: Line, level: Line): Point => {
    const m = (upright.b - upright.a) / (y1 - y0), n = (level.b - level.a) / (x1 - x0);
    const x = (upright.a + m * (level.a - n * x0 - y0)) / (1 - m * n);
    return { x, y: level.a + n * (x - x0) };
  };
  let best: { quad: Quad; score: number } | null = null;
  const share = (line: Line, lines: Line[]) => line.score / lines[0]!.score;
  for (const l of left) for (const r of right) for (const t of top) for (const b of bottom) {
    const quad: Quad = [cross(l, t), cross(r, t), cross(r, b), cross(l, b)];
    if (!looksLikeCard(quad)) continue;
    const area = (distance(quad[0], quad[1]) * distance(quad[1], quad[2])) / (expected.width * expected.height);
    // the frame inside the border has nearly the same shape as the card, so the larger one counts for more
    const score = share(l, left) + share(r, right) + share(t, top) + share(b, bottom) + 4 * area;
    if (!best || score > best.score) best = { quad, score };
  }
  return best?.quad ?? null;
}

/** Whether a found card is far enough from the outline to be worth drawing upright. */
export function needsStraightening(quad: Quad, expected: Box): boolean {
  return quadOf(expected).some((corner, index) => distance(corner, quad[index]!) > expected.width * 0.03);
}

/** Where a place on the card (0 to 1 across and down) is in the picture, also for a card seen at an angle. */
export function onCard(quad: Quad, u: number, v: number): Point {
  const [p0, p1, p2, p3] = quad;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  const w = g * u + h * v + 1;
  return {
    x: ((p1.x - p0.x + g * p1.x) * u + (p3.x - p0.x + h * p3.x) * v + p0.x) / w,
    y: ((p1.y - p0.y + g * p1.y) * u + (p3.y - p0.y + h * p3.y) * v + p0.y) / w,
  };
}

/**
 * Draws part of a card (fractions of the card) upright into a new canvas. Every part is drawn by itself, so that the
 * small slant left in it by a card seen at an angle does not matter.
 */
export function drawPart(source: CanvasImageSource, quad: Quad, part: Box, outWidth: number): HTMLCanvasElement {
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => onCard(quad, part.x + u! * part.width, part.y + v! * part.height));
  const [tl, tr, br, bl] = corners as Quad;
  // the closest slanted rectangle: its sides and its first corner
  const across = { x: (tr.x - tl.x + br.x - bl.x) / 2, y: (tr.y - tl.y + br.y - bl.y) / 2 };
  const down = { x: (bl.x - tl.x + br.x - tr.x) / 2, y: (bl.y - tl.y + br.y - tr.y) / 2 };
  const start = { x: (tl.x + tr.x + br.x + bl.x) / 4 - (across.x + down.x) / 2, y: (tl.y + tr.y + br.y + bl.y) / 4 - (across.y + down.y) / 2 };
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(outWidth));
  canvas.height = Math.max(1, Math.round((canvas.width * Math.hypot(down.x, down.y)) / Math.max(1, Math.hypot(across.x, across.y))));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return canvas;
  const a = across.x / canvas.width, b = across.y / canvas.width, c = down.x / canvas.height, d = down.y / canvas.height;
  const det = a * d - b * c;
  context.setTransform(d / det, -b / det, -c / det, a / det, (c * start.y - d * start.x) / det, (b * start.x - a * start.y) / det);
  context.drawImage(source, 0, 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

/** How many picture pixels wide a part of the card is. */
export const partWidth = (quad: Quad, part: Box) => (distance(quad[0], quad[1]) + distance(quad[3], quad[2])) / 2 * part.width;
