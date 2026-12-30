// ---------- dockable panels: filters, decks, card, deck list and import review ----------
import { openGuide } from "../components/GuidePages";
import { SetIcon } from "../components/CardMarks";
import { DEFAULT_RECENT_DAYS, isRecentDays, MAX_RECENT_DAYS } from "../../../server/src/search-visibility";
import { Suggest } from "../components/Suggest";
import { SymbolText } from "../components/SymbolPicker";
import { deckBracket } from "../components/DeckBracket";
import { DeckProfile } from "../components/DeckProfile";
import { type ReactNode, useEffect, useState, type KeyboardEvent } from "react";
import { request } from "../api";
import type { Action } from "../actions";
import { Icon } from "../icons";
import { type Store, useApp, zoneLabel } from "../store";
import { type CardDetail, type Deck, type Filters, FORMATS, formatName, LANGUAGES, money, SPECIAL_FOILS, type Zone } from "../types";
import { collectionMenu, deckMenu } from "../components/ItemMenus";
import { OptionPicker, OptionRow, OptionsButton, Segments } from "../components/Options";
import { choices, Picker } from "../components/Picker";
import { cardPrice } from "../deck-rules";
import { LIST_SORTS, type ListSort, sortList } from "../list-groups";
import type { PanelView } from "../prefs";
import { SCOPE_NAMES, useServerMatch } from "../filters";
import { readSyntax, showSyntax } from "../filter-syntax";
import { Meter } from "../views/CollectionView";
import { NoDeck, Quantity, zoneGroups } from "../views/Views";
import { cardMenu, ZoneButtons } from "../views/DeckView";
import { FinishBadge, UpgradeBadge } from "../components/CardMarks";
import { addCardToWishlist, AddButtons } from "../components/AddButtons";
import { entryKey } from "../library-state";
import { pickOrOpen } from "../components/PickOpen";
import { CardSections, usePanelResource } from "../components/CardSections";

/** Only the cards that joined the card database lately, with how many days back. The days can be typed; a number out of range is not saved. */
function RecentChoice() {
  const store = useApp();
  const { recentOnly = false, recentDays = DEFAULT_RECENT_DAYS } = store.prefs.searchVisibility;
  const [draft, setDraft] = useState(String(recentDays));
  useEffect(() => setDraft(String(recentDays)), [recentDays]);
  const save = (change: { recentOnly?: boolean; recentDays?: number }) => store.setPrefs({ searchVisibility: { ...store.prefs.searchVisibility, ...change } });
  return (
    <>
      <div><label><input type="checkbox" checked={recentOnly} onChange={(event) => save({ recentOnly: event.target.checked })} /> Only recently added cards</label></div>
      {recentOnly && <>
        <div className="prow"><label htmlFor="flt-recent-days">Days back</label>
          <input id="flt-recent-days" type="number" min="1" max={MAX_RECENT_DAYS} step="1" value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              const days = Number(event.target.value);
              if (isRecentDays(days)) save({ recentDays: days });
            }}
            onBlur={() => setDraft(String(recentDays))} /></div>
        <p className="note">Shows cards that card updates or the card maker added. Cards from the first download do not count.</p>
      </>}
    </>
  );
}

/** Which printings card searches show for this account. */
function SearchVisibilityChoices() {
  const store = useApp();
  return (
    <>
      <RecentChoice />
      <div><label><input type="checkbox" checked={store.prefs.searchVisibility.spoilers}
        onChange={(event) => store.setPrefs({ searchVisibility: { ...store.prefs.searchVisibility, spoilers: event.target.checked } })} /> Show unreleased printings</label></div>
      {([["magic", "Magic sets"], ["beyond", "Universes Beyond"], ["unclassified", "Custom and other cards"]] as const).map(([key, label]) => (
        <div key={key}><label><input type="checkbox" checked={store.prefs.searchVisibility[key]}
          onChange={(event) => store.setPrefs({ searchVisibility: { ...store.prefs.searchVisibility, [key]: event.target.checked } })} /> {label}</label></div>
      ))}
      <details>
        <summary>Printing languages</summary>
        {LANGUAGES.map(([code, label]) => (
          <div key={code}><label><input type="checkbox" checked={store.prefs.searchVisibility.languages.includes(code)}
            onChange={(event) => store.setPrefs({ searchVisibility: { ...store.prefs.searchVisibility, languages: event.target.checked
              ? [...store.prefs.searchVisibility.languages, code] : store.prefs.searchVisibility.languages.filter((lang) => lang !== code) } })} /> {label}</label></div>
        ))}
      </details>
    </>
  );
}

/** The Filters panel: it filters the open view (card search, the collection, the deck or a search inside it); each keeps its own filters. */
export function FiltersPanel({ actions, leave }: { actions: Record<string, Action>; leave?: () => void }) {
  const store = useApp();
  const filters = store.scopeFilters;
  const [syntaxDraft, setSyntaxDraft] = useState(filters.syntax);
  useEffect(() => { setSyntaxDraft(filters.syntax); }, [filters.syntax, store.filterScope]);
  const localView = store.filterScope === "collection" || store.filterScope === "deck" || store.filterScope === "tradeGive";
  const { error } = useServerMatch(filters, store.prefs.currency, localView);
  const set = (change: Partial<Filters>) => store.setScopeFilters(change);
  // the field shows the terms of the boxes too, and keeps the text as typed while the boxes still match it
  const [typed, setTyped] = useState({ scope: store.filterScope, text: "" });
  const currency = store.prefs.currency;
  const online = filters.syntaxMode === "online";
  const syntax = online ? syntaxDraft : showSyntax(filters, currency, typed.scope === store.filterScope ? typed.text : "");
  const typeSyntax = (text: string) => { setTyped({ scope: store.filterScope, text }); set(readSyntax(text, filters, currency)); };
  const searchIn = (mode: Filters["syntaxMode"]) =>
    set(mode === "online" ? { syntaxMode: mode } : { syntaxMode: mode, ...readSyntax(showSyntax(filters, currency), filters, currency) });
  const pick = (key: "color" | "rarity" | "format", options: Array<[string, string]>, label: string) => (
    <Picker id={`flt-${key}`} label={label} value={filters[key]} onChange={(value) => set({ [key]: value })} options={choices(options)} />
  );
  const text = (key: "type" | "set" | "name" | "text" | "creature" | "keyword" | "artist", placeholder: string) => (
    <input id={`flt-${key}`} value={filters[key]} placeholder={placeholder} onChange={(event) => set({ [key]: event.target.value })} />
  );
  const number = (key: keyof Filters, placeholder: string, step = "1") => (
    <input id={`flt-${String(key).toLowerCase()}`} type="number" step={step} value={filters[key]} placeholder={placeholder} aria-label={placeholder}
      onChange={(event) => set({ [key]: event.target.value })} />
  );
  const choose = (key: "made" | "owned" | "frame" | "foilType", options: Array<[string, string]>, label: string) => (
    <Picker id={`flt-${key.toLowerCase()}`} label={label} value={filters[key]} onChange={(value) => set({ [key]: value })} options={choices(options)} />
  );
  return (
    <div className="pbody">
      <div className="fltscope" role="status">Filtering: <b>{SCOPE_NAMES[store.filterScope]}</b></div>
      <details className="pgrp">
        <summary>Show in search results</summary>
        <p className="note">Applies to card searches and printing choices, not cards already in your collections or decks.</p>
        <label><input type="checkbox" checked={store.searchVisibilityBypass} onChange={(event) => store.setSearchVisibilityBypass(event.target.checked)} /> Temporarily show all printings</label>
        <p className="note">The temporary bypass lasts until you reload or close the app. Your other choices follow your account.</p>
        <SearchVisibilityChoices />
      </details>
      <div className="pgrp">
        <div className="prow"><label htmlFor="flt-syntax-mode">Search in</label>
          <Picker id="flt-syntax-mode" label="Search in" value={filters.syntaxMode} onChange={(value) => searchIn(value === "online" ? "online" : "")}
            options={choices([["", "Kartotek"], ["online", "Scryfall"]])} /></div>
        <div className="prow"><label htmlFor="flt-syntax">Advanced search</label>
          <input id="flt-syntax" value={syntax} placeholder="t:dragon mv<=5"
            onChange={(event) => { if (online) setSyntaxDraft(event.target.value); else typeSyntax(event.target.value); }}
            onKeyDown={(event) => { if (online && event.key === "Enter") set({ syntax: syntaxDraft }); }} /></div>
        <p className="note"><button type="button" className="rulelink" onClick={() => { leave?.(); openGuide(store, "search-syntax"); }}>Search syntax help</button></p>
        {online && <>
          <button type="button" className="btn small" onClick={() => set({ syntax: syntaxDraft })}>Search Scryfall</button>
          <p className="note">Broad searches may take several minutes.</p>
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="pgrp">
        <h4>Card</h4>
        <div className="prow"><label htmlFor="flt-type">Type</label>{text("type", "Creature")}</div>
        <div className="prow"><label htmlFor="flt-set">Set code</label><span className="withbtn">{text("set", "lea")}{filters.set.trim() && <SetIcon code={filters.set.trim()} big />}</span></div>
        <div className="prow"><label htmlFor="flt-color">Color</label>{pick("color", [["", "Any color"], ["W", "White"], ["U", "Blue"], ["B", "Black"], ["R", "Red"], ["G", "Green"]], "Color")}</div>
        <div className="prow"><label htmlFor="flt-rarity">Rarity</label>{pick("rarity", [["", "Any rarity"], ["common", "Common"], ["uncommon", "Uncommon"], ["rare", "Rare"], ["mythic", "Mythic"]], "Rarity")}</div>
        <div className="prow"><label htmlFor="flt-format">Legal in</label>{pick("format", [["", "Any format"], ...FORMATS.filter((f) => f !== "casual").map((f): [string, string] => [f, formatName(f)])], "Legal in")}</div>
        <div className="prow"><label htmlFor="flt-name">Name</label>{text("name", "angel")}</div>
        <div className="prow"><label htmlFor="flt-text">Card text</label>{text("text", "draw a card")}</div>
        <div className="prow"><label htmlFor="flt-creature">Creature type</label><Suggest id="flt-creature" mode="types" value={filters.creature} placeholder="Elf" onValue={(value) => set({ creature: value })} /></div>
        <div className="prow"><label htmlFor="flt-keyword">Keyword</label><Suggest id="flt-keyword" mode="keywords" value={filters.keyword} placeholder="Flying" onValue={(value) => set({ keyword: value })} /></div>
        <div className="prow"><label htmlFor="flt-artist">Artist</label><Suggest id="flt-artist" mode="artists" value={filters.artist} placeholder="Rebecca Guay" onValue={(value) => set({ artist: value })} /></div>
      </div>
      <div className="pgrp">
        <h4>Art and role</h4>
        <div className="prow"><label htmlFor="flt-art">Art shows</label><TagInput id="flt-art" kind="art" value={filters.art} placeholder="cat" onChange={(art) => set({ art })} /></div>
        <div className="prow"><label htmlFor="flt-role">Role</label><TagInput id="flt-role" kind="oracle" value={filters.role} placeholder="removal" onChange={(role) => set({ role })} /></div>
      </div>
      <div className="pgrp">
        <h4>Power and toughness</h4>
        <div className="prow"><label htmlFor="flt-powmin">Power</label><span className="rangebox">{number("powMin", "Min")}{number("powMax", "Max")}</span></div>
        <div className="prow"><label htmlFor="flt-toumin">Toughness</label><span className="rangebox">{number("touMin", "Min")}{number("touMax", "Max")}</span></div>
      </div>
      <div className="pgrp">
        <h4>Printing</h4>
        <div className="prow"><label htmlFor="flt-pricemin">Price</label><span className="rangebox">{number("priceMin", "Min", "0.01")}{number("priceMax", "Max", "0.01")}</span></div>
        <div className="prow"><label htmlFor="flt-made">Finish</label>{choose("made", [["", "Any finish"], ["foil", "Foil"], ["etched", "Etched"], ["nonfoil", "Regular"]], "Finish")}</div>
        <div className="prow"><label htmlFor="flt-foiltype">Foil type</label>{choose("foilType", [["", "Any foil"], ...Object.entries(SPECIAL_FOILS).sort((a, b) => a[1].localeCompare(b[1]))], "Foil type")}</div>
        <div className="prow"><label htmlFor="flt-frame">Frame</label>{choose("frame", [["", "Any frame"], ["fullart", "Full art"], ["borderless", "Borderless"], ["showcase", "Showcase"], ["extendedart", "Extended art"], ["promo", "Promo"]], "Frame")}</div>
        <div className="prow"><label htmlFor="flt-yearmin">Released</label><span className="rangebox">{number("yearMin", "From year")}{number("yearMax", "To year")}</span></div>
        <div className="prow"><label htmlFor="flt-owned">Owned</label>{choose("owned", [["", "Any"], ["owned", "Owned"], ["notowned", "Not owned"]], "Owned")}</div>
      </div>
      <div className="pgrp">
        <h4>Mana value</h4>
        <div className="prow"><label htmlFor="flt-mvmin">From</label>
          <input id="flt-mvmin" type="number" min="0" max="100" step="0.5" value={filters.mvMin} placeholder="Min" onChange={(event) => set({ mvMin: event.target.value })} /></div>
        <div className="prow"><label htmlFor="flt-mvmax">To</label>
          <input id="flt-mvmax" type="number" min="0" max="100" step="0.5" value={filters.mvMax} placeholder="Max" onChange={(event) => set({ mvMax: event.target.value })} /></div>
      </div>
      <div className="btnrow"><button type="button" className="btn" disabled={actions.clearFilters?.disabled} onClick={actions.clearFilters?.run}>Clear filters</button></div>
    </div>
  );
}

/** A box for an Art or Role tag with suggestions from the card database as you type. */
function TagInput({ id, kind, value, placeholder, onChange }: { id: string; kind: "art" | "oracle"; value: string; placeholder: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Array<{ label: string; uses: number }>>([]);
  useEffect(() => {
    if (!open || !value.trim()) {
      setFound([]);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      void request<Array<{ label: string; uses: number }>>(`/api/tags?kind=${kind}&q=${encodeURIComponent(value.trim())}`)
        .then((list) => { if (live) setFound(list.slice(0, 8)); })
        .catch(() => { if (live) setFound([]); });
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [open, value, kind]);
  return (
    <span className="taginput">
      <input id={id} value={value} placeholder={placeholder} autoComplete="off" onChange={(event) => onChange(event.target.value)}
        onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)} />
      {open && found.length > 0 && (
        <span className="tagsuggest" role="listbox" aria-label={kind === "art" ? "Art tags" : "Role tags"}>
          {found.map((tag) => (
            <button key={tag.label} type="button" role="option" aria-selected={tag.label === value}
              onMouseDown={(event) => { event.preventDefault(); onChange(tag.label); setOpen(false); }}>
              {tag.label} <span className="muted">{tag.uses}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** In the Collection and Deck tabs one click opens a collection or deck; elsewhere one click picks it and a double click opens it. */
const opensOnClick = (store: Store) => !store.cardPage && (store.view === "collection" || store.view === "deck");

/** The top of a panel: its find box, its buttons, and its settings behind the three lines in the corner. */
function PanelBar({ term, onTerm, find, title, settings, children }: {
  term: string; onTerm: (term: string) => void; find: string; title: string; settings: ReactNode; children?: ReactNode;
}) {
  return (
    <div className="navbar panelbar">
      <input className="search" type="search" value={term} onChange={(event) => onTerm(event.target.value)} placeholder={find} aria-label={find} />
      {children}
      <OptionsButton title={title} menu>{settings}</OptionsButton>
    </div>
  );
}

/** The View setting of a panel. */
function ViewSetting({ pref, pictures }: { pref: "collectionPanelView" | "deckPanelView" | "deckListView"; pictures: string }) {
  const store = useApp();
  const views: Array<[PanelView, string]> = [["grid", "Grid"], ["covers", `List with ${pictures}`], ["list", "List"]];
  return <OptionRow label="View"><Segments label="View" value={store.prefs[pref]} options={views} onChange={(view) => store.setPrefs({ [pref]: view })} /></OptionRow>;
}

/** Every word typed must be in the text, in any order. */
const finds = (term: string, text: string) => term.trim().toLowerCase().split(/\s+/).every((word) => text.toLowerCase().includes(word));

/** A picture in a panel; an empty card shape when there is none. */
const Cover = ({ image }: { image?: string | null }) => image
  ? <img className="navcover" src={image} alt="" loading="lazy" /> : <span className="navcover none" aria-hidden="true" />;

export function CollectionsPanel({ actions }: { actions: Record<string, Action> }) {
  const store = useApp();
  const oneClick = opensOnClick(store);
  const list = store.collections ?? [];
  const view = store.prefs.collectionPanelView;
  const [term, setTerm] = useState("");
  const shown = list.filter((item) => finds(term, `${item.name} ${item.kind === "wishlist" ? "wishlist" : ""} ${item.role === "member" ? item.owner.name : ""}`));
  return (
    <div className="pbody flush">
      <PanelBar term={term} onTerm={setTerm} find="Find a collection" title="Collections panel settings" settings={<ViewSetting pref="collectionPanelView" pictures="covers" />}>
        <button type="button" className="btn small" onClick={actions["collection.new"]?.run}>New...</button>
      </PanelBar>
      {store.collections !== null && list.length === 0 && <p className="note pad">No collections yet</p>}
      {list.length > 0 && shown.length === 0 && <p className="note pad">Nothing matches</p>}
      <div className={`navitems ${view}`}>
      {shown.map((item) => {
        // the collection selected last is where new cards go; with a deck selected last no collection is highlighted
        const selected = store.prefs.addTo === "collection" && store.prefs.targetCollection === item.id;
        return (
          <div key={item.id} className={`navitem colitem${selected ? " active" : ""}`} role="button" aria-current={selected || undefined}
            {...pickOrOpen(`c:${item.id}`, () => store.targetCollection(item.id), () => { store.openCollection(item.id); store.setView("collection"); }, oneClick)} {...collectionMenu(store, item)}>
            {view !== "list" && <Cover image={item.coverImage} />}
            <span className="colline">
              <span className="nl">{item.name}</span>
              {selected && store.prefs.targetCollection === item.id && <span className="target-mark strong" title="New cards are added here">Adding here</span>}
              {item.kind === "wishlist" && <span className="badge wish" title="Cards here are wanted, not owned">Wishlist</span>}
              {item.role === "member" && <span className="badge" title={`Shared by ${item.owner.name}`}>Shared</span>}
              {item.role === "owner" && item.sharedWith.length > 0 && <span className="badge" title={`Shared with ${item.sharedWith.map((person) => person.name).join(", ")}`}>Shared</span>}
            </span>
            <span className="colline sub">
              <span className="cnt">{item.cardCount} cards, {money(item.value[store.prefs.currency], store.prefs.currency)}</span>
              {item.progress && <><Meter owned={item.progress.owned} total={item.progress.total} label={`${item.name} completion`} />
                <span className="cnt">{item.progress.total ? Math.floor((item.progress.owned / item.progress.total) * 100) : 0}%</span></>}
            </span>
          </div>
        );
      })}
      </div>
    </div>
  );
}

/** Decks grouped by format in the order of the format list, Casual last; each group keeps the list's order. */
export function deckGroups(decks: Deck[]): Array<[string, Deck[]]> {
  const groups = new Map<string, Deck[]>();
  for (const deck of decks) groups.set(deck.format, [...(groups.get(deck.format) ?? []), deck]);
  const order: readonly string[] = FORMATS;
  const rank = (format: string) => (format === "casual" ? order.length : order.includes(format) ? order.indexOf(format) : order.length - 1);
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b));
}

export function DecksPanel({ actions }: { actions: Record<string, Action> }) {
  const store = useApp();
  const oneClick = opensOnClick(store);
  const view = store.prefs.deckPanelView;
  const [term, setTerm] = useState("");
  const shown = store.decks.filter((deck) => finds(term, `${deck.name} ${deck.commander ?? ""} ${(deck.themes ?? []).join(" ")} ${deckBracket(deck)?.label ?? ""}`));
  return (
    <div className="pbody flush">
      <PanelBar term={term} onTerm={setTerm} find="Find a deck" title="Decks panel settings" settings={<ViewSetting pref="deckPanelView" pictures="covers" />}>
        <button type="button" className="btn small" onClick={actions.newDeck?.run}>New...</button>
      </PanelBar>
      {store.decks.length === 0 && <p className="note pad">No decks yet</p>}
      {store.decks.length > 0 && shown.length === 0 && <p className="note pad">Nothing matches</p>}
      {deckGroups(shown).map(([format, decks]) => (
        <div key={format} role="group" aria-label={formatName(format)}>
          <div className="navgroup">{formatName(format)} <span className="cnt">{decks.length}</span></div>
          <div className={`navitems ${view}`}>
          {decks.map((deck) => {
            // the deck selected last is where new cards go; with a collection selected last no deck is highlighted
            const selected = store.prefs.addTo === "deck" && store.deck?.id === deck.id;
            return (
              <div key={deck.id} className={`navitem colitem${selected ? " active" : ""}`} role="button" aria-current={selected || undefined}
                title={[deck.commander, formatName(deck.format)].filter(Boolean).join(", ")}
                {...pickOrOpen(`d:${deck.id}`, () => void store.targetDeck(deck.id), () => void store.openDeck(deck.id).then((opened) => { if (opened) store.setView("deck"); }), oneClick)} {...deckMenu(store, deck)}>
                {view !== "list" && <Cover image={deck.image_url} />}
                <span className="colline">
                  <span className="nl">{deck.name}</span>
                  {selected && store.deck?.id === deck.id && <span className="target-mark strong" title="New cards are added here">Adding here</span>}
                  {(deck.role === "member" || (deck.sharedWith?.length ?? 0) > 0) && <span className="badge">Shared</span>}
                </span>
                <span className="colline sub">
                  <span className="cnt">{deck.card_count ?? 0} cards, {money(deck.value?.[store.prefs.currency] ?? 0, store.prefs.currency)}</span>
                </span>
                <DeckProfile deck={deck} />
              </div>
            );
          })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function CardPanel({ actions }: { actions: Record<string, Action> }) {
  const store = useApp();
  const card = store.cardDetail;
  if (!card) return <div className="pbody"><p className="note">No card selected</p></div>;
  return <CardPanelSelection key={card.id} selected={card} actions={actions} />;
}

function cardPanelKeyDown(event: KeyboardEvent) {
  if (event.key === "Enter" && event.target instanceof HTMLElement && event.target.closest("summary, button")) event.stopPropagation();
}

function CardPanelSelection({ selected, actions }: { selected: CardDetail; actions: Record<string, Action> }) {
  const [id, setId] = useState(selected.id);
  if (id === selected.id) return <CardPanelContent card={selected} selectedId={selected.id} actions={actions} onVersion={setId} />;
  return <CardPanelPreview key={id} id={id} selectedId={selected.id} actions={actions} onVersion={setId} />;
}

function CardPanelPreview({ id, selectedId, actions, onVersion }: {
  id: string; selectedId: string; actions: Record<string, Action>; onVersion: (id: string) => void;
}) {
  const { data, error, retry } = usePanelResource<CardDetail>(`/api/cards/${encodeURIComponent(id)}`);
  if (!data) return <div className="pbody" onKeyDown={cardPanelKeyDown}>
    <button type="button" className="btn small" onClick={() => onVersion(selectedId)}>Back to selected card</button>
    {error ? <div role="alert" className="note err">Could not load this version: {error} <button type="button" className="btn small" onClick={retry}>Retry</button></div>
      : <p className="note">Loading the card</p>}
  </div>;
  return <CardPanelContent card={data} selectedId={selectedId} actions={actions} onVersion={onVersion} />;
}

function CardPanelContent({ card, selectedId, actions, onVersion }: {
  card: CardDetail; selectedId: string; actions: Record<string, Action>; onVersion: (id: string) => void;
}) {
  const store = useApp();
  // the deck card or collection copy selected, for its finish
  const pickedDeckCard = card.id === selectedId && store.selection?.view === "deck" ? store.deck?.cards.find((item) => String(item.entry_id) === store.selection!.key) : undefined;
  const pickedEntry = card.id === selectedId && store.selection?.view === "collection" ? store.collection?.find((item) => entryKey(item) === store.selection!.key) : undefined;
  return (
    <div className="pbody cardpanel" onKeyDown={cardPanelKeyDown}>
      {card.id !== selectedId && <button type="button" className="btn small" onClick={() => onVersion(selectedId)}>Back to selected card</button>}
      {card.image_url && <img className="cardimg" src={card.image_url} alt={card.name} />}
      <div className="ident">{card.name} <FinishBadge finish={pickedDeckCard?.finish ?? pickedEntry?.foil} promoTypes={card.promo_types} />{pickedDeckCard && <UpgradeBadge card={pickedDeckCard} />}</div>
      <div className="sub">{card.type_line}</div>
      <div className="btnrow">
        <AddButtons store={store} card={card} large />
        <button type="button" className="btn" onClick={card.id === selectedId ? actions["wishlist.add"]?.run : () => void addCardToWishlist(store, card)}>Add to wishlist</button>
        <button type="button" className="btn" onClick={() => void store.addToCollection(card.id, card.name, undefined, undefined, true)}>Add as proxy</button>
        {actions.scan && <button type="button" className="btn" onClick={actions.scan.run}>Scan cards</button>}
      </div>
      <CardSections card={card} onVersion={onVersion} />
    </div>
  );
}

export function DeckListPanel({ actions }: { actions: Record<string, Action> }) {
  const store = useApp();
  const { deck } = store;
  const [term, setTerm] = useState("");
  const deckId = deck?.id;
  useEffect(() => { setTerm(""); }, [deckId]);
  if (!deck) return <div className="pbody"><NoDeck actions={actions} compact /></div>;
  const total = deck.cards.filter((card) => card.zone === "main" || card.zone === "commander").reduce((sum, card) => sum + card.quantity, 0);
  const { deckListView: view, deckListSort: sort, deckZoneView: zone, currency } = store.prefs;
  const found = deck.cards.filter((card) => finds(term, `${card.name} ${card.type_line} ${(card.tags ?? []).join(" ")}`));
  const groups = zoneGroups(found).filter((group) => zone === "all" || group.zone === zone);
  return (
    <div className="pbody flush">
      <PanelBar term={term} onTerm={setTerm} find="Find a card in this deck" title="Deck list settings" settings={<>
        <ViewSetting pref="deckListView" pictures="pictures" />
        <OptionPicker id="decklist-sort" name="Sort" label="Sort the deck list" value={sort} options={choices(LIST_SORTS)} onChange={(value) => store.setPrefs({ deckListSort: value as ListSort })} />
      </>} />
      <div className="dlhead">
        <div className="ident">{deck.name}</div>
        <div className="sub">{formatName(deck.format)}, {total} cards</div>
        <DeckProfile deck={deck} />
        <ZoneButtons actions={actions} />
      </div>
      {deck.cards.length === 0 && <p className="note pad">This deck is empty</p>}
      {deck.cards.length > 0 && groups.length === 0 && <p className="note pad">{term.trim() ? "Nothing matches" : `No cards in ${zoneLabel(zone as Zone)}`}</p>}
      {groups.map((group) => (
        <div key={group.zone}>
          <div className="navgroup">{zoneLabel(group.zone)} <span className="cnt">{group.count}</span></div>
          <div className={`navitems ${view}`}>
          {sortList(group.cards, sort, (card) => cardPrice(card, currency)).map((card) => {
            const key = String(card.entry_id);
            const active = store.selection?.view === "deck" && store.selection.key === key;
            return (
              <div key={key} className={active ? "dlrow active" : "dlrow"} onClick={() => store.select({ view: "deck", key, printingId: card.card_id })} {...cardMenu(store, card)}>
                {view !== "list" && <Cover image={card.image_url} />}
                <span className="num">{card.quantity}</span>
                <span className="nl">{card.name}</span>
                <FinishBadge finish={card.finish} promoTypes={card.promo_types} /><UpgradeBadge card={card} />
                {(card.missing ?? 0) > 0 && <span className="badge miss" title={`${card.missing} missing`}>Missing</span>}
                <Quantity value={card.quantity} name={card.name} max={100} onChange={(quantity) => void store.setDeckQuantity(card, quantity)} />
              </div>
            );
          })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReviewPanel() {
  const store = useApp();
  const { review } = store;
  if (!review) return <div className="pbody"><p className="note">No import yet</p></div>;
  return (
    <div className="pbody flush">
      <div className="revhead">
        <b>{review.title}</b>
        <span className="sub">{review.done ? "Imported" : "Preview"}: {review.report.matchedRows} matched lines ({review.report.importedQuantity} cards), {review.report.unmatched.length} skipped</span>
        <button type="button" className="btn small" onClick={() => store.setReview(null)}>Clear</button>
      </div>
      {review.report.unmatched.length === 0 && <p className="note pad">Every row matched</p>}
      {review.report.unmatched.map((item) => (
        <div className="msg" key={`${item.row}-${item.name}`}>
          <span className="lv w">Skipped</span>
          <span className="rown">Row {item.row}</span>
          <span>{item.name ? <b>{item.name}: </b> : null}{item.reason}</span>
        </div>
      ))}
    </div>
  );
}

export function PanelIcon({ name }: { name: string }) {
  return <Icon name={name} className="nicon" />;
}
