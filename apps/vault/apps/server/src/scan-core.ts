// ---------- scan matching rules shared by the server and the Android app (no database or browser code) ----------

export const MIN_NAME_SCORE = 0.72;

/** Lower case letters, digits and single spaces only. */
export function normalize(text: string): string {
  return text.replace(/ß/g, "ss").replace(/æ/gi, "ae").replace(/œ/gi, "oe").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (!longest) return 0;
  return 1 - distance(a, b) / longest;
}

function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length]!;
}

export const trigrams = (text: string) => {
  const padded = `  ${text} `;
  const set = new Set<string>();
  for (let index = 0; index < padded.length - 2; index++) set.add(padded.slice(index, index + 3));
  return set;
};

// flavor: the flavor name a title came from, so the printing that carries it can be chosen
// language: the language of a name printed in another language than English
export type NameIndex = { key: string; names: string[]; normal: string[]; full: string[]; flavor: Array<string | null>; language: Array<string | null>; grams: Map<string, number[]>; places: Map<string, number> };
export type NameMatch = { name: string; score: number; read: string; flavor: string | null; language: string | null };

/** Builds the name index from every distinct card name, flavor name and name printed in another language. */
export function buildNameIndex(key: string, rows: Iterable<{ name: unknown; flavor_name: unknown; printed_name?: unknown; lang?: unknown }>): NameIndex {
  const names: string[] = [];
  const normal: string[] = [];
  const full: string[] = [];
  const flavor: Array<string | null> = [];
  const language: Array<string | null> = [];
  const known = new Set<string>();
  const grams = new Map<string, number[]>();
  const places = new Map<string, number>();
  const add = (shown: string, name: string, flavorName: string | null = null, lang: string | null = null) => {
    const text = normalize(shown);
    if (text.length < 2) return;
    // the same title of the same card comes once for every printing and language
    const entry = `${text}\n${name}\n${flavorName ?? ""}`;
    if (known.has(entry)) return;
    known.add(entry);
    const at = names.length;
    names.push(shown);
    normal.push(text);
    full.push(name);
    flavor.push(flavorName);
    language.push(lang);
    if (!places.has(text)) places.set(text, at);
    for (const gram of trigrams(text)) {
      const list = grams.get(gram);
      if (list) list.push(at); else grams.set(gram, [at]);
    }
  };
  for (const row of rows) {
    const name = String(row.name);
    add(name, name);
    // double-faced and split cards print each face name on its own
    if (name.includes(" // ")) for (const face of name.split(" // ")) add(face, name);
    // printings with a flavor name (such as the Godzilla series) print it as the title
    if (typeof row.flavor_name === "string" && row.flavor_name) {
      for (const title of row.flavor_name.split(" // ")) add(title, name, row.flavor_name);
    }
    // after the English name, which wins when both are the same
    if (typeof row.printed_name === "string" && row.printed_name && typeof row.lang === "string" && row.lang !== "en") {
      for (const title of row.printed_name.split(" // ")) add(title, name, null, row.lang);
    }
  }
  return { key, names, normal, full, flavor, language, grams, places };
}

/** The closest card name to any of the lines, with a score from 0 to 1. */
export function bestName(index: NameIndex, lines: string[]): NameMatch | null {
  // a line with words left out counts for less, so that "Fog Bamk" is Fog Bank and not Fog
  const read = lines.flatMap((line) => {
    const whole = normalize(line);
    return variants(whole).filter((text) => text.length >= 3).map((text) => ({ line, text, share: 0.7 + (0.3 * text.length) / whole.length }));
  });
  const found = (at: number, score: number, line: string): NameMatch =>
    ({ name: index.full[at]!, score, read: line.trim(), flavor: index.flavor[at] ?? null, language: index.language[at] ?? null });
  // most lines are read without a mistake, and then nothing needs to be compared
  for (const { line, text, share } of read) {
    const at = share === 1 ? index.places.get(text) : undefined;
    if (at !== undefined) return found(at, 1, line);
  }
  let best: NameMatch | null = null;
  const counts = new Uint16Array(index.normal.length);
  for (const { line, text, share } of read) {
    if (best && share <= best.score) continue;
    for (const at of mostShared(index, text, counts, 60)) {
      const name = index.normal[at]!;
      // the difference in length alone already rules many names out
      if (best && share * (1 - Math.abs(name.length - text.length) / Math.max(name.length, text.length)) <= best.score) continue;
      const score = share * similarity(text, name);
      if (!best || score > best.score) best = found(at, score, line);
    }
  }
  return best;
}

/** The names that share the most groups of three letters with a text, most first. counts: all zero, and left so. */
function mostShared(index: NameIndex, text: string, counts: Uint16Array, limit: number): number[] {
  const touched: number[] = [];
  const grams = trigrams(text);
  for (const gram of grams) for (const at of index.grams.get(gram) ?? []) {
    if (!counts[at]) touched.push(at);
    counts[at]! += 1;
  }
  const groups: number[][] = Array.from({ length: grams.size + 1 }, () => []);
  for (const at of touched) {
    const group = groups[counts[at]!]!;
    if (group.length < limit) group.push(at);
    counts[at] = 0;
  }
  return groups.reverse().flat().slice(0, limit);
}

/** The line itself, plus versions without stray characters at the ends (mana symbols and frame edges read as text). */
export function variants(text: string): string[] {
  const words = text.split(" ");
  const list = new Set([text]);
  for (let start = 0; start <= Math.min(2, words.length - 1); start++) {
    for (let end = words.length; end >= Math.max(start + 1, words.length - 3); end--) list.add(words.slice(start, end).join(" "));
  }
  return [...list];
}

const LANGUAGE_CODES = "EN|DE|FR|IT|ES|SP|PT|JA|JP|KO|KR|RU|ZHS|ZHT|CS|CT|PH";
const YEAR = "(?:19|20)\\d\\d";
const YEARS = new RegExp(`(?:©|\\(c\\)|&|™|\\b)\\s*(${YEAR})\\s*[-–—]\\s*(${YEAR})|(?:©|\\(c\\)|&)\\s*(${YEAR})\\b|\\b(${YEAR})(?=\\s*wiz)`, "gi");
const DIGITS: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", "|": "1", S: "5", Z: "2", B: "8", G: "6" };
const digits = (text: string) => text.toUpperCase().replace(/[OQDIL|SZBG]/g, (letter) => DIGITS[letter]!);

// the language as printed beside the set code, and as cards are filed
const LANGUAGE_OF: Record<string, string> = {
  EN: "en", DE: "de", FR: "fr", IT: "it", ES: "es", SP: "es", PT: "pt", JA: "ja", JP: "ja", KO: "ko", KR: "ko", RU: "ru", ZHS: "zhs", CS: "zhs", ZHT: "zht", CT: "zht", PH: "ph",
};

/** languages: the language read beside each set code. */
export type InfoLine = { numbers: string[]; sets: string[]; year?: number; languages?: Record<string, string> };

/**
 * Collector numbers and set codes printed on the card's info line (for example "0164 C" and "TRK EN"), and the last
 * year of the copyright line, which older cards print instead of a set code.
 */
export function readInfoLine(text: string): InfoLine {
  const numbers = new Set<string>();
  const sets = new Set<string>();
  const languages: Record<string, string> = {};
  let year: number | undefined;
  // the copyright years are not collector numbers
  const rest = text.replace(YEARS, (_all, _from, to?: string, single?: string, before?: string) => {
    year = Math.max(year ?? 0, Number(to ?? single ?? before));
    return " ";
  });
  for (const match of rest.matchAll(/\b0*(\d{1,4})([a-z]?)(?:\s*\/\s*\d{1,4})?\b/gi)) {
    numbers.add(`${match[1]}${(match[2] ?? "").toLowerCase()}`);
  }
  // a number with letters read in place of digits ("O187", "l46/249"), when at least two digits were read as such
  for (const match of rest.matchAll(/(?<![\w|])[\dOQDIL|SZBG]{3,4}(?![\w|])/gi)) {
    if (/^\d+$/.test(match[0]) || (match[0].match(/\d/g) ?? []).length < 2) continue;
    const fixed = digits(match[0]).replace(/^0+/, "");
    if (fixed) numbers.add(fixed);
  }
  for (const match of rest.matchAll(/\b([A-Z0-9]{3,5})\b/g)) {
    const code = match[1]!;
    if (!/^\d+$/.test(code) && !["EN", "TM"].includes(code)) sets.add(code.toLowerCase());
  }
  // the code right before the language, in any case, also when the dot between them was lost ("clb EN", "CLBEN")
  for (const match of rest.matchAll(new RegExp(`\\b([a-z0-9]{3,5})[^a-z0-9\\n]{1,4}(${LANGUAGE_CODES})\\b`, "gi"))) {
    if (/^\d+$/.test(match[1]!)) continue;
    sets.add(match[1]!.toLowerCase());
    // only capitals: "of the" and names of artists are not a set and its language
    if (match[2] === match[2]!.toUpperCase()) languages[match[1]!.toLowerCase()] = LANGUAGE_OF[match[2]!]!;
  }
  for (const match of rest.matchAll(/\b([A-Z0-9]{3,4})EN\b/g)) if (!/^\d+$/.test(match[1]!)) sets.add(match[1]!.toLowerCase());
  return { numbers: [...numbers], sets: [...sets], ...(year ? { year } : {}), ...(Object.keys(languages).length ? { languages } : {}) };
}

/** A set code with letters and digits that are easily mistaken for each other made the same ("C1B" and "CLB"). */
export const foldCode = (code: string) => digits(code);

export type MatchableCard = { id: string; name: string; set_code: string; collector_number: string; released_at: string | null; flavor_name?: string | null; lang?: string | null };
/** Where the matching rules find cards: the server's database or the catalog on the phone. Lists are newest first. */
export type ScanSource<C extends MatchableCard> = {
  names(): NameIndex;
  hasSet(code: string): boolean;
  numbered(sets: string[], numbers: string[]): C[];
  named(name: string): C[];
};
export type TextMatch<C> = {
  card: C | null; score: number; by: "printing" | "name" | null; read: string;
  /** False when only the set is known, not which of its printings. */
  exact?: boolean;
  /** False when the printing was worked out from the collector number alone, so a second read should confirm it. */
  sure?: boolean;
  /** For a card known by name: the printings that fit what else was read, likeliest first. */
  likely?: string[];
  /** For a card known by name: how many printings it has. */
  printings?: number;
  /** The language of the card, when it was read and is not English. */
  language?: string;
};

// a name read this well is not doubted, even when the set code and collector number belong to another card
const CLEAR_NAME_SCORE = 0.9;
// the score of a printing found without a readable name
const NAMELESS_SCORE = 0.75;

/** How well the best of the lines fits one card's name, or one of its faces. */
function closeness(lines: string[], name: string): number {
  const names = [name, ...name.split(" // ")].map(normalize);
  return Math.max(0, ...lines.flatMap((line) => variants(normalize(line))).flatMap((text) => names.map((item) => similarity(text, item))));
}

/** One card for each set and collector number (the same printing exists once for each language). */
function distinct<C extends MatchableCard>(cards: C[]): C[] {
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = `${card.set_code}:${card.collector_number}`;
    return !seen.has(key) && !!seen.add(key);
  });
}

/** Turns the text read from a card into a printing, in the language read when the card list has it. */
export function matchCardText<C extends MatchableCard>(source: ScanSource<C>, lines: string[], info: string): TextMatch<C> {
  const { languages = {} } = readInfoLine(info);
  const beside = Object.entries(languages).find(([code]) => source.hasSet(code))?.[1];
  const inLanguage = (language: string | undefined, cards: C[]) => (language && language !== "en"
    ? [...cards.filter((card) => card.lang === language), ...cards.filter((card) => card.lang !== language)] : cards);
  let language = beside;
  const match = matchPrinting({
    ...source,
    numbered: (sets, numbers) => inLanguage(language, source.numbered(sets, numbers)),
    named: (name) => inLanguage(language, source.named(name)),
  }, lines, info, (read) => { language ??= read; });
  return match.card && language && language !== "en" ? { ...match, language } : match;
}

function matchPrinting<C extends MatchableCard>(source: ScanSource<C>, lines: string[], info: string, onLanguage: (language: string) => void): TextMatch<C> {
  const named = lines.length ? bestName(source.names(), lines) : null;
  const nameOk = named && named.score >= MIN_NAME_SCORE ? named : null;
  if (nameOk?.language) onLanguage(nameOk.language);
  const { numbers, sets, year } = readInfoLine(info);
  const knownSets = sets.filter((code) => source.hasSet(code));

  // 1. set code and collector number: the exact printing, when its name agrees with the name line (or no name was read)
  if (knownSets.length && numbers.length) {
    const rows = source.numbered(knownSets, numbers);
    if (nameOk) {
      const agree = rows.find((card) => card.name === nameOk.name);
      if (agree) return { card: agree, score: nameOk.score, by: "printing", read: nameOk.read };
      // the name may be the misread part: the printing's own name can be nearly as close to what was read
      if (nameOk.score < CLEAR_NAME_SCORE) {
        const near = rows.map((card) => ({ card, score: closeness(lines, card.name) })).sort((a, b) => b.score - a.score)[0];
        if (near && near.score >= 0.6) return { card: near.card, score: near.score, by: "printing", read: nameOk.read, sure: false };
      }
    } else if (new Set(rows.map((card) => card.name)).size === 1) {
      return { card: rows[0]!, score: NAMELESS_SCORE, by: "printing", read: info.trim(), sure: false };
    }
  }
  if (!nameOk) return { card: null, score: named?.score ?? 0, by: null, read: named?.read ?? "" };

  const all = source.named(nameOk.name);
  const found = { score: nameOk.score, read: nameOk.read };
  const printing = (card: C, more: Partial<TextMatch<C>> = {}): TextMatch<C> => ({ card, by: "printing", ...found, ...more });
  const folded = new Set(sets.map(foldCode));
  const inMisreadSet = (card: C) => folded.has(foldCode(card.set_code));
  const numbered = distinct(all.filter((card) => numbers.includes(card.collector_number)));

  // 2. the collector number of one of the card's printings, with a set code that was nearly read
  const misread = numbered.filter(inMisreadSet);
  if (misread.length === 1) return printing(misread[0]!);
  // 3. a set the card was printed in, without a collector number that fits
  const inSet = all.find((card) => knownSets.includes(card.set_code));
  if (inSet) return printing(inSet, { exact: false });
  // 4. the collector number alone, which older cards print without a set code; the copyright year tells equal numbers apart
  const sameYear = (card: C) => !!year && Number(card.released_at?.slice(0, 4)) === year;
  const dated = numbered.length > 1 ? numbered.filter(sameYear) : [];
  const single = numbered.length === 1 ? numbered[0] : dated.length === 1 ? dated[0] : undefined;
  if (single) return printing(single, { sure: false });
  const inNearSet = all.find(inMisreadSet);
  if (!numbered.length && inNearSet) return printing(inNearSet, { exact: false });

  // 5. the name: the printings that fit the flavor name, the number or the year come first, otherwise the newest
  const fits = nameOk.flavor ? all.filter((card) => card.flavor_name === nameOk.flavor)
    : numbered.length ? [...dated, ...numbered.filter((card) => !dated.includes(card))]
    : all.filter(sameYear);
  const likely = distinct(fits).slice(0, 40).map((card) => card.id);
  return { card: fits[0] ?? all[0] ?? null, by: "name", ...found, ...(likely.length ? { likely } : {}), printings: distinct(all).length };
}
