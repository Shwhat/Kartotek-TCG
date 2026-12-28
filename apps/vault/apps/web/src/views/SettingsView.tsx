// ---------- Settings: everything that belongs to the signed-in account. What applies to the whole server is in Administration ----------
import type { ReactNode } from "react";
import { type Action, PRICE_SOURCE_NOTE, PRICE_SOURCES, setPriceSource } from "../actions";
import { DeviceList } from "../android/AppScreens";
import { isApp } from "../android/platform";
import { ScanSettingRows } from "../components/CardScanner";
import { ListOptionRows } from "../components/GroupedList";
import { LayoutRows, Segments } from "../components/Options";
import { choices, Picker } from "../components/Picker";
import { SearchVisibilityChoices } from "../panels/Panels";
import type { Prefs } from "../prefs";
import { PRINT_SORTS, type PrintSort } from "../proxy-print";
import { useApp } from "../store";
import { type CollectionSort, CONDITIONS, LANGUAGES, SEARCH_SORTS, type SearchSort, type SortScope } from "../types";
import { SORTS } from "./CollectionView";
import { VIEWS } from "./DeckView";
import { SheetPanel } from "./ProxiesView";

type Actions = Record<string, Action>;

const TABS = [
  ["account", "Account"], ["appearance", "Appearance"], ["prices", "Prices"], ["lists", "Search, collections and decks"],
  ["scanner", "Scanner"], ["proxies", "Proxies"], ["library", "Library"],
] as const;
type SettingsTab = (typeof TABS)[number][0];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="admsec"><h3>{title}</h3>{children}</section>;
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="optcheck"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /> {label}</label>;
}

/** The account's own settings. The same choices in the View menu and in each tab's Options change the same values. */
export function SettingsView({ actions }: { actions: Actions }) {
  const store = useApp();
  const tab = TABS.find(([id]) => id === store.settingsTab)?.[0] ?? "account";
  return (
    <div className="view aboutview" id="view-settings">
      <div id="pagetabs">
        <span className="phname">Settings</span>
        <span className="phwhere">For {store.user.name}</span>
        <button type="button" className="btn small closebtn" onClick={store.closeSettings} aria-label="Close Settings">Close</button>
      </div>
      <div className="aboutwrap">
        <div className="about">
          <nav className="abtoc" aria-label="Settings pages">
            {TABS.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={id === tab ? "on" : ""} aria-current={id === tab ? "page" : undefined}
                onClick={(event) => { event.preventDefault(); store.setSettingsTab(id); }}>{label}</a>
            ))}
          </nav>
          <Picker className="abselect" label="Settings page" value={tab} onChange={store.setSettingsTab} options={choices(TABS.map(([id, label]): [string, string] => [id, label]))} />
          <article className="abpage admpage setpage">
            <h1>{TABS.find(([id]) => id === tab)![1]}</h1>
            <TabBody tab={tab} actions={actions} />
          </article>
        </div>
      </div>
    </div>
  );
}

function TabBody({ tab, actions }: { tab: SettingsTab; actions: Actions }) {
  switch (tab) {
    case "account": return <AccountTab actions={actions} />;
    case "appearance": return <AppearanceTab actions={actions} />;
    case "prices": return <PricesTab />;
    case "lists": return <ListsTab />;
    case "scanner": return <ScannerTab />;
    case "proxies": return <ProxiesTab />;
    case "library": return <LibraryTab />;
  }
}

function AccountTab({ actions }: { actions: Actions }) {
  const store = useApp();
  return (
    <>
      <p>These settings are saved for your account and do not change anything for other accounts on this server.</p>
      <Section title="Sign-in">
        <div className="prow"><label>User name</label><span>{store.user.name}</span></div>
        <div className="prow"><label>Password</label><span><button type="button" className="btn" onClick={actions.password?.run}>Change password...</button></span></div>
      </Section>
      <Section title="Your phones"><DeviceList /></Section>
      {isApp() && (
        <Section title="Notifications on this phone">
          <button type="button" className="btn" onClick={actions["app.notifications"]?.run}>Notifications...</button>
        </Section>
      )}
    </>
  );
}

// the same actions as the View menu, so both always say the same
const THEMES = ["theme.light", "theme.dark", "theme.system"];

function AppearanceTab({ actions }: { actions: Actions }) {
  const store = useApp();
  return (
    <>
      <Section title="Theme">
        <div className="prow"><label htmlFor="set-theme">Theme</label>
          <Picker id="set-theme" label="Theme" value={THEMES.find((id) => actions[id]?.on) ?? ""} onChange={(id) => actions[id]?.run()}
            options={choices(THEMES.map((id): [string, string] => [id, actions[id]?.label ?? id]))} /></div>
        <Check label="Kartotek colors" checked={!!actions["theme.kartotek"]?.on} onChange={() => actions["theme.kartotek"]?.run()} />
      </Section>
      <Section title="Card pictures">
        <Check label="Prices on pictures" checked={store.prefs.pricesOnPictures} onChange={(pricesOnPictures) => store.setPrefs({ pricesOnPictures })} />
        <div className="prow"><label>Card layout</label><span><button type="button" className="btn" onClick={actions.cardLayout?.run}>Card layout...</button></span></div>
        <p className="note">Card layout sets where the count, price, marks and buttons sit around card pictures.</p>
      </Section>
    </>
  );
}

function PricesTab() {
  const store = useApp();
  return (
    <Section title="Prices you see">
      <div className="prow"><label htmlFor="set-source">Main price source</label>
        <Picker id="set-source" label="Main price source" value={store.prefs.mainPriceSource} options={choices(PRICE_SOURCES)}
          onChange={(value) => void setPriceSource(store, value as Prefs["mainPriceSource"]).catch((reason) => store.fail(reason, "Could not change the price source."))} /></div>
      <p className="note">{PRICE_SOURCE_NOTE}</p>
      <Check label="Buylist prices in lists" checked={store.prefs.showBuylist} onChange={(showBuylist) => store.setPrefs({ showBuylist })} />
    </Section>
  );
}

const SEARCHES: Array<[SortScope, string]> = [["cards", "Card search"], ["deckAdd", "Adding to a deck"], ["tradeGive", "Trade, you give"], ["tradeGet", "Trade, you get"]];

function ListsTab() {
  const store = useApp();
  const { prefs } = store;
  return (
    <>
      <p className="note">Phones and computers each keep their own layout. You are changing the one for {store.phone ? "phones" : "computers"}.</p>
      <Section title="Search">
        <ListOptionRows id="set-search" group={prefs.listGroups.search} onGroup={(search) => store.setPrefs({ listGroups: { ...prefs.listGroups, search } })} />
        <LayoutRows name="Search results" layout={store.searchLayout} size={prefs.searchSize} onLayout={store.setSearchLayout} onSize={(searchSize) => store.setPrefs({ searchSize })} />
        {SEARCHES.map(([scope, label]) => (
          <div className="prow" key={scope}><label htmlFor={`set-sort-${scope}`}>Sort: {label}</label>
            <Picker id={`set-sort-${scope}`} label={`Sort: ${label}`} value={prefs.searchSort[scope]} options={choices(SEARCH_SORTS)}
              onChange={(value) => store.setPrefs({ searchSort: { ...prefs.searchSort, [scope]: value as SearchSort } })} /></div>
        ))}
        <Check label="Show every printing" checked={prefs.searchAllPrintings} onChange={(searchAllPrintings) => store.setPrefs({ searchAllPrintings })} />
      </Section>
      <Section title="Printings shown in searches">
        <div className="setvisible"><SearchVisibilityChoices /></div>
      </Section>
      <Section title="Collections">
        <ListOptionRows id="set-coll" group={prefs.listGroups.collection} onGroup={(collection) => store.setPrefs({ listGroups: { ...prefs.listGroups, collection } })} />
        <div className="prow"><label htmlFor="set-coll-sort">Sort</label>
          <Picker id="set-coll-sort" label="Sort collections by" value={prefs.collectionSort} options={choices(SORTS)} onChange={(value) => store.setPrefs({ collectionSort: value as CollectionSort })} /></div>
        <LayoutRows name="Collection" layout={store.layout} size={prefs.gridSize} onLayout={store.setCollectionLayout} onSize={(gridSize) => store.setPrefs({ gridSize })} />
        <Check label="Include wishlists in All collections" checked={prefs.allWishlists} onChange={(allWishlists) => store.setPrefs({ allWishlists })} />
      </Section>
      <Section title="Decks">
        <div className="prow"><label>View</label><Segments label="Show deck cards as" value={prefs.deckView} options={VIEWS} onChange={(deckView) => store.setPrefs({ deckView })} /></div>
        <ListOptionRows id="set-deck" group={prefs.deckGroup} onGroup={(deckGroup) => store.setPrefs({ deckGroup })} sort={prefs.deckSort} onSort={(deckSort) => store.setPrefs({ deckSort })} tags />
      </Section>
    </>
  );
}

function ScannerTab() {
  const store = useApp();
  const { prefs } = store;
  return (
    <>
      <Section title="New scans">
        <div className="prow"><label htmlFor="set-cond">Condition</label>
          <Picker id="set-cond" label="Condition of new scans" value={prefs.scanCondition} onChange={(scanCondition) => store.setPrefs({ scanCondition })}
            options={CONDITIONS.map(([value, label]) => ({ value, label }))} /></div>
        <div className="prow"><label htmlFor="set-lang">Language</label>
          <Picker id="set-lang" label="Language of new scans" value={prefs.scanLanguage} onChange={(scanLanguage) => store.setPrefs({ scanLanguage })}
            options={LANGUAGES.map(([value, label]) => ({ value, label }))} /></div>
      </Section>
      <Section title="Scanner"><div className="setscan"><ScanSettingRows /></div></Section>
    </>
  );
}

function ProxiesTab() {
  const store = useApp();
  const { prefs } = store;
  return (
    <>
      <Section title="Print list">
        <ListOptionRows id="set-print" group={prefs.listGroups.print} onGroup={(print) => store.setPrefs({ listGroups: { ...prefs.listGroups, print } })} />
        <div className="prow"><label htmlFor="set-print-sort">Sort</label>
          <Picker id="set-print-sort" label="Sort the print list" value={prefs.printSort} options={choices(PRINT_SORTS)} onChange={(value) => store.setPrefs({ printSort: value as PrintSort })} /></div>
        <LayoutRows name="Print list" layout={prefs.printLayout} size={prefs.printSize} onLayout={(printLayout) => store.setPrefs({ printLayout })} onSize={(printSize) => store.setPrefs({ printSize })} />
      </Section>
      <SheetPanel />
    </>
  );
}

function LibraryTab() {
  const store = useApp();
  const { prefs, phone } = store;
  return (
    <>
      <Section title="Physical locations">
        <Check label="Track actual physical locations" checked={prefs.libraryTracking} onChange={(libraryTracking) => store.setPrefs({ libraryTracking })} />
        <p className="note">Turning this off keeps the saved places. Sharing and filing codes belong to each collection and are in <b>Library settings</b> on the Library tab.</p>
      </Section>
      <Section title="Library cards">
        <LayoutRows name="Library cards" layout={phone ? prefs.libraryLayoutPhone : prefs.libraryLayout} size={prefs.librarySize}
          onLayout={(value) => store.setPrefs(phone ? { libraryLayoutPhone: value } : { libraryLayout: value })} onSize={(librarySize) => store.setPrefs({ librarySize })} />
      </Section>
    </>
  );
}
