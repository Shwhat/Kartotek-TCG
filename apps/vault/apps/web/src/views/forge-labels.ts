// ---------- labels on their way from the Labels page to a new Forge project ----------
import { isApp } from "../android/platform";
import { FORGE_LABELS_PAGE } from "../navigation";
import type { Store } from "../store";
import type { ForgeLabel } from "./forge-runtime";

/** Opens the Labels page: in Forge, or in Proxies in the Android app, which has no Forge. */
export function openLabels(store: Store) {
  if (!isApp()) return store.openForge(FORGE_LABELS_PAGE);
  store.setPrefs({ proxyTab: "labels" });
  store.setView("proxies");
}

export type ForgeLabels = { kind: "label" | "divider"; items: ForgeLabel[] };
/** A project keeps every design in it, so a very long list is made in parts. */
export const FORGE_LABELS = 60;
let waiting: ForgeLabels | null = null;

export const sendForgeLabels = (labels: ForgeLabels) => { waiting = labels; };
/** The labels sent, once. */
export function takeForgeLabels(): ForgeLabels | null {
  const labels = waiting;
  waiting = null;
  return labels;
}

// ---------- what the editor does once it has opened a 3D label set ----------
export type SetRequest = {
  /** The label to show. */
  label?: string;
  /** Starts with a new one. */
  make?: "label" | "divider";
  /** Adds these. */
  add?: ForgeLabels;
};
let asked: SetRequest | null = null;
export function openLabelSet(store: Store, id: string, request: SetRequest = {}) {
  asked = request;
  store.openForge({ page: "set", id });
}
export function takeSetRequest(): SetRequest | null {
  const request = asked;
  asked = null;
  return request;
}
