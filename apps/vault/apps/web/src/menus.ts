// ---------- menus as data: the menu bar, the mode tabs and the account menu; every item is an action name ----------
/** A menu of the menu bar. The menus are the same on every tab; a command that cannot be used right now is greyed out. "-" is a separator. "workspaces" stands for the list of workspaces. */
export type Menu = { id: string; name: string; items: string[] };

export const MENUS: Menu[] = [
  {
    id: "file", name: "File", items: [
      "collection.new", "newDeck", "forge.new", "forge.labels", "-", "precon.deck", "precon.collection", "-", "io.import", "io.export", "purchases.export", "-", "purchases.new", "purchases.sale", "purchases.barcode", "boosters.open", "-", "wiki.new", "wiki.web", "wiki.upload", "wiki.import", "wiki.export", "wiki.templates", "-", "scan", "-", "backup", "restore", "-", "updateCatalog", "-", "signout",
    ],
  },
  {
    id: "view", name: "View", items: [
      "view.purchases", "view.wiki", "view.forge", "-", "theme.light", "theme.dark", "theme.system", "theme.kartotek", "-", "prices.pictures", "prices.source", "prices.buylist", "cardLayout", "-",
      "panel.filters", "panel.collections", "panel.decks", "panel.card", "panel.decklist", "panel.review",
      "panel.sets", "panel.properties", "panel.saved", "panel.preview",
    ],
  },
  { id: "help", name: "Help", items: ["shortcuts", "about"] },
];

/** The mode tabs under the menu bar: each switches the program to that part, like the phone's bottom bar. */
export const MODE_TABS: Array<{ action: string; name: string; view: string }> = [
  { action: "view.home", name: "Home", view: "home" },
  { action: "view.cards", name: "Search", view: "cards" },
  { action: "view.collection", name: "Collection", view: "collection" },
  { action: "view.library", name: "Library", view: "library" },
  { action: "view.deck", name: "Decks", view: "deck" },
  { action: "view.play", name: "Play", view: "play" },
  { action: "view.trade", name: "Trade", view: "trade" },
  { action: "view.proxies", name: "Proxies", view: "proxies" },
  { action: "view.purchases", name: "Purchases", view: "purchases" },
  { action: "view.wiki", name: "Wiki", view: "wiki" },
  { action: "view.forge", name: "Forge", view: "forge" },
];

/** The parts a phone opens from its Home screen instead of its bottom bar. */
export const PHONE_HOME = MODE_TABS.filter((tab) => ["play", "trade", "proxies", "purchases", "wiki", "forge"].includes(tab.view));

/**
 * The account menu at the top right (desktop and phone). Settings holds what belongs to the account; Administration, for
 * admins only, holds what applies to the whole server, so the two are kept apart. Workspaces live here since 0.18.0: switching (the list of
 * workspaces) and saving, managing and resetting them. Workspaces are left out on a phone (DESKTOP_ONLY).
 */
export const ACCOUNT_MENU = ["inbox", "settings", "-", "workspaces", "-", "workspace.save", "workspace.manage", "workspace.reset", "-", "admin", "-", "signout"];
export const APP_MENU = ["app.sync", "app.notifications", "app.update"];

/** Menu items that only make sense with the desktop panels. */
export const DESKTOP_ONLY = /^(panel\.|workspace\.|workspaces$)/;
