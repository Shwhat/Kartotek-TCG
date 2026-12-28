// ---------- runs the card catalog of the Android app beside the page, so the page never waits for it ----------
import * as catalog from "./catalog";
import { OfflineError } from "./errors";

export type CatalogCall = { id: number; name: string; args: unknown[] };
export type CatalogAnswer = { id: number; value?: unknown; error?: { message: string; offline: boolean } };

const calls = catalog as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
const post = (answer: CatalogAnswer) => (self as unknown as { postMessage: (message: unknown) => void }).postMessage(answer);

self.addEventListener("message", (event: MessageEvent<CatalogCall>) => {
  const { id, name, args } = event.data;
  void (async () => {
    try {
      // URLSearchParams cannot be sent to a worker, so it arrives as text
      const value = await calls[name]!(...args.map((arg) => (arg && typeof arg === "object" && "params" in arg ? new URLSearchParams(String(arg.params)) : arg)));
      post({ id, value });
    } catch (reason) {
      post({ id, error: { message: reason instanceof Error ? reason.message : String(reason), offline: reason instanceof OfflineError } });
    }
  })();
});
