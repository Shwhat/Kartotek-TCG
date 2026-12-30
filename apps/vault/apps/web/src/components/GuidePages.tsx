// ---------- Using Kartotek in the Wiki: short pages for day-to-day use ----------
import { type MouseEvent, useEffect, useRef } from "react";
import { renderMarkdown } from "../guide-markdown";
import { type Store, useApp } from "../store";
import { findGuides, WIKI_GUIDES } from "../wiki-guide";
import { openWikiPage } from "./NotesPane";

// ---------- page addresses: "guide:search-syntax", and "guide:search-syntax:3" for a heading on it ----------

const addressOf = (slug: string) => `guide:${slug}`;
const placeOf = (id: string) => {
  const [, slug, section] = /^guide:([a-z-]+)(?::(\d+))?$/.exec(id) ?? [];
  return { page: WIKI_GUIDES.find((item) => item.slug === slug), section };
};
export const isGuidePage = (id: string) => !!placeOf(id).page;
export const START_PAGE = addressOf(WIKI_GUIDES[0]!.slug);

/** Opens one of these pages in the Wiki tab. */
export function openGuide(store: Pick<Store, "setView">, slug: string) {
  store.setView("wiki");
  openWikiPage(addressOf(slug));
}

export function GuideTree({ openId, open }: { openId: string | null; open: (id: string) => void }) {
  const current = openId ? placeOf(openId).page : undefined;
  return (
    <div role="tree" aria-label="Using Kartotek">
      {WIKI_GUIDES.map((page) => (
        <div key={page.slug} role="treeitem" aria-level={1} aria-selected={page === current} className={page === current ? "trow on" : "trow"} onClick={() => open(addressOf(page.slug))}>
          <span className="tfold" /><span className="ttitle" title={page.title}>{page.title}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- the search box ----------

export function GuidesFound({ term, open }: { term: string; open: (id: string) => void }) {
  const found = findGuides(term);
  if (!found.length) return null;
  return (
    <section className="tsection">
      <h4>Guides found</h4>
      <div role="listbox" aria-label="Guides found">
        {found.map((hit) => (
          <button key={hit.slug} type="button" role="option" aria-selected={false} className="trow found" onClick={() => open(`${addressOf(hit.slug)}:${hit.anchor.replace(/\D/g, "")}`)}>
            <span className="rowmain"><span className="ttitle">{hit.title}</span><span className="rowmeta">{hit.section === hit.title ? "" : `${hit.section}: `}{hit.excerpt}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- the open page ----------

export function GuidePage({ id, open }: { id: string; open: (id: string) => void }) {
  const store = useApp();
  const body = useRef<HTMLDivElement>(null);
  const { page, section } = placeOf(id);
  useEffect(() => {
    if (section && section !== "0") body.current?.querySelector(`#guide-section-${section}`)?.scrollIntoView({ block: "start" });
  }, [id, section]);
  if (!page) return null;
  const at = WIKI_GUIDES.indexOf(page);
  const previous = WIKI_GUIDES[at - 1], next = WIKI_GUIDES[at + 1];
  // links to the Wiki and to the full guide open inside the program
  const follow = (event: MouseEvent) => {
    const href = (event.target as HTMLElement).closest("a")?.getAttribute("href") ?? "";
    const item = href.startsWith("/app/wiki?") ? new URLSearchParams(href.slice(href.indexOf("?"))).get("item") : null;
    if (!item && !href.startsWith("/about/")) return;
    event.preventDefault();
    if (item) open(item);
    else store.openAbout(href.slice("/about/".length));
  };
  return (
    <div className="npage bracketpage guidepage">
      <div className="nhead"><h2 className="ntitle">{page.title}</h2></div>
      <div className="nsub">Using Kartotek</div>
      <div className="rulesbody" ref={body}>
        <div className="guidetext" onClick={follow} dangerouslySetInnerHTML={{ __html: renderMarkdown(page.body).replace(/<h1.*?<\/h1>/, "") }} />
        <div className="rulepager">
          {previous ? <button type="button" className="rulelink" onClick={() => open(addressOf(previous.slug))}>Previous: {previous.title}</button> : <span />}
          {next ? <button type="button" className="rulelink" onClick={() => open(addressOf(next.slug))}>Next: {next.title}</button> : <span />}
        </div>
      </div>
    </div>
  );
}
