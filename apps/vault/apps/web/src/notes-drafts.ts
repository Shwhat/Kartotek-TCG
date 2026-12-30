// ---------- notes: changes to a page that are not saved yet, kept on this device until they are saved or discarded ----------
import { useSyncExternalStore } from "react";

export type Draft = {
  title?: string; body?: string;
  /** The version the changes were made to, and its text, to tell whether someone else changed the same part. */
  base: number; from: { title: string; body: string };
  at: number;
};

const PREFIX = "mana-vault-note-draft:";
const keyOf = (userId: number, pageId: string) => `${PREFIX}${userId}:${pageId}`;
const kept = new Map<string, Draft>();
const listeners = new Set<() => void>();
let changes = 0;
const tell = () => { changes += 1; for (const listener of listeners) listener(); };

export function readDraft(userId: number, pageId: string): Draft | null {
  const key = keyOf(userId, pageId);
  const here = kept.get(key);
  if (here) return here;
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null") as Draft | null;
    return draft && typeof draft.base === "number" && draft.from ? draft : null;
  } catch {
    return null;
  }
}

/** Keeps the changes of a page, or removes them with null. False when they could only be kept until the program closes. */
export function writeDraft(userId: number, pageId: string, draft: Draft | null): boolean {
  const key = keyOf(userId, pageId);
  const known = !!readDraft(userId, pageId);
  let stored = true;
  kept.delete(key);
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {
    stored = false;
    if (draft) kept.set(key, draft);
  }
  if (known !== !!draft) tell();
  return stored || !draft;
}

/** Whether a page has changes that are not saved, for its mark in the list of pages. */
export function useHasDraft(userId: number): (pageId: string) => boolean {
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => changes);
  return (pageId) => {
    try { return kept.has(keyOf(userId, pageId)) || localStorage.getItem(keyOf(userId, pageId)) !== null; } catch { return kept.has(keyOf(userId, pageId)); }
  };
}

/** The pages open for editing in this visit, so a page left with changes opens for editing again. */
const editing = new Set<string>();
export const isEditing = (pageId: string) => editing.has(pageId);
export function setEditingPage(pageId: string, on: boolean) {
  if (on) editing.add(pageId);
  else editing.delete(pageId);
}
