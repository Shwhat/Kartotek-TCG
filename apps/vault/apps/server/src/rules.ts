import { isAdmin } from "./admin.js";
// ---------- the Magic rules in the Wiki: Wizards' Comprehensive Rules, downloaded by this server for its own accounts ----------
// The text is Wizards' and may not be passed on, so it is never part of the repository, a build or an account backup.
// Each server reads the current file from Wizards' rules page and keeps it in its database.
import type { FastifyInstance } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { NoteFetcher } from "./notes.js";
import { guardedFetcher } from "./notes-web.js";
import { chaptersOf, parseRules, rulesPage, searchRules, type Rulebook, type RulesContents, type RulesCopy } from "./rulebook.js";

export const RULES_PAGE = "https://magic.wizards.com/en/rules";
const PAGE_BYTES = 10 * 1024 * 1024;
/** A copy older than this is checked again the next time someone opens the rules. */
export const CHECK_MS = 24 * 60 * 60_000;
/** After a failed check, opening the rules does not try again for this long (Try again does). */
export const RETRY_MS = 15 * 60_000;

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

export function registerRulesRoutes(app: FastifyInstance, database: DatabaseSync, fetcher: NoteFetcher = guardedFetcher, offline = () => false) {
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
  const status = (): RulesContents => {
    const row = stored();
    const rules = read();
    return {
      ready: !!rules, checking: !!running, error: failure?.text ?? null,
      effective: rules?.effective ?? null, source: row ? String(row.source) : null,
      checkedAt: row ? new Date(Number(row.checked_at)).toISOString() : null,
      sections: rules ? chaptersOf(rules) : [],
    };
  };

  app.get("/api/rules", async () => status());
  app.post("/api/rules/check", async (request, reply) => {
    if (!isAdmin(database, request.user?.id)) return reply.code(403).send({ error: "Ask an administrator to update the rules." });
    if (offline()) return reply.code(409).send({ error: "Server offline mode is on." });
    await check();
    return status();
  });
  /** All of it at once, for the Android app to read without a connection. */
  app.get("/api/rules/book", async (_request, reply): Promise<RulesCopy | undefined> => {
    const row = stored();
    const rules = read();
    if (!row || !rules) return reply.code(404).send({ error: "The Magic rules are not downloaded yet" });
    return { source: String(row.source), checkedAt: new Date(Number(row.checked_at)).toISOString(), book: rules };
  });
  app.get<{ Querystring: { q?: string } }>("/api/rules/search", async (request) => {
    const rules = read();
    return rules ? searchRules(rules, String(request.query.q ?? "").slice(0, 200)) : [];
  });
  app.get<{ Params: { page: string } }>("/api/rules/pages/:page", async (request, reply) => {
    const rules = read();
    if (!rules) return reply.code(404).send({ error: "The Magic rules are not downloaded yet" });
    const page = rulesPage(rules, request.params.page);
    if (page) return page;
    return reply.code(404).send({ error: "That rule is not in the current Magic rules" });
  });
  return check;
}
