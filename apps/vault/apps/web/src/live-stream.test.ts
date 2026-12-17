import { afterEach, expect, it, vi } from "vitest";
import { readDeviceEvents } from "./live-stream";
afterEach(() => vi.unstubAllGlobals());
it("streams split events with header-only credentials and no redirect", async () => {
  const encoder = new TextEncoder(), parts = ["event: hello\r\nda", "ta: one\r\n\r\nevent: change\n", "data: two\ndata: three\n\n"];
  const body = new ReadableStream({start(c) {for (const part of parts) c.enqueue(encoder.encode(part)); c.close();}});
  const mock = vi.fn(async (_url: string, _options: RequestInit) => new Response(body, {headers: {"content-type":"text/event-stream"}}));
  vi.stubGlobal("fetch", mock);
  const seen: string[][] = [], controller = new AbortController();
  await readDeviceEvents("https://example.invalid/api/events?client=fixture", "synthetic-token", controller.signal, (kind,data) => seen.push([kind,data]));
  expect(seen).toEqual([["hello","one"],["change","two\nthree"]]);
  const [url, options] = mock.mock.calls[0]!;
  expect(url).not.toContain("synthetic-token");
  expect(options).toMatchObject({headers:{Authorization:"Bearer synthetic-token"},credentials:"omit",redirect:"error",signal:controller.signal});
});
it("rejects an oversized event and non-stream response", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("data: " + "x".repeat(262145), {headers: {"content-type":"text/event-stream"}})));
  await expect(readDeviceEvents("https://example.invalid/api/events","fixture",new AbortController().signal,()=>{})).rejects.toThrow("too large");
  vi.stubGlobal("fetch", vi.fn(async () => new Response("unauthorized",{status:401})));
  await expect(readDeviceEvents("https://example.invalid/api/events","fixture",new AbortController().signal,()=>{})).rejects.toThrow("unavailable");
});
