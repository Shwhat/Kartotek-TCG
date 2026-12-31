// A benchmark row represents one printing, finish and language. Quantity affects sampling.
export type Owned = {
  id: string;
  oracle_id: string;
  name: string;
  set_code: string;
  collector_number: string;
  image_url: string | null;
  quantity: number;
  foil: number;
  language: string;
  type_line: string;
  collection_id: string;
  collection_name: string;
  library: { locations: { label: string; quantity: number }[] };
  proxy?: boolean;
  custom?: boolean | number;
  removed?: boolean;
  art_ids?: string | null;
  frame?: string;
  frame_effects?: string;
  full_art?: number;
  border_color?: string;
  double_faced?: number;
  benchmark_symbol?: string | null;
};
export type Profile = "representative" | "challenge";
export type PickRow = {
  key: string;
  id: string;
  oracle: string;
  name: string;
  set: string;
  number: string;
  image: string | null;
  finish: number;
  language: string;
  places: string[];
  quantity: number;
  tags: string[];
  art: string[];
  symbol?: string | null;
};
export const conditions = ["Even light", "Angled light", "Low light"];
export const goals: Record<string, number> = {
  "Same art, different sets": 15,
  "Different art, same card": 10,
  "Similar numbers": 5,
  "Previous error": 10,
  "Double-faced": 5,
  Borderless: 8,
  Showcase: 5,
  "Extended art": 5,
  "Full art": 5,
  "Old frame": 8,
  "Modern frame": 10,
  Foil: 10,
  Etched: 5,
  "Non-English": 5,
  "Basic land": 8,
  Token: 5,
  "Dark artwork": 5,
  "Light artwork": 5,
  "Similar pictures": 5,
};
export type Visual = { light: number; signature: string };
const tag = (row: PickRow, name: string) => {
  if (!row.tags.includes(name)) row.tags.push(name);
};

export function inventory(entries: Owned[], misses: Set<string>, visuals: Map<string, Visual> = new Map()) {
  const rows = new Map<string, PickRow>();
  const byArt = new Map<string, PickRow>(),
    byName = new Map<string, PickRow>();
  const byNumber = new Map<string, PickRow>(),
    byPicture = new Map<string, PickRow>();
  const pairs = new Map<string, [PickRow, PickRow][]>();
  function pair(a: PickRow, b: PickRow, reason: string) {
    tag(a, reason);
    tag(b, reason);
    if (!pairs.has(reason)) pairs.set(reason, []);
    pairs.get(reason)!.push([a, b]);
  }
  for (const e of entries) {
    if (e.proxy || e.custom || e.removed || !e.oracle_id || !e.id || !(e.quantity > 0)) continue;
    const key = JSON.stringify([e.id, e.foil, e.language]);
    const places = e.library.locations.filter((p) => p.quantity > 0).map((p) => e.collection_name + " · " + p.label);
    if (!places.length) places.push(e.collection_name);
    const existing = rows.get(key);
    if (existing) {
      existing.quantity += e.quantity;
      existing.places = [...new Set([...existing.places, ...places])];
      continue;
    }
    const row: PickRow = {
      key,
      id: e.id,
      oracle: e.oracle_id,
      name: e.name,
      set: e.set_code,
      number: e.collector_number,
      image: e.image_url,
      finish: e.foil,
      language: e.language,
      quantity: e.quantity,
      places,
      tags: [],
      art: e.art_ids?.split(",").filter(Boolean) ?? [],
      symbol: e.benchmark_symbol,
    };
    rows.set(key, row);
    if (misses.has(e.id)) tag(row, "Previous error");
    if (e.foil === 1) tag(row, "Foil");
    if (e.foil === 2) tag(row, "Etched");
    if (e.language.toLowerCase() !== "en") tag(row, "Non-English");
    if (/basic .*land/i.test(e.type_line)) tag(row, "Basic land");
    if (/\btoken\b/i.test(e.type_line)) tag(row, "Token");
    if (e.double_faced) tag(row, "Double-faced");
    if (e.full_art) tag(row, "Full art");
    if (e.border_color === "borderless") tag(row, "Borderless");
    if (e.frame_effects?.includes("showcase")) tag(row, "Showcase");
    if (e.frame_effects?.includes("extendedart")) tag(row, "Extended art");
    if (e.frame) tag(row, ["1993", "1997"].includes(e.frame) ? "Old frame" : "Modern frame");
    const visual = visuals.get(row.id);
    if (visual) {
      if (visual.light < 80) tag(row, "Dark artwork");
      if (visual.light > 175) tag(row, "Light artwork");
      const other = byPicture.get(visual.signature);
      if (other && other.oracle !== row.oracle) pair(other, row, "Similar pictures");
      else if (!other) byPicture.set(visual.signature, row);
    }
    for (const art of row.art) {
      const other = byArt.get(art);
      if (other && other.set !== row.set) pair(other, row, "Same art, different sets");
      else if (!other) byArt.set(art, row);
    }
    if (row.art.length) {
      const other = byName.get(row.oracle);
      if (other && !row.art.some((a) => other.art.includes(a))) pair(other, row, "Different art, same card");
      else if (!other) byName.set(row.oracle, row);
    }
    if (/^\d{2,}$/.test(row.number)) {
      const prefix = row.set + ":" + row.number.slice(0, -1);
      const other = byNumber.get(prefix);
      if (other && other.number !== row.number) pair(other, row, "Similar numbers");
      else if (!other) byNumber.set(prefix, row);
    }
  }
  return { rows: [...rows.values()], pairs };
}

export function plan(pool: ReturnType<typeof inventory>, profile: Profile, requested: number, seed: number) {
  const n = Math.min(requested, pool.rows.length);
  if (!Number.isInteger(n) || n < 1) return [];
  let state = seed >>> 0;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 1) / 4294967297;
  }
  const order = pool.rows
    .map((row) => ({ row, score: -Math.log(random()) / (profile === "representative" ? row.quantity : 1) }))
    .sort((a, b) => a.score - b.score);
  const chosen = new Set<PickRow>();
  const counts = new Map<string, number>();
  function add(row: PickRow) {
    if (chosen.size >= n || chosen.has(row)) return;
    chosen.add(row);
    for (const key of row.tags) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (profile === "challenge") {
    const lists = new Map<string, PickRow[]>();
    for (const { row } of order)
      for (const key of row.tags) {
        if (!lists.has(key)) lists.set(key, []);
        lists.get(key)!.push(row);
      }
    const categories = Object.keys(goals)
      .filter((key) => lists.has(key))
      .sort((a, b) => lists.get(a)!.length - lists.get(b)!.length);
    const queues = new Map([...pool.pairs].map(([k, v]) => [k, v.slice()]));
    let before = -1;
    while (chosen.size < n && before !== chosen.size) {
      before = chosen.size;
      for (const key of categories) {
        if ((counts.get(key) ?? 0) >= Math.ceil((n * goals[key]!) / 100)) continue;
        const pairs = queues.get(key);
        if (pairs) {
          while (pairs.length) {
            const [a, b] = pairs.pop()!;
            const cost = Number(!chosen.has(a)) + Number(!chosen.has(b));
            if (!cost || cost + chosen.size > n) continue;
            add(a);
            add(b);
            break;
          }
        } else {
          const list = lists.get(key)!;
          while (list.length && chosen.has(list[list.length - 1]!)) list.pop();
          if (list.length) add(list.pop()!);
        }
      }
    }
  }
  for (const { row } of order) add(row);
  return [...chosen];
}

export function replacement(cards: PickRow[], index: number, pool: PickRow[], excluded: string[]) {
  const skip = new Set([...cards.map((c) => c.key), ...excluded]);
  const current = cards[index]!;
  let best: PickRow | undefined,
    score = -1;
  for (const row of pool) {
    if (skip.has(row.key)) continue;
    const similarity =
      row.tags.filter((key) => current.tags.includes(key)).length + (row.art.some((a) => current.art.includes(a)) ? 3 : 0);
    if (similarity > score) {
      best = row;
      score = similarity;
    }
  }
  return best;
}
