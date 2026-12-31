// ---------- label cards: cards of paper that stand above the cards in a drawer and say what is behind them ----------
import { groupsOf, type ListGroup } from "./list-groups";
import { entryCallNumber, homeRole, shelfOrder, type LibraryCollection, type LibraryEntry } from "./physical-library";
import {
  INK, type LabelDesign, type LabelItem, type LabelPicture, loadPicture, pictureItem, readPicture, shapeItem, textItem,
} from "./label-design";
import { layoutPages, PAPERS, readSheet, type PageLayout, type PrintLine, type SheetSettings } from "./proxy-print";
import { nameCutter } from "../../server/src/physical-library-model";

export type LabelBy = "class" | "category" | "call" | "set" | "color" | "identity" | "type" | "subtype" | "mana" | "rarity" | "letter" | "location" | "collection";
export const LABEL_BY: Array<[LabelBy, string]> = [
  ["class", "Class (call number)"], ["category", "Main class (000 to 900)"], ["call", "Every card (full call number)"], ["set", "Set"], ["color", "Color"], ["identity", "Color identity"],
  ["type", "Card type"], ["subtype", "Subtype"], ["mana", "Mana value"], ["rarity", "Rarity"], ["letter", "First letter"], ["location", "Location"], ["collection", "Collection"],
];
export type LabelFit = "sleeved" | "toploader" | "custom";
/** The parts of an automatic label. Each can be left out, on every label or on one, and its text changed. */
export type LabelPart = "band" | "heading" | "under" | "code" | "title" | "count" | "range" | "names";
export const LABEL_PARTS: Array<[LabelPart, string]> = [
  ["band", "Top band"], ["heading", "Text in the top band"], ["under", "Main group"], ["code", "Code"], ["title", "Name"], ["count", "Number of cards"], ["range", "First and last card"], ["names", "List of the cards"],
];
export type LabelEdit = { on?: Partial<Record<LabelPart, boolean>>; text?: Partial<Record<LabelPart, string>> };
export type LabelArt = "none" | "cards" | "one";
/** Where the picture goes: beside or under the text, behind the text, or the whole card uncropped. */
export type LabelArtPlace = "part" | "full" | "whole";
export type LabelSettings = {
  by: LabelBy; then: LabelBy | "none"; mains: boolean;
  fit: LabelFit; direction: "upright" | "sideways"; rise: number; width: number; height: number;
  band: "filled" | "plain"; bandColor: string; parts: Record<LabelPart, boolean>; both: boolean; sheet: SheetSettings;
  art: LabelArt; artPlace: LabelArtPlace; onePicture: LabelPicture | null;
  /** Pictures chosen for one label, by its id; null leaves that label without one. */
  pictures: Record<string, LabelPicture | null>;
  /** What was changed on one label, by its id. */
  edits: Record<string, LabelEdit>;
};

/** The space Forge's sleeved and toploader drawers are made for (width by height of what stands in them). */
const HOLDS: Record<Exclude<LabelFit, "custom">, [number, number]> = { sleeved: [67, 93], toploader: [76, 100] };
/** New Forge drawers leave 10 mm above the cards; a label that rises less than this lets the drawer close. */
export const FORGE_HEADROOM = 10;

export const DEFAULT_LABELS: LabelSettings = {
  by: "class", then: "none", mains: true, fit: "sleeved", direction: "upright", rise: 7, width: 63, height: 100,
  band: "filled", bandColor: "#4a2e19", parts: { band: true, heading: true, under: true, code: true, title: true, count: true, range: true, names: true }, both: false, sheet: readSheet({ margin: 6 }),
  art: "none", artPlace: "part", onePicture: null, pictures: {}, edits: {},
};

const within = (value: unknown, min: number, max: number, fallback: number) => {
  const number = Number(value ?? Number.NaN);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

const PICTURES_KEPT = 1000;
function readEdit(value: unknown): LabelEdit {
  const raw = (value && typeof value === "object" ? value : {}) as { on?: Record<string, unknown>; text?: Record<string, unknown> };
  const on: LabelEdit["on"] = {};
  const text: LabelEdit["text"] = {};
  for (const [part] of LABEL_PARTS) {
    if (typeof raw.on?.[part] === "boolean") on[part] = raw.on[part];
    if (typeof raw.text?.[part] === "string") text[part] = raw.text[part].slice(0, 5000);
  }
  return { ...(Object.keys(on).length ? { on } : {}), ...(Object.keys(text).length ? { text } : {}) };
}

/** Keeps what was changed on one label; without changes the label is as made again. */
export function withEdit(edits: LabelSettings["edits"], id: string, edit: LabelEdit): LabelSettings["edits"] {
  const rest = Object.entries(edits).filter(([key]) => key !== id);
  const next = readEdit(edit);
  return Object.fromEntries(Object.keys(next).length ? [...rest.slice(-(PICTURES_KEPT - 1)), [id, next]] : rest);
}

/** Keeps the choice for one label. The newest choices are kept when there are very many; undefined goes back to the setting. */
export function withPicture(pictures: LabelSettings["pictures"], id: string, picture: LabelPicture | null | undefined): LabelSettings["pictures"] {
  const rest = Object.entries(pictures).filter(([key]) => key !== id);
  return Object.fromEntries(picture === undefined ? rest : [...rest.slice(-(PICTURES_KEPT - 1)), [id, picture]]);
}

/** Label settings from saved preferences, with every value kept usable. */
export function readLabels(value: unknown): LabelSettings {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const parts = (raw.parts && typeof raw.parts === "object" ? raw.parts : {}) as Record<string, unknown>;
  const by = (item: unknown) => LABEL_BY.find(([id]) => id === item)?.[0];
  return {
    by: by(raw.by) ?? DEFAULT_LABELS.by, then: by(raw.then) ?? "none", mains: raw.mains !== false,
    fit: raw.fit === "toploader" || raw.fit === "custom" ? raw.fit : "sleeved", direction: raw.direction === "sideways" ? "sideways" : "upright",
    rise: within(raw.rise, 4, 40, DEFAULT_LABELS.rise), width: within(raw.width, 30, 300, DEFAULT_LABELS.width), height: within(raw.height, 30, 300, DEFAULT_LABELS.height),
    band: raw.band === "plain" ? "plain" : "filled", bandColor: typeof raw.bandColor === "string" && /^#[0-9a-f]{6}$/i.test(raw.bandColor) ? raw.bandColor : DEFAULT_LABELS.bandColor,
    parts: Object.fromEntries(LABEL_PARTS.map(([part]) => [part, parts[part] !== undefined ? parts[part] !== false : part !== "names" || raw.names !== false])) as LabelSettings["parts"], both: raw.both === true, sheet: raw.sheet ? readSheet(raw.sheet) : DEFAULT_LABELS.sheet,
    art: raw.art === "cards" || raw.art === "one" ? raw.art : "none", artPlace: raw.artPlace === "full" || raw.artPlace === "whole" ? raw.artPlace : "part", onePicture: readPicture(raw.onePicture),
    pictures: Object.fromEntries(Object.entries(raw.pictures && typeof raw.pictures === "object" ? raw.pictures : {}).slice(-PICTURES_KEPT).map(([id, item]) => [id, readPicture(item)])),
    edits: Object.fromEntries(Object.entries(raw.edits && typeof raw.edits === "object" ? raw.edits : {}).slice(-PICTURES_KEPT).map(([id, item]) => [id, readEdit(item)])),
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

/** The sheet for labels of one size: the paper is turned when more labels fit on it that way. */
export function labelSheet(sheet: SheetSettings, { width, height }: { width: number; height: number }): SheetSettings {
  const [pageWidth, pageHeight] = sheet.paper === "custom" ? [sheet.pageWidth, sheet.pageHeight] : PAPERS[sheet.paper];
  const base: SheetSettings = { ...sheet, paper: "custom", pageWidth, pageHeight, cardSize: "custom", cardWidth: width, cardHeight: height, scale: 100, cardBacks: "none" };
  const turned: SheetSettings = { ...base, pageWidth: pageHeight, pageHeight: pageWidth };
  const places = (item: SheetSettings) => (labelFitsPage(item) ? layoutPages([], item).perPage : 0);
  return places(turned) > places(base) ? turned : base;
}

/** Whether one label fits on the paper at all. */
export function labelFitsPage(sheet: SheetSettings): boolean {
  return sheet.cardWidth + sheet.bleed * 2 <= sheet.pageWidth - sheet.margin * 2 + 0.01 && sheet.cardHeight + sheet.bleed * 2 <= sheet.pageHeight - sheet.margin * 2 + 0.01;
}

/** A label to print: how many, its size, and its design, made when it is drawn. */
export type PrintLabel = { id: string; name: string; count: number; width: number; height: number; design: () => Promise<LabelDesign>;
  /** The lines of a 3D print, where they are not simply the text on the label. */
  lines?: Record<"divider" | "label", string[]>;
};
export type LabelGroup = { sheet: SheetSettings; lines: PrintLine[]; layout: PageLayout; fits: boolean };

/** Labels of one size share pages, in the order given; other sizes follow on pages of their own. */
export function labelGroups(labels: PrintLabel[], sheet: SheetSettings): LabelGroup[] {
  const sizes = new Map<string, PrintLabel[]>();
  for (const label of labels) {
    const key = `${label.width} ${label.height}`;
    sizes.set(key, [...sizes.get(key) ?? [], label]);
  }
  return [...sizes.values()].map((same) => {
    const paper = labelSheet(sheet, same[0]!);
    const lines = same.map((label): PrintLine => ({
      id: label.id, cardId: label.id, count: label.count, faces: "front",
      card: { id: label.id, oracle_id: label.id, name: label.name, type_line: "", set_code: "", set_name: "", collector_number: "", image_url: null, custom: true, hasBack: false },
    }));
    return { sheet: paper, lines, layout: layoutPages(lines, paper), fits: labelFitsPage(paper) };
  });
}

// ---------- the design of an automatic label ----------
const SOFT = "#5b5147";
const readable = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  return ((value >> 16) & 255) * 0.299 + ((value >> 8) & 255) * 0.587 + (value & 255) * 0.114 > 150 ? INK : "#ffffff";
};

/** The band at the top is what shows above the cards in the drawer. */
export const bandHeight = (settings: LabelSettings) => (settings.fit === "custom" ? Math.min(12, labelSize(settings).height / 5) : settings.rise);

/** What a label says before anything is changed on it. */
export function madeText(card: LabelCard): Record<LabelPart, string> {
  return {
    band: "", heading: card.heading, under: card.under, code: card.code, title: card.title,
    count: card.count > 0 ? `${card.count.toLocaleString("en-US")} ${card.count === 1 ? "card" : "cards"}` : "", range: card.range, names: card.names.join("\n"),
  };
}
export const partShown = (card: LabelCard, settings: LabelSettings, part: LabelPart) => settings.edits[card.id]?.on?.[part] ?? settings.parts[part];
export const partText = (card: LabelCard, settings: LabelSettings, part: LabelPart) => settings.edits[card.id]?.text?.[part] ?? madeText(card)[part];

/** The picture of a label: its own choice, else what the setting gives every label. */
export function labelPicture(card: LabelCard, settings: LabelSettings): LabelPicture | null {
  const own = settings.pictures[card.id];
  if (own !== undefined) return own;
  if (settings.art === "one") return settings.onePicture;
  const first = settings.art === "cards" ? card.cards.find((item) => item.image) : undefined;
  return first ? { kind: "card", id: first.id, name: first.name } : null;
}

/** The parts of an automatic label in their places. `shape` is the width of its picture divided by the height. */
export function autoDesign(card: LabelCard, settings: LabelSettings, shape: number | null): LabelDesign {
  const { width, height } = labelSize(settings);
  const band = bandHeight(settings);
  const side = 4;
  const body = height - band;
  const wide = width > height;
  const items: LabelItem[] = [];
  const picture = labelPicture(card, settings);
  const place = settings.artPlace;
  let area = { x: side, y: band + 4, width: width - side * 2, height: body - 8 };
  if (picture && place === "whole") {
    // on an upright label for sleeves a card comes out at its real size of 63 x 88 mm
    const edge = 2;
    const most = wide ? { width: width * 0.6, height: body - edge * 2 } : { width: width - edge * 2, height: body - edge * 2 };
    const ratio = shape ?? 63 / 88;
    const shown = { width: Math.min(most.width, most.height * ratio), height: Math.min(most.height, most.width / ratio) };
    const spare = body - shown.height;
    // short pictures leave room for the text above them
    const above = !wide && spare > 16;
    const box = { ...shown, x: wide ? width - edge - shown.width : (width - shown.width) / 2, y: above ? height - edge - shown.height : band + spare / 2 };
    items.push(pictureItem({ ...box, picture, crop: "card", fit: "contain" }));
    area = wide ? { ...area, width: box.x - side - 3 } : { ...area, height: above ? box.y - area.y - 2 : 0 };
  } else if (picture && place === "part") {
    const high = Math.min(width * 0.74, body * 0.55);
    const box = wide ? { x: width * 0.5, y: band, width: width * 0.5, height: body } : { x: 0, y: height - high, width, height: high };
    items.push(pictureItem({ ...box, picture }));
    area = wide ? { ...area, width: box.x - side - 3 } : { ...area, height: box.y - area.y - 2 };
  } else if (picture) items.push(pictureItem({ x: 0, y: band, width, height: body, picture }));

  // the text runs down from the band and closes up where a part is left out
  const words: LabelItem[] = [];
  const bottom = area.y + area.height;
  let y = area.y;
  const has = (part: LabelPart) => partShown(card, settings, part) && !!partText(card, settings, part).trim();
  const line = (part: LabelPart, name: string, size: number, least: number, bold: boolean, color: string, step: number) => {
    if (!has(part) || y + size > bottom) return;
    words.push(textItem({ name, text: partText(card, settings, part), x: area.x, y, width: area.width, height: Math.min(size * 1.25, bottom - y), size, least, bold, color, flow: "line" }));
    y += step;
  };
  const code = has("code");
  line("under", "Main group", 3, 2, false, SOFT, 5);
  line("code", "Code", 11, 4, true, INK, 12.5);
  line("title", "Name", code ? 5 : 8, 3, true, INK, code ? 7 : 10);
  line("count", "Number of cards", 3.2, 2, false, SOFT, 4.6);
  line("range", "First and last card", 3.2, 1.9, false, SOFT, 4.6);
  if (picture && place === "full") {
    if (words.length) items.push(shapeItem({ name: "Text background", x: 2, y: band + 2, width: width - 4, height: y - band - 1, fill: "#ffffff", opacity: 86 }));
  } else if (has("names") && bottom - y - 1.5 >= 6.6) {
    words.push(textItem({
      name: "List of the cards", text: partText(card, settings, "names"), x: area.x, y: y + 1.5, width: area.width, height: bottom - y - 1.5, size: 2.5, least: 2.1, bold: false, flow: "list", columns: area.width > 52 ? 2 : 1,
    }));
  }
  items.push(...words);

  const showBand = partShown(card, settings, "band");
  const fill = showBand && settings.band === "filled" ? card.color ?? settings.bandColor : null;
  if (fill) items.push(shapeItem({ name: "Top band", x: 0, y: 0, width, height: band, fill }));
  else if (showBand) items.push(shapeItem({ name: "Top line", x: side, y: band - 0.15, width: width - side * 2, height: 0.3, fill: INK }));
  if (has("heading")) items.push(textItem({
    name: "Text in the top band", text: partText(card, settings, "heading"), x: side, y: 0.15, width: width - side * 2, height: band, size: Math.min(6, band * 0.62), least: 2.2, color: fill ? readable(fill) : INK, valign: "middle", flow: "line",
  }));
  return { width, height, background: "#ffffff", items };
}

/** The design of an automatic label; a whole picture is measured first, because the text goes around it. */
export async function labelDesign(card: LabelCard, settings: LabelSettings): Promise<LabelDesign> {
  const picture = settings.artPlace === "whole" ? labelPicture(card, settings) : null;
  const image = picture && await loadPicture(picture, "card", false);
  return autoDesign(card, settings, image ? image.naturalWidth / image.naturalHeight : null);
}
