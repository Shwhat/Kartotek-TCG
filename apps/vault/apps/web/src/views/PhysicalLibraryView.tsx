import { StorageTools } from "./StorageTools";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { changeCount, request } from "../api";
import { openGuide } from "../components/GuidePages";
import { closeDialog, confirmDialog, customDialog } from "../components/Dialog";
import { CardFrame } from "../components/CardFrame";
import { BarOptions, cardGridColumns, LayoutRows } from "../components/Options";
import { CountPip, FinishPip, PricePip } from "../components/CardMarks";
import { ManaCost } from "../components/GroupedList";
import { Thumb } from "./Views";
import { choices, Picker } from "../components/Picker";
import { setKept, useKept, useKeptScroll } from "../kept";
import { useApp } from "../store";
import { openLabels } from "./forge-labels";
import { withLocationsPlaced } from "../card-layout";
import { conditionName, copyPrice, finishLabel, languageName } from "../types";
import { finishName } from "../components/CardMarks";
import { entryKey } from "../library-state";
import {
  defaultTaxonomy, EMPTY_LIBRARY_FILTERS, entryCallNumber, matchesLibrary, orderedTaxonomy, PHYSICAL_LIBRARY_CHANGED, roleIds, shelfOrder,
  type LibraryClassification, type LibraryCollection, type LibraryEntry, type LibraryFilters, type PhysicalLibrary, type PhysicalLocation, type TaxonomyNode,
} from "../physical-library";

const COLORS: Array<[string, string]> = [["", "All colors"], ["W", "White"], ["U", "Blue"], ["B", "Black"], ["R", "Red"], ["G", "Green"], ["M", "Multicolor"], ["C", "Colorless"], ["L", "Lands"]];
const CURVES: Array<[string, string]> = [["", "All mana values"], ["0-1", "0-1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6+", "6+"]];

/** The Library as it was last loaded, so closing a card page shows it again at once. In memory only: signing out reloads the page. */
let held: { data: PhysicalLibrary; changes: number; at: number } | null = null;
const HELD_FRESH = 60_000;

export function PhysicalLibraryView() {
  const store = useApp();
  const [data, setData] = useState<PhysicalLibrary | null>(() => held?.data ?? null);
  const [error, setError] = useState("");
  const [filters, setFilters] = useKept<LibraryFilters>("library:filters", EMPTY_LIBRARY_FILTERS);
  const [limit, setLimit] = useKept("library:limit", 60);
  const [page, setPage] = useKept("library:page", 0);
  const layout = store.phone ? store.prefs.libraryLayoutPhone : store.prefs.libraryLayout;
  const [settings, setSettings] = useState(false);
  const [notice, setNotice] = useState("");
  const editing = useRef(false);
  editing.current = settings;
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const current = ++generation.current;
    const changes = changeCount();
    try {
      const next = await request<PhysicalLibrary>("/api/physical-library");
      if (current === generation.current) {
        held = { data: next, changes, at: Date.now() };
        setData(next);
        setError("");
      }
    } catch (reason) {
      if (current === generation.current) {
        held = null;
        setData(null);
        setError(reason instanceof Error ? reason.message : "Could not load the physical Library.");
      }
    }
  }, []);
  useEffect(() => {
    // back from a card page: the cards already show, and are loaded again behind them only when something may have changed
    if (!held || held.changes !== changeCount() || Date.now() - held.at > HELD_FRESH) void reload();
    const changed = () => {
      const entryEditor = document.querySelector("dialog#dlg .library-editor");
      if (editing.current || entryEditor) setNotice("Library data changed or access was refreshed. Unsaved editors were closed; reopen them to review and reapply your changes.");
      if (entryEditor) closeDialog();
      held = null;
      setData(null);
      void reload();
    };
    window.addEventListener(PHYSICAL_LIBRARY_CHANGED, changed);
    const visible = () => { if (document.visibilityState === "visible") changed(); };
    document.addEventListener("visibilitychange", visible);
    return () => {
      generation.current++;
      window.removeEventListener(PHYSICAL_LIBRARY_CHANGED, changed);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [reload]);
  // other filters or another layout start at the first cards; opening the Library again does not
  const listed = useRef({ filters, layout });
  useEffect(() => {
    if (listed.current.filters === filters && listed.current.layout === layout) return;
    listed.current = { filters, layout };
    setPage(0);
    setLimit(60);
  }, [filters, layout, setPage, setLimit]);
  const viewRef = useRef<HTMLElement>(null);
  useKeptScroll("library:list", viewRef, data !== null);
  const collections = data?.collections ?? [];
  const collectionMap = useMemo(() => new Map(collections.map((collection) => [collection.id, collection])), [data]);
  const taxonomy = collections.find((collection) => collection.id === filters.collection)?.taxonomy ?? defaultTaxonomy();
  const shelved = useMemo(() => shelfOrder(data?.entries ?? [], collectionMap), [data, collectionMap]);
  const entries = useMemo(() => shelved.filter((entry) => matchesLibrary(entry, filters)), [shelved, filters]);
  const setFilter = (key: keyof LibraryFilters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value })); setLimit(60);
  };
  const pages = Math.max(1, Math.ceil(entries.length / 9));
  const currentPage = Math.min(page, pages - 1);
  const shown = layout === "binder" ? entries.slice(currentPage * 9, currentPage * 9 + 9) : entries.slice(0, limit);
  const edit = (entry: LibraryEntry, collection: LibraryCollection) => {
    customDialog(`Library entry: ${entry.name}`, (close) => <EntryEditor entry={entry} collection={collection}
      onSaved={async () => { close(); await reload(); }} />, 620, "Close");
  };
  const pick = (label: string, key: keyof LibraryFilters, options: Array<[string, string]>) => (
    <label>{label}<Picker label={label} value={filters[key]} options={choices(options)} onChange={(value) => setFilter(key, value)} /></label>
  );
  return (
    <section className="view physical-library" id="view-library" ref={viewRef}>
      <header className="library-head">
        <h2>Physical Library</h2>
        <button type="button" className="btn" onClick={() => {
          setKept("labels:source", Object.values(filters).some(Boolean) ? "shown" : "all");
          setKept("labels:tab", "auto");
          openLabels(store);
        }}>Print labels</button>
        <StorageTools initial={filters.collection} refresh={reload} />
        <button type="button" className="btn" aria-expanded={settings} onClick={() => setSettings(!settings)}>Sharing and filing codes</button>
        <button type="button" className="btn" onClick={() => openGuide(store, "filing-cards")}>How filing works</button>
        <button type="button" className="btn" onClick={() => void reload()}>Refresh</button>
        <BarOptions title="Library options" min={420} row>
          <LayoutRows name="Library cards" layout={layout} size={store.prefs.librarySize}
            onLayout={(value) => store.setPrefs(store.phone ? { libraryLayoutPhone: value } : { libraryLayout: value })}
            onSize={(librarySize) => store.setPrefs({ librarySize })} />
          <label className="optcheck"><input type="checkbox" checked={store.prefs.libraryTracking}
            onChange={(event) => store.setPrefs(event.target.checked
              ? { libraryTracking: true, cardLayout: withLocationsPlaced(store.prefs.cardLayout) } : { libraryTracking: false })} /> Show where cards are stored</label>
        </BarOptions>
      </header>
      <p className="note">Browse owned cards across your collections. Cards are in call number order: class, name, set, then collector number. Wishlists are excluded.</p>
      {notice && <p role="status" className="note">{notice} <button type="button" className="btn small" onClick={() => setNotice("")}>Dismiss</button></p>}
      {settings && <LibrarySettings collections={collections} onSaved={reload} />}
      <div className="library-filters">
        <label>Search Library<input aria-label="Search Library" value={filters.text} onChange={(event) => setFilter("text", event.target.value)} placeholder="Card, rules text, set or location" /></label>
        {pick("Collection", "collection", [["", "All collections"], ...collections.map((collection): [string, string] => [collection.id, collection.name])])}
        {pick("Role", "role", [["", "All roles"], ["unclassified", "Unclassified"], ...orderedTaxonomy(taxonomy).map((node): [string, string] => [node.id, `${node.parentId ? "  " : ""}${node.code} ${node.label}`])])}
        {pick("Color", "color", COLORS)}
        {pick("Card type", "type", [["", "All card types"], ["C", "Creatures"], ["N", "Noncreatures"]])}
        {pick("Mana value", "curve", CURVES)}
        <label>Within color identity<input aria-label="Within color identity" value={filters.identity} onChange={(event) => setFilter("identity", event.target.value.toUpperCase().replace(/[^WUBRG]/g, ""))} placeholder="e.g. BG (includes colorless)" /></label>
        <button type="button" className="btn" onClick={() => { setFilters(EMPTY_LIBRARY_FILTERS); setLimit(60); }}>Clear filters</button>
      </div>
      {!filters.collection && <p className="note">Choose a collection to see its own role codes and order.</p>}
      {error && <p role="alert" className="library-error">{error} <button type="button" className="btn" onClick={() => void reload()}>Try again</button></p>}
      {!data && !error && <p role="status">Loading Library...</p>}
      {data && <p role="status">{entries.reduce((total, entry) => total + entry.quantity, 0).toLocaleString()} cards in {entries.length.toLocaleString()} {entries.length === 1 ? "entry" : "entries"}</p>}
      {data && entries.length === 0 && <p>No cards match. Add cards to a collection or clear the filters.</p>}
      <div className={layout === "list" ? "list library-catalog" : layout === "binder" ? "binderarea" : "gridwrap"}>
      <div className={layout === "list" ? "library-list" : layout === "binder" ? "binder library-catalog" : `cardgrid library-catalog size-${store.prefs.librarySize}`}
        style={layout === "grid" ? { gridTemplateColumns: cardGridColumns(store.prefs.librarySize, store.phone) } : undefined}
        role="listbox" aria-label="Physical Library cards">
        {shown.map((entry) => {
          const collection = collectionMap.get(entry.collection_id);
          if (!collection) return null;
          const key = entryKey(entry);
          const callNumber = entryCallNumber(entry, collection);
          const effective = roleIds(entry);
          const roles = orderedTaxonomy(collection.taxonomy).filter((node) => effective.includes(node.id)).map((node) => node.id);
          const badges = <div className="library-roles">
            {roles.length ? roles.map((id) => {
              const node = collection.taxonomy.find((item) => item.id === id);
              return <button type="button" className="badge tag" key={id} title={node?.label}
                onClick={(event) => { event.stopPropagation(); setFilter("role", id); }}>{node?.code} {node?.label}</button>;
            }) : <span className="badge">Unclassified</span>}
          </div>;
          const buttons = <div className="resbtns">
            {collection.canEdit ? <button type="button" className="btn small" onClick={() => edit(entry, collection)}>Edit library details</button>
              : <span className="note">The owner has not shared Library data.</span>}
            {store.deck && <button type="button" className="btn small" onClick={() => void store.addToDeck(entry.id, entry.name, undefined, { finish: finishName(entry.foil) })}>Add to {store.deck.name}</button>}
          </div>;
          const from = <span className="library-info">{entry.collection_name} | {entry.set_code.toUpperCase()} #{entry.collector_number}</span>;
          const call = <span className="library-info">Call number: {callNumber ?? "None until the card has a class"}</span>;
          const stored = store.prefs.libraryTracking && <div className="library-info library-locations">
            <b>Stored in</b>
            {entry.library.locations.map((place) => <span key={place.label}>{place.label}: {place.quantity}</span>)}
            <span>No location: {entry.quantity - entry.library.locations.reduce((total, place) => total + place.quantity, 0)}</span>
          </div>;
          const linked = !!entry.decks?.length && <span className="library-info">Linked decks: {entry.decks.map((deck) => `${deck.name} (${deck.quantity})`).join(", ")}</span>;
          const picture = <button type="button" className="pocket" aria-label={entry.name}
            title={`${entry.name}, ${entry.set_name} ${entry.collector_number}, ${entry.collection_name}`}
            onClick={() => store.setCardPage(entry.id)}>
            {entry.image_url ? <img src={entry.image_url} alt={entry.name} loading="lazy" draggable={false} /> : <span className="pocketname">{entry.name}</span>}
          </button>;
          const finish = <><FinishPip finish={entry.foil} promoTypes={entry.promo_types} />
            {entry.condition !== "NM" && <span className="badge" title={conditionName(entry.condition)}>{entry.condition}</span>}
            {entry.language !== "en" && <span className="badge" title={languageName(entry.language)}>{entry.language.toUpperCase()}</span>}
            {entry.proxy && <span className="badge proxy">Proxy</span>}</>;
          return (
            <article key={key} className="library-card">
              {layout === "list" ? <div className="row">
                <button type="button" className="tag" aria-label={entry.name} onClick={() => store.setCardPage(entry.id)}><Thumb url={entry.image_url} /></button>
                <div className="rowmain">
                  <div className="rowtitle"><b>{entry.name}</b><ManaCost cost={entry.mana_cost} />{finish}<CountPip count={entry.quantity} /></div>
                  <div className="rowsub">{entry.type_line} | {finishLabel(entry.foil, entry.promo_types)} | {conditionName(entry.condition)}, {languageName(entry.language)}</div>
                  {badges}<div className="rowsub library-summary">{from}{call}{stored}{linked}</div>
                </div>
                {buttons}
              </div> : <CardFrame section="library" className="stackcell" picture={picture} pieces={{
                count: <CountPip count={entry.quantity} />, finish,
                marks: entry.custom ? <span className="badge custom">Custom</span> : null,
                price: <PricePip price={copyPrice(entry, store.prefs.currency)} />, roles: badges,
                collection: from, callnumber: call, locations: stored, decks: linked, buttons,
              }} />}
            </article>
          );
        })}
        {layout === "binder" && Array.from({ length: 9 - shown.length }, (_, index) => <div key={`empty-${index}`} className="pocket emptypocket" aria-hidden="true" />)}
      </div>
      </div>
      {layout === "binder" && <div className="binderpager">
        <button type="button" className="btn small" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous page</button>
        <span>Page {currentPage + 1} of {pages}</span>
        <button type="button" className="btn small" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)}>Next page</button>
      </div>}
      {layout !== "binder" && entries.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + 60)}>Show more catalog cards</button>}
    </section>
  );
}

function EntryEditor({ entry, collection, onSaved }: { entry: LibraryEntry; collection: LibraryCollection; onSaved: () => Promise<void> }) {
  const store = useApp();
  const original = entry.library.classification;
  const [automatic, setAutomatic] = useState(original.roles === null);
  const [roles, setRoles] = useState(roleIds(entry));
  const [primaryMode, setPrimaryMode] = useState(original.primaryMode);
  const [primaryId, setPrimaryId] = useState(original.primaryId ?? "");
  const [locations, setLocations] = useState<Array<{ label: string; quantity: string }>>(entry.library.locations.map((place) => ({ label: place.label, quantity: String(place.quantity) })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const effective = automatic
    ? roleIds({ ...entry, library: { ...entry.library, classification: { ...original, roles: null } } })
    : roles;
  const run = async (apply: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await apply(); await onSaved(); store.flash("Library entry saved"); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not save Library entry.";
      if (mounted.current) setError(message);
      else store.flash(message);
    }
    finally { if (mounted.current) setBusy(false); }
  };
  const saveClassification = () => run(async () => {
    const classification: Omit<LibraryClassification, "revision"> = {
      roles: automatic ? null : roles, primaryMode, primaryId: primaryMode === "manual" ? primaryId || null : null, staple: original.staple,
    };
    await request(`/api/collections/${encodeURIComponent(entry.collection_id)}/library/classification`, {
      method: "PUT", body: JSON.stringify({ ...classification, oracleId: entry.oracle_id, revision: original.revision }),
    });
  });
  const saveLocations = () => run(async () => {
    const places: PhysicalLocation[] = locations.map((place) => ({ label: place.label.trim(), quantity: Number(place.quantity) }));
    if (places.some((place) => !place.label || !Number.isInteger(place.quantity) || place.quantity < 1) ||
      places.reduce((total, place) => total + place.quantity, 0) > entry.quantity) throw new Error("Give each location a name and a number of copies. The total can't be more than you own.");
    await request(`/api/collections/${encodeURIComponent(entry.collection_id)}/library/locations`, {
      method: "PUT", body: JSON.stringify({ cardId: entry.id, foil: entry.foil, condition: entry.condition, language: entry.language,
        proxy: !!entry.proxy, revision: entry.library.revision, locations: places }),
    });
  });
  return (
    <div className="library-editor">
      <p className="note">These roles apply to every printing of this card in {collection.name}. Automatic roles can be wrong or incomplete. Untick the box to choose your own, or none.</p>
      <fieldset disabled={busy}>
        <legend>Roles</legend>
        <label><input type="checkbox" checked={automatic} onChange={(event) => { setAutomatic(event.target.checked); setPrimaryId(""); setPrimaryMode("auto"); }} /> Choose roles automatically</label>
        {!automatic && <div className="library-role-editor">{orderedTaxonomy(collection.taxonomy).filter((node) => node.parentId !== null).map((node) => (
          <label key={node.id}><input type="checkbox" checked={roles.includes(node.id)} onChange={(event) => {
            setRoles(event.target.checked ? [...roles, node.id] : roles.filter((id) => id !== node.id));
            if (!event.target.checked && primaryId === node.id) setPrimaryId("");
          }} /> {node.code} {node.label}</label>
        ))}</div>}
        <label>File under<Picker label="File under" value={primaryMode} options={choices([["auto", "Automatic"], ["manual", "Choose a divider"]])}
          onChange={(value) => { if (value === "auto" || value === "manual") setPrimaryMode(value); }} /></label>
        {primaryMode === "manual" && <label>Divider<Picker label="Divider" value={primaryId} options={choices([["", "None chosen"], ...orderedTaxonomy(collection.taxonomy).filter((node) => effective.includes(node.id)).map((node): [string, string] => [node.id, `${node.code} ${node.label}`])])} onChange={setPrimaryId} /></label>}
        <button type="button" className="btn primary" onClick={() => void saveClassification()}>Save roles</button>
      </fieldset>
      {store.prefs.libraryTracking && <fieldset disabled={busy || !collection.storageEditor}>
        <legend>Where the copies are</legend>
        <p className="note">Record physical places such as a binder, drawer or deck box. Remove a copy's location before you change, sell or move it.</p>
        {locations.map((place, index) => <div className="library-allocation" key={index}>
          <label>Location {index + 1}<input maxLength={120} aria-label={`Location ${index + 1}`} value={place.label} onChange={(event) => setLocations(locations.map((item, at) => at === index ? { ...item, label: event.target.value } : item))} /></label>
          <label>Copies {index + 1}<input type="number" min={1} max={entry.quantity} aria-label={`Copies ${index + 1}`} value={place.quantity} onChange={(event) => setLocations(locations.map((item, at) => at === index ? { ...item, quantity: event.target.value } : item))} /></label>
          <button type="button" className="btn" onClick={() => setLocations(locations.filter((_, at) => at !== index))}>Remove location {index + 1}</button>
        </div>)}
        <button type="button" className="btn" onClick={() => setLocations([...locations, { label: "", quantity: "1" }])}>Add location</button>
        <button type="button" className="btn primary" onClick={() => void saveLocations()}>Save locations</button>
      </fieldset>}
      {error && <p className="library-error" role="alert">{error} Refresh the Library, then try again.</p>}
    </div>
  );
}

/** What belongs to a collection. The account's own choices are on the bar of the Library tab. */
function LibrarySettings({ collections, onSaved }: { collections: LibraryCollection[]; onSaved: () => Promise<void> }) {
  const [id, setId] = useState(collections[0]?.id ?? "");
  useEffect(() => {
    if (!collections.some((item) => item.id === id)) setId(collections[0]?.id ?? "");
  }, [collections, id]);
  const collection = collections.find((item) => item.id === id);
  return <section className="library-settings" aria-label="Sharing and filing codes">
    <h3>Sharing and filing codes</h3>
    <div className="library-filters">
      <label>Collection<Picker label="Collection" value={id} options={choices(collections.map((item): [string, string] => [item.id, item.name]))} onChange={setId} /></label>
    </div>
    {collection && <TaxonomyEditor key={`${collection.id}:${collection.revision}`} collection={collection} onSaved={onSaved} />}
  </section>;
}

function TaxonomyEditor({ collection, onSaved }: { collection: LibraryCollection; onSaved: () => Promise<void> }) {
  const store = useApp();
  const [draft, setDraft] = useState(collection.taxonomy);
  const [shared, setShared] = useState(collection.shared);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const owner = collection.ownerId === store.user.id;
  const changeCode = (node: TaxonomyNode, code: string) => {
    setDraft(draft.map((item) => item.id === node.id ? { ...item, code }
      : node.parentId === null && item.parentId === node.id && /^\d00$/.test(code) ? { ...item, code: code[0] + item.code.slice(1) } : item));
  };
  const move = (node: TaxonomyNode, direction: number) => {
    const siblings = draft.filter((item) => item.parentId === node.parentId).sort((a, b) => a.order - b.order);
    const other = siblings[siblings.findIndex((item) => item.id === node.id) + direction];
    if (!other) return;
    setDraft(draft.map((item) => item.id === node.id ? { ...item, order: other.order } : item.id === other.id ? { ...item, order: node.order } : item));
  };
  const changedCodes = draft.filter((node) => node.code !== collection.taxonomy.find((item) => item.id === node.id)?.code);
  const save = async () => {
    if (changedCodes.length || shared !== collection.shared) {
      const ok = await confirmDialog("Confirm sharing and filing codes", <>
        {changedCodes.length > 0 && <span>{changedCodes.map((node) => `${node.label}: ${collection.taxonomy.find((item) => item.id === node.id)?.code} to ${node.code}`).join("; ")}. Suggested dividers change; locations do not. Relabel dividers or physically move cards yourself. </span>}
        {shared !== collection.shared && <span>{shared ? "Share this collection's roles, codes and locations with the people it is shared with. They can edit roles. Grant permission to move cards in Storage & labels." : "Hide Library data from the people this collection is shared with."}</span>}
      </>, "Save settings");
      if (!ok) return;
    }
    setBusy(true); setError("");
    try {
      await request(`/api/collections/${encodeURIComponent(collection.id)}/library/settings`, { method: "PUT", body: JSON.stringify({ revision: collection.revision, taxonomy: draft, shared }) });
      await onSaved(); store.flash("Sharing and filing codes saved");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save sharing and filing codes."); }
    finally { setBusy(false); }
  };
  return <div>
    <fieldset disabled={busy || !collection.canEdit}>
      <legend>{collection.name}</legend>
      {owner && <label><input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} /> Share this collection's roles, codes and locations with the people it is shared with</label>}
      <p className="note">Up and Down change only the display order. Category codes end in 00, and the codes of their roles start with the same digit. Changing a category code changes its roles' codes too.</p>
      <div className="library-taxonomy">
        {orderedTaxonomy(draft).map((node) => {
          const siblings = draft.filter((item) => item.parentId === node.parentId).sort((a, b) => a.order - b.order);
          const index = siblings.findIndex((item) => item.id === node.id);
          return <div className={node.parentId === null ? "library-taxonomy-category" : "library-taxonomy-role"} key={node.id}>
            <label>{node.label}<input aria-label={`Code for ${node.label}`} value={node.code} maxLength={3} onChange={(event) => changeCode(node, event.target.value)} /></label>
            <button type="button" className="btn small" aria-label={`Move ${node.label} up`} disabled={index === 0} onClick={() => move(node, -1)}>Up</button>
            <button type="button" className="btn small" aria-label={`Move ${node.label} down`} disabled={index === siblings.length - 1} onClick={() => move(node, 1)}>Down</button>
          </div>;
        })}
      </div>
      <button type="button" className="btn" onClick={() => setDraft(defaultTaxonomy())}>Restore default codes and order</button>
      <button type="button" className="btn primary" onClick={() => void save()}>Save sharing and codes</button>
    </fieldset>
    {!collection.canEdit && <p className="note">Only the owner can enable sharing. Library data is private while sharing is off.</p>}
    {changedCodes.length > 0 && <p className="note">Pending code changes: {changedCodes.map((node) => `${node.label} -> ${node.code}`).join("; ")}.</p>}
    {error && <p role="alert" className="library-error">{error} Refresh the Library, then try again.</p>}
  </div>;
}
