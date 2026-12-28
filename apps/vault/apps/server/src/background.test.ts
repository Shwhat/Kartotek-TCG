// Card data and price updates take turns, picture downloads give way, and both say how far they are.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import { BackgroundWork, report } from "./background.js";
import { cardInsertStatement } from "./database.js";
import { PRICES_TODAY_URL } from "./mtgjson.js";

const closers: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

/** A promise and the function that settles it. */
const gate = () => {
  let open = () => {};
  const opened = new Promise<void>((resolve) => { open = resolve; });
  return { open, opened };
};

it("runs one update at a time, in the order asked", async () => {
  const work = new BackgroundWork();
  const first = gate();
  const order: string[] = [];
  const cards = work.add("cards", "Card database", async () => { report("Saving", 5, 10); await first.opened; order.push("cards"); return 7; });
  const failing = work.add("data", "MTGJSON data", async () => { order.push("data"); throw new Error("offline"); }, true);
  const prices = work.add("prices", "Today's prices", async () => { order.push("prices"); });
  expect(work.add("prices", "Today's prices", async () => undefined)).toBeNull();
  expect(work.add("cards", "Card database", async () => undefined)).toBeNull();
  expect(work.state()).toEqual({
    running: { id: "cards", label: "Card database", automatic: false, step: "Saving", done: 5, total: 10 },
    waiting: [{ id: "data", label: "MTGJSON data", automatic: true }, { id: "prices", label: "Today's prices", automatic: false }],
  });
  const failed = expect(failing).rejects.toThrow("offline");
  first.open();
  expect(await cards).toBe(7);
  await failed;
  await prices;
  await vi.waitFor(() => expect(work.busy()).toBe(false));
  expect(order).toEqual(["cards", "data", "prices"]);
});

it("drops waiting updates when the server stops", async () => {
  const work = new BackgroundWork();
  const first = gate();
  const running = work.add("cards", "Card database", () => first.opened);
  const waiting = vi.fn(async () => undefined);
  void work.add("prices", "Today's prices", waiting);
  work.stop();
  first.open();
  await running;
  await new Promise((done) => setTimeout(done, 20));
  expect(waiting).not.toHaveBeenCalled();
});

const CARDS = 60;

async function server(file: string, seed = true) {
  const database = new DatabaseSync(file);
  const work = new BackgroundWork();
  let pictures = 0;
  const priceBody = gzipSync(JSON.stringify({ data: {} }));
  const pricePart = gate();
  const fetcher = async (url: string) => {
    if (String(url) === PRICES_TODAY_URL) {
      return new Response(new ReadableStream({
        async start(controller) {
          controller.enqueue(priceBody.subarray(0, 10));
          await pricePart.opened;
          controller.enqueue(priceBody.subarray(10));
          controller.close();
        },
      }), { headers: { "content-length": String(priceBody.length) } });
    }
    pictures += 1;
    await new Promise((done) => setTimeout(done, 20));
    return { ok: true, status: 200, headers: { get: () => "3" }, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
  };
  const app = await buildApp(database, undefined, undefined, undefined, { databasePath: file, passwordIterations: 1000, fetcher, work, allowUnprotectedBootstrap: true, mtgjsonSchedule: false });
  let open = true;
  const close = async () => { if (!open) return; open = false; pricePart.open(); await app.close(); await vi.waitFor(() => expect(work.busy()).toBe(false)); database.close(); };
  closers.unshift(close);
  if (seed) {
    const insert = cardInsertStatement(database);
    for (let index = 0; index < CARDS; index += 1) {
      const id = `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`;
      insert.run(id, id, `Card ${index}`, "", 0, "Instant", "", "", "", "{}", "tst", "Test", String(index), "common", `https://cards.scryfall.io/normal/front/0/0/${id}.jpg?1`, "2024-01-01", "Artist");
    }
    await app.inject({ method: "POST", url: "/api/signup", headers: { "x-mana-vault": "1" }, payload: { name: "ann", password: "correct horse" } });
    app.serverSettings.set({ pictureSizes: ["small"] });
  }
  const signIn = await app.inject({ method: "POST", url: "/api/login", headers: { "x-mana-vault": "1" }, payload: { name: "ann", password: "correct horse" } });
  const cookie = String(signIn.headers["set-cookie"]).split(";")[0]!;
  const call = (method: "GET" | "POST", url: string, payload?: object) => app.inject({ method, url, headers: { cookie, "x-mana-vault": "1" }, ...(payload ? { payload } : {}) });
  const downloads = async () => (await call("GET", "/api/admin/downloads")).json();
  return { app, work, call, downloads, close, finishPrices: pricePart.open, pictures: () => pictures };
}

const folder = () => {
  const path = mkdtempSync(join(tmpdir(), "kartotek-background-"));
  closers.push(() => rmSync(path, { recursive: true }));
  return join(path, "test.sqlite");
};

it("holds pictures back while prices update, then goes on", async () => {
  const { app, work, call, downloads, finishPrices, pictures } = await server(folder());
  expect((await call("POST", "/api/admin/mtgjson/update", { what: "prices" })).json()).toEqual({ started: "prices", waiting: false });
  expect((await call("POST", "/api/admin/mtgjson/update", { what: "prices" })).statusCode).toBe(409);
  const cards = gate();
  void work.add("cards", "Card database", () => cards.opened, true);
  app.pictures.queue();
  await vi.waitFor(async () => expect(await downloads()).toMatchObject({
    running: { id: "prices", step: "Downloading today's prices", done: 10, automatic: false },
    waiting: [{ id: "cards", automatic: true }],
    pictures: { running: true, waitingFor: "update", done: 0, total: CARDS },
  }), { timeout: 4000 });
  expect((await downloads()).running.total).toBeGreaterThan(10);
  finishPrices();
  await vi.waitFor(async () => expect(await downloads()).toMatchObject({ running: { id: "cards" }, waiting: [] }), { timeout: 4000 });
  expect(pictures()).toBe(0);
  cards.open();
  await vi.waitFor(async () => expect((await downloads()).pictures).toMatchObject({ running: false, waitingFor: null, done: CARDS, failed: 0 }), { timeout: 6000 });
  expect(pictures()).toBe(CARDS);
}, 20_000);

it("holds pictures back while someone browses cards", async () => {
  const { app, call, downloads, pictures } = await server(folder());
  app.pictures.queue();
  await vi.waitFor(() => expect(pictures()).toBeGreaterThan(0), { timeout: 4000 });
  await call("GET", "/api/collections");
  await vi.waitFor(async () => expect((await downloads()).pictures.waitingFor).toBe("browsing"));
  const before = pictures();
  await new Promise((done) => setTimeout(done, 1000));
  expect(pictures()).toBe(before);
  await vi.waitFor(async () => expect((await downloads()).pictures).toMatchObject({ running: false, done: CARDS }), { timeout: 6000 });
}, 20_000);

it("keeps a pause over a restart, and downloads only what is missing after it", async () => {
  const file = folder();
  const first = await server(file);
  first.app.pictures.queue();
  await vi.waitFor(() => expect(first.pictures()).toBeGreaterThan(0), { timeout: 4000 });
  await first.call("POST", "/api/admin/pictures/pause");
  await vi.waitFor(async () => expect((await first.downloads()).pictures).toMatchObject({ paused: true, running: false }));
  const saved = first.pictures();
  expect(saved).toBeLessThan(CARDS);
  await first.close();

  const second = await server(file, false);
  await new Promise((done) => setTimeout(done, 1000));
  expect((await second.downloads()).pictures).toMatchObject({ paused: true, running: false });
  expect(second.pictures()).toBe(0);
  await second.call("POST", "/api/admin/pictures/resume");
  await vi.waitFor(async () => expect((await second.downloads()).pictures).toMatchObject({ paused: false, running: false, total: CARDS - saved, done: CARDS - saved }), { timeout: 6000 });
  expect(second.pictures()).toBe(CARDS - saved);
}, 20_000);
