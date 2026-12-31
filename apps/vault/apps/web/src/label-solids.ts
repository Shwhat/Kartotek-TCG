// ---------- 3D labels: labels and dividers of the Forge editor, kept in label sets and printed from the print sheet ----------
import { request } from "./api";

type Json = Record<string, unknown>;
/** The document of the editor for one label or divider. Only the editor reads all of it. */
export type SolidDoc = Json & { kind: "label" | "divider"; size: { w: number; h: number; t: number } };
/** A 3D label with the picture that the editor drew of it; the picture is empty when there is none. */
export type Solid = { doc: SolidDoc; picture: string };
export type NewSolid = { name: string; design: Solid };
export type SolidLabel = NewSolid & { id: string };
export type Filament = { name: string; color: string };
/** A 3D set as it is opened in the editor. `project` holds its colors and the other settings of the editor. */
export type SetContent = { id: string; name: string; canEdit: boolean; revision: number; project: Json; labels: SolidLabel[] };

export const SOLIDS_IN_SET = 200;
/** A slicer project takes this many colors, and so does the editor. */
const MOST_COLORS = 16;
const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Json;
const path = encodeURIComponent;

export const loadSetContent = (id: string) => request<SetContent>(`/api/label-sets/${path(id)}/content`);
export const saveSetContent = (id: string, content: { name: string; revision: number; project: Json; labels: Array<NewSolid & { id?: string }> }) =>
  request<{ revision: number; ids: string[] }>(`/api/label-sets/${path(id)}/content`, { method: "PUT", body: JSON.stringify(content) });

// ---------- colors: a label names the filament slot of each part, so labels of two sets need one list of colors ----------
export function filamentsOf(project: unknown): Filament[] {
  const { palette } = record(record(record(project).library).settings);
  return (Array.isArray(palette) ? palette : []).filter((slot): slot is Filament => /^#[0-9a-f]{6}$/i.test(String(record(slot).color)))
    .map(({ name, color }) => ({ name: String(name ?? ""), color }));
}

const channels = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
const apart = (one: string, two: string) => channels(one).reduce((sum, value, at) => sum + (value - channels(two)[at]!) ** 2, 0);

/**
 * The labels with their slots changed to those of `colors`. A color that is not in the list yet is added to it; once
 * the list is full, the closest color takes its place.
 */
export function matchFilaments(colors: Filament[], from: Filament[], docs: SolidDoc[]): { colors: Filament[]; docs: SolidDoc[] } {
  if (!colors.length) return { colors: from, docs };
  const all = [...colors];
  const slots = new Map<number, number>();
  const slotOf = (slot: number) => {
    const color = from[slot - 1];
    if (!color) return slot;
    const known = slots.get(slot);
    if (known) return known;
    const same = (other: Filament | undefined) => other?.color.toLowerCase() === color.color.toLowerCase();
    let at = same(all[slot - 1]) ? slot - 1 : all.findIndex(same);
    if (at < 0 && all.length < MOST_COLORS) at = all.push(color) - 1;
    if (at < 0) at = all.reduce((best, other, index) => (apart(other.color, color.color) < apart(all[best]!.color, color.color) ? index : best), 0);
    slots.set(slot, at + 1);
    return at + 1;
  };
  const change = (value: unknown, key = ""): unknown => {
    if (typeof value === "number") return /slot2?$/i.test(key) && Number.isInteger(value) ? slotOf(value) : value;
    if (Array.isArray(value)) return value.map((item) => change(item));
    return value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, change(item, name)])) : value;
  };
  return { docs: docs.map((doc) => change(doc) as SolidDoc), colors: all };
}

const withFilaments = (project: Json, palette: Filament[]): Json => {
  const library = record(project.library);
  return palette.length ? { ...project, library: { ...library, settings: { ...record(library.settings), palette } } } : project;
};

// ---------- a set as a project of the editor, and back ----------
const KINDS = ["label", "divider"] as const;

/** The project the editor opens for a set, with one of its labels in front. Null for a set without labels. */
export function projectOfSet(content: Pick<SetContent, "project" | "labels">, open: string | null = null): Json | null {
  const front = content.labels.find((label) => label.id === open) ?? content.labels[0];
  if (!front) return null;
  const lists: Json = {}, tabs: Json = {};
  for (const kind of KINDS) {
    const list = content.labels.filter((label) => label.design.doc.kind === kind).map(({ id, name, design }) => ({ pid: id, name, id: "", dirty: false, doc: design.doc }));
    if (!list.length) continue;
    lists[kind] = list;
    tabs[kind] = list.find((item) => item.pid === front.id) ?? list[0];
  }
  return { ...content.project, schema: 1, id: "", fileSaved: false, dirty: false, active: front.design.doc.kind, tabs, lists };
}

export type ProjectLabel = { pid: string; name: string; doc: SolidDoc };
/** The labels and dividers of a project of the editor, and the settings that a set keeps next to them. */
export function setOfProject(parameters: Json): { project: Json; labels: ProjectLabel[] } {
  const { preview, drawings } = parameters;
  const { labels: _saved, ...library } = record(parameters.library);
  const lists = record(parameters.lists);
  return {
    project: { preview, drawings, library },
    labels: KINDS.flatMap((kind) => (Array.isArray(lists[kind]) ? lists[kind] as ProjectLabel[] : []).map(({ pid, name, doc }) => ({ pid, name, doc }))),
  };
}

/** Adds labels made with the colors of `project` to a set. An empty set takes over the settings of that project. */
export async function addSolids(id: string, labels: NewSolid[], project: Json): Promise<string[]> {
  const content = await loadSetContent(id);
  if (content.labels.length + labels.length > SOLIDS_IN_SET) throw new Error(`A 3D label set holds up to ${SOLIDS_IN_SET} labels.`);
  const matched = matchFilaments(content.labels.length ? filamentsOf(content.project) : [], filamentsOf(project), labels.map((label) => label.design.doc));
  const { ids } = await saveSetContent(id, {
    name: content.name, revision: content.revision, project: withFilaments(content.labels.length ? content.project : project, matched.colors),
    labels: [...content.labels, ...labels.map((label, at) => ({ name: label.name, design: { ...label.design, doc: matched.docs[at]! } }))],
  });
  return ids.slice(content.labels.length);
}
