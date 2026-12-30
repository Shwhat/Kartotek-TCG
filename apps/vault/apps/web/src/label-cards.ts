// ---------- label cards: cards of paper that stand above the cards in a drawer and say what is behind them ----------
import { groupsOf, type ListGroup } from "./list-groups";
import { entryCallNumber, homeRole, shelfOrder, type LibraryCollection, type LibraryEntry } from "./physical-library";
import { layoutPages, PAPERS, readSheet, type PageLayout, type PrintLine, type SheetSettings, type Slot } from "./proxy-print";
import { nameCutter } from "../../server/src/physical-library-model";

export type LabelBy = "class" | "category" | "call" | "set" | "color" | "identity" | "type" | "subtype" | "mana" | "rarity" | "letter" | "location" | "collection";
export const LABEL_BY: Array<[LabelBy, string]> = [
  ["class", "Class (call number)"], ["category", "Main class (000 to 900)"], ["call", "Every card (full call number)"], ["set", "Set"], ["color", "Color"], ["identity", "Color identity"],
  ["type", "Card type"], ["subtype", "Subtype"], ["mana", "Mana value"], ["rarity", "Rarity"], ["letter", "First letter"], ["location", "Location"], ["collection", "Collection"],
];
export type LabelFit = "sleeved" | "toploader" | "custom";
export type LabelSettings = {
  by: LabelBy; then: LabelBy | "none"; mains: boolean;
  fit: LabelFit; direction: "upright" | "sideways"; rise: number; width: number; height: number;
  band: "filled" | "plain"; bandColor: string; names: boolean; both: boolean; sheet: SheetSettings;
};

/** The space Forge's sleeved and toploader drawers are made for (width by height of what stands in them). */
const HOLDS: Record<Exclude<LabelFit, "custom">, [number, number]> = { sleeved: [67, 93], toploader: [76, 100] };
/** New Forge drawers leave 10 mm above the cards; a label that rises less than this lets the drawer close. */
export const FORGE_HEADROOM = 10;

export const DEFAULT_LABELS: LabelSettings = {
  by: "class", then: "none", mains: true, fit: "sleeved", direction: "upright", rise: 7, width: 63, height: 100,
  band: "filled", bandColor: "#4a2e19", names: true, both: false, sheet: readSheet({ margin: 6 }),
};

const within = (value: unknown, min: number, max: number, fallback: number) => {
  const number = Number(value ?? Number.NaN);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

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
    names: by === "call" ? [] : [...new Set(sorted.map((entry) => entry.name))], color: group.color ?? under?.color ?? null,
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
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 200).map((line, index) => {
    const at = line.indexOf("|");
    const code = at < 0 ? "" : line.slice(0, at).trim();
    const title = (at < 0 ? line : line.slice(at + 1)).trim().slice(0, 120);
    return { id: `typed:${index}`, code, title, heading: [code, title].filter(Boolean).join(" "), under: "", count: 0, range: "", names: [], color: null };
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

/** Draws one label at the given pixels per millimetre, with the bleed around it. */
export function drawLabel(card: LabelCard, settings: LabelSettings, perMm: number, bleed = 0): HTMLCanvasElement {
  const { width, height } = labelSize(settings);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((width + bleed * 2) * perMm);
  canvas.height = Math.round((height + bleed * 2) * perMm);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const band = bandHeight(settings);
  const fill = settings.band === "filled" ? card.color ?? settings.bandColor : null;
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, canvas.width, (band + bleed) * perMm);
  }
  ctx.scale(perMm, perMm);
  ctx.translate(bleed, bleed);
  const side = 4;
  const room = width - side * 2;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = fill ? readable(fill) : INK;
  ctx.fillText(fitText(ctx, card.heading, room, Math.min(6, band * 0.62), 2.2), side, band / 2 + 0.15);
  if (!fill) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(side, band);
    ctx.lineTo(width - side, band);
    ctx.stroke();
  }

  let y = band + 4;
  ctx.textBaseline = "top";
  if (card.under) {
    ctx.fillStyle = SOFT;
    ctx.fillText(fitText(ctx, card.under, room, 3, 2, 500), side, y);
    y += 5;
  }
  ctx.fillStyle = INK;
  if (card.code) {
    ctx.fillText(fitText(ctx, card.code, room, 11, 4), side, y);
    y += 12.5;
  }
  if (card.title) {
    ctx.fillText(fitText(ctx, card.title, room, card.code ? 5 : 8, 3), side, y);
    y += card.code ? 7 : 10;
  }
  ctx.fillStyle = SOFT;
  if (card.count > 0) {
    ctx.fillText(fitText(ctx, `${card.count.toLocaleString("en-US")} ${card.count === 1 ? "card" : "cards"}`, room, 3.2, 2, 500), side, y);
    y += 4.6;
  }
  if (card.range) {
    ctx.fillText(fitText(ctx, card.range, room, 3.2, 1.9, 500), side, y);
    y += 4.6;
  }
  const lineHeight = 3.3;
  const lines = Math.floor((height - y - 4.5) / lineHeight);
  if (settings.names && card.names.length && lines > 1) {
    y += 1.5;
    const columns = card.names.length > lines && width > 60 ? 2 : 1;
    const cells = lines * columns;
    const shown = card.names.length > cells ? card.names.slice(0, cells - 1) : card.names;
    const list = shown.length < card.names.length ? [...shown, `and ${card.names.length - shown.length} more`] : shown;
    const column = (room - (columns - 1) * 3) / columns;
    ctx.fillStyle = INK;
    list.forEach((name, index) => ctx.fillText(fitText(ctx, name, column, 2.5, 2.1, 400), side + Math.floor(index / lines) * (column + 3), y + (index % lines) * lineHeight));
  }
  return canvas;
}

/** The slots of a label sheet drawn for the PDF, at the 300 dots an inch the proxies use. */
export const labelDrawer = (cards: LabelCard[], settings: LabelSettings) => {
  const byId = new Map(cards.map((card) => [card.id, card]));
  return (slot: Slot) => drawLabel(byId.get(slot.cardId)!, settings, 300 / 25.4, settings.sheet.bleed);
};
