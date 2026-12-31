// ---------- label designs: a label as a list of parts placed in millimetres, and how it is drawn ----------
import { loadCardFonts, RULES_FONT, TITLE_FONT } from "./card-fonts";
import { cardPicture, libraryPicture, setSymbolPicture } from "./proxy-print";

/** A picture for a label: a card of the card database, a picture of the art library, or a set symbol. */
export type LabelPicture = { kind: "card" | "art" | "set"; id: string; name: string };
export type LabelTurn = 0 | 90 | 180 | 270;
type Part = { id: string; name: string; on: boolean; x: number; y: number; width: number; height: number; turn: LabelTurn };
export type LabelText = Part & {
  type: "text"; text: string;
  /** Letter height in millimetres. Text that does not fit gets smaller, down to `least`. */
  size: number; least: number;
  bold: boolean; italic: boolean; font: LabelFont; color: string; align: "left" | "center" | "right"; valign: "top" | "middle" | "bottom";
  /** One line, wrapped lines, or a list with an entry on each line. */
  flow: "line" | "wrap" | "list"; columns: number;
};
export type LabelImage = Part & {
  type: "picture"; picture: LabelPicture | null;
  /** For a card: only its art, or all of it. */
  crop: "art" | "card";
  fit: "cover" | "contain"; focusX: number; focusY: number; zoom: number; tint: string | null;
};
export type LabelShape = Part & { type: "shape"; fill: string | null; opacity: number; border: number; borderColor: string; round: number };
export type LabelItem = LabelText | LabelImage | LabelShape;
export type LabelDesign = { width: number; height: number; background: string; items: LabelItem[] };
export type LabelFont = "sans" | "title" | "rules" | "mono";

export const MAX_ITEMS = 60;
export const LABEL_FONTS: Array<[LabelFont, string]> = [["sans", "Plain"], ["title", "Card title"], ["rules", "Card text"], ["mono", "Typewriter"]];
const FAMILIES: Record<LabelFont, string> = {
  sans: "Inter, Arial, Helvetica, sans-serif", title: TITLE_FONT, rules: RULES_FONT, mono: "Consolas, 'Courier New', monospace",
};
export const INK = "#1c1712";

// ---------- making and reading ----------
let made = 0;
export const itemId = () => `${Date.now().toString(36)}${(made++).toString(36)}`;
const PART = { on: true, x: 4, y: 12, width: 40, height: 10, turn: 0 as LabelTurn };
export const textItem = (change: Partial<LabelText> = {}): LabelText => ({
  ...PART, id: itemId(), type: "text", name: "Text", text: "Text", size: 5, least: 2, bold: true, italic: false, font: "sans", color: INK, align: "left", valign: "top", flow: "wrap", columns: 1, ...change,
});
export const pictureItem = (change: Partial<LabelImage> = {}): LabelImage => ({
  ...PART, id: itemId(), type: "picture", name: "Picture", height: 30, picture: null, crop: "art", fit: "cover", focusX: 0.5, focusY: 0.25, zoom: 1, tint: null, ...change,
});
export const shapeItem = (change: Partial<LabelShape> = {}): LabelShape => ({
  ...PART, id: itemId(), type: "shape", name: "Shape", fill: "#4a2e19", opacity: 100, border: 0, borderColor: INK, round: 0, ...change,
});

const within = (value: unknown, min: number, max: number, fallback: number) => {
  const number = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const text = (value: unknown, limit: number, fallback = "") => (typeof value === "string" ? value.slice(0, limit) : fallback);
const color = (value: unknown, fallback: string) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
const oneOf = <T extends string | number>(value: unknown, options: readonly T[], fallback: T): T => (options.includes(value as T) ? value as T : fallback);
const record = (value: unknown) => (value && typeof value === "object" ? value : {}) as Record<string, unknown>;

export function readPicture(value: unknown): LabelPicture | null {
  const raw = record(value);
  return ["card", "art", "set"].includes(String(raw.kind)) && typeof raw.id === "string" && raw.id
    ? { kind: raw.kind as LabelPicture["kind"], id: raw.id.slice(0, 100), name: text(raw.name, 200) } : null;
}

function readItem(value: unknown): LabelItem | null {
  const raw = record(value);
  const part = (base: LabelItem): Part => ({
    id: text(raw.id, 40) || base.id, name: text(raw.name, 80, base.name), on: raw.on !== false, turn: oneOf(raw.turn, [0, 90, 180, 270] as const, 0),
    x: within(raw.x, -500, 500, base.x), y: within(raw.y, -500, 500, base.y), width: within(raw.width, 0.2, 1000, base.width), height: within(raw.height, 0.2, 1000, base.height),
  });
  if (raw.type === "text") {
    const base = textItem();
    return {
      ...base, ...part(base), text: text(raw.text, 20_000), size: within(raw.size, 0.5, 100, base.size), least: within(raw.least, 0.5, 100, base.least), bold: raw.bold !== false, italic: raw.italic === true,
      font: oneOf(raw.font, ["sans", "title", "rules", "mono"] as const, "sans"), color: color(raw.color, base.color), align: oneOf(raw.align, ["left", "center", "right"] as const, "left"),
      valign: oneOf(raw.valign, ["top", "middle", "bottom"] as const, "top"), flow: oneOf(raw.flow, ["line", "wrap", "list"] as const, "wrap"), columns: Math.round(within(raw.columns, 1, 4, 1)),
    };
  }
  if (raw.type === "picture") {
    const base = pictureItem();
    return {
      ...base, ...part(base), picture: readPicture(raw.picture), crop: raw.crop === "card" ? "card" : "art", fit: raw.fit === "contain" ? "contain" : "cover",
      focusX: within(raw.focusX, 0, 1, 0.5), focusY: within(raw.focusY, 0, 1, 0.25), zoom: within(raw.zoom, 1, 5, 1), tint: raw.tint ? color(raw.tint, INK) : null,
    };
  }
  if (raw.type !== "shape") return null;
  const base = shapeItem();
  return {
    ...base, ...part(base), fill: raw.fill === null ? null : color(raw.fill, "#4a2e19"), opacity: within(raw.opacity, 0, 100, 100),
    border: within(raw.border, 0, 20, 0), borderColor: color(raw.borderColor, INK), round: within(raw.round, 0, 100, 0),
  };
}

/** A saved design with every value kept usable. */
export function readDesign(value: unknown): LabelDesign {
  const raw = record(value);
  const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, MAX_ITEMS).map(readItem).filter((item) => item !== null);
  const seen = new Set<string>();
  return {
    width: within(raw.width, 10, 500, 67), height: within(raw.height, 10, 500, 100), background: color(raw.background, "#ffffff"),
    items: items.map((item) => { const id = seen.has(item.id) ? itemId() : item.id; seen.add(id); return { ...item, id }; }),
  };
}

/** The text of a label from top to bottom, for a 3D print of it. */
export function designLines(design: LabelDesign): string[] {
  const lines = design.items.filter((item): item is LabelText => item.type === "text" && item.on && item.flow !== "list" && !!item.text.trim())
    .sort((a, b) => a.y - b.y || a.x - b.x).map((item) => item.text.replace(/\s+/g, " ").trim().slice(0, 512));
  // what an earlier line says already is not repeated, such as the code under a band with the code in it
  return lines.filter((line, index) => !lines.slice(0, index).some((earlier) => earlier.includes(line))).slice(0, 4);
}

// ---------- pictures ----------
export type Pictures = ReadonlyMap<string, HTMLImageElement | null>;

/** Loads one picture. Paper gets the full-size card, the preview a smaller one. */
export async function loadPicture(picture: LabelPicture, crop: LabelImage["crop"], print: boolean): Promise<HTMLImageElement | null> {
  if (picture.kind === "art") return libraryPicture(picture.id);
  if (picture.kind === "set") return setSymbolPicture(picture.id);
  const whole = print ? "png" : "large";
  if (crop === "card") return cardPicture(picture.id, "front", whole);
  // a custom card without art of its own still has its picture
  return await cardPicture(picture.id, "front", "art_crop") ?? cardPicture(picture.id, "front", whole);
}

/** Loads the pictures and fonts a design shows; a picture that cannot be had is null. */
export async function loadPictures(design: LabelDesign, print = false): Promise<Pictures> {
  const shown = design.items.filter((item): item is LabelImage => item.type === "picture" && item.on && !!item.picture);
  if (design.items.some((item) => item.type === "text" && (item.font === "title" || item.font === "rules"))) await loadCardFonts();
  return new Map(await Promise.all(shown.map(async (item) => [item.id, await loadPicture(item.picture!, item.crop, print)] as const)));
}

// ---------- drawing ----------
type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; width: number; height: number };

function shorten(ctx: Ctx, line: string, width: number): string {
  if (ctx.measureText(line).width <= width) return line;
  let end = line.length;
  while (end > 1 && ctx.measureText(`${line.slice(0, end).trimEnd()}...`).width > width) end--;
  return `${line.slice(0, end).trimEnd()}...`;
}

function wrapped(ctx: Ctx, value: string, width: number): string[] {
  return value.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || ctx.measureText(next).width <= width) line = next;
      else { lines.push(line); line = word; }
    }
    return [...lines, line];
  });
}

function drawText(ctx: Ctx, item: LabelText, box: Box) {
  const font = (size: number) => { ctx.font = `${item.italic ? "italic " : ""}${item.bold ? 700 : 400} ${size}px ${FAMILIES[item.font]}`; };
  ctx.fillStyle = item.color;
  ctx.textAlign = item.align;
  const least = Math.min(item.least, item.size);
  const at = (left: number, width: number) => left + (item.align === "center" ? width / 2 : item.align === "right" ? width : 0);
  if (item.flow === "list") {
    const step = item.size * 1.32;
    const rows = Math.floor(box.height / step + 0.001);
    const all = item.text.split("\n").filter((line) => line.trim());
    if (rows < 1) return;
    const columns = all.length > rows ? item.columns : 1;
    const cells = rows * columns;
    const shown = all.length > cells ? [...all.slice(0, cells - 1), `and ${all.length - cells + 1} more`] : all;
    const width = (box.width - (columns - 1) * 3) / columns;
    ctx.textBaseline = "top";
    shown.forEach((line, index) => {
      let size = item.size;
      font(size);
      while (size > least && ctx.measureText(line).width > width) { size = Math.max(least, size * 0.94); font(size); }
      ctx.fillText(shorten(ctx, line, width), at(box.x + Math.floor(index / rows) * (width + 3), width), box.y + (index % rows) * step);
    });
    return;
  }
  let lines: string[] = [];
  let size = item.size;
  for (; ; size = Math.max(least, size * 0.94)) {
    font(size);
    lines = item.flow === "wrap" ? wrapped(ctx, item.text, box.width) : [item.text.replace(/\s*\n\s*/g, " ")];
    if (size <= least || (lines.every((line) => ctx.measureText(line).width <= box.width) && (item.flow === "line" || lines.length * size * 1.2 <= box.height + 0.1))) break;
  }
  const step = size * 1.2;
  const most = item.flow === "line" ? 1 : Math.max(1, Math.floor((box.height + 0.1) / step));
  if (lines.length > most) lines = [...lines.slice(0, most - 1), `${lines[most - 1]}...`];
  const total = (lines.length - 1) * step;
  ctx.textBaseline = item.valign === "top" ? "top" : item.valign === "middle" ? "middle" : "bottom";
  const first = item.valign === "top" ? box.y : item.valign === "middle" ? box.y + box.height / 2 - total / 2 : box.y + box.height - total;
  lines.forEach((line, index) => ctx.fillText(shorten(ctx, line, box.width), at(box.x, box.width), first + index * step));
}

function tinted(image: HTMLImageElement, fill: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  // symbols are drawn from vectors, so they are made large enough for print
  const scale = Math.max(1, 600 / Math.max(image.naturalWidth, image.naturalHeight, 1));
  canvas.width = Math.max(1, Math.round((image.naturalWidth || 100) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || 100) * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function drawPicture(ctx: Ctx, item: LabelImage, image: HTMLImageElement, box: Box) {
  const source = item.tint ? tinted(image, item.tint) : image;
  const width = image.naturalWidth || 100;
  const height = image.naturalHeight || 100;
  const wide = source instanceof HTMLCanvasElement ? source.width / width : 1;
  if (item.fit === "contain") {
    const scale = Math.min(box.width / width, box.height / height);
    ctx.drawImage(source, box.x + (box.width - width * scale) / 2, box.y + (box.height - height * scale) / 2, width * scale, height * scale);
    return;
  }
  const scale = Math.max(box.width / width, box.height / height) * item.zoom;
  const part = { width: box.width / scale, height: box.height / scale };
  ctx.drawImage(source, (width - part.width) * item.focusX * wide, (height - part.height) * item.focusY * wide, part.width * wide, part.height * wide, box.x, box.y, box.width, box.height);
}

function drawShape(ctx: Ctx, item: LabelShape, box: Box) {
  ctx.globalAlpha = item.opacity / 100;
  const inset = item.border / 2;
  ctx.beginPath();
  ctx.roundRect(box.x + inset, box.y + inset, Math.max(0, box.width - item.border), Math.max(0, box.height - item.border), Math.min(item.round, box.width / 2, box.height / 2));
  if (item.fill) { ctx.fillStyle = item.fill; ctx.fill(); }
  if (item.border) { ctx.strokeStyle = item.borderColor; ctx.lineWidth = item.border; ctx.stroke(); }
  ctx.globalAlpha = 1;
}

/** Draws a label at the given pixels per millimetre, with the bleed around it. */
export function drawDesign(design: LabelDesign, perMm: number, bleed: number, pictures: Pictures): HTMLCanvasElement {
  const { width, height } = design;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((width + bleed * 2) * perMm);
  canvas.height = Math.round((height + bleed * 2) * perMm);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = design.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(perMm, perMm);
  ctx.translate(bleed, bleed);
  for (const item of design.items) {
    if (!item.on) continue;
    let box: Box = { x: item.x, y: item.y, width: item.width, height: item.height };
    if (bleed && item.type !== "text") {
      // what reaches the edge of the label runs on into the bleed
      const near = 0.05;
      const left = item.x <= near ? bleed : 0, top = item.y <= near ? bleed : 0;
      const right = item.x + item.width >= width - near ? bleed : 0, bottom = item.y + item.height >= height - near ? bleed : 0;
      box = { x: item.x - left, y: item.y - top, width: item.width + left + right, height: item.height + top + bottom };
    }
    ctx.save();
    if (item.turn) {
      ctx.translate(box.x + box.width / 2, box.y + box.height / 2);
      ctx.rotate((item.turn * Math.PI) / 180);
      const [wide, high] = item.turn % 180 ? [box.height, box.width] : [box.width, box.height];
      box = { x: -wide / 2, y: -high / 2, width: wide, height: high };
    }
    if (item.type === "text") drawText(ctx, item, box);
    else if (item.type === "shape") drawShape(ctx, item, box);
    else {
      const image = pictures.get(item.id);
      if (image) drawPicture(ctx, item, image, box);
    }
    ctx.restore();
  }
  return canvas;
}
