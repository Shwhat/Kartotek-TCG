// ---------- wrong scans kept on this device, so they can be sent for improving the scanner ----------
import { strToU8, zipSync } from "fflate";
import type { ScanCard, ScanMatch } from "./scan-state";

/** One read, in milliseconds: drawing the picture, reading its text, and finding the card. */
export type ReadTime = { picture: number; text: number; match: number };
/** How a card was added: the time from the first read that found it until it was in the list, and until its printing was settled. */
export type ScanTime = { card: string; by: ScanMatch["by"]; added: number; settled: number; foil: boolean | null; reads: ReadTime[] };

/** What the scanner saw and decided when it added a card. */
export type ScanEvidence = {
  /** How long the last read took, in milliseconds: until the text was read, and until the card was found. */
  time?: ReadTime | null;
  /** The JPEG's bytes. Scans kept by older versions hold a Blob, which some phones cannot read back. */
  picture: ArrayBuffer | Blob | null;
  lines: string[];
  info: string;
  by: ScanMatch["by"];
  score: number;
  likeness: { whole: number; art: number } | null;
  straightened: boolean;
  foil: boolean | null;
};
type CardName = Pick<ScanCard, "id" | "name" | "set_code" | "collector_number">;
export type ScanMiss = ScanEvidence & { at: number; user: number; added: CardName; correct: CardName | null; correctFoil?: boolean };

const DB_NAME = "mana-vault-scans";
const STORE = "misses";
const KEEP = 40;

function withStore<T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, 1);
    opening.onupgradeneeded = () => { opening.result.createObjectStore(STORE, { keyPath: "at" }); };
    opening.onerror = () => reject(opening.error ?? new Error("The storage could not be opened."));
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(STORE, mode);
      const request = body(transaction.objectStore(STORE));
      transaction.oncomplete = () => { database.close(); resolve(request.result); };
      transaction.onabort = transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error("The storage could not be used.")); };
    };
  });
}

const nameOf = (card: CardName): CardName => ({ id: card.id, name: card.name, set_code: card.set_code, collector_number: card.collector_number });

/** The account's wrong scans, oldest first. */
export async function listMisses(user: number): Promise<ScanMiss[]> {
  return (await withStore("readonly", (store) => store.getAll() as IDBRequest<ScanMiss[]>)).filter((miss) => miss.user === user);
}

/** A wrong scan as it is kept and saved. */
export const missOf = (user: number, evidence: ScanEvidence, added: CardName, correct: CardName | null, correctFoil?: boolean): ScanMiss =>
  ({ ...evidence, at: Date.now(), user, added: nameOf(added), correct: correct && nameOf(correct), ...(correctFoil === undefined ? {} : { correctFoil }) });

/** Keeps a wrong scan; the oldest goes when there are too many. */
export async function keepMiss(miss: ScanMiss): Promise<void> {
  await withStore("readwrite", (store) => store.put(miss));
  const all = await listMisses(miss.user);
  for (const old of all.slice(0, Math.max(0, all.length - KEEP))) await withStore("readwrite", (store) => store.delete(old.at));
}

export async function clearMisses(user: number): Promise<void> {
  for (const miss of await listMisses(user)) await withStore("readwrite", (store) => store.delete(miss.at));
}

/** Removes the wrong scans of every account (used when signing out of the app). */
export const wipeMisses = () => withStore("readwrite", (store) => store.clear());

/** A kept picture, or null when it cannot be read any more: the rest of the scan is still worth sending. */
async function bytesOf(picture: ArrayBuffer | Blob | null): Promise<Uint8Array | null> {
  try {
    return picture && new Uint8Array(picture instanceof Blob ? await picture.arrayBuffer() : picture);
  } catch {
    return null;
  }
}

/** One file with the camera pictures, a list of what was read, added and right, and how long the latest scans took. */
export async function missesFile(misses: ScanMiss[], version: string, times: ScanTime[] = []): Promise<Blob> {
  const files: Record<string, Uint8Array> = {};
  const list = [];
  for (const [index, { picture, user: _user, at, ...miss }] of misses.entries()) {
    const bytes = await bytesOf(picture);
    const name = bytes ? `scan-${String(index + 1).padStart(2, "0")}.jpg` : null;
    if (bytes && name) files[name] = bytes;
    list.push({ picture: name, at: new Date(at).toISOString(), ...miss });
  }
  files["scans.json"] = strToU8(JSON.stringify({ version, scans: list, times }, null, 2));
  return new Blob([zipSync(files, { level: 6 }) as Uint8Array<ArrayBuffer>], { type: "application/zip" });
}
