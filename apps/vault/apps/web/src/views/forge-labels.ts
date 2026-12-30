// ---------- labels on their way from the Labels tab to a new Forge project ----------
import type { ForgeLabel } from "./forge-runtime";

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
