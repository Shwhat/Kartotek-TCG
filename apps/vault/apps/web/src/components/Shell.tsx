import { APP_NAME } from "../brand.js";
// ---------- application shells: the desktop layout and the phone layout ----------
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Action } from "../actions";
import { type PanelId } from "../dock";
import { Icon } from "../icons";
import { CardPanel, CollectionsPanel, DeckListPanel, DecksPanel, FiltersPanel, ReviewPanel } from "../panels/Panels";
import { APP_MENU, DESKTOP_ONLY, PHONE_HOME } from "../menus";
import { useApp } from "../store";
import { CardPage } from "../views/CardPage";
import { CollectionView } from "../views/CollectionView";
import { HomeView } from "../views/HomeView";
import { TradeView } from "../views/TradeView";
import { ProxiesView } from "../views/ProxiesView";
import { CardsView } from "../views/Views";
import { DeckView } from "../views/DeckView";
import { About } from "./About";
import { AdminView } from "../views/AdminView";
import CardScanner from "./CardScanner";
import { ContextMenuHost } from "./ContextMenu";
import { PurchasesView } from "../views/PurchasesView";
import { WikiView } from "../views/WikiView";
import { PlayView } from "../views/PlayView";
import { SettingsView } from "../views/SettingsView";
import { PhysicalLibraryView } from "../views/PhysicalLibraryView";
import { Dock } from "./Dock";
import { type Bar, ModeTabs, TitleBar, UndoButtons, useVaultBar } from "./MenuBar";
import { StatusBar } from "./StatusBar";
import type { ForgeBar } from "../views/forge-menus";
import { SyncChip } from "../android/AppScreens";
import { isApp } from "../android/platform";
import { GuideSearch } from "./GuideSearch";

function CenterView({ actions, onFilters }: { actions: Record<string, Action>; onFilters?: () => void }) {
  const store = useApp();
  if (store.cardPage) return <CardPage actions={actions} />;
  if (store.view === "about") return <About />;
  if (store.view === "admin") return <AdminView />;
  if (store.view === "settings") return <SettingsView actions={actions} />;
  if (store.view === "home") return <HomeView actions={actions} />;
  if (store.view === "collection") return <CollectionView actions={actions} />;
  if (store.view === "library") return <PhysicalLibraryView />;
  if (store.view === "deck") return <DeckView actions={actions} />;
  if (store.view === "play") return <PlayView />;
  if (store.view === "trade") return <TradeView actions={actions} />;
  if (store.view === "proxies") return <ProxiesView actions={actions} />;
  if (store.view === "purchases") return <PurchasesView actions={actions} />;
  if (store.view === "wiki") return <WikiView actions={actions} />;
  return <CardsView actions={actions} onFilters={onFilters} />;
}

/** What the shells need to show Forge: a place for its page, and what the open project puts in the bars. */
export type ForgeShown = { slot: (element: HTMLElement | null) => void; bar: ForgeBar | null } | null;

export function DesktopShell({ actions, forge }: { actions: Record<string, Action>; forge: ForgeShown }) {
  const bar = useVaultBar(actions, forge ? forge.bar?.docname ?? "" : undefined);
  const renderPanel = (panel: PanelId): ReactNode => {
    switch (panel) {
      case "filters": return <FiltersPanel actions={actions} />;
      case "collections": return <CollectionsPanel actions={actions} />;
      case "decks": return <DecksPanel actions={actions} />;
      case "card": return <CardPanel actions={actions} />;
      case "decklist": return <DeckListPanel actions={actions} />;
      case "review": return <ReviewPanel />;
      // the editor shows its panel over this space
      case "sets": case "properties": case "saved": case "preview": return forge?.bar?.docname
        ? <div className="forgehole" data-forge={panel} />
        : <p className="note forgenote">Open a Forge project to use this panel.</p>;
    }
  };
  return (
    <div id="app">
      <TitleBar bar={bar} />
      <ModeTabs actions={actions} />
      <Dock renderPanel={renderPanel}>
        {forge ? <div className="forgeslot" ref={forge.slot} /> : <CenterView actions={actions} />}
      </Dock>
      <StatusBar actions={actions} forge={forge?.bar} />
      <ContextMenuHost />
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="sheetwrap" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheethead"><b>{title}</b><button type="button" className="btn" onClick={onClose}>Close</button></div>
        <div className="sheetbody">{children}</div>
      </section>
    </div>
  );
}

/** The phone menu: the File, View and Help menus as sections opened one at a time, then the account. */
export function PhoneMenu({ bar, close }: { bar: Bar; close: () => void }) {
  const store = useApp();
  const { all, account } = bar;
  const usable = (id: string) => !DESKTOP_ONLY.test(id) && all[id];
  const row = (id: string) => {
    const action = all[id]!;
    return (
      <button key={id} type="button" data-action={id} className={action.on ? "pmrow on" : "pmrow"} disabled={action.disabled} onClick={() => { close(); action.run(); }}>
        <Icon name={action.icon} /><span>{action.label}</span>
      </button>
    );
  };
  // commands in the account section are not repeated in the menus above it
  const sections = bar.menus.map((menu) => ({ name: menu.name, rows: menu.items.filter((id) => id !== "-" && usable(id) && !account.includes(id)) }))
    .filter((section) => section.rows.length);
  return (
    <div className="pmenu">
      {sections.map((section) => (
        <details key={section.name} className="pmsection">
          <summary>{section.name}</summary>
          {section.name === "Help" && <GuideSearch close={close} />}
          {section.rows.map(row)}
        </details>
      ))}
      <details className="pmsection" open>
        <summary>Account: {store.user.name}</summary>
        {[...account, ...(isApp() ? APP_MENU : [])].filter((id) => id !== "-" && usable(id)).map(row)}
      </details>
    </div>
  );
}

const PHONE_TABS = [["home", "Home", "home"], ["cards", "Search", "find"], ["collection", "Collection", "collection"], ["library", "Library", "collection"], ["deck", "Decks", "deck"]] as const;
export type PhoneTab = (typeof PHONE_TABS)[number][0];

/** The tab a view belongs to: the parts opened from Home keep Home highlighted. */
const phoneTabOf = (view: string) => (PHONE_HOME.some((part) => part.view === view) ? "home" : view);

/** The phone's bottom bar. `current` is null when none of its tabs is shown. */
export function PhoneTabs({ current, onOpen, scanning, onScan }: {
  current: string | null; onOpen: (view: PhoneTab) => void; scanning?: boolean; onScan: () => void;
}) {
  return (
    <nav id="ptabs" aria-label="Main">
      {PHONE_TABS.map(([id, label, icon]) => (
        <button key={id} type="button" className={current === id ? "ptab on" : "ptab"} onClick={() => onOpen(id)}>
          <Icon name={icon} /><span>{label}</span>
        </button>
      ))}
      <button type="button" className={scanning ? "ptab on" : "ptab"} onClick={onScan}>
        <Icon name="scan" /><span>Scan</span>
      </button>
    </nav>
  );
}

export function PhoneShell({ actions, forge }: { actions: Record<string, Action>; forge: ForgeShown }) {
  const store = useApp();
  const bar = useVaultBar(actions, forge ? forge.bar?.docname ?? "" : undefined);
  const [sheet, setSheet] = useState<"filters" | "menu" | null>(null);

  // tapping a card opens its card page; every tap is a new selection, so the same card opens again after its page was closed
  useEffect(() => {
    if (store.selection && !store.selectMode) store.setCardPage(store.selection.printingId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.selection]);

  const leave = () => { setSheet(null); store.setScannerOpen(false); store.setCardPage(null); };
  const close = () => setSheet(null);

  // opening another view from the menu leaves the scanner
  const shownView = useRef(store.view);
  useEffect(() => {
    if (shownView.current !== store.view) store.setScannerOpen(false);
    shownView.current = store.view;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.view]);

  const itemHome = (store.view === "collection" || store.view === "deck") && store.itemHomes[store.view];
  const title = store.cardPage ? "Card" : store.scannerOpen ? "Scan" : itemHome ? (store.view === "deck" ? "Decks" : "Collections") : store.view === "deck" && store.deck ? store.deck.name : forge?.bar?.project || APP_NAME;
  return (
    <div id="app" className="phone">
      <div id="pbar">
        <img className="brand" src="/icon.svg" alt="" />
        <span className="ptitle">{title}</span>
        {isApp() && <SyncChip />}
        <UndoButtons bar={bar} phone />
        {(store.view === "collection" || store.view === "deck" || store.view === "trade") && !itemHome && !store.cardPage && !store.scannerOpen && (
          <button type="button" className={store.filtersActive ? "pbtn on" : "pbtn"} onClick={() => setSheet(sheet === "filters" ? null : "filters")}>Filters</button>
        )}
        {store.waitingTrades > 0 && <button type="button" className="pbtn" onClick={() => { leave(); store.setView("trade"); }}>Trades <span className="cbadge">{store.waitingTrades}</span></button>}
        {store.offers.inbox.length > 0 && <button type="button" className="pbtn" onClick={actions.inbox?.run}>Inbox <span className="cbadge">{store.offers.inbox.length}</span></button>}
        <button type="button" className={sheet === "menu" ? "pbtn on" : "pbtn"} aria-label="Menu" onClick={() => setSheet(sheet === "menu" ? null : "menu")}><Icon name="menu" /></button>
      </div>
      <div id="pmain" className={store.scannerOpen && !store.cardPage ? "scanning" : undefined}>
        {store.scannerOpen && !store.cardPage
          ? <CardScanner phone onClose={() => store.setScannerOpen(false)} />
          : forge ? <div className="forgeslot" ref={forge.slot} />
          : <CenterView actions={actions} onFilters={() => setSheet("filters")} />}
      </div>
      {store.flashMsg && <div className={store.flashMsg.kind === "err" ? "ptoast err" : "ptoast"} role="status" key={store.flashMsg.id}>{store.flashMsg.text}</div>}
      <PhoneTabs current={sheet || store.scannerOpen ? null : phoneTabOf(store.view)} onOpen={(id) => { setSheet(null); store.setScannerOpen(false); store.pressTab(id); }}
        scanning={store.scannerOpen && !sheet && !store.cardPage} onScan={() => { setSheet(null); store.setCardPage(null); store.setScannerOpen(true); }} />
      {sheet === "filters" && <Sheet title="Filters" onClose={close}><FiltersPanel actions={actions} leave={close} /></Sheet>}
      {sheet === "menu" && <Sheet title="Menu" onClose={close}><PhoneMenu bar={bar} close={close} /></Sheet>}
      <ContextMenuHost />
    </div>
  );
}
