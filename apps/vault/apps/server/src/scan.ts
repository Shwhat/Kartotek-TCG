// ---------- scan matching: turns text read from a card photo into a card printing ----------
import type { FastifyInstance } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { bestName, buildNameIndex, matchCardText, type NameIndex, type NameMatch, type TextMatch } from "./scan-core.js";
import { priceCols } from "./price-context.js";

export { MIN_NAME_SCORE, normalize, readInfoLine, similarity } from "./scan-core.js";

export type ScanCard = {
  id: string; oracle_id: string; name: string; set_code: string; set_name: string; collector_number: string;
  rarity: string; image_url: string | null; finishes: string; released_at: string | null; flavor_name: string | null; lang: string;
};
export type ScanMatch = TextMatch<ScanCard>;

const CARD_COLUMNS = "id, oracle_id, name, set_code, set_name, collector_number, rarity, image_url, finishes, released_at, promo_types, lang, custom, flavor_name";
// newest first; regular printings before promos and variants
const NEWEST = "ORDER BY removed, lang != 'en', released_at IS NULL, released_at DESC, promo, variation, length(collector_number), collector_number";

/** An in-memory index of card names (and front face names), rebuilt when the card database changes. */
export class NameMatcher {
  private index: NameIndex | null = null;
  constructor(private readonly database: DatabaseSync) {}

  load(): NameIndex {
    const stamp = this.database.prepare(
      "SELECT (SELECT COUNT(*) FROM cards) AS count, (SELECT value FROM catalog_metadata WHERE key = 'updated_at') AS updated",
    ).get();
    const key = `${String(stamp?.count)}:${String(stamp?.updated)}`;
    if (this.index?.key === key) return this.index;
    this.index = buildNameIndex(key, this.database.prepare("SELECT DISTINCT name, flavor_name, printed_name, lang FROM cards WHERE custom = 0 ORDER BY lang != 'en'").all() as Array<{ name: unknown; flavor_name: unknown; printed_name: unknown; lang: unknown }>);
    return this.index;
  }

  /** The closest card name to any of the lines, with a score from 0 to 1. */
  best(lines: string[]): NameMatch | null {
    return bestName(this.load(), lines);
  }
}

export function matchScan(database: DatabaseSync, matcher: NameMatcher, lines: string[], info: string): ScanMatch {
  const marks = (values: string[]) => values.map(() => "?").join(",");
  return matchCardText<ScanCard>({
    names: () => matcher.load(),
    hasSet: (code) => !!database.prepare("SELECT 1 FROM cards WHERE set_code = ? LIMIT 1").get(code),
    numbered: (sets, numbers) => database.prepare(
      `SELECT ${CARD_COLUMNS} FROM cards WHERE set_code IN (${marks(sets)}) AND collector_number IN (${marks(numbers)}) ${NEWEST}`,
    ).all(...sets, ...numbers) as ScanCard[],
    named: (name) => database.prepare(`SELECT ${CARD_COLUMNS} FROM cards WHERE name = ? AND custom = 0 ${NEWEST}`).all(name) as ScanCard[],
  }, lines, info);
}

const textList = (value: unknown, count: number, length: number): string[] | null =>
  Array.isArray(value) && value.length <= count && value.every((item) => typeof item === "string" && item.length <= length) ? value as string[] : null;

export function registerScanRoutes(app: FastifyInstance, database: DatabaseSync) {
  const matcher = new NameMatcher(database);

  app.post<{ Body: { lines?: unknown; info?: unknown } }>("/api/scan/match", async (request, reply) => {
    const lines = textList(request.body?.lines ?? [], 8, 120);
    const info = request.body?.info ?? "";
    if (!lines || typeof info !== "string" || info.length > 300) {
      return reply.code(400).send({ error: "Send up to 8 text lines of 120 characters and an info line of 300 characters" });
    }
    return matchScan(database, matcher, lines, info);
  });

  app.get<{ Params: { cardId: string } }>("/api/cards/:cardId/printings", async (request, reply) => {
    const card = database.prepare("SELECT oracle_id FROM cards WHERE id = ?").get(request.params.cardId);
    if (!card) return reply.code(404).send({ error: "Card printing not found" });
    return database.prepare(
      `SELECT ${CARD_COLUMNS}, promo, variation, ${priceCols("cards")} FROM cards WHERE oracle_id = ? AND (removed = 0 OR id = ?) ${NEWEST}`,
    ).all(String(card.oracle_id), request.params.cardId);
  });
}
