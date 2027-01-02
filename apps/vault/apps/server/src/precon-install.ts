import type { DatabaseSync } from "node:sqlite";

const sections = {
  commander: "commander", mainBoard: "main", sideBoard: "sideboard",
  planes: "planes", schemes: "schemes", displayCommander: "displayCommander",
} as const;
export type ListedCard = {
  uuid?: string; scryfallId: string; setCode: string; number: string; count: number;
  foil: boolean; etched?: boolean; zone?: typeof sections[keyof typeof sections];
};
type Row = Record<string, unknown>;
const key = (code: string, name: string) => JSON.stringify([code.toUpperCase(), name]);

// Keep only the compact set deck lines while streaming. Never resolve a forward
// reference against a previous week's UUID table.
export class PreconBatch {
  private decks = new Map<string, Row | null>();
  private ids = new Map<string, string>();
  printing(uuid: string, id: string) {
    if (this.ids.has(uuid) && this.ids.get(uuid) !== id) id = "";
    this.ids.set(uuid, id);
  }
  set(code: string, decks: unknown) {
    if (!Array.isArray(decks)) return;
    for (const deck of decks) {
      if (typeof deck?.name !== "string") continue;
      const id = key(String(deck.code ?? code), deck.name);
      this.decks.set(id, this.decks.has(id) ? null : deck);
    }
  }
  // Called inside the final transaction, after the stream has ended successfully.
  activate(db: DatabaseSync) {
    const find = db.prepare("SELECT set_code, collector_number, finishes FROM cards WHERE id=? AND custom=0");
    const put = db.prepare("UPDATE sealed_decks SET cards=coalesce(?,cards), issues=?, pending_list=? WHERE code=? AND name=? AND file_name=?");
    for (const row of db.prepare("SELECT code,name,file_name FROM sealed_decks").all()) {
      const code = String(row.code), name = String(row.name), file = String(row.file_name);
      const source = this.decks.get(key(code,name));
      const problems: string[] = [];
      const lines: ListedCard[] = [];
      if (!source || (source.fileName && source.fileName !== file)) problems.push("Missing or ambiguous list");
      else for (const [field, zone] of Object.entries(sections)) {
        const group = source[field] ?? [];
        if (!Array.isArray(group)) { problems.push(field); continue; }
        for (const item of group) {
          const uuid = item?.uuid;
          const id = this.ids.get(uuid);
          const card = id && find.get(id);
          const foil = item?.isFoil === true;
          const finishes = card ? String(card.finishes).split(",") : [];
          // The bulk line has one foil bit. Only infer etched if regular foil is impossible.
          const etched = !finishes.includes("foil") && finishes.includes("etched") && (foil || finishes.length === 1);
          if (!card || !Number.isSafeInteger(item.count) || item.count < 1 ||
              (item.isFoil !== undefined && typeof item.isFoil !== "boolean") ||
              (!etched && !finishes.includes(foil ? "foil" : "nonfoil"))) {
            problems.push(zone + " " + String(uuid));
            continue;
          }
          lines.push({ uuid, scryfallId: id, setCode: String(card.set_code), number: String(card.collector_number), count: item.count, foil, etched, zone });
        }
      }
      if (!problems.length && !lines.some(l => l.zone === "main" || l.zone === "commander")) problems.push("No playable cards");
      put.run(problems.length ? null : JSON.stringify(lines), JSON.stringify(problems), problems.length && source ? JSON.stringify(Object.fromEntries(Object.keys(sections).map(k => [k,source[k]]))) : null, code, name, file);
    }
  }
}

export function deckCoverage(db: DatabaseSync) {
  const row = db.prepare(`SELECT count(*) catalog, count(cards) installed,
    count(*) FILTER (WHERE cards IS NOT NULL AND issues='[]') resolved,
    coalesce(sum(json_array_length(issues)),0) unresolved,
    coalesce(sum(length(cast(cards AS blob))),0) bytes FROM sealed_decks`).get()!;
  return { catalog: Number(row.catalog), installed: Number(row.installed), resolved: Number(row.resolved),
    unresolved: Number(row.unresolved), bytes: Number(row.bytes) };
}
