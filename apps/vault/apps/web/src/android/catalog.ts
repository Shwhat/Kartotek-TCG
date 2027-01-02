// ---------- the compact card catalog kept on the phone: offline search, card lookup and scan matching ----------
// It holds every printing, so reading it takes seconds on a phone. The app reaches it through catalog-client.ts, which runs it in a worker.
import { buildNameIndex, matchCardText, normalize, type NameIndex, type TextMatch } from "../../../server/src/scan-core";
import { isSearchVisibility, recentlyAdded, visiblePrinting, type SearchVisibility } from "../../../server/src/search-visibility";
import type { Card, Currency, SearchSort } from "../types";
import { plainWords, sortFound } from "../search-sort";
import { compileQuery, type QueryCard } from "../query-match";
import { searchSetName } from "../../../server/src/search-expression";
import { idbGet, idbSet } from "./idb";
import { OfflineError } from "./errors";

export type CompactCard = Card & {
  oracle_id: string; color_identity: string; finishes: string; flavor_name: string | null; printed_name?: string | null; promo: number; variation: number; released_at: string | null; added_on?: string | null;
};
type Stored = { version: string; fields: string[]; rows: unknown[][]; formats?: string[] };
/** The cards by name and by set, for scan matching. */
type Groups = { byName: Map<string, CompactCard[]>; bySet: Map<string, CompactCard[]> };
type Loaded = { version: string; cards: CompactCard[]; byId: Map<string, CompactCard>; names: NameIndex | null; groups: Groups | null; formats: string[]; promoTypes: Set<string> };

let loaded: Loaded | null = null;
let loading: Promise<Loaded | null> | null = null;

function expand(stored: Stored): Loaded {
  const cards = stored.rows.map((row) => {
    const card: Record<string, unknown> = {};
    stored.fields.forEach((field, index) => { card[field] = row[index] ?? null; });
    if (!("oracle_text" in card)) card.oracle_text = null;
    return card as CompactCard;
  });
  const promoTypes = new Set(cards.flatMap((card) => String(card.promo_types ?? "").toLowerCase().split(",").filter(Boolean)));
  return { version: stored.version, cards, byId: new Map(cards.map((card) => [card.id, card])), names: null, groups: null, formats: stored.formats ?? [], promoTypes };
}

/** The catalog on the phone, read into memory once. Null until the first download. */
export function catalog(): Promise<Loaded | null> {
  if (loaded) return Promise.resolve(loaded);
  const reading = loading ??= idbGet<Stored>("meta", "catalog").then((stored) => {
    const next = stored ? expand(stored) : null;
    // a newer catalog may have been stored while this one was read
    if (loading === reading) {
      loaded = next;
      loading = null;
    }
    return next;
  });
  return reading;
}

const read = <T>(body: ArrayBuffer) => JSON.parse(new TextDecoder().decode(body)) as T;

/** Keeps a downloaded catalog. It is read into memory when something needs it: online, the server answers searches. */
export async function storeCatalog(body: ArrayBuffer): Promise<void> {
  const stored = read<Stored>(body);
  if (!stored.version || !Array.isArray(stored.fields) || !stored.fields.includes("id") ||
      !Array.isArray(stored.rows) || stored.rows.some(row => !Array.isArray(row) || row.length !== stored.fields.length))
    throw new Error("Incomplete phone catalog.");
  await idbSet("meta", "catalog", stored);
  await idbSet("meta", "catalogVersion", stored.version);
  loaded = null;
  loading = null;
}

async function needCatalog(): Promise<Loaded> {
  const current = await catalog();
  if (!current) throw new OfflineError("The card list is not on this phone yet. Connect to the server once to download it.");
  return current;
}

/** Keeps downloaded rulings. */
export async function storeRulings(body: ArrayBuffer): Promise<void> {
  const stored = read<{ version: string; rulings: Record<string, Array<[string, string]>> }>(body);
  await idbSet("meta", "rulings", stored.rulings);
  await idbSet("meta", "rulingsVersion", stored.version);
  rulings = null;
}

let rulings: Record<string, Array<[string, string]>> | null = null;
/** A card's rulings from the copy on the phone. */
export async function rulingsOf(id: string): Promise<Array<{ date: string; text: string }>> {
  rulings ??= (await idbGet<Record<string, Array<[string, string]>>>("meta", "rulings")) ?? {};
  const card = await compactCard(id);
  return card ? (rulings[card.oracle_id] ?? []).map(([date, text]) => ({ date, text })) : [];
}

export async function compactCard(id: string): Promise<CompactCard | null> {
  return (await catalog())?.byId.get(id) ?? null;
}

/** The newest printing of a card by its name, or by the name of its front. */
export async function cardNamed(text: string): Promise<{ id: string; name: string; image_url: string | null } | null> {
  const name = text.trim().toLowerCase();
  const card = ((await catalog())?.cards ?? []).filter((item) => item.name.toLowerCase() === name || item.name.toLowerCase().startsWith(`${name} // `))
    .sort((a, b) => (b.released_at ?? "").localeCompare(a.released_at ?? ""))[0];
  return card ? { id: card.id, name: card.name, image_url: card.image_url } : null;
}

const newest = (a: CompactCard, b: CompactCard) =>
  Number((a.lang || "en") !== "en") - Number((b.lang || "en") !== "en") || (b.released_at ?? "").localeCompare(a.released_at ?? "") || a.promo - b.promo || a.variation - b.variation ||
  a.collector_number.length - b.collector_number.length || a.collector_number.localeCompare(b.collector_number);

/** The oracle ids of the cards the account owns, from the copy of All collections kept on the phone (for is:owned). */
async function ownedOnPhone(): Promise<Set<string> | null> {
  for (const url of ["/api/library/cards", "/api/library/cards?wishlists=1"]) {
    const rows = await idbGet<Array<{ oracle_id?: string; proxy?: boolean | number; collection_kind?: string }>>("cache", url).catch(() => undefined);
    if (Array.isArray(rows)) return new Set(rows.filter((row) => !row.proxy && row.collection_kind !== "wishlist").map((row) => String(row.oracle_id ?? "")).filter(Boolean));
  }
  return null;
}

/**
 * Card search on the phone (0.17.0): the full search syntax, read with the server's rules (query-match.ts), with the
 * filters from the Filters panel.
 */
export async function searchCards(params: URLSearchParams): Promise<Card[] | { total: number; cards: Card[] }> {
  if (params.get("scryfall")) throw new Error("Searching Scryfall needs a connection to the server.");
  const { cards, formats, promoTypes } = await needCatalog();
  const query = params.get("q") ?? "";
  let visibility: SearchVisibility | undefined;
  const requestedVisibility = params.get("visibility");
  if (requestedVisibility !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(requestedVisibility) as unknown;
    } catch {
      throw new Error("Invalid visibility settings");
    }
    if (!isSearchVisibility(parsed)) throw new Error("Invalid visibility settings");
    visibility = parsed;
  }
  const matches = compileQuery(query, { formats, promoTypes, owned: /\b(is|not):owned\b/i.test(query) ? await ownedOnPhone() : null });
  const format = params.get("format")?.trim();
  const legal = compileQuery(format ? `f:${format}` : "", { formats });
  const words = normalize(plainWords(query)).split(" ").filter(Boolean);
  const color = params.get("color")?.toUpperCase();
  const type = params.get("type")?.trim().toLowerCase();
  const set = params.get("set")?.trim().toLowerCase();
  const rarity = params.get("rarity")?.trim().toLowerCase();
  const min = params.get("mvMin") ? Number(params.get("mvMin")) : null;
  const max = params.get("mvMax") ? Number(params.get("mvMax")) : null;
  const limit = Math.min(100, Number(params.get("limit") ?? 40) || 40);
  const offset = Math.max(0, Number(params.get("offset") ?? 0) || 0);
  const paged = params.get("paged") === "1";
  const grouped = params.get("group") === "1";
  const sort = (params.get("sort") ?? "best") as SearchSort;
  const sorting = paged && (sort !== "best" || words.length > 0);
  const found: Card[] = [];
  const groups = new Map<string, { card: CompactCard; count: number }>();
  let total = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const card of cards) {
    if (visibility && (!recentlyAdded(card, visibility, today) || !visiblePrinting(card, visibility, query))) continue;
    if (set && card.set_code !== set && !(searchSetName(set) && card.set_name.toLowerCase().includes(set))) continue;
    if (!legal(card as unknown as QueryCard)) continue;
    if (rarity && card.rarity !== rarity) continue;
    if (color && !card.colors.includes(color)) continue;
    if (type && !card.type_line.toLowerCase().includes(type)) continue;
    if (min !== null && (card.mana_value ?? 0) < min) continue;
    if (max !== null && (card.mana_value ?? 0) > max) continue;
    if (!matches(card as unknown as QueryCard)) continue;
    if (grouped) {
      const current = groups.get(card.oracle_id);
      if (!current) groups.set(card.oracle_id, { card, count: 1 });
      else {
        current.count += 1;
        const previous = current.card;
        const rank = Number(card.lang !== "en") - Number(previous.lang !== "en")
          || (card.promo ?? 0) - (previous.promo ?? 0)
          || (card.variation ?? 0) - (previous.variation ?? 0)
          || (previous.released_at ?? "").localeCompare(card.released_at ?? "");
        if (rank < 0) current.card = card;
      }
      continue;
    }
    total += 1;
    if (sorting) found.push(card);
    else if (total > offset && found.length < limit) found.push(card);
    else if (!paged && found.length >= limit) break;
  }

  if (grouped) {
    const cards = [...groups.values()].map(({ card, count }) => ({ ...card, printings: count }));
    const ordered = sorting ? sortFound(cards, sort, query, "usd") : cards;
    const page = ordered.slice(offset, offset + limit);
    return paged ? { total: cards.length, cards: page } : page;
  }
  if (sorting) {
    const currency: Currency = "usd";
    return { total, cards: sortFound(found, sort, params.get("q") ?? "", currency).slice(offset, offset + limit) };
  }
  return paged ? { total, cards: found } : found;
}

/** Match all local printings for collection and deck filters. */
export async function matchCards(params: URLSearchParams): Promise<{ ids: string[] }> {
  if (params.get("scryfall")) throw new Error("Searching Scryfall needs a connection to the server.");
  const { cards, formats, promoTypes } = await needCatalog();
  const query = params.get("q") ?? "";
  if (!query.trim() || query.length > 400) throw new Error("Invalid card search");
  const matches = compileQuery(query, { formats, promoTypes, owned: /\b(is|not):owned\b/i.test(query) ? await ownedOnPhone() : null });
  return { ids: cards.filter((card) => matches(card as unknown as QueryCard)).map((card) => card.id) };
}

/** Every printing of the card's name, newest first. */
export async function printingsOf(id: string): Promise<CompactCard[]> {
  const { cards, byId } = await needCatalog();
  const card = byId.get(id);
  if (!card) return [];
  return cards.filter((other) => other.oracle_id === card.oracle_id).sort(newest);
}

function groupsOf(current: Loaded): Groups {
  if (current.groups) return current.groups;
  const byName = new Map<string, CompactCard[]>();
  const bySet = new Map<string, CompactCard[]>();
  const put = (map: Map<string, CompactCard[]>, key: string, card: CompactCard) => {
    const list = map.get(key);
    if (list) list.push(card); else map.set(key, [card]);
  };
  for (const card of current.cards) {
    put(byName, card.name, card);
    put(bySet, card.set_code, card);
  }
  return (current.groups = { byName, bySet });
}

/** The server's scan matching rules (apps/server/src/scan-core.ts) against the catalog on the phone. */
export async function matchOnPhone(lines: string[], info: string): Promise<TextMatch<CompactCard>> {
  const current = await needCatalog();
  const { byName, bySet } = groupsOf(current);
  return matchCardText<CompactCard>({
    names: () => (current.names ??= buildNameIndex(current.version, [...current.cards].sort((a, b) => Number((a.lang || "en") !== "en") - Number((b.lang || "en") !== "en")))),
    hasSet: (code) => bySet.has(code),
    numbered: (sets, numbers) => sets.flatMap((code) => (bySet.get(code) ?? []).filter((card) => numbers.includes(card.collector_number))).sort(newest),
    named: (name) => (byName.get(name) ?? []).filter((card) => !card.custom).sort(newest),
  }, lines, info);
}

/** For tests: replaces the catalog in memory. */
export function setCatalogForTest(stored: Stored | null) {
  loaded = stored ? expand(stored) : null;
}

/** Suggestions offline: card names from the catalog on the phone, other lists from the copy kept of /api/catalog/lists. */
export async function suggestOnPhone(params: URLSearchParams, lists: Record<string, string[]> | undefined): Promise<string[]> {
  const term = (params.get("q") ?? "").trim().toLowerCase();
  const limit = Math.min(20, Math.max(1, Number(params.get("limit")) || 10));
  if (!term) return [];
  const list = params.get("list") ?? "names";
  const items = list === "names" ? [...new Set((await catalog())?.cards.map((card) => card.name) ?? [])] : lists?.[list] ?? [];
  const starts = items.filter((item) => item.toLowerCase().startsWith(term));
  const holds = items.filter((item) => !item.toLowerCase().startsWith(term) && item.toLowerCase().includes(term));
  return [...starts.sort((a, b) => a.length - b.length || a.localeCompare(b)), ...holds].slice(0, limit);
}
