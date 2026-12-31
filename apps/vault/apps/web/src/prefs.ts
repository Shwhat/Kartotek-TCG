// ---------- preferences: saved per user on the server, except the theme, which each device keeps for itself ----------
import { type CardLayoutPrefs, defaultCardLayout, readCardLayout, readPricesOnPictures } from "./card-layout";
import { request, APP_VERSION } from "./api";
import { isApp } from "./android/platform";
import { DEFAULT_WORKSPACE, FORGE_WORKSPACE, isOpen, openPanel, PRESETS, type Layout, readLayout, type Workspace } from "./dock";
import { DEFAULT_LABELS, type LabelSettings, readLabels } from "./label-cards";
import { DEFAULT_SHEET, PRINT_SORTS, type PrintSort, readSheet, type SheetSettings } from "./proxy-print";
import { type ListGroup, type ListScope, type ListSort, readGroup, readSort } from "./list-groups";
import { type CollectionLayout, type CollectionSort, type Currency, type DeckGroup, type DeckSort, type DeckView, type GridSize, SEARCH_SORTS, type SearchSort, type SortScope, type SwitchSort, type Zone } from "./types";
import { defaultSearchVisibility, isSearchVisibility, type SearchVisibility } from "../../server/src/search-visibility";

/** "light", "dark" and "system" are the Kartotek themes, as accounts saved them before the plain ones existed. */
export const THEMES = ["plain-light", "plain-dark", "plain-system", "light", "dark", "system"] as const;
export type Theme = typeof THEMES[number];
export type ThemeMode = "light" | "dark" | "system";
/** A saved theme as the two choices the menus offer: light, dark or system, and whether it uses the Kartotek colors. */
export const themeParts = (theme: Theme) => ({ mode: theme.replace("plain-", "") as ThemeMode, kartotek: !theme.startsWith("plain-") });
export const themeOf = (mode: ThemeMode, kartotek: boolean): Theme => kartotek ? mode : `plain-${mode}`;

const DEVICE_THEME = "kartotek.theme";
const readTheme = (value: unknown) => THEMES.find((item) => item === value) ?? null;
/** The theme chosen on this device, or null before there is one. */
export function deviceTheme(): Theme | null {
  try { return readTheme(window.localStorage.getItem(DEVICE_THEME)); } catch { return null; }
}
export function saveDeviceTheme(theme: Theme) {
  try { window.localStorage.setItem(DEVICE_THEME, theme); } catch { /* storage blocked: kept for this visit only */ }
}
/** Tells other pages open in the same browser about a new theme. */
export function watchDeviceTheme(change: (theme: Theme) => void) {
  const listener = (event: StorageEvent) => {
    const theme = event.key === DEVICE_THEME ? readTheme(event.newValue) : null;
    if (theme) change(theme);
  };
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

/** Pictures in a grid, a list with a picture on each row, or a list of names only. */
export type PanelView = "grid" | "covers" | "list";

export type Prefs = {
  libraryTracking: boolean;
  libraryLayout: CollectionLayout;
  libraryLayoutPhone: CollectionLayout;
  librarySize: GridSize;
  /** Kept on each device. The account still holds the theme from before that, as the start for a device without one. */
  theme: Theme;
  /** The store every price comes from (0.21.0); a store with no price falls back to TCGplayer, Scryfall, Card Kingdom and CardSphere. */
  mainPriceSource: "tcgplayer" | "cardkingdom" | "cardsphere" | "scryfall";
  /** Collection and deck lists show each row's buylist price beside its price (0.21.0). */
  showBuylist: boolean;
  foil: boolean;
  zone: Zone;
  /** The zone the deck list shows (0.13.0): all zones, or one zone, which is then also where Add puts cards. */
  deckZoneView: Zone | "all";
  layout: Layout;
  workspace: string;
  /** Forge has its own panel arrangement and workspace, so its panels do not crowd the other tabs. */
  forgeLayout: Layout;
  forgeWorkspace: string;
  workspaces: Record<string, Workspace>;
  lastDeckId: string | null;
  /** The collection that Add to collection puts cards into, when a collection was selected last. */
  targetCollection: string | null;
  /** Whether new cards go to the collection or the deck selected last. */
  addTo: "collection" | "deck";
  /** The collection shown in the collection view. */
  openCollection: string | null;
  currency: Currency;
  collectionSort: CollectionSort;
  /** List shows rows, Binder shows pages of nine card images, Grid shows card images that fill the width. On the desktop. */
  collectionLayout: CollectionLayout;
  /** The same choice on a phone. */
  collectionLayoutPhone: CollectionLayout;
  /** The size of card pictures in Grid. */
  gridSize: GridSize;
  /** Card search results (also the deck's Add tab and the trade searches): Grid, Binder or List, on the desktop and on a phone. */
  searchLayout: CollectionLayout;
  searchLayoutPhone: CollectionLayout;
  searchSize: GridSize;
  /** All collections also lists the cards in wishlists. */
  allWishlists: boolean;
  /** Trade: the you give search looks in every collection, not only cards marked for trade. */
  tradeAllCards: boolean;
  /** Card search shows every printing in its own spot instead of one spot per card (0.12.0). */
  searchAllPrintings: boolean;
  searchVisibility: SearchVisibility;
  /** How each card search orders its results (0.13.0): card search, the deck's Add tab and the two trade searches. */
  searchSort: Record<SortScope, SearchSort>;
  /** How the collection and deck switchers sort their lists. */
  collectionSwitchSort: SwitchSort;
  deckSwitchSort: SwitchSort;
  /** How the Collections, Decks and Deck list panels show their items. */
  collectionPanelView: PanelView;
  deckPanelView: PanelView;
  deckListView: PanelView;
  /** The order of the cards in each zone of the Deck list panel. */
  deckListSort: ListSort;
  /** The phone's home screens of collections and decks: covers in a grid, or a list. */
  collectionHome: "grid" | "list";
  deckHome: "grid" | "list";
  /** When each collection and deck was last opened, by id. */
  recent: Record<string, number>;
  /** The deck's Cards tab: how cards are shown, grouped and sorted. */
  deckView: DeckView;
  deckGroup: DeckGroup;
  deckSort: DeckSort;
  /** How the other list views group their cards (0.17.0): collection lists and All collections, card search and the print list. */
  listGroups: Record<ListScope, ListGroup>;
  /** Groups folded shut, as "view:group" (0.17.0). */
  listFolds: string[];
  /** Scanner: vibrate when a card is recognized. */
  scanVibrate: boolean;
  /** Scanner: finish given to newly scanned cards. */
  scanFoil: boolean;
  /** Scanner: which camera to use. */
  scanCamera: "environment" | "user";
  /** Scanner: take the likeliest printing without asking. */
  scanQuick: boolean;
  scanEngine: "hybrid" | "visual" | "legacy";
  /** Scanner: play a sound when a card is added. */
  scanSounds: boolean;
  /** Scanner: only cards from these sets are added; others give a "Not in set" warning. */
  scanSets: string[];
  scanIgnorePromos: boolean;
  /** Scanner: new scans are proxies. */
  scanProxy: boolean;
  scanCondition: string;
  scanLanguage: string;
  /** Scanner: show the total value of the scanned list. */
  scanShowTotal: boolean;
  /** Scanner: show how many copies of the last card are already in your collections. */
  scanShowOwned: boolean;
  /** A price pip on card pictures (0.14.0), where the card layout places it. */
  pricesOnPictures: boolean;
  /** The print list's order, layout and card size (0.14.0). */
  printSort: PrintSort;
  printLayout: CollectionLayout;
  printSize: GridSize;
  /** Proxies: the sheet settings for printing, and the tab shown (Print or Card maker). */
  proxySheet: SheetSettings;
  proxyTab: "print" | "labels" | "maker" | "sets";
  /** Label cards: how they are sorted, their size and their sheet. */
  labelCards: LabelSettings;
  /** The printing chooser's layout and card size (0.19.0), its own setting. */
  chooserLayout: CollectionLayout;
  chooserSize: GridSize;
  /** The Add existing copies... window's layout and card size (0.19.0). */
  tieLayout: CollectionLayout;
  tieSize: GridSize;
  /** Where pips and buttons sit around card pictures (0.18.0), one layout for all or one per section. */
  cardLayout: CardLayoutPrefs;
  appVersion: string;
};

export function defaultPrefs(): Prefs {
  const preset = PRESETS[DEFAULT_WORKSPACE]!();
  return {
    libraryTracking: false, libraryLayout: "grid", libraryLayoutPhone: "grid", librarySize: "m",
    theme: "light", mainPriceSource: "tcgplayer", showBuylist: false, foil: false, zone: "main", deckZoneView: "all", layout: preset.layout,
    workspace: DEFAULT_WORKSPACE, forgeLayout: PRESETS[FORGE_WORKSPACE]!().layout, forgeWorkspace: FORGE_WORKSPACE, workspaces: {}, lastDeckId: null, targetCollection: null, addTo: "collection", openCollection: null,
    currency: "usd", collectionSort: "name", collectionLayout: "grid", collectionLayoutPhone: "grid", gridSize: "m",
    searchLayout: "grid", searchLayoutPhone: "grid", searchSize: "m", allWishlists: false, tradeAllCards: false, searchAllPrintings: false,
    searchVisibility: defaultSearchVisibility(),
    searchSort: { cards: "best", deckAdd: "best", tradeGive: "best", tradeGet: "best" },
    collectionSwitchSort: "recent", deckSwitchSort: "recent", collectionPanelView: "list", deckPanelView: "list", deckListView: "list", deckListSort: "name", collectionHome: "grid", deckHome: "grid", recent: {}, deckView: "list", deckGroup: "type", deckSort: "name",
    listGroups: { collection: "none", search: "none", print: "none" }, listFolds: [],
    scanVibrate: true, scanFoil: false, scanCamera: "environment", scanEngine: "hybrid", scanQuick: false, scanSounds: true, scanSets: [], scanIgnorePromos: false,
    scanProxy: false, scanCondition: "NM", scanLanguage: "en", scanShowTotal: false, scanShowOwned: false, pricesOnPictures: true, printSort: "added", printLayout: "list", printSize: "m",
    proxySheet: DEFAULT_SHEET, proxyTab: "print", labelCards: DEFAULT_LABELS, cardLayout: defaultCardLayout(), chooserLayout: "grid", chooserSize: "m", tieLayout: "list", tieSize: "m", appVersion: APP_VERSION,
  };
}

/** Merges saved preferences over the defaults. */
export function mergePrefs(saved: unknown): Prefs {
  const base = defaultPrefs();
  if (!saved || typeof saved !== "object") return base;
  const value = saved as Partial<Prefs>;
  const layout = readLayout(value.layout);
  return {
    libraryTracking: value.libraryTracking === true,
    libraryLayout: layoutOf(value.libraryLayout, "grid"),
    libraryLayoutPhone: layoutOf(value.libraryLayoutPhone, layoutOf(value.libraryLayout, "grid")),
    librarySize: value.librarySize === "s" || value.librarySize === "l" ? value.librarySize : "m",
    theme: readTheme(value.theme) ?? "light",
    mainPriceSource: (["tcgplayer", "cardkingdom", "cardsphere", "scryfall"] as const).find((item) => item === value.mainPriceSource) ?? "tcgplayer",
    showBuylist: value.showBuylist === true,
    foil: value.foil === true,
    zone: value.zone === "sideboard" || value.zone === "commander" || value.zone === "maybeboard" ? value.zone : "main",
    deckZoneView: (["all", "main", "sideboard", "commander", "maybeboard"] as const).find((item) => item === value.deckZoneView) ?? "all",
    // a layout saved before versions were recorded gets the Collections panel; updates leave closed panels closed
    layout: layout
      ? (typeof value.appVersion === "string" || isOpen(layout, "collections") ? layout : openPanel(layout, "collections"))
      : base.layout,
    forgeLayout: readLayout(value.forgeLayout) ?? base.forgeLayout,
    forgeWorkspace: typeof value.forgeWorkspace === "string" ? value.forgeWorkspace : base.forgeWorkspace,
    workspace: typeof value.workspace === "string" ? value.workspace : base.workspace,
    workspaces: value.workspaces && typeof value.workspaces === "object"
      ? Object.fromEntries(Object.entries(value.workspaces).flatMap(([name, item]) => {
        const read = readLayout(item?.layout);
        return read ? [[name, { ...item, layout: read }]] : [];
      }))
      : {},
    lastDeckId: typeof value.lastDeckId === "string" ? value.lastDeckId : null,
    targetCollection: typeof value.targetCollection === "string" ? value.targetCollection : null,
    addTo: value.addTo === "deck" ? "deck" : "collection",
    openCollection: typeof value.openCollection === "string" ? value.openCollection : null,
    currency: "usd",
    collectionSort: ["price-desc", "price-asc", "quantity", "set", "mana", "rarity", "color"].includes(String(value.collectionSort)) ? value.collectionSort as CollectionSort : "name",
    // accounts from before 0.7.0 keep the layout they used; new accounts start with Grid
    collectionLayout: layoutOf(value.collectionLayout, "grid"),
    collectionLayoutPhone: layoutOf(value.collectionLayoutPhone, layoutOf(value.collectionLayout, "grid")),
    gridSize: value.gridSize === "s" || value.gridSize === "l" ? value.gridSize : "m",
    searchLayout: layoutOf(value.searchLayout, "grid"),
    searchLayoutPhone: layoutOf(value.searchLayoutPhone, "grid"),
    searchSize: value.searchSize === "s" || value.searchSize === "l" ? value.searchSize : "m",
    allWishlists: value.allWishlists === true,
    tradeAllCards: value.tradeAllCards === true,
    searchAllPrintings: value.searchAllPrintings === true,
    searchVisibility: isSearchVisibility(value.searchVisibility) ? value.searchVisibility : defaultSearchVisibility(),
    searchSort: readSearchSort(value.searchSort),
    collectionSwitchSort: switchSortOf(value.collectionSwitchSort, ["recent", "name", "created", "cards", "value"]),
    deckSwitchSort: switchSortOf(value.deckSwitchSort, ["recent", "name", "created", "cards", "format", "commander"]),
    // accounts from before the Grid choice have only the Covers switch
    collectionPanelView: panelViewOf(value.collectionPanelView, (value as { collectionCovers?: unknown }).collectionCovers === true ? "covers" : "list"),
    deckPanelView: panelViewOf(value.deckPanelView, (value as { deckCovers?: unknown }).deckCovers === true ? "covers" : "list"),
    deckListView: panelViewOf(value.deckListView, "list"),
    deckListSort: readSort(value.deckListSort),
    collectionHome: value.collectionHome === "list" ? "list" : "grid",
    deckHome: value.deckHome === "list" ? "list" : "grid",
    recent: value.recent && typeof value.recent === "object"
      ? Object.fromEntries(Object.entries(value.recent).filter(([, time]) => typeof time === "number").sort((a, b) => b[1] - a[1]).slice(0, 300))
      : {},
    deckView: (["list", "text", "stacks", "grid"] as const).find((item) => item === value.deckView) ?? "list",
    deckGroup: readGroup(value.deckGroup),
    deckSort: readSort(value.deckSort),
    listGroups: {
      collection: readGroup(value.listGroups?.collection, "none"), search: readGroup(value.listGroups?.search, "none"), print: readGroup(value.listGroups?.print, "none"),
    },
    listFolds: Array.isArray(value.listFolds) ? value.listFolds.filter((item): item is string => typeof item === "string").slice(-300) : [],
    scanVibrate: value.scanVibrate !== false,
    scanFoil: value.scanFoil === true,
    scanCamera: value.scanCamera === "user" ? "user" : "environment",
    scanQuick: value.scanQuick === true,
    scanEngine: value.scanEngine === "legacy" || value.scanEngine === "visual" ? value.scanEngine : "hybrid",
    scanSounds: value.scanSounds !== false,
    scanSets: Array.isArray(value.scanSets) ? value.scanSets.filter((code): code is string => typeof code === "string" && /^[a-z0-9]{2,8}$/.test(code)).slice(0, 50) : [],
    scanIgnorePromos: value.scanIgnorePromos === true,
    proxySheet: readSheet(value.proxySheet),
    labelCards: readLabels(value.labelCards),
    proxyTab: value.proxyTab === "labels" || value.proxyTab === "maker" || value.proxyTab === "sets" ? value.proxyTab : "print",
    scanProxy: value.scanProxy === true,
    scanCondition: ["M", "NM", "LP", "MP", "HP", "DMG"].includes(String(value.scanCondition)) ? String(value.scanCondition) : "NM",
    scanLanguage: typeof value.scanLanguage === "string" && /^[a-z]{2,3}$/.test(value.scanLanguage) ? value.scanLanguage : "en",
    scanShowTotal: value.scanShowTotal === true,
    scanShowOwned: value.scanShowOwned === true,
    pricesOnPictures: readPricesOnPictures(value.pricesOnPictures, value.cardLayout),
    printSort: PRINT_SORTS.find(([sort]) => sort === value.printSort)?.[0] ?? "added",
    printLayout: value.printLayout === "grid" || value.printLayout === "binder" ? value.printLayout : "list",
    printSize: value.printSize === "s" || value.printSize === "l" ? value.printSize : "m",
    cardLayout: readCardLayout(value.cardLayout),
    chooserLayout: layoutOf(value.chooserLayout, "grid"),
    chooserSize: value.chooserSize === "s" || value.chooserSize === "l" ? value.chooserSize : "m",
    tieLayout: layoutOf(value.tieLayout, "list"),
    tieSize: value.tieSize === "s" || value.tieSize === "l" ? value.tieSize : "m",
    appVersion: APP_VERSION,
  };
}

const layoutOf = (value: unknown, fallback: CollectionLayout): CollectionLayout =>
  value === "list" || value === "binder" || value === "grid" ? value : fallback;
const panelViewOf = (value: unknown, fallback: PanelView): PanelView =>
  value === "grid" || value === "covers" || value === "list" ? value : fallback;
const switchSortOf = (value: unknown, allowed: SwitchSort[]): SwitchSort => allowed.find((item) => item === value) ?? "recent";

export async function loadPrefs(): Promise<Prefs> {
  const answer = await request<unknown>("/api/prefs");
  const prefs = mergePrefs(answer);
  accountTheme = prefs.theme;
  if (!prefsPending()) saved = accountBody(prefs);
  const chosen = deviceTheme();
  if (chosen) return { ...prefs, theme: chosen };
  // the first visit on this device starts with the account's theme and keeps it from then on
  if (readTheme((answer as Partial<Prefs> | null)?.theme)) saveDeviceTheme(prefs.theme);
  return prefs;
}

/** The account's own theme, sent back unchanged so a choice on this device stays on this device. */
let accountTheme: Theme = "light";
const accountBody = (prefs: Prefs) => JSON.stringify({ ...prefs, theme: accountTheme });

let timer: number | undefined;
let pending: Prefs | null = null;
let saved: string | null = null;
let writing: Promise<void> | null = null;
/** Whether a change of preferences is still waiting to be saved. */
export const prefsPending = () => pending !== null || writing !== null;

export function samePrefs(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = Object.entries(a);
  const right = Object.entries(b);
  return left.length === right.length && left.every(([key, value]) => Object.prototype.hasOwnProperty.call(b, key) && samePrefs(value, (b as Record<string, unknown>)[key]));
}

/** Serializes saves so a slower, older write cannot replace the latest preferences. */
export async function flushPrefs(): Promise<void> {
  window.clearTimeout(timer);
  if (writing) return writing;
  writing = (async () => {
    while (pending) {
      const prefs = pending;
      const body = accountBody(prefs);
      pending = null;
      if (body === saved) continue;
      try {
        await request("/api/prefs", { method: "PUT", body });
        saved = body;
      } catch (reason) {
        pending ??= prefs;
        throw reason;
      }
    }
  })().finally(() => { writing = null; });
  return writing;
}

/** Saves preferences after a short pause, so quick changes are sent once; `now` sends at once (the open deck or collection). */
export function savePrefs(prefs: Prefs, now = false) {
  window.clearTimeout(timer);
  pending = prefs;
  timer = window.setTimeout(() => { void flushPrefs().catch((reason) => console.error("Could not save preferences", reason)); }, now ? 0 : 400);
}

export async function savePrefsNow(prefs: Prefs): Promise<void> {
  window.clearTimeout(timer);
  pending = prefs;
  await flushPrefs();
}

// a change still waiting when the page is left or reloaded is sent at once
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (!pending || isApp() || accountBody(pending) === saved) return;
    window.clearTimeout(timer);
    void fetch("/api/prefs", {
      method: "PUT", keepalive: true, credentials: "same-origin",
      headers: { "content-type": "application/json", "x-mana-vault": "1" }, body: accountBody(pending),
    }).catch((reason) => console.error("Could not save preferences before leaving", reason));
    pending = null;
  });
}

const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

const followsSystem = (theme: Theme) => theme === "system" || theme === "plain-system";

/** Sets data-theme on the page to light or dark, following the system setting for a system theme, and data-style for a plain theme. */
export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || theme === "plain-dark" || (followsSystem(theme) && !!media?.matches);
  const plain = theme.startsWith("plain-");
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  if (plain) document.documentElement.dataset.style = "plain";
  else delete document.documentElement.dataset.style;
  // the browser or phone colors its own bar to match the title bar
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", plain ? (dark ? "#101317" : "#2B3442") : "#3F2812");
}

export function watchSystemTheme(getTheme: () => Theme) {
  const listener = () => { const theme = getTheme(); if (followsSystem(theme)) applyTheme(theme); };
  media?.addEventListener("change", listener);
  return () => media?.removeEventListener("change", listener);
}

/** Each search's sort, Best match when missing or not a known sort. */
function readSearchSort(value: unknown): Record<SortScope, SearchSort> {
  const saved = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const of = (key: SortScope): SearchSort => (SEARCH_SORTS.find(([sort]) => sort === saved[key])?.[0] ?? "best");
  return { cards: of("cards"), deckAdd: of("deckAdd"), tradeGive: of("tradeGive"), tradeGet: of("tradeGet") };
}
