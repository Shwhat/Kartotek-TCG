// ---------- the Magic rules in the Wiki: the contents, the rules pages and the rules found by the search box ----------
import { Fragment, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { request } from "../api";
import { useKept } from "../kept";
import { useApp } from "../store";

type Contents = {
  ready: boolean; checking: boolean; error: string | null; effective: string | null; source: string | null; checkedAt: string | null;
  sections: Array<{ number: string; title: string; chapters: Array<{ number: string; title: string }> }>;
};
type Page = { id: string; title: string; section: string | null; rules: Array<{ number: string; lines: string[] }> };
type Hit = { id: string; label: string; where: string; snippet: string };

// ---------- the contents, read once and shared by the tree and the open page ----------

let contents: Contents | null = null;
let problem: string | null = null;
let timer: number | undefined;
const listeners = new Set<() => void>();
let shown: { contents: Contents | null; problem: string | null } = { contents, problem };

function show() {
  shown = { contents, problem };
  for (const listener of listeners) listener();
}
async function load(check = false) {
  window.clearTimeout(timer);
  try {
    contents = await (check ? request<Contents>("/api/rules/check", { method: "POST", body: "{}" }) : request<Contents>("/api/rules"));
    problem = null;
    // the server is downloading: look again until it is done
    if (contents.checking && listeners.size) timer = window.setTimeout(() => void load(), 1500);
  } catch (reason) {
    problem = reason instanceof Error ? reason.message : "The Magic rules could not be loaded.";
  }
  show();
}
/** Outside useRules, so it stays the same function: a new one at each render would subscribe, and load, again and again. */
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) void load();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.clearTimeout(timer);
  };
}
const useRules = () => useSyncExternalStore(subscribe, () => shown);

/** Looks for new rules right away and says what came of it, for the button on a rules page and in Administration. */
function useCheck(): [boolean, () => void] {
  const { flash } = useApp();
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    const before = contents?.source;
    await load(true);
    setChecking(false);
    if (problem || contents?.error) flash(`Could not check the rules: ${problem ?? contents?.error}`, "err");
    else flash(contents?.source === before ? "These are the current rules" : `${before ? "Updated to" : "Downloaded"} the rules of ${contents?.effective}`);
  };
  return [checking, () => void check()];
}

// ---------- page addresses: "rules:702", "rules:702.19b", "rules:glossary:Trample" ----------

export const isRulesPage = (id: string) => id.startsWith("rules:");
const addressOf = (id: string) => `rules:${id}`;
function placeOf(id: string): { page: string; target: string | null } {
  const place = id.slice("rules:".length);
  if (place.startsWith("glossary:")) return { page: "glossary", target: place.slice("glossary:".length) };
  return /^\d{3}\./.test(place) ? { page: place.slice(0, 3), target: place } : { page: place, target: null };
}

/** Text with each rule number it names as a link. A number with three digits only counts after the word rule or rules. */
function linked(text: string, open: (id: string) => void, chapters: Set<string>): ReactNode[] {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(/\b\d{3}\.\d+[a-z]?\b|(?<=\brules? )\d{3}\b/g)) {
    if (!chapters.has(match[0].slice(0, 3))) continue;
    parts.push(text.slice(from, match.index), <button key={match.index} type="button" className="rulelink" onClick={() => open(addressOf(match[0]))}>{match[0]}</button>);
    from = match.index + match[0].length;
  }
  parts.push(text.slice(from));
  return parts;
}

function Problem({ text }: { text: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="note pad" role="status">
      <p>{text}</p>
      <button type="button" className="btn small" disabled={busy} onClick={() => { setBusy(true); void load(true).finally(() => setBusy(false)); }}>{busy ? "Trying" : "Try again"}</button>
    </div>
  );
}

/** What stands in for the rules while there is no copy, or null when there is one. */
function Missing({ rules, problem: failed }: { rules: Contents | null; problem: string | null }) {
  if (failed) return <Problem text={failed} />;
  if (!rules) return <p className="note pad">Loading the rules</p>;
  if (rules.checking) return <p className="note pad" role="status">Downloading the rules from Wizards of the Coast</p>;
  return <Problem text={`The rules could not be downloaded${rules.error ? `: ${rules.error}` : ""}`} />;
}

// ---------- the rules on Administration's Cards and pictures page ----------

/** Which rules the server holds and when it last looked for new ones, with a button that looks right away. */
export function RulesStatus() {
  const { contents: rules, problem: failed } = useRules();
  const [checking, check] = useCheck();
  const busy = checking || !!rules?.checking;
  const error = failed ?? rules?.error;
  return (
    <>
      {!rules ? !failed && <p className="note">Loading</p> : (
        <table className="admtable kv"><tbody>
          <tr><th>In effect since</th><td>{rules.effective || (rules.ready ? "No date in the file" : busy ? "Downloading now" : "Not downloaded yet")}{rules.source && <> (<a href={rules.source} target="_blank" rel="noreferrer">original file</a>)</>}</td></tr>
          <tr><th>Last checked</th><td>{rules.checkedAt ? new Date(rules.checkedAt).toLocaleString() : "Never"}</td></tr>
        </tbody></table>
      )}
      {error && <p className="note err" role="status">{rules?.ready ? "Could not check the rules" : "The rules could not be downloaded"}: {error}</p>}
      <div className="btnrow">
        <button type="button" className="btn" disabled={busy || !rules && !failed} onClick={check}>{busy ? "Checking" : rules && !rules.ready ? "Download the rules" : "Check for new rules"}</button>
      </div>
      <p className="note">The official rules shown in the Wiki. Kartotek looks for a new version when someone opens the Wiki or this page, at most once a day.</p>
    </>
  );
}

// ---------- the contents in the tree ----------

export function RulesTree({ openId, open }: { openId: string | null; open: (id: string) => void }) {
  const { contents: rules, problem: failed } = useRules();
  const [unfolded, setUnfolded] = useKept<string[]>("wiki:rules:unfolded", []);
  const page = openId && isRulesPage(openId) ? placeOf(openId).page : null;
  useEffect(() => {
    // the section of the open page shows its chapters
    if (page && /^\d{3}$/.test(page)) setUnfolded((before) => (before.includes(page[0]!) ? before : [...before, page[0]!]));
  }, [page, setUnfolded]);
  if (!rules?.ready) return <Missing rules={rules} problem={failed} />;
  const row = (id: string, title: string, depth: number) => (
    <div key={id} role="treeitem" aria-level={depth + 1} aria-selected={page === id} className={page === id ? "trow on" : "trow"} style={{ paddingLeft: 6 + depth * 14 }} onClick={() => open(addressOf(id))}>
      <span className="tfold" /><span className="ttitle" title={title}>{title}</span>
    </div>
  );
  return (
    <div role="tree" aria-label="Magic rules">
      {row("introduction", "Introduction", 0)}
      {rules.sections.map((section) => {
        const shows = unfolded.includes(section.number);
        const toggle = () => setUnfolded(shows ? unfolded.filter((number) => number !== section.number) : [...unfolded, section.number]);
        return (
          <Fragment key={section.number}>
            <div role="treeitem" aria-level={1} aria-selected={false} aria-expanded={shows} className="trow" onClick={toggle}>
              <button type="button" className="tfold" aria-label={`${shows ? "Hide" : "Show"} rules under ${section.title}`} onClick={(event) => { event.stopPropagation(); toggle(); }}>{shows ? "\u25BE" : "\u25B8"}</button>
              <span className="ttitle">{section.number}. {section.title}</span>
            </div>
            {shows && <div role="group">{section.chapters.map((chapter) => row(chapter.number, `${chapter.number}. ${chapter.title}`, 1))}</div>}
          </Fragment>
        );
      })}
      {row("glossary", "Glossary", 0)}
      {row("credits", "Credits", 0)}
    </div>
  );
}

// ---------- the search box ----------

export function RulesFound({ term, open }: { term: string; open: (id: string) => void }) {
  const { contents: rules } = useRules();
  const ready = !!rules?.ready;
  const [found, setFound] = useState<Hit[] | null>(null);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const wait = window.setTimeout(() => {
      request<Hit[]>(`/api/rules/search?q=${encodeURIComponent(term)}`).then((list) => { if (live) setFound(list); }).catch(() => { if (live) setFound([]); });
    }, 200);
    return () => { live = false; window.clearTimeout(wait); };
  }, [term, ready]);
  if (!ready) return null;
  return (
    <section className="tsection">
      <h4>Magic rules found</h4>
      {!found ? <p className="note pad">Searching</p> : !found.length ? <p className="note pad">No rules match</p> : (
        <div role="listbox" aria-label="Rules found">
          {found.map((hit) => (
            <button key={hit.id} type="button" role="option" aria-selected={false} className="trow found" onClick={() => open(addressOf(hit.id))}>
              <span className="rowmain"><span className="ttitle">{hit.label}</span><span className="rowmeta">{hit.label === hit.where ? "" : hit.where}{hit.snippet && `: ${hit.snippet}`}</span></span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------- the open page ----------

export function RulesPage({ id, open }: { id: string; open: (id: string) => void }) {
  const { contents: rules, problem: failed } = useRules();
  const { page: pageId, target } = placeOf(id);
  const [page, setPage] = useState<Page | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [checking, check] = useCheck();
  const body = useRef<HTMLDivElement>(null);
  const ready = !!rules?.ready;
  const source = rules?.source;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    setWrong(null);
    request<Page>(`/api/rules/pages/${encodeURIComponent(pageId)}`).then((next) => { if (live) setPage(next); })
      .catch((reason) => { if (live) setWrong(reason instanceof Error ? reason.message : "This page could not be opened."); });
    return () => { live = false; };
  }, [pageId, ready, source]);
  const loaded = page?.id === pageId ? page : null;
  useEffect(() => {
    if (!loaded || !body.current) return;
    const row = target ? [...body.current.querySelectorAll<HTMLElement>("[data-rule]")].find((item) => item.dataset.rule === target) : null;
    if (row) row.scrollIntoView({ block: "start" });
    else body.current.scrollTop = 0;
  }, [loaded, target]);

  if (!rules?.ready) return <div className="npage"><Missing rules={rules} problem={failed} /></div>;
  if (wrong) return <div className="npage"><div className="empty"><b>{wrong}</b></div></div>;
  if (!loaded) return <div className="npage"><p className="note pad">Loading the page</p></div>;

  const all = rules.sections.flatMap((section) => section.chapters);
  const chapters = new Set(all.map((chapter) => chapter.number));
  const order = [{ id: "introduction", title: "Introduction" }, ...all.map((chapter) => ({ id: chapter.number, title: `${chapter.number}. ${chapter.title}` })), { id: "glossary", title: "Glossary" }, { id: "credits", title: "Credits" }];
  const at = order.findIndex((item) => item.id === pageId);
  const previous = order[at - 1], next = order[at + 1];
  return (
    <div className="npage rulespage">
      <div className="nhead">
        <h2 className="ntitle">{loaded.title}</h2>
        <button type="button" className="btn small" disabled={checking} onClick={check}>{checking ? "Checking" : "Check for new rules"}</button>
      </div>
      <div className="nsub">{loaded.section ? `${loaded.section}, in Magic rules` : "Magic rules"}{rules.effective && `, effective ${rules.effective}`}</div>
      <div className="rulesbody" ref={body}>
        {loaded.rules.map((rule, index) => {
          const numbered = /^\d{3}\./.test(rule.number);
          const heading = numbered && rule.lines.length === 1 && rule.lines[0]!.length < 60 && !/[.:]$/.test(rule.lines[0]!);
          const kind = !rule.number ? " plain" : !numbered ? " term" : heading ? " head" : /[a-z]$/.test(rule.number) ? " sub" : "";
          return (
            <div key={`${rule.number}:${index}`} data-rule={rule.number} className={`rulerow${kind}${target && target === rule.number ? " on" : ""}`}>
              {rule.number && <button type="button" className="rulenum" onClick={() => open(addressOf(numbered ? rule.number : `glossary:${rule.number}`))}>{rule.number}</button>}
              <div>{rule.lines.map((line, place) => <p key={place} className={/^Example:/.test(line) ? "example" : undefined}>{linked(line, open, chapters)}</p>)}</div>
            </div>
          );
        })}
        <div className="rulepager">
          {previous ? <button type="button" className="rulelink" onClick={() => open(addressOf(previous.id))}>Previous: {previous.title}</button> : <span />}
          {next ? <button type="button" className="rulelink" onClick={() => open(addressOf(next.id))}>Next: {next.title}</button> : <span />}
        </div>
        <p className="rulesource">Magic: The Gathering Comprehensive Rules, © Wizards of the Coast LLC.{rules.source && <> <a href={rules.source} target="_blank" rel="noreferrer">Original file</a>.</>}{rules.checkedAt && ` Checked ${new Date(rules.checkedAt).toLocaleString()}.`}</p>
      </div>
    </div>
  );
}
