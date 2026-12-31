// ---------- label sets and the label print sheet, as kept on the server ----------
import { useEffect, useSyncExternalStore } from "react";
import { request } from "./api";
import { type LabelDesign, readDesign } from "./label-design";
import { type Store, useApp } from "./store";
import { newUuid } from "./uuid";

export type LabelSet = { id: string; name: string; ownerName: string; canEdit: boolean; labelCount: number };
export type SetLabel = { id: string; name: string; design: LabelDesign };
/** A line of the print sheet. A label of a set follows its set; an automatic label is a copy. */
export type SheetLabel = { id: string; count: number; labelId?: string; name: string; design: LabelDesign };
export type NewLabel = { name: string; design: LabelDesign };

const path = encodeURIComponent;
const read = <T extends { design: unknown }>(label: T) => ({ ...label, design: readDesign(label.design) });
export const loadLabelSets = () => request<LabelSet[]>("/api/label-sets");
export const loadSetLabels = async (id: string): Promise<SetLabel[]> => (await request<SetLabel[]>(`/api/label-sets/${path(id)}/labels`)).map(read);
export const makeLabelSet = (name: string) => request<LabelSet>("/api/label-sets", { method: "POST", body: JSON.stringify({ name }) });
export const renameLabelSet = (id: string, name: string) => request<LabelSet>(`/api/label-sets/${path(id)}`, { method: "PATCH", body: JSON.stringify({ name }) });
export const deleteLabelSet = (id: string) => request(`/api/label-sets/${path(id)}`, { method: "DELETE" });
export const saveLabel = (id: string, label: NewLabel) => request(`/api/labels/${path(id)}`, { method: "PUT", body: JSON.stringify(label) });
export const deleteLabel = (id: string) => request(`/api/labels/${path(id)}`, { method: "DELETE" });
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
let sheet: { user: number; lines: SheetLabel[] | null; error: string } = { user: 0, lines: null, error: "" };
const listeners = new Set<() => void>();
const change = (next: Partial<typeof sheet>) => { sheet = { ...sheet, ...next }; for (const tell of listeners) tell(); };
let saving: Promise<void> = Promise.resolve();
const MOST = 1000;

async function loadSheet(user: number) {
  await saving;
  try {
    const lines = (await request<SheetLabel[]>("/api/label-sheet")).map(read);
    if (sheet.user === user) change({ lines, error: "" });
  } catch (reason) {
    if (sheet.user === user) change({ error: reason instanceof Error ? reason.message : "Could not load the print sheet." });
  }
}

/** Saves one after the other, so the last change is the one that stays. */
function setLines(store: Store, lines: SheetLabel[]) {
  change({ lines });
  saving = saving.then(async () => {
    if (sheet.lines !== lines) return;
    try {
      await request("/api/label-sheet", { method: "PUT", body: JSON.stringify({ lines: lines.map(({ name, design, ...line }) => (line.labelId ? line : { ...line, name, design })) }) });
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
    add(labels: Array<NewLabel & { labelId?: string }>) {
      const next = [...sheet.lines ?? []];
      for (const { name, design, labelId } of labels) {
        const at = labelId ? next.findIndex((line) => line.labelId === labelId) : -1;
        if (at >= 0) next[at] = { ...next[at]!, name, design, count: Math.min(100, next[at]!.count + 1) };
        else next.push({ id: newUuid(), count: 1, name, design, ...(labelId ? { labelId } : {}) });
      }
      if (!sheet.lines) return store.flash("The print sheet is still loading. Try again in a moment.", "err");
      if (next.length > MOST) return store.flash(`The print sheet holds up to ${MOST} labels`, "err");
      setLines(store, next);
      store.flash(labels.length === 1 ? `${labels[0]!.name} added to the print sheet` : `${labels.length} labels added to the print sheet`);
    },
    set(id: string, change: Partial<Pick<SheetLabel, "count" | "name" | "design">>) { setLines(store, (sheet.lines ?? []).map((line) => (line.id === id ? { ...line, ...change } : line))); },
    remove(id: string) { setLines(store, (sheet.lines ?? []).filter((line) => line.id !== id)); },
    clear() { setLines(store, []); },
  };
}
