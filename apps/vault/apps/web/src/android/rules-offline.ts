// ---------- the Magic rules on the phone: a copy of the server's, downloaded when the app opens and read without a connection ----------
import { chaptersOf, rulesPage, searchRules, type RulesContents, type RulesCopy } from "../../../server/src/rulebook";
import { idbGet, idbSet } from "./idb";
import { appFetch, OfflineError, readJson } from "./net";

const KEY = "rules";
/** With a copy on the phone, the server is asked for newer rules once a day; without one, at every sync that is this far apart. */
const DAY_MS = 24 * 60 * 60_000;
const AGAIN_MS = 60_000;
/** How often to look whether the server has finished its own download, and how many times. */
const LOOK_MS = 1_500;
const LOOKS = 40;

let copy: RulesCopy | null = null;
const read = async () => (copy ??= (await idbGet<RulesCopy>("meta", KEY)) ?? null);

let saving: Promise<void> | null = null;
/** Downloads the whole rules when the server has others than the phone. */
function save(contents: RulesContents): Promise<void> {
  saving ??= (async () => {
    const kept = await read();
    if (!contents.ready || !contents.source) return;
    if (kept?.source === contents.source) {
      if (contents.checkedAt && contents.checkedAt !== kept.checkedAt) await store({ ...kept, checkedAt: contents.checkedAt });
      return;
    }
    await store(await readJson<RulesCopy>(await appFetch("/api/rules/book", {}, 60_000)));
  })().finally(() => { saving = null; });
  return saving;
}
async function store(next: RulesCopy) {
  await idbSet("meta", KEY, next);
  copy = next;
}

/** The server just answered with the contents: keep the rules they belong to. */
export function keepRules(contents: unknown): void {
  void save(contents as RulesContents).catch(() => undefined);
}

let nextAsk = 0;
/** Runs beside the sync, which does not wait for it. Asking the server also makes it download the rules when it has none. */
export function refreshRules(force: boolean): void {
  if (!force && Date.now() < nextAsk) return;
  nextAsk = Date.now() + AGAIN_MS;
  void (async () => {
    for (let look = 0; look < LOOKS; look += 1) {
      const contents = await readJson<RulesContents>(await appFetch("/api/rules"));
      await save(contents);
      if (!contents.checking) break;
      await new Promise((resolve) => window.setTimeout(resolve, LOOK_MS));
    }
    if (await read()) nextAsk = Date.now() + DAY_MS;
  })().catch(() => undefined);
}

/** The server's answers under /api/rules, from the copy on the phone. */
export async function answerRules(path: string, params: URLSearchParams): Promise<unknown> {
  const kept = await read();
  if (!kept) throw new OfflineError("The Magic rules are not on this phone yet. They download when the app is connected to the server.");
  const { source, checkedAt, book } = kept;
  if (path === "/api/rules") {
    return { ready: true, checking: false, error: null, effective: book.effective, source, checkedAt, sections: chaptersOf(book) } satisfies RulesContents;
  }
  if (path === "/api/rules/search") return searchRules(book, (params.get("q") ?? "").slice(0, 200));
  const page = rulesPage(book, decodeURIComponent(path.slice("/api/rules/pages/".length)));
  if (!page) throw new Error("That rule is not in the current Magic rules");
  return page;
}
