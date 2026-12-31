// ---------- what the Forge editor needs from this page: the signed-in account's host, its library and card pictures ----------
import { fetchFile } from "../api";
import { type HostedHost, type Library, loadForge, loadLibrary, type ForgeRuntime } from "./forge-runtime";

export type ForgeSession = { runtime: ForgeRuntime; transport: typeof fetch; host: HostedHost; library: Library };

/** Opens Forge for the account that is signed in. Fails when another account signed in meanwhile. */
export async function openForgeSession(accountName: string, signal: AbortSignal, includeSets: boolean): Promise<ForgeSession> {
  const runtime = await loadForge();
  signal.throwIfAborted();
  const result = await fetch("/api/v1/me", { signal, cache: "no-store", redirect: "error" });
  if (!result.ok) throw Object.assign(new Error("Sign in again"), { status: result.status });
  const { userId, displayName } = await result.json() as { userId?: unknown; displayName?: unknown };
  if (displayName !== accountName || typeof userId !== "string" || !userId) throw Object.assign(new Error("Account changed"), { status: 403 });
  const transport: typeof fetch = (url, options) => {
    const headers = new Headers(options?.headers);
    headers.set("x-kartotek-account", userId);
    return fetch(url, { ...options, headers });
  };
  const host = runtime.createHostedHost(transport);
  await host.getPreferences(signal);
  signal.throwIfAborted();
  const library = await loadLibrary(transport, signal, includeSets);
  signal.throwIfAborted();
  return { runtime, transport, host, library };
}

/** The editor cannot reach the server, so it gets the picture of a card as data. */
export async function previewPicture(id: string): Promise<string | null> {
  const response = await fetchFile(`/api/card-images/${encodeURIComponent(id)}?size=large`);
  if (!response.ok) return null;
  const blob = await response.blob();
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}
