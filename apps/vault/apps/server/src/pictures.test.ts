// Picture downloads must not hold up the server while a card data or price update writes on its own connection.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import { cardInsertStatement } from "./database.js";

const closers: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

const CARDS = 130;

async function downloading() {
  const folder = mkdtempSync(join(tmpdir(), "kartotek-pictures-"));
  const file = join(folder, "test.sqlite");
  const database = new DatabaseSync(file);
  let asked = 0;
  const fetcher = async () => {
    asked += 1;
    return { ok: true, status: 200, headers: { get: () => "3" }, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
  };
  const app = await buildApp(database, undefined, undefined, undefined, { databasePath: file, passwordIterations: 1000, fetcher, allowUnprotectedBootstrap: true, mtgjsonSchedule: false });
  const update = new DatabaseSync(file);
  closers.push(async () => { await app.close(); update.close(); database.close(); rmSync(folder, { recursive: true }); });
  const insert = cardInsertStatement(database);
  for (let index = 0; index < CARDS; index += 1) {
    const id = `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`;
    insert.run(id, id, `Card ${index}`, "", 0, "Instant", "", "", "", "{}", "tst", "Test", String(index), "common", `https://cards.scryfall.io/normal/front/0/0/${id}.jpg?1`, "2024-01-01", "Artist");
  }
  const signup = await app.inject({ method: "POST", url: "/api/signup", headers: { "x-mana-vault": "1" }, payload: { name: "ann", password: "correct horse" } });
  const cookie = String(signup.headers["set-cookie"]).split(";")[0]!;
  const status = async () => (await app.inject({ method: "GET", url: "/api/admin/pictures/status", headers: { cookie } })).json().status;
  const records = () => Number(database.prepare("SELECT COUNT(*) AS n FROM pictures").get()?.n);
  app.serverSettings.set({ pictureSizes: ["small"] });
  const start = () => app.pictures.queue();
  return { app, database, update, status, records, start, asked: () => asked };
}

it("downloads on while an update writes, and records the pictures after it", async () => {
  const { app, database, update, status, records, start, asked } = await downloading();
  update.exec("BEGIN IMMEDIATE");
  const began = Date.now();
  start();
  await vi.waitFor(async () => expect((await status()).done).toBe(CARDS), { timeout: 4000 });
  // one wait for the database lock is already 5 seconds
  expect(Date.now() - began).toBeLessThan(4000);
  expect(records()).toBe(0);
  expect(database.prepare("PRAGMA busy_timeout").get()?.timeout).toBe(5000);
  update.exec("COMMIT");
  await vi.waitFor(() => expect(records()).toBe(CARDS), { timeout: 4000 });
  await vi.waitFor(async () => expect(await status()).toMatchObject({ running: false, failed: 0, lastError: null }), { timeout: 4000 });
  app.pictures.queue();
  await new Promise((done) => setTimeout(done, 900));
  expect(asked()).toBe(CARDS);
}, 15_000);

it("records what was downloaded when the server stops", async () => {
  const { app, update, records, start, status } = await downloading();
  update.exec("BEGIN IMMEDIATE");
  start();
  await vi.waitFor(async () => expect((await status()).done).toBe(CARDS), { timeout: 4000 });
  update.exec("COMMIT");
  app.pictures.stop();
  expect(records()).toBe(CARDS);
}, 15_000);

it("shows the progress to admins only", async () => {
  const { app } = await downloading();
  expect((await app.inject({ method: "GET", url: "/api/admin/pictures/status" })).statusCode).toBe(401);
});
