import { strToU8, zipSync } from "fflate";
import { conditions, type PickRow, type Profile } from "./benchmark";

export type Result = {
  dataset: string;
  snapshot?: string;
  engine: string;
  digest: string;
  name: string;
  scores: Record<string, { ranks: number[]; exact: boolean[]; ms: number[]; bytes: number }>;
};
export type Session = {
  id: string;
  profile: Profile;
  scope: string;
  created: string;
  cards: PickRow[];
  pulled: boolean[];
  done: boolean[];
  excluded: string[];
  revision: number;
  reports: Result[];
};
export const batchSize = 12;
const stale = "This list changed in another window. Reopen it to continue.";

function open(owner: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const task = indexedDB.open("kartotek-benchmark:" + owner, 1);
    task.onupgradeneeded = () => {
      task.result.createObjectStore("runs", { keyPath: "id" });
      task.result.createObjectStore("images");
    };
    task.onerror = () => reject(task.error);
    task.onsuccess = () => resolve(task.result);
  });
}

async function read<T>(owner: string, store: string, operation: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open(owner);
  try {
    return await new Promise<T>((resolve, reject) => {
      const r = operation(db.transaction(store).objectStore(store));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}

export const historyFor = (owner: string) => read<Session[]>(owner, "runs", (s) => s.getAll());
export const cropFor = (owner: string, id: string, i: number) => read<Blob>(owner, "images", (s) => s.get([id, i]));

export async function persist(owner: string, run: Session, photo?: { index: number; blob: Blob } | "delete") {
  const db = await open(owner);
  const next = { ...run, revision: run.revision + 1 };
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["runs", "images"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error(stale));
      const runs = tx.objectStore("runs"),
        images = tx.objectStore("images");
      const get = runs.get(run.id);
      get.onsuccess = () => {
        const old: Session | undefined = get.result;
        if ((old?.revision ?? 0) !== run.revision) return tx.abort();
        if (photo === "delete") {
          runs.delete(run.id);
          images.delete(IDBKeyRange.bound([run.id, 0], [run.id, Number.MAX_SAFE_INTEGER]));
          return;
        }
        if (photo) images.add(photo.blob, [run.id, photo.index]);
        runs.put(next);
      };
    });
    return next;
  } finally {
    db.close();
  }
}

export async function exportBatch(owner: string, run: Session, start: number) {
  const files: Record<string, Uint8Array> = {};
  const queries = [];
  for (let i = start; i < Math.min(start + batchSize, run.done.length); i++) {
    const card = run.cards[Math.floor(i / conditions.length)]!;
    const blob = await cropFor(owner, run.id, i);
    if (!blob) throw new Error("A photo is missing. Reopen the list.");
    const file = i + ".png";
    files[file] = new Uint8Array(await blob.arrayBuffer());
    queries.push({
      file,
      identity: card.oracle,
      printing: card.id,
      condition: conditions[i % conditions.length],
      finish: card.finish,
      language: card.language,
      categories: card.tags,
    });
  }
  files["manifest.json"] = strToU8(
    JSON.stringify({ schema: "pull-1", dataset: run.id, profile: run.profile, total: run.done.length, queries }),
  );
  return new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: "application/zip" });
}

export function validateReport(report: Result, run: Session) {
  const valid = (a: unknown[], check: (v: unknown) => boolean) =>
    Array.isArray(a) && a.length === run.done.length && a.every(check);
  if (
    report.dataset !== run.id ||
    typeof report.name !== "string" ||
    typeof report.engine !== "string" ||
    !/^[a-f0-9]{64}$/.test(report.digest) ||
    run.reports.some((r) => r.digest === report.digest) ||
    run.reports.some((r) => r.snapshot && report.snapshot && r.snapshot !== report.snapshot) ||
    !Object.keys(report.scores).length ||
    Object.values(report.scores).some(
      (s) =>
        !valid(s.ranks, (v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 25) ||
        !valid(s.exact, (v) => typeof v === "boolean") ||
        !valid(s.ms, (v) => typeof v === "number" && Number.isFinite(v) && v >= 0) ||
        !Number.isSafeInteger(s.bytes) ||
        s.bytes < 0,
    )
  ) {
    throw new Error("Choose results for this capture set with a new run name.");
  }
}
