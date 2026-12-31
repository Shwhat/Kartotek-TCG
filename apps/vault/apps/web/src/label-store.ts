// ---------- label sets and the label print sheet, as kept on the server ----------
import { useEffect, useSyncExternalStore } from "react";
import { request } from "./api";
import { type LabelDesign, readDesign } from "./label-design";
import type { NewSolid, Solid, SolidLabel } from "./label-solids";
import { type Store, useApp } from "./store";
import { newUuid } from "./uuid";

/** Paper labels, or labels and dividers to print in 3D. */
export type LabelKind = "paper" | "3d";
export type LabelSet = { id: string; name: string; kind: LabelKind; ownerName: string; canEdit: boolean; labelCount: number };
export type SetLabel = { id: string; name: string; design: LabelDesign };
/** A line of the print sheet. A label of a set follows its set; an automatic label is a copy. */
type Line = { id: string; count: number; name: string; setId?: string };
export type SheetLabel = Line & { kind: "paper"; labelId?: string; design: LabelDesign };
export type SheetSolid = Line & { kind: "3d"; labelId: string; setId: string; design: Solid };
export type SheetLine = SheetLabel | SheetSolid;
export type NewLabel = { name: string; design: LabelDesign };

const path = encodeURIComponent;
const read = <T extends { design: unknown }>(label: T) => ({ ...label, design: readDesign(label.design) });
export const loadLabelSets = () => request<LabelSet[]>("/api/label-sets");
export const loadSetLabels = async (id: string): Promise<SetLabel[]> => (await request<SetLabel[]>(`/api/label-sets/${path(id)}/labels`)).map(read);
export const loadSetSolids = (id: string) => request<SolidLabel[]>(`/api/label-sets/${path(id)}/labels`);
export const makeLabelSet = (name: string, kind: LabelKind = "paper") => request<LabelSet>("/api/label-sets", { method: "POST", body: JSON.stringify({ name, kind }) });
export const renameLabelSet = (id: string, name: string) => request<LabelSet>(`/api/label-sets/${path(id)}`, { method: "PATCH", body: JSON.stringify({ name }) });
export const deleteLabelSet = (id: string) => request(`/api/label-sets/${path(id)}`, { method: "DELETE" });
export const saveLabel = (id: string, label: NewLabel) => request(`/api/labels/${path(id)}`, { method: "PUT", body: JSON.stringify(label) });
export const deleteLabel = (id: string) => request(`/api/labels/${path(id)}`, { method: "DELETE" });
/** Adds a 3D label to a set as it is, with the colors of that set. */
export const addSetSolid = async (id: string, label: NewSolid) => (await request<SolidLabel[]>(`/api/label-sets/${path(id)}/labels`, { method: "POST", body: JSON.stringify({ labels: [label] }) }))[0]!;
/** Adds labels to a set, a part at a time, because the server takes 200 at once. */
export async function addSetLabels(id: string, labels: NewLabel[]): Promise<SetLabel[]> {
  const added: SetLabel[] = [];
  for (let from = 0; from < labels.length; from += 100) {
    const part = labels.slice(from, from + 100).map(({ name, design }) => ({ name, design }));
    added.push(...(await request<SetLabel[]>(`/api/label-sets/${path(id)}/labels`, { method: "POST", body: JSON.stringify({ labels: part }) })).map(read));
  }
  return added;
}

// ---------- the print sheet, shared by the parts of the Labels page ----------
let sheet: { user: number; lines: SheetLine[] | null; error: string } = { user: 0, lines: null, error: "" };
const listeners = new Set<() => void>();
const change = (next: Partial<typeof sheet>) => { sheet = { ...sheet, ...next }; for (const tell of listeners) tell(); };
let saving: Promise<void> = Promise.resolve();
const MOST = 1000;

async function loadSheet(user: number) {
  await saving;
  try {
    const lines = (await request<SheetLine[]>("/api/label-sheet")).map((line): SheetLine => (line.kind === "3d" ? line : { ...read(line), kind: "paper" }));
    if (sheet.user === user) change({ lines, error: "" });
  } catch (reason) {
    if (sheet.user === user) change({ error: reason instanceof Error ? reason.message : "Could not load the print sheet." });
  }
}

/** Saves one after the other, so the last change is the one that stays. */
function setLines(store: Store, lines: SheetLine[]) {
  change({ lines });
  saving = saving.then(async () => {
    if (sheet.lines !== lines) return;
    try {
      await request("/api/label-sheet", { method: "PUT", body: JSON.stringify({ lines: lines.map(({ id, count, labelId, name, design }) => (labelId ? { id, count, labelId } : { id, count, name, design })) }) });
    } catch (reason) {
      store.fail(reason, "Could not save the print sheet.");
    }
  });
}

export function useLabelSheet() {
  const store = useApp();
  const state = useSyncExternalStore((tell) => { listeners.add(tell); return () => { listeners.delete(tell); }; }, () => sheet);
  const user = store.user.id;
  useEffect(() => {
    if (sheet.user !== user) change({ user, lines: null, error: "" });
    void loadSheet(user);
  }, [user]);
  const lines = state.user === user ? state.lines : null;
  return {
    lines, error: state.error,
    /** Adds labels; a label of a set that is there already is printed once more. */
    add(labels: Array<Omit<SheetLabel, "id" | "count" | "kind"> | Omit<SheetSolid, "id" | "count">>) {
      const next = [...sheet.lines ?? []];
      for (const label of labels) {
        const at = label.labelId ? next.findIndex((line) => line.labelId === label.labelId) : -1;
        const line = { id: next[at]?.id ?? newUuid(), count: Math.min(100, (next[at]?.count ?? 0) + 1) };
        next.splice(at < 0 ? next.length : at, 1, "kind" in label ? { ...line, ...label } : { ...line, ...label, kind: "paper" });
      }
      if (!sheet.lines) return store.flash("The print sheet is still loading. Try again in a moment.", "err");
      if (next.length > MOST) return store.flash(`The print sheet holds up to ${MOST} labels`, "err");
      setLines(store, next);
      store.flash(labels.length === 1 ? `${labels[0]!.name} added to the print sheet` : `${labels.length} labels added to the print sheet`);
    },
    set(id: string, change: { count: number }) { setLines(store, (sheet.lines ?? []).map((line) => (line.id === id ? { ...line, ...change } : line))); },
    remove(id: string) { setLines(store, (sheet.lines ?? []).filter((line) => line.id !== id)); },
    clear(kind: LabelKind) { setLines(store, (sheet.lines ?? []).filter((line) => line.kind !== kind)); },
  };
}
