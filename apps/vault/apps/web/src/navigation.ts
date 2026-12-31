import type { View } from "./types";

const views = new Set<View>(["home", "cards", "collection", "library", "deck", "play", "trade", "proxies", "purchases", "wiki", "admin", "settings"]);
export type ItemView = "collection" | "deck" | "trade" | "purchases" | "wiki";
/** The views that open on a home screen of covers on a phone. */
export type ItemHome = "collection" | "deck";
const itemViews = new Set<View>(["collection", "deck", "trade", "purchases", "wiki"]);
export const isItemView = (view: View): view is ItemView => itemViews.has(view);
export const ITEM_NAVIGATION = "mana-vault:item-navigation";
export type ItemNavigation = { view: ItemView; id: string | null };

export type AppAddress = { view: Exclude<View, "about">; card: string | null; item: string | null };

export function appAddress(pathname: string, search = ""): AppAddress | null {
  if (forgeAddress(pathname)) return { view: "forge", card: null, item: null };
  const match = /^\/app\/([a-z]+)(?:\/card\/([^/]+))?\/?$/.exec(pathname);
  if (!match || !views.has(match[1] as View)) return null;
  try {
    const view = match[1] as Exclude<View, "about">;
    return { view, card: match[2] ? decodeURIComponent(match[2]) : null, item: isItemView(view) ? new URLSearchParams(search).get("item") || null : null };
  } catch {
    return null;
  }
}

export function appPath(view: Exclude<View, "about">, card: string | null = null, item: string | null = null): string {
  const query = item && isItemView(view) ? `?${new URLSearchParams({ item })}` : "";
  return `/app/${view}${card ? `/card/${encodeURIComponent(card)}` : ""}${query}`;
}

export function notifyItemNavigation(view: ItemView, id: string | null): void {
  window.dispatchEvent(new CustomEvent<ItemNavigation>(ITEM_NAVIGATION, { detail: { view, id } }));
}

export function loginPath(location: Pick<Location, "pathname" | "search" | "hash">): string {
  if (!/^\/(?:app\/|about(?:\/|$))/.test(location.pathname)) return "/login";
  return `/login?${new URLSearchParams({ next: `${location.pathname}${location.search}${location.hash}` })}`;
}

export type ForgeAddress = { page: "projects" } | { page: "labels" } | { page: "set"; id: string } | { page: "editor"; id: string | null };
export function forgeAddress(path: string): ForgeAddress | null {
  if (path === "/app/forge" || path === "/app/forge/projects") return { page: "projects" };
  if (path === "/app/forge/labels") return FORGE_LABELS_PAGE;
  const set = /^\/app\/forge\/labels\/([A-Za-z0-9_-]{1,64})$/.exec(path)?.[1];
  if (set) return { page: "set", id: set };
  if (path === "/app/forge/new") return { page: "editor", id: null };
  const id = /^\/app\/forge\/design\/([A-Za-z0-9][A-Za-z0-9_-]{0,127})$/.exec(path)?.[1];
  return id && id !== "prototype" && id !== "constructor" ? { page: "editor", id } : null;
}

export const FORGE_PROJECTS: ForgeAddress = { page: "projects" };
export const FORGE_LABELS_PAGE: ForgeAddress = { page: "labels" };

export function forgePath(address: ForgeAddress): string {
  if (address.page === "set") return `/app/forge/labels/${encodeURIComponent(address.id)}`;
  if (address.page !== "editor") return `/app/forge/${address.page}`;
  return address.id === null ? "/app/forge/new" : `/app/forge/design/${encodeURIComponent(address.id)}`;
}
