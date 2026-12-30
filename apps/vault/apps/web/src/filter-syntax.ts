// ---------- the search fields and the filter boxes, kept in step: a box writes its search term, and a term a box can
// show fills that box. Each field (the search box is Filters.query, Advanced search is Filters.syntax) keeps only the
// words no box can show, exactly as they were typed. ----------
import { SPECIAL_FOILS } from "../../server/src/foil-types";
import { searchColors, searchRarity } from "../../server/src/search-expression";
import { type Currency, type Filters, FORMATS } from "./types";

type Term = { negative: boolean; key: string; operator: string; value: string };
type Found = Partial<Filters>;
/** One box, or boxes that share a term. */
type Box = {
  keys: Array<keyof Filters>;
  /** What the term sets, or null when these boxes cannot show it next to what was already found. */
  read: (term: Term, found: Found, before: Filters) => Found | null;
  write: (filters: Found) => string[];
};

export const quoted = (value: string) => (/[\s"()]/.test(value) ? `"${value.replace(/"/g, "")}"` : value);

const KEYS: Record<string, string> = {
  s: "set", e: "set", edition: "set", cmc: "mv", manavalue: "mv", f: "legal", format: "legal", type: "t", oracle: "o", rarity: "r",
  color: "c", artist: "a", keyword: "kw", power: "pow", toughness: "tou", atag: "art", function: "role", otag: "role",
};
const FRAMES = ["fullart", "borderless", "showcase", "extendedart", "promo"];

const single = (key: keyof Filters, term: string, show: (value: string) => string | null = (value) => value, write = term): Box => ({
  keys: [key],
  read: ({ negative, key: name, operator, value }, found) => {
    if (negative || name !== term || operator !== ":" || found[key]) return null;
    const shown = show(value);
    return shown ? { [key]: shown } : null;
  },
  write: (filters) => (filters[key]?.trim() ? [`${write}:${quoted(filters[key].trim())}`] : []),
});
const among = (list: readonly string[]) => (value: string) => (list.includes(value.toLowerCase()) ? value.toLowerCase() : null);

const range = (term: string, min: keyof Filters, max: keyof Filters, valid: RegExp, most = Infinity): Box => ({
  keys: [min, max],
  read: ({ negative, key, operator, value }, found) => {
    if (negative || key !== term || !valid.test(value) || Number(value) > most) return null;
    if (operator === ">=") return found[min] ? null : { [min]: value };
    if (operator === "<=") return found[max] ? null : { [max]: value };
    return (operator === ":" || operator === "=") && !found[min] && !found[max] ? { [min]: value, [max]: value } : null;
  },
  write: (filters) => {
    const [low, high] = [min, max].map((key) => {
      const value = filters[key]?.trim();
      return value && valid.test(value) ? String(Number(value)) : "";
    });
    if (low && low === high) return [`${term}:${low}`];
    return [...(low ? [`${term}>=${low}`] : []), ...(high ? [`${term}<=${high}`] : [])];
  },
});

const NUMBER = /^\d+(\.\d+)?$/;
const YEAR = /^\d{4}$/;

const boxes = (currency: Currency): Box[] => [
  // Type and Creature type are both read from the type line, so they share t:
  {
    keys: ["type", "creature"],
    read: ({ negative, key, operator, value }, found, before) => {
      if (negative || key !== "t" || operator !== ":") return null;
      const own = before.creature.trim() && (!before.type.trim() || (value === before.creature.trim() && value !== before.type.trim()));
      const order = own ? ["creature", "type"] as const : ["type", "creature"] as const;
      const free = order.find((box) => !found[box]);
      return free ? { [free]: value } : null;
    },
    write: (filters) => [filters.type, filters.creature].flatMap((value) => (value?.trim() ? [`t:${quoted(value.trim())}`] : [])),
  },
  { ...single("set", "set"), write: (filters) => (filters.set?.trim() ? [`set:${quoted(filters.set.trim().toLowerCase())}`] : []) },
  { ...single("color", "c", (value) => { const colors = searchColors(value); return colors?.length === 1 ? colors : null; }),
    write: (filters) => (filters.color ? [`c:${filters.color.toLowerCase()}`] : []) },
  single("rarity", "r", (value) => among(["common", "uncommon", "rare", "mythic"])(searchRarity(value))),
  single("format", "legal", among(FORMATS.filter((format) => format !== "casual")), "f"),
  single("name", "name"),
  single("text", "o"),
  single("keyword", "kw"),
  single("artist", "a"),
  single("art", "art"),
  single("role", "role"),
  range("pow", "powMin", "powMax", /^-?\d+(\.\d+)?$/),
  range("tou", "touMin", "touMax", /^-?\d+(\.\d+)?$/),
  range(currency, "priceMin", "priceMax", NUMBER, 1_000_000),
  single("made", "is", among(["foil", "etched", "nonfoil"])),
  single("foilType", "is", among(Object.keys(SPECIAL_FOILS))),
  single("frame", "is", (value) => among(FRAMES)(value.toLowerCase() === "full" ? "fullart" : value)),
  range("year", "yearMin", "yearMax", YEAR),
  {
    keys: ["owned"],
    read: ({ negative, key, operator, value }, found) => {
      if ((key !== "is" && key !== "not") || operator !== ":" || value.toLowerCase() !== "owned" || found.owned) return null;
      return { owned: (key === "not") !== negative ? "notowned" : "owned" };
    },
    write: (filters) => (filters.owned ? [filters.owned === "owned" ? "is:owned" : "-is:owned"] : []),
  },
  range("mv", "mvMin", "mvMax", NUMBER, 100),
];

/** Splits a search at the spaces outside quotes and groups. broken: a quote or group is not closed, or closes too often. */
function split(text: string): { pieces: string[]; broken: boolean; or: boolean } {
  const pieces: string[] = [];
  let piece = "";
  let quote = false;
  let depth = 0;
  let stray = false;
  for (const char of text) {
    if (char === '"') quote = !quote;
    else if (!quote && char === "(") depth += 1;
    else if (!quote && char === ")") { depth -= 1; if (depth < 0) stray = true; }
    if (!quote && depth <= 0 && /\s/.test(char)) {
      if (piece) pieces.push(piece);
      piece = "";
    } else piece += char;
  }
  if (piece) pieces.push(piece);
  const or = pieces.some((item) => item.toLowerCase() === "or");
  // alternatives belong together, so no single term can move to a box
  return { pieces: pieces.length && (or || stray) ? [text.trim()] : pieces, broken: quote || depth !== 0 || stray, or };
}

function term(piece: string): Term | null {
  const parts = /^(-?)([a-z]+)(>=|<=|!=|>|<|=|:)(?:"([^"]+)"|([^"()\/][^"()]*))$/i.exec(piece);
  const value = (parts?.[4] ?? parts?.[5] ?? "").trim();
  if (!parts || !value || value.startsWith("/")) return null;
  const key = parts[2]!.toLowerCase();
  return { negative: !!parts[1], key: KEYS[key] ?? key, operator: parts[3]!, value };
}

function parse(text: string, before: Filters, currency: Currency) {
  const list = boxes(currency);
  const found: Found = {};
  const { pieces, broken, or } = split(text);
  const owners = pieces.map((piece) => {
    const read = or ? null : term(piece);
    if (!read) return null;
    for (const box of list) {
      const change = box.read(read, found, before);
      if (change) { Object.assign(found, change); return box; }
    }
    return null;
  });
  return { list, found, pieces, owners, broken, or, rest: pieces.filter((_, index) => !owners[index]).join(" ") };
}

/** The fields that take search terms. */
type Field = "query" | "syntax";

/** What typing this text changes: every box it can fill (the others are emptied) and the terms left for the field. */
export function readSyntax(text: string, before: Filters, currency: Currency = "usd", field: Field = "syntax"): Partial<Filters> {
  const { list, found, rest } = parse(text, before, currency);
  const empty = Object.fromEntries(list.flatMap((box) => box.keys.map((key) => [key, ""]))) as Partial<Filters>;
  return { ...empty, ...found, [field]: rest };
}

/**
 * The text of the field for these filters. typed is what was last typed there: it stays as it is while it says the
 * same as the filters, and otherwise only the terms of changed boxes are replaced, removed or added.
 */
export function showSyntax(filters: Filters, currency: Currency = "usd", typed = "", field: Field = "syntax"): string {
  let read = parse(typed, filters, currency);
  if (read.rest !== filters[field]) {
    // the field was changed from elsewhere (cleared, another view): start from the terms no box shows
    const list = read.list;
    const { broken, or } = split(filters[field]);
    const pieces = filters[field].trim() ? [filters[field].trim()] : [];
    read = { list, found: {}, pieces, owners: pieces.map(() => null), broken, or, rest: filters[field] };
    typed = filters[field];
  }
  const { list, found, pieces, owners, broken, or } = read;
  const words = new Map(list.map((box) => [box, box.write(filters)]));
  const changed = new Set(list.filter((box) => words.get(box)!.join(" ") !== box.write(found).join(" ")));
  if (!changed.size) return typed;
  const placed = new Set<Box>();
  const kept = pieces.flatMap((piece, index) => {
    const box = owners[index];
    if (!box || !changed.has(box)) return [piece];
    if (placed.has(box)) return [];
    placed.add(box);
    return words.get(box)!;
  });
  const added = [...changed].filter((box) => !placed.has(box)).flatMap((box) => words.get(box)!);
  if (!added.length) return kept.join(" ");
  if (or && !broken) return [`(${kept.join(" ")})`, ...added].join(" ");
  // a quote or group still being typed would swallow what comes after it
  return (broken ? [...added, ...kept] : [...kept, ...added]).join(" ");
}
