// ---------- the card catalog as the app uses it: downloads it, and asks the worker that holds it ----------
import * as catalog from "./catalog";
import type { CatalogAnswer, CatalogCall } from "./catalog-worker";
import { OfflineError } from "./errors";
import { idbGet } from "./idb";
import { appFetch } from "./net";

type Calls = Pick<typeof catalog, "storeCatalog" | "storeRulings" | "rulingsOf" | "compactCard" | "cardNamed" | "searchCards" | "matchCards" | "printingsOf" | "matchOnPhone" | "suggestOnPhone">;
type Waiting = { resolve: (value: unknown) => void; reject: (reason: unknown) => void; onPage: (() => unknown) | null };

const waiting = new Map<number, Waiting>();
let count = 0;
let worker: Worker | null | undefined;

/** The worker, or null where workers cannot run: then the page does the work itself. */
function start(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    let answered = false;
    const started = new Worker(new URL("./catalog-worker.ts", import.meta.url), { type: "module" });
    started.addEventListener("message", (event: MessageEvent<CatalogAnswer>) => {
      answered = true;
      const { id, value, error } = event.data;
      const call = waiting.get(id);
      waiting.delete(id);
      if (error) call?.reject(error.offline ? new OfflineError(error.message) : new Error(error.message));
      else call?.resolve(value);
    });
    // a worker that never answered cannot run here, so the page takes over; one that fails later is started again
    started.addEventListener("error", () => {
      started.terminate();
      if (worker === started) worker = answered ? undefined : null;
      const calls = [...waiting.values()];
      waiting.clear();
      for (const call of calls) {
        if (!answered && call.onPage) call.resolve(call.onPage());
        else call.reject(new Error("The card list on this phone could not be read."));
      }
    });
    worker = started;
  } catch {
    worker = null;
  }
  return worker;
}

function call<K extends keyof Calls>(name: K, args: Parameters<Calls[K]>, transfer: Transferable[] = []): ReturnType<Calls[K]> {
  const onPage = () => (catalog[name] as (...args: unknown[]) => unknown)(...args);
  const target = start();
  if (!target) return onPage() as ReturnType<Calls[K]>;
  return new Promise<unknown>((resolve, reject) => {
    const id = ++count;
    // what was handed over to the worker is no longer here to try again with
    waiting.set(id, { resolve, reject, onPage: transfer.length ? null : onPage });
    const message: CatalogCall = { id, name, args: args.map((arg) => (arg instanceof URLSearchParams ? { params: arg.toString() } : arg)) };
    target.postMessage(message, transfer);
  }) as ReturnType<Calls[K]>;
}

export const rulingsOf: Calls["rulingsOf"] = (...args) => call("rulingsOf", args);
export const compactCard: Calls["compactCard"] = (...args) => call("compactCard", args);
export const cardNamed: Calls["cardNamed"] = (...args) => call("cardNamed", args);
export const searchCards: Calls["searchCards"] = (...args) => call("searchCards", args);
export const matchCards: Calls["matchCards"] = (...args) => call("matchCards", args);
export const printingsOf: Calls["printingsOf"] = (...args) => call("printingsOf", args);
export const matchOnPhone: Calls["matchOnPhone"] = (...args) => call("matchOnPhone", args);
export const suggestOnPhone: Calls["suggestOnPhone"] = (...args) => call("suggestOnPhone", args);

/** Downloads a list the server keeps ready for phones, unless the phone has that version. Null when it does. */
async function download(url: string, versionKey: string, name: string, force: boolean): Promise<ArrayBuffer | null> {
  const version = force ? undefined : await idbGet<string>("meta", versionKey);
  const response = await appFetch(url, { headers: version ? { "if-none-match": `"${version}"` } : {} }, 180_000);
  if (response.status === 304) return null;
  if (!response.ok) throw new Error(`The ${name} could not be downloaded (${response.status}).`);
  return response.arrayBuffer();
}

/** Downloads the catalog when the server has a newer one. Returns true when it changed. */
export async function refreshCatalog(force = false): Promise<boolean> {
  const body = await download("/api/catalog/compact", "catalogVersion", "card list",force);
  if (body) await call("storeCatalog", [body], [body]);
  return !!body;
}

/** Downloads every ruling when the server has newer ones. Returns true when they changed. */
export async function refreshRulings(force = false): Promise<boolean> {
  const body = await download("/api/rulings/compact", "rulingsVersion", "rulings",force);
  if (body) await call("storeRulings", [body], [body]);
  return !!body;
}
