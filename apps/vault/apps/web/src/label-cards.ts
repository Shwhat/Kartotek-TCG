// ---------- label cards: cards of paper that stand above the cards in a drawer and say what is behind them ----------
import { groupsOf, type ListGroup } from "./list-groups";
import { entryCallNumber, homeRole, shelfOrder, type LibraryCollection, type LibraryEntry } from "./physical-library";
import { cardPicture, layoutPages, libraryPicture, PAPERS, readSheet, type PageLayout, type PrintLine, type SheetSettings, type Slot } from "./proxy-print";
import { nameCutter } from "../../server/src/physical-library-model";

export type LabelBy = "class" | "category" | "call" | "set" | "color" | "identity" | "type" | "subtype" | "mana" | "rarity" | "letter" | "location" | "collection";
export const LABEL_BY: Array<[LabelBy, string]> = [
  ["class", "Class (call number)"], ["category", "Main class (000 to 900)"], ["call", "Every card (full call number)"], ["set", "Set"], ["color", "Color"], ["identity", "Color identity"],
  ["type", "Card type"], ["subtype", "Subtype"], ["mana", "Mana value"], ["rarity", "Rarity"], ["letter", "First letter"], ["location", "Location"], ["collection", "Collection"],
];
export type LabelFit = "sleeved" | "toploader" | "custom";
/** A picture for a label: a card of the card database, or a picture of the art library. */
export type LabelPicture = { kind: "card" | "art"; id: string; name: string };
export type LabelArt = "none" | "cards" | "one";
/** Where the picture goes: beside or under the text, behind the text, or the whole card uncropped. */
export type LabelArtPlace = "part" | "full" | "whole";
export type LabelSettings = {
  by: LabelBy; then: LabelBy | "none"; mains: boolean;
  fit: LabelFit; direction: "upright" | "sideways"; rise: number; width: number; height: number;
  band: "filled" | "plain"; bandColor: string; names: boolean; both: boolean; sheet: SheetSettings;
  art: LabelArt; artPlace: LabelArtPlace; onePicture: LabelPicture | null;
  /** Pictures chosen for one label, by its id; null leaves that label without one. */
  pictures: Record<string, LabelPicture | null>;
};

/** The space Forge's sleeved and toploader drawers are made for (width by height of what stands in them). */
const HOLDS: Record<Exclude<LabelFit, "custom">, [number, number]> = { sleeved: [67, 93], toploader: [76, 100] };
/** New Forge drawers leave 10 mm above the cards; a label that rises less than this lets the drawer close. */
export const FORGE_HEADROOM = 10;

export const DEFAULT_LABELS: LabelSettings = {
  by: "class", then: "none", mains: true, fit: "sleeved", direction: "upright", rise: 7, width: 63, height: 100,
  band: "filled", bandColor: "#4a2e19", names: true, both: false, sheet: readSheet({ margin: 6 }),
  art: "none", artPlace: "part", onePicture: null, pictures: {},
};

const within = (value: unknown, min: number, max: number, fallback: number) => {
  const number = Number(value ?? Number.NaN);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

const PICTURES_KEPT = 1000;
function readPicture(value: unknown): LabelPicture | null {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return (raw.kind === "card" || raw.kind === "art") && typeof raw.id === "string" && raw.id
    ? { kind: raw.kind, id: raw.id.slice(0, 100), name: typeof raw.name === "string" ? raw.name.slice(0, 200) : "" } : null;
}

/** Keeps the choice for one label. The newest choices are kept when there are very many; undefined goes back to the setting. */
export function withPicture(pictures: LabelSettings["pictures"], id: string, picture: LabelPicture | null | undefined): LabelSettings["pictures"] {
  const rest = Object.entries(pictures).filter(([key]) => key !== id);
  return Object.fromEntries(picture === undefined ? rest : [...rest.slice(-(PICTURES_KEPT - 1)), [id, picture]]);
}

/** Label settings from saved preferences, with every value kept usable. */
export function readLabels(value: unknown): LabelSettings {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const by = (item: unknown) => LABEL_BY.find(([id]) => id === item)?.[0];
  return {
    by: by(raw.by) ?? DEFAULT_LABELS.by, then: by(raw.then) ?? "none", mains: raw.mains !== false,
    fit: raw.fit === "toploader" || raw.fit === "custom" ? raw.fit : "sleeved", direction: raw.direction === "sideways" ? "sideways" : "upright",
    rise: within(raw.rise, 4, 40, DEFAULT_LABELS.rise), width: within(raw.width, 30, 300, DEFAULT_LABELS.width), height: within(raw.height, 30, 300, DEFAULT_LABELS.height),
    band: raw.band === "plain" ? "plain" : "filled", bandColor: typeof raw.bandColor === "string" && /^#[0-9a-f]{6}$/i.test(raw.bandColor) ? raw.bandColor : DEFAULT_LABELS.bandColor,
    names: raw.names !== false, both: raw.both === true, sheet: raw.sheet ? readSheet(raw.sheet) : DEFAULT_LABELS.sheet,
    art: raw.art === "cards" || raw.art === "one" ? raw.art : "none", artPlace: raw.artPlace === "full" || raw.artPlace === "whole" ? raw.artPlace : "part", onePicture: readPicture(raw.onePicture),
    pictures: Object.fromEntries(Object.entries(raw.pictures && typeof raw.pictures === "object" ? raw.pictures : {}).slice(-PICTURES_KEPT).map(([id, item]) => [id, readPicture(item)])),
  };
}

/** The size of a label card in millimetres. */
export function labelSize(settings: Pick<LabelSettings, "fit" | "direction" | "rise" | "width" | "height">): { width: number; height: number } {
  if (settings.fit === "custom") return { width: settings.width, height: settings.height };
  const [width, height] = HOLDS[settings.fit];
  return settings.direction === "sideways" ? { width: height, height: width + settings.rise } : { width, height: height + settings.rise };
}

export type LabelCard = {
  id: string;
  /** Printed in the band that shows above the cards: a short code and what it stands for. */
  code: string; title: string;
  /** The main group of a label within one. */
  under: string;
  /** The line that shows above the cards. A label within a main group starts with it: "530 Red". */
  heading: string;
  count: number; range: string; names: string[]; color: string | null;
  /** The cards behind the label, the rarest first, to take a picture from. */
  cards: Array<{ id: string; name: string; image: string | null }>;
};

type Key = { key: string; code: string; title: string; order: number | string; color?: string };
type Shelves = ReadonlyMap<string, LibraryCollection>;
const COLORS: Record<string, string> = { W: "#efe6bf", U: "#2f6fae", B: "#3b3636", R: "#b5402f", G: "#2f7a4a", M: "#b8933a", C: "#8b9097" };
const LAST = "\uffff";

function keysOf(entry: LibraryEntry, by: LabelBy, shelves: Shelves): Key[] {
  const collection = shelves.get(entry.collection_id);
  switch (by) {
    case "class":
    case "category": {
      const role = collection?.taxonomy.find((node) => node.id === homeRole(entry));
      const node = by === "category" ? collection?.taxonomy.find((item) => item.id === (role?.parentId ?? role?.id)) : role;
      return [node ? { key: `${node.code} ${node.id}`, code: node.code, title: node.label, order: node.code } : { key: "none", code: "", title: "No class", order: LAST }];
    }
    case "call": {
      const call = collection ? entryCallNumber(entry, collection) : null;
      // the shelf order the cards arrive in is kept
      return [{ key: `${call ?? "none"} ${entry.id}`, code: call ?? `${entry.set_code.toUpperCase()} ${entry.collector_number}`, title: entry.name, order: 0 }];
    }
    case "set": return [{ key: entry.set_code, code: entry.set_code.toUpperCase(), title: entry.set_name || entry.set_code.toUpperCase(), order: (entry.set_name || entry.set_code).toLowerCase() }];
    case "letter": {
      const first = nameCutter(entry.name).slice(0, 1);
      return [/\p{L}/u.test(first) ? { key: first, code: first, title: "", order: first } : { key: "0-9", code: "0-9", title: "", order: "0" }];
    }
    case "location": {
      const places = entry.library.locations;
      const keys: Key[] = places.map((place) => ({ key: place.label.toLowerCase(), code: "", title: place.label, order: place.label.toLowerCase() }));
      // copies without a place get a label too, also when others of the same card have one
      if (places.reduce((sum, place) => sum + place.quantity, 0) < entry.quantity || !places.length) keys.push({ key: "none", code: "", title: "No location", order: LAST });
      return keys;
    }
    case "collection": return [{ key: entry.collection_id, code: "", title: entry.collection_name, order: entry.collection_name.toLowerCase() }];
    default: return groupsOf(entry, by as ListGroup).map((group) => ({
      key: group.key, code: "", title: group.label, order: group.order, ...(by === "color" ? { color: COLORS[group.key] } : {}),
    }));
  }
}

type Group = Key & { entries: LibraryEntry[] };
function groups(entries: LibraryEntry[], by: LabelBy, shelves: Shelves): Group[] {
  const found = new Map<string, Group>();
  for (const entry of entries) for (const key of keysOf(entry, by, shelves)) {
    const group = found.get(key.key) ?? { ...key, entries: [] };
    group.entries.push(entry);
    found.set(key.key, group);
  }
  if (by === "call") return [...found.values()];
  return [...found.values()].sort((a, b) => (typeof a.order === "number" && typeof b.order === "number" ? a.order - b.order
    : String(a.order).localeCompare(String(b.order), undefined, { numeric: true })) || a.title.localeCompare(b.title));
}

const inSet = (a: LibraryEntry, b: LibraryEntry) => a.collector_number.localeCompare(b.collector_number, undefined, { numeric: true });
const BY_SHELF: LabelBy[] = ["class", "category", "call", "location", "collection"];

/** Copies counted for a label: in a location only the copies stored there. */
const copies = (entry: LibraryEntry, place: string | null) => (place === null ? entry.quantity
  : entry.library.locations.find((item) => item.label.toLowerCase() === place)?.quantity
    ?? entry.quantity - entry.library.locations.reduce((sum, item) => sum + item.quantity, 0));

const RARITIES = ["mythic", "special", "bonus", "rare", "uncommon", "common"];
const CARDS_OFFERED = 60;
function rarestFirst(entries: LibraryEntry[]): LabelCard["cards"] {
  const rank = (entry: LibraryEntry) => (entry.image_url ? 0 : 100) + (RARITIES.indexOf(entry.rarity) + 1 || 50);
  const distinct = [...new Map(entries.map((entry) => [entry.id, entry])).values()];
  return distinct.sort((a, b) => rank(a) - rank(b)).slice(0, CARDS_OFFERED).map((entry) => ({ id: entry.id, name: entry.name, image: entry.image_url }));
}

function toCard(group: Group, by: LabelBy, id: string, under: Group | null, underBy: LabelBy | null, shelves: Shelves): LabelCard {
  const place = by === "location" ? group.key : underBy === "location" ? under!.key : null;
  const shelf = BY_SHELF.includes(by);
  const sorted = shelf ? group.entries : [...group.entries].sort(by === "set" ? inSet : (a, b) => a.name.localeCompare(b.name));
  const ends = [sorted[0]!, sorted[sorted.length - 1]!].map((entry) => {
    const collection = shelves.get(entry.collection_id);
    return shelf ? (collection && entryCallNumber(entry, collection)) || entry.name : by === "set" ? entry.collector_number : entry.name;
  });
  return {
    id, code: group.code, title: group.title, heading: [under && (under.code || under.title), group.code, group.title].filter(Boolean).join(" "), under: under ? [under.code, under.title].filter(Boolean).join(" ") : "",
    count: group.entries.reduce((sum, entry) => sum + copies(entry, place), 0),
    range: by === "call" ? group.entries[0]!.set_name : ends[0] === ends[1] ? "" : `${ends[0]} to ${ends[1]}`,
    names: by === "call" ? [] : [...new Set(sorted.map((entry) => entry.name))], color: group.color ?? under?.color ?? null, cards: rarestFirst(sorted),
  };
}

/** One label for each group in the chosen order, and with a second order one for each group inside it. */
export function labelCards(entries: LibraryEntry[], collections: LibraryCollection[], settings: Pick<LabelSettings, "by" | "then" | "mains">): LabelCard[] {
  const shelves = new Map(collections.map((collection) => [collection.id, collection]));
  const { by, then } = settings;
  const inner = then !== "none" && then !== by && by !== "call" ? then : null;
  return groups(shelfOrder(entries, shelves), by, shelves).flatMap((group) => {
    const id = `${by}:${group.key}`;
    const main = toCard(group, by, id, null, null, shelves);
    if (!inner) return [main];
    const inside = groups(group.entries, inner, shelves).map((item) => toCard(item, inner, `${id}/${inner}:${item.key}`, group, by, shelves));
    return settings.mains ? [main, ...inside] : inside;
  });
}

/** Labels typed by hand, one a line; "530 | Burn" puts 530 first as the code. */
export function typedLabels(text: string): LabelCard[] {
  const seen = new Map<string, number>();
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 200).map((line) => {
    // the id comes from the text, so a label keeps its picture when lines above it change
    const again = seen.get(line) ?? 0;
    seen.set(line, again + 1);
    const at = line.indexOf("|");
    const code = at < 0 ? "" : line.slice(0, at).trim();
    const title = (at < 0 ? line : line.slice(at + 1)).trim().slice(0, 120);
    return { id: `typed:${line.slice(0, 160)}${again ? `:${again}` : ""}`, code, title, heading: [code, title].filter(Boolean).join(" "), under: "", count: 0, range: "", names: [], color: null, cards: [] };
  });
}

/** The sheet for these labels: the paper is turned when more labels fit on it that way. */
export function labelSheet(settings: LabelSettings): SheetSettings {
  const { sheet } = settings;
  const { width, height } = labelSize(settings);
  const [pageWidth, pageHeight] = sheet.paper === "custom" ? [sheet.pageWidth, sheet.pageHeight] : PAPERS[sheet.paper];
  const base: SheetSettings = { ...sheet, paper: "custom", pageWidth, pageHeight, cardSize: "custom", cardWidth: width, cardHeight: height, scale: 100, cardBacks: "none" };
  const turned: SheetSettings = { ...base, pageWidth: pageHeight, pageHeight: pageWidth };
  const fits = (item: SheetSettings) => item.cardWidth + item.bleed * 2 <= item.pageWidth - item.margin * 2 + 0.01 && item.cardHeight + item.bleed * 2 <= item.pageHeight - item.margin * 2 + 0.01;
  const places = (item: SheetSettings) => (fits(item) ? layoutPages([], item).perPage : 0);
  return places(turned) > places(base) ? turned : base;
}

/** Whether one label fits on the paper at all. */
export function labelFitsPage(sheet: SheetSettings): boolean {
  return sheet.cardWidth + sheet.bleed * 2 <= sheet.pageWidth - sheet.margin * 2 + 0.01 && sheet.cardHeight + sheet.bleed * 2 <= sheet.pageHeight - sheet.margin * 2 + 0.01;
}

/** The labels as lines of the print list, so they are placed and exported like proxies. */
export function labelLines(cards: LabelCard[]): PrintLine[] {
  return cards.map((card) => ({
    id: card.id, cardId: card.id, count: 1, faces: "front",
    card: { id: card.id, oracle_id: card.id, name: [card.code, card.title].filter(Boolean).join(" "), type_line: "", set_code: "", set_name: "", collector_number: "", image_url: null, custom: true, hasBack: false },
  }));
}

export const labelLayout = (cards: LabelCard[], sheet: SheetSettings): PageLayout => layoutPages(labelLines(cards), sheet);

// ---------- drawing ----------
const INK = "#1c1712";
const SOFT = "#5b5147";
const readable = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return ((value >> 16) & 255) * 0.299 + ((value >> 8) & 255) * 0.587 + (value & 255) * 0.114 > 150 ? INK : "#ffffff";
};
const FONT = "Inter, Arial, Helvetica, sans-serif";

/** The largest size, down to `least`, at which the text fits; past that it ends in dots. */
function fitText(ctx: CanvasRenderingContext2D, text: string, width: number, size: number, least: number, weight = 700): string {
  for (let now = size; ; now = Math.max(least, now * 0.94)) {
    ctx.font = `${weight} ${now}px ${FONT}`;
    if (ctx.measureText(text).width <= width) return text;
    if (now <= least) break;
  }
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}...`).width > width) end--;
  return `${text.slice(0, end).trimEnd()}...`;
}

/** The band at the top is what shows above the cards in the drawer. */
export const bandHeight = (settings: LabelSettings) => (settings.fit === "custom" ? Math.min(12, labelSize(settings).height / 5) : settings.rise);

/** The picture of a label: its own choice, else what the setting gives every label. */
export function labelPicture(card: LabelCard, settings: LabelSettings): LabelPicture | null {
  const own = settings.pictures[card.id];
  if (own !== undefined) return own;
  if (settings.art === "one") return settings.onePicture;
  const first = settings.art === "cards" ? card.cards.find((item) => item.image) : undefined;
  return first ? { kind: "card", id: first.id, name: first.name } : null;
}

/** Loads the picture of a label. Paper gets the full-size card, the preview a smaller one. */
export async function loadLabelPicture(card: LabelCard, settings: LabelSettings, print: boolean): Promise<HTMLImageElement | null> {
  const picture = labelPicture(card, settings);
  if (!picture) return null;
  if (picture.kind === "art") return libraryPicture(picture.id);
  const whole = print ? "png" : "normal";
  if (settings.artPlace === "whole") return cardPicture(picture.id, "front", whole);
  // a custom card without art of its own still has its picture
  return await cardPicture(picture.id, "front", "art_crop") ?? cardPicture(picture.id, "front", whole);
}

type Box = { x: number; y: number; width: number; height: number };
/** Fills the box with the picture. What does not fit is cut off, more from the bottom than the top so faces stay in. */
function cover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, box: Box) {
  const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight);
  const width = box.width / scale;
  const height = box.height / scale;
  ctx.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) * 0.25, width, height, box.x, box.y, box.width, box.height);
}

/** Writes what is behind the label into the box and returns where the text ends. With `measure` nothing is drawn. */
function writeText(ctx: CanvasRenderingContext2D, card: LabelCard, box: Box, names: boolean, measure = false): number {
  const bottom = box.y + box.height;
  let y = box.y;
  const line = (text: string, size: number, least: number, weight: number, color: string, step: number) => {
    if (!text || y + size > bottom) return;
    ctx.fillStyle = color;
    const shown = fitText(ctx, text, box.width, size, least, weight);
    if (!measure) ctx.fillText(shown, box.x, y);
    y += step;
  };
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  line(card.under, 3, 2, 500, SOFT, 5);
  line(card.code, 11, 4, 700, INK, 12.5);
  line(card.title, card.code ? 5 : 8, 3, 700, INK, card.code ? 7 : 10);
  line(card.count > 0 ? `${card.count.toLocaleString("en-US")} ${card.count === 1 ? "card" : "cards"}` : "", 3.2, 2, 500, SOFT, 4.6);
  line(card.range, 3.2, 1.9, 500, SOFT, 4.6);
  const lineHeight = 3.3;
  const lines = Math.floor((bottom - y - 1.5) / lineHeight);
  if (names && card.names.length && lines > 1) {
    y += 1.5;
    const columns = card.names.length > lines && box.width > 52 ? 2 : 1;
    const cells = lines * columns;
    const shown = card.names.length > cells ? card.names.slice(0, cells - 1) : card.names;
    const list = shown.length < card.names.length ? [...shown, `and ${card.names.length - shown.length} more`] : shown;
    const column = (box.width - (columns - 1) * 3) / columns;
    ctx.fillStyle = INK;
    if (!measure) list.forEach((name, index) => ctx.fillText(fitText(ctx, name, column, 2.5, 2.1, 400), box.x + Math.floor(index / lines) * (column + 3), y + (index % lines) * lineHeight));
  }
  return y;
}

/** Draws one label at the given pixels per millimetre, with the bleed around it. */
export function drawLabel(card: LabelCard, settings: LabelSettings, perMm: number, bleed = 0, picture: HTMLImageElement | null = null): HTMLCanvasElement {
  const { width, height } = labelSize(settings);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((width + bleed * 2) * perMm);
  canvas.height = Math.round((height + bleed * 2) * perMm);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const band = bandHeight(settings);
  ctx.scale(perMm, perMm);
  ctx.translate(bleed, bleed);
  const side = 4;
  const body = height - band;
  const wide = width > height;
  let text: Box = { x: side, y: band + 4, width: width - side * 2, height: body - 8 };
  if (picture && settings.artPlace === "whole") {
    // on an upright label for sleeves a card comes out at its real size of 63 x 88 mm
    const edge = 2;
    const most = wide ? { width: width * 0.6, height: body - edge * 2 } : { width: width - edge * 2, height: body - edge * 2 };
    const scale = Math.min(most.width / picture.naturalWidth, most.height / picture.naturalHeight);
    const shown = { width: picture.naturalWidth * scale, height: picture.naturalHeight * scale };
    const spare = body - shown.height;
    // short pictures leave room for the text above them
    const above = !wide && spare > 16;
    const box: Box = { ...shown, x: wide ? width - edge - shown.width : (width - shown.width) / 2, y: above ? height - edge - shown.height : band + spare / 2 };
    ctx.drawImage(picture, box.x, box.y, box.width, box.height);
    text = wide ? { ...text, width: box.x - side - 3 } : { ...text, height: above ? box.y - text.y - 2 : 0 };
  } else if (picture && settings.artPlace === "part") {
    const box: Box = wide ? { x: width * 0.5, y: band, width: width * 0.5 + bleed, height: body + bleed }
      : { x: -bleed, y: height - Math.min(width * 0.74, body * 0.55), width: width + bleed * 2, height: Math.min(width * 0.74, body * 0.55) + bleed };
    cover(ctx, picture, box);
    text = wide ? { ...text, width: box.x - side - 3 } : { ...text, height: box.y - text.y - 2 };
  } else if (picture) {
    cover(ctx, picture, { x: -bleed, y: band, width: width + bleed * 2, height: body + bleed });
    const end = writeText(ctx, card, text, false, true);
    if (end > text.y) {
      ctx.fillStyle = "rgba(255,255,255,.86)";
      ctx.fillRect(2, band + 2, width - 4, end - band - 1);
    }
  }
  if (text.height > 0) writeText(ctx, card, text, settings.names && !(picture && settings.artPlace === "full"));

  const fill = settings.band === "filled" ? card.color ?? settings.bandColor : null;
  ctx.fillStyle = fill ?? "#ffffff";
  ctx.fillRect(-bleed, -bleed, width + bleed * 2, band + bleed);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = fill ? readable(fill) : INK;
  ctx.fillText(fitText(ctx, card.heading, width - side * 2, Math.min(6, band * 0.62), 2.2), side, band / 2 + 0.15);
  if (!fill) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(side, band);
    ctx.lineTo(width - side, band);
    ctx.stroke();
  }
  return canvas;
}

/** The slots of a label sheet drawn for the PDF, at the 300 dots an inch the proxies use. */
export const labelDrawer = (cards: LabelCard[], settings: LabelSettings) => {
  const byId = new Map(cards.map((card) => [card.id, card]));
  return async (slot: Slot) => {
    const card = byId.get(slot.cardId)!;
    return drawLabel(card, settings, 300 / 25.4, settings.sheet.bleed, await loadLabelPicture(card, settings, true));
  };
};
