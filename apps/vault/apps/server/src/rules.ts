// ---------- the Magic rules in the Wiki: Wizards' Comprehensive Rules, downloaded by this server for its own accounts ----------
// The text is Wizards' and may not be passed on, so it is never part of the repository, a build or an account backup.
// Each server reads the current file from Wizards' rules page and keeps it in its database.
import type { FastifyInstance } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { NoteFetcher } from "./notes.js";
import { guardedFetcher } from "./notes-web.js";

export const RULES_PAGE = "https://magic.wizards.com/en/rules";
const PAGE_BYTES = 10 * 1024 * 1024;
/** A copy older than this is checked again the next time someone opens the rules. */
export const CHECK_MS = 24 * 60 * 60_000;
/** After a failed check, opening the rules does not try again for this long (Try again does). */
export const RETRY_MS = 15 * 60_000;
const SEARCH_LIMIT = 60;

export type Rule = { number: string; lines: string[] };
export type Chapter = { number: string; title: string; rules: Rule[] };
export type RuleSection = { number: string; title: string; chapters: Chapter[] };
export type Rulebook = {
  effective: string;
  introduction: string[];
  sections: RuleSection[];
  glossary: Array<{ term: string; lines: string[] }>;
  credits: string[];
};

/** Reads the text file: a contents list, then the numbered rules, the Glossary and the Credits. */
export function parseRules(text: string): Rulebook {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/).map((line) => line.trim());
  const contentsEnd = lines.indexOf("Credits");
  const glossaryAt = lines.indexOf("Glossary", contentsEnd + 1);
  const creditsAt = lines.lastIndexOf("Credits");
  if (contentsEnd < 0 || glossaryAt < 0 || creditsAt <= glossaryAt) throw new Error("The rules file is not laid out as expected");
  const introductionAt = lines.indexOf("Introduction");
  const contentsAt = lines.indexOf("Contents");
  const effective = lines.slice(0, 20).map((line) => /effective as of (.+?)\.?$/i.exec(line)?.[1]).find(Boolean) ?? "";
  const sections: RuleSection[] = [];
  let chapter: Chapter | undefined;
  let rule: Rule | undefined;
  for (const line of lines.slice(contentsEnd + 1, glossaryAt)) {
    if (!line) continue;
    const numbered = /^(\d{3}\.\d+[a-z]?)\.?\s+(.+)$/.exec(line);
    const chapterHead = /^(\d{3})\.\s+(.+)$/.exec(line);
    const sectionHead = /^(\d)\.\s+(.+)$/.exec(line);
    if (numbered && chapter && numbered[1]!.startsWith(`${chapter.number}.`)) {
      rule = { number: numbered[1]!, lines: [numbered[2]!] };
      chapter.rules.push(rule);
    } else if (chapterHead && sections.length && chapterHead[1]![0] === sections.at(-1)!.number) {
      chapter = { number: chapterHead[1]!, title: chapterHead[2]!, rules: [] };
      rule = undefined;
      sections.at(-1)!.chapters.push(chapter);
    } else if (sectionHead && Number(sectionHead[1]) === sections.length + 1) {
      sections.push({ number: sectionHead[1]!, title: sectionHead[2]!, chapters: [] });
      chapter = undefined;
      rule = undefined;
    } else if (rule) rule.lines.push(line);
  }
  const glossary: Rulebook["glossary"] = [];
  let entry: Rulebook["glossary"][number] | undefined;
  for (const line of lines.slice(glossaryAt + 1, creditsAt)) {
    if (!line) entry = undefined;
    else if (entry) entry.lines.push(line);
    else glossary.push(entry = { term: line, lines: [] });
  }
  return {
    effective, sections, glossary,
    introduction: introductionAt >= 0 && contentsAt > introductionAt ? lines.slice(introductionAt + 1, contentsAt).filter(Boolean) : [],
    credits: lines.slice(creditsAt + 1).filter(Boolean),
  };
}

/** Whether a file reads as the whole rules, so a changed layout or a broken download never replaces a good copy. */
const complete = (book: Rulebook) => book.sections.length >= 5 && book.glossary.length >= 50
  && book.sections.every((section) => section.chapters.length > 0)
  && book.sections.reduce((sum, section) => sum + section.chapters.reduce((count, chapter) => count + chapter.rules.length, 0), 0) >= 500;

/** The newest rules text file named on Wizards' rules page. Only files on Wizards' own media site count. */
export function rulesFileOn(html: string): string | null {
  const plain = html.replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/&#x2F;/gi, "/");
  const found = [...plain.matchAll(/https:\/\/media\.wizards\.com\/[^"'<>\\]*?MagicCompRules[^"'<>\\]*?\.txt/gi)].map((match) => match[0].replace(/ /g, "%20"));
  const dated = (url: string) => /(\d{8})\.txt$/i.exec(url)?.[1] ?? "";
  return found.sort((a, b) => dated(b).localeCompare(dated(a)))[0] ?? null;
}

function decode(bytes: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export type RuleHit = { id: string; label: string; where: string; snippet: string };

const words = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'").split(/\s+/).filter(Boolean).slice(0, 8);
const folded = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'");

function snippetOf(text: string, first: string): string {
  const at = folded(text).indexOf(first);
  const from = Math.max(0, at - 60);
  return `${from ? "..." : ""}${text.slice(from, from + 180)}${text.length > from + 180 ? "..." : ""}`;
}

/** Rules and glossary entries holding every word: a typed number first, then names that match, then the text in order. */
export function searchRules(book: Rulebook, query: string): RuleHit[] {
  const terms = words(query);
  if (!terms.length) return [];
  const phrase = terms.join(" ");
  const number = /^\d{1,3}(\.\d*[a-z]?)?$/.test(phrase) ? phrase : null;
  const hits: Array<RuleHit & { rank: number }> = [];
  const nameRank = (name: string) => (folded(name) === phrase ? 1 : folded(name).startsWith(phrase) ? 3 : 4);
  for (const section of book.sections) for (const chapter of section.chapters) {
    const where = `${chapter.number}. ${chapter.title}`;
    if (number ? chapter.number.startsWith(number) : terms.every((term) => folded(chapter.title).includes(term))) {
      hits.push({ id: chapter.number, label: where, where: section.title, snippet: "", rank: number ? (chapter.number === number ? 0 : 3) : nameRank(chapter.title) });
    }
    for (const rule of chapter.rules) {
      const text = rule.lines.join(" ");
      if (number) {
        if (rule.number.startsWith(number) && number.includes(".")) hits.push({ id: rule.number, label: rule.number, where, snippet: snippetOf(text, ""), rank: rule.number === number ? 0 : 3 });
        continue;
      }
      const plain = folded(text);
      if (!terms.every((term) => plain.includes(term))) continue;
      // a rule that is only a name, such as a keyword's, is a heading
      const heading = text.length < 60 && !/[.:]$/.test(text);
      hits.push({ id: rule.number, label: heading ? `${rule.number} ${text}` : rule.number, where, snippet: heading ? "" : snippetOf(text, plain.includes(phrase) ? phrase : terms[0]!), rank: heading ? nameRank(text) : plain.includes(phrase) ? 6 : 7 });
    }
  }
  if (!number) for (const { term, lines } of book.glossary) {
    const text = lines.join(" ");
    const plain = folded(`${term} ${text}`);
    if (!terms.every((word) => plain.includes(word))) continue;
    const named = terms.every((word) => folded(term).includes(word));
    hits.push({ id: `glossary:${term}`, label: term, where: "Glossary", snippet: snippetOf(text, named ? "" : terms[0]!), rank: named ? nameRank(term) + 1 : 8 });
  }
  return hits.sort((a, b) => a.rank - b.rank).slice(0, SEARCH_LIMIT).map(({ rank: _rank, ...hit }) => hit);
}

export function registerRulesRoutes(app: FastifyInstance, database: DatabaseSync, fetcher: NoteFetcher = guardedFetcher): void {
  database.exec(`CREATE TABLE IF NOT EXISTS magic_rules (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    source TEXT NOT NULL,
    body TEXT NOT NULL,
    checked_at INTEGER NOT NULL
  )`);
  let book: Rulebook | null = null;
  const stored = () => database.prepare("SELECT source, checked_at FROM magic_rules WHERE id = 1").get();
  const read = (): Rulebook | null => {
    if (!book) {
      const row = database.prepare("SELECT body FROM magic_rules WHERE id = 1").get();
      if (row) book = parseRules(String(row.body));
    }
    return book;
  };
  let running: Promise<void> | null = null;
  let failure: { at: number; text: string } | null = null;

  const update = async () => {
    const page = await fetcher(RULES_PAGE, PAGE_BYTES);
    const source = rulesFileOn(decode(page.bytes));
    if (!source) throw new Error("the rules page does not name a rules file");
    if (stored()?.source !== source) {
      const body = decode((await fetcher(source, PAGE_BYTES)).bytes);
      const next = parseRules(body);
      if (!complete(next)) throw new Error("the rules file could not be read");
      database.prepare("INSERT INTO magic_rules (id, source, body, checked_at) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET source = excluded.source, body = excluded.body, checked_at = excluded.checked_at")
        .run(source, body, Date.now());
      book = next;
    } else database.prepare("UPDATE magic_rules SET checked_at = ? WHERE id = 1").run(Date.now());
  };
  const check = () => {
    running ??= update().then(() => { failure = null; }, (reason: unknown) => {
      failure = { at: Date.now(), text: reason instanceof Error ? reason.message : "no answer" };
      app.log.warn(`Could not update the Magic rules: ${failure.text}`);
    }).finally(() => { running = null; });
    return running;
  };
  const status = () => {
    const row = stored();
    const rules = read();
    return {
      ready: !!rules, checking: !!running, error: failure?.text ?? null,
      effective: rules?.effective ?? null, source: row ? String(row.source) : null,
      checkedAt: row ? new Date(Number(row.checked_at)).toISOString() : null,
      sections: rules?.sections.map((section) => ({
        number: section.number, title: section.title,
        chapters: section.chapters.map((chapter) => ({ number: chapter.number, title: chapter.title })),
      })) ?? [],
    };
  };

  /** The contents. Opening them starts a check when the copy is missing or a day old. */
  app.get("/api/rules", async () => {
    const at = Number(stored()?.checked_at ?? 0);
    if (Date.now() - at > CHECK_MS && !(failure && Date.now() - failure.at < RETRY_MS)) void check();
    return status();
  });
  app.post("/api/rules/check", async () => {
    await check();
    return status();
  });
  app.get<{ Querystring: { q?: string } }>("/api/rules/search", async (request) => {
    const rules = read();
    return rules ? searchRules(rules, String(request.query.q ?? "").slice(0, 200)) : [];
  });
  app.get<{ Params: { page: string } }>("/api/rules/pages/:page", async (request, reply) => {
    const rules = read();
    if (!rules) return reply.code(404).send({ error: "The Magic rules are not downloaded yet" });
    const { page } = request.params;
    if (page === "introduction") return { id: page, title: "Introduction", section: null, rules: [{ number: "", lines: rules.introduction }] };
    if (page === "credits") return { id: page, title: "Credits", section: null, rules: [{ number: "", lines: rules.credits }] };
    if (page === "glossary") return { id: page, title: "Glossary", section: null, rules: rules.glossary.map(({ term, lines }) => ({ number: term, lines })) };
    for (const section of rules.sections) {
      const chapter = section.chapters.find((item) => item.number === page);
      if (chapter) return { id: page, title: `${chapter.number}. ${chapter.title}`, section: `${section.number}. ${section.title}`, rules: chapter.rules };
    }
    return reply.code(404).send({ error: "That rule is not in the current Magic rules" });
  });
}
