// ---------- docking model: areas hold columns, columns hold groups, groups hold panels as tabs ----------
import type { View } from "./types";

export type PanelId = "filters" | "collections" | "decks" | "card" | "decklist" | "review" | ForgePanelId;
/** The panels of the open Forge project. They are shown in the Forge tab only. */
export type ForgePanelId = "sets" | "properties" | "saved" | "preview";
export type AreaId = "left" | "right" | "bottom";

export const PANELS: Record<PanelId, { title: string; icon: string }> = {
  filters: { title: "Filters", icon: "filters" },
  collections: { title: "Collections", icon: "collection" },
  decks: { title: "Decks", icon: "deck" },
  card: { title: "Card", icon: "cards" },
  decklist: { title: "Deck list", icon: "zone" },
  review: { title: "Import review", icon: "listin" },
  sets: { title: "Sets", icon: "star" },
  properties: { title: "Properties", icon: "sliders" },
  saved: { title: "Saved labels", icon: "tag" },
  preview: { title: "Preview options", icon: "eye" },
};
export const FORGE_PANELS: readonly PanelId[] = ["sets", "properties", "saved", "preview"] satisfies ForgePanelId[];
export const PANEL_IDS = Object.keys(PANELS) as PanelId[];

export type Group = { id: string; panels: PanelId[]; active: PanelId; weight: number };
export type Column = { id: string; groups: Group[]; weight: number };
export type Area = { size: number; columns: Column[] };
/** A floating window holds columns of groups like an area. `group` repeats its first group for app versions that knew only one. */
export type Floating = { id: string; x: number; y: number; w: number; h: number; columns: Column[]; group?: Group };
export type Layout = { left: Area; right: Area; bottom: Area; floating: Floating[] };
export type Workspace = { layout: Layout; view: Exclude<View, "about"> };

let counter = 0;
export const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const group = (panels: PanelId[], weight = 1): Group => ({ id: uid(), panels, active: panels[0] as PanelId, weight });
const column = (groups: Group[], weight = 1): Column => ({ id: uid(), groups, weight });
const area = (size: number, columns: Column[] = []): Area => ({ size, columns });

export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const PRESETS: Record<string, () => Workspace> = {
  Search: () => ({
    view: "cards",
    layout: {
      left: area(240, [column([group(["filters"], 1.2), group(["collections"], 1)])]),
      right: area(300, [column([group(["card"])])]),
      bottom: area(170),
      floating: [],
    },
  }),
  Collection: () => ({
    view: "collection",
    layout: {
      left: area(240, [column([group(["collections"])])]),
      right: area(300, [column([group(["card"])])]),
      bottom: area(170, [column([group(["review"])])]),
      floating: [],
    },
  }),
  "Deck building": () => ({
    view: "cards",
    layout: {
      left: area(250, [column([group(["filters", "decks"], 1.2), group(["collections"], 1)])]),
      right: area(330, [column([group(["decklist"], 1.4), group(["card"], 1)])]),
      bottom: area(170),
      floating: [],
    },
  }),
  Forge: () => ({
    view: "forge",
    layout: {
      left: area(330, [column([group(["sets"])])]),
      right: area(330, [column([group(["properties"])])]),
      bottom: area(150, [column([group(["saved"])])]),
      floating: [],
    },
  }),
};
export const PRESET_NAMES = Object.keys(PRESETS);
export const DEFAULT_WORKSPACE = "Deck building";
export const FORGE_WORKSPACE = "Forge";

const AREAS: AreaId[] = ["left", "right", "bottom"];

/** Everything that holds columns: the areas, then the floating windows. */
const holders = (layout: Layout) => [...AREAS.map((id) => layout[id]), ...layout.floating];

export function allGroups(layout: Layout): Group[] {
  return holders(layout).flatMap((holder) => holder.columns.flatMap((col) => col.groups));
}

export function isOpen(layout: Layout, panel: PanelId): boolean {
  return allGroups(layout).some((item) => item.panels.includes(panel));
}

/** Removes a panel wherever it is, then removes any group, column or floating window left empty. */
export function removePanel(layout: Layout, panel: PanelId): Layout {
  const next = clone(layout);
  for (const holder of holders(next)) {
    for (const col of holder.columns) {
      for (const item of col.groups) {
        item.panels = item.panels.filter((p) => p !== panel);
        if (item.active === panel && item.panels.length) item.active = item.panels[0] as PanelId;
      }
      col.groups = col.groups.filter((item) => item.panels.length);
    }
    holder.columns = holder.columns.filter((col) => col.groups.length);
  }
  next.floating = next.floating.filter((item) => item.columns.length);
  return next;
}

export type DropTarget =
  | { kind: "tab"; groupId: string }
  | { kind: "split"; groupId: string; side: "before" | "after" }
  | { kind: "column"; groupId: string; side: "before" | "after" }
  | { kind: "area"; area: AreaId }
  | { kind: "float"; x: number; y: number };

function findGroup(layout: Layout, groupId: string): { group: Group; column: Column; holder: Area | Floating } | null {
  for (const holder of holders(layout)) {
    for (const col of holder.columns) {
      const found = col.groups.find((item) => item.id === groupId);
      if (found) return { group: found, column: col, holder };
    }
  }
  return null;
}

/** Puts columns at a drop target. Returns false when the target is gone. */
function place(layout: Layout, columns: Column[], active: PanelId, target: DropTarget): boolean {
  if (target.kind === "float") {
    layout.floating.push(roomy({ id: uid(), x: target.x, y: target.y, w: 300, h: 360, columns }));
    return true;
  }
  if (target.kind === "area") {
    if (target.area === "left") layout.left.columns.unshift(...columns);
    else layout[target.area].columns.push(...columns);
    return true;
  }
  const found = findGroup(layout, target.groupId);
  if (!found) return false;
  const groups = columns.flatMap((col) => col.groups);
  if (target.kind === "tab") {
    found.group.panels.push(...groups.flatMap((item) => item.panels));
    found.group.active = active;
  } else if (target.kind === "split") {
    const index = found.column.groups.indexOf(found.group);
    found.column.groups.splice(target.side === "before" ? index : index + 1, 0, ...groups);
  } else {
    const index = found.holder.columns.indexOf(found.column);
    found.holder.columns.splice(target.side === "before" ? index : index + 1, 0, ...columns);
  }
  if ("w" in found.holder) roomy(found.holder);
  return true;
}

/** Makes a floating window large enough for the panels beside and under each other in it. */
function roomy(item: Floating): Floating {
  item.w = Math.max(item.w, item.columns.length * 240);
  item.h = Math.max(item.h, Math.max(...item.columns.map((col) => col.groups.length)) * 180);
  return item;
}

/** Moves a panel to a drop target and makes it the active tab there. */
export function movePanel(layout: Layout, panel: PanelId, target: DropTarget): Layout {
  // dropping a panel onto its own single-panel group changes nothing
  if (target.kind === "tab" || target.kind === "split" || target.kind === "column") {
    const current = findGroup(layout, target.groupId);
    if (current && current.group.panels.length === 1 && current.group.panels[0] === panel) return layout;
  }
  const next = removePanel(layout, panel);
  const columns = () => [column([group([panel])])];
  if (!place(next, columns(), panel, target)) place(next, columns(), panel, { kind: "float", x: 200, y: 160 });
  return next;
}

/** Docks a whole floating window at a drop target. Its panels keep their arrangement, except when they join a group as tabs. */
export function dockFloating(layout: Layout, floatId: string, active: PanelId, target: DropTarget): Layout {
  const next = clone(layout);
  const item = next.floating.find((entry) => entry.id === floatId);
  if (!item) return layout;
  next.floating = next.floating.filter((entry) => entry !== item);
  return place(next, item.columns, active, target) ? next : layout;
}

/** Shows a closed panel in the area it normally lives in. */
export function openPanel(layout: Layout, panel: PanelId): Layout {
  if (isOpen(layout, panel)) return activatePanel(layout, panel);
  const home: AreaId = ["filters", "decks", "collections", "sets"].includes(panel) ? "left" : panel === "review" || panel === "saved" ? "bottom" : "right";
  const next = clone(layout);
  const first = next[home].columns[0]?.groups[0];
  // under the panels there, so that Properties stays in view
  if (first && panel === "preview") {
    next[home].columns[0]!.groups.push(group([panel]));
    return next;
  }
  if (first) {
    first.panels.push(panel);
    first.active = panel;
    return next;
  }
  return movePanel(next, panel, { kind: "area", area: home });
}

export function activatePanel(layout: Layout, panel: PanelId): Layout {
  const next = clone(layout);
  for (const item of allGroups(next)) if (item.panels.includes(panel)) item.active = panel;
  return next;
}

/** Reads a stored layout. Null when it is damaged. A floating window from before windows had columns gets one. */
export function readLayout(value: unknown): Layout | null {
  if (!value || typeof value !== "object") return null;
  const stored = value as Partial<Layout>;
  const areaOk = (item: unknown) => !!item && typeof item === "object" && Array.isArray((item as Area).columns) && typeof (item as Area).size === "number";
  if (!areaOk(stored.left) || !areaOk(stored.right) || !areaOk(stored.bottom) || !Array.isArray(stored.floating)) return null;
  const layout = clone(stored) as Layout;
  for (const item of layout.floating) if (item && !Array.isArray(item.columns) && item.group) item.columns = [column([item.group])];
  const groupOk = (item: Group) => !!item && Array.isArray(item.panels) && item.panels.length > 0 && item.panels.includes(item.active);
  if (!holders(layout).every((holder) => Array.isArray(holder?.columns) && holder.columns.every((col) => Array.isArray(col?.groups) && col.groups.length > 0 && col.groups.every(groupOk)))) return null;
  const panels = allGroups(layout).flatMap((item) => item.panels);
  if (!panels.every((p) => PANEL_IDS.includes(p)) || new Set(panels).size !== panels.length) return null;
  return layout;
}

/** The layout as it is stored: each floating window also names its first group, for app versions that knew only one. */
export function storedLayout(layout: Layout): Layout {
  return { ...layout, floating: layout.floating.map((item) => ({ ...item, group: item.columns[0]!.groups[0]! })) };
}

export const isForgeWorkspace = (name: string, saved: Record<string, Workspace>) => (PRESETS[name]?.() ?? saved[name])?.view === "forge";
