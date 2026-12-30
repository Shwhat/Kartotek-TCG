import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { buildApp } from "./app.js";
import { createBackup, restoreBackup } from "./backup.js";
import { documentName, dropLooseDocuments } from "./note-documents.js";

const guard = { "x-mana-vault": "1" };

async function start() {
  const web = mkdtempSync(join(tmpdir(), "documents-test-"));
  const database = new DatabaseSync(":memory:");
  const app = await buildApp(database, web, undefined, undefined, { passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
  const account = async (name: string) => {
    const answer = await app.inject({ method: "POST", url: "/api/signup", headers: guard, payload: { name, password: "synthetic test" } });
    const cookie = String(answer.headers["set-cookie"]).split(";")[0]!;
    const call = (method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", url: string, payload?: unknown) => app.inject({ method, url, headers: { ...guard, cookie }, ...(payload === undefined ? {} : { payload: payload as object }) });
    return {
      call,
      page: async (title: string, more: object = {}) => (await call("POST", "/api/notes/pages", { title, ...more })).json().id as string,
      add: (page: string, name: string, bytes: Buffer) => app.inject({ method: "PUT", url: `/api/notes/documents/${page}?name=${encodeURIComponent(name)}`, headers: { ...guard, cookie, "content-type": "application/octet-stream" }, payload: bytes }),
    };
  };
  return { app, database, account, end: async () => { await app.close(); rmSync(web, { recursive: true, force: true }); } };
}
const pdf = Buffer.from("%PDF-1.7\nmade up");

it("cleans file names", () => {
  expect(documentName("C:\\files\\Rule\nbook.pdf")).toBe("Rulebook.pdf");
  expect(documentName("")).toBe("document");
  expect(documentName(`${"a".repeat(300)}.pdf`)).toMatch(/^a{196}\.pdf$/);
});

it("serves a document only to accounts that can read its page", async () => {
  const { app, account, end } = await start();
  try {
    const ann = await account("ann"), ben = await account("ben");
    const page = await ann.page("Rulebook");
    expect((await ben.add(page, "x.pdf", pdf)).statusCode).toBe(404);
    expect((await ann.add(page, "Règles.pdf", pdf)).json()).toEqual({ name: "Règles.pdf", type: "application/pdf", size: pdf.length });
    expect((await ann.add(page, "again.pdf", pdf)).statusCode).toBe(409);
    const url = `/api/notes/documents/${page}`;
    const got = await ann.call("GET", url);
    expect(got.rawPayload.equals(pdf)).toBe(true);
    expect(got.headers).toMatchObject({ "content-type": "application/octet-stream", "x-content-type-options": "nosniff", "cache-control": "private, no-store" });
    expect(got.headers["content-disposition"]).toBe(`attachment; filename="R_gles.pdf"; filename*=UTF-8''R%C3%A8gles.pdf`);
    expect((await app.inject(url)).statusCode).toBe(401);
    expect((await ben.call("GET", url)).statusCode).toBe(404);
    expect((await ben.call("PUT", `${url}/text`, { pages: ["mine"] })).statusCode).toBe(404);

    // sharing follows the deck the page is moved to
    const deck = (await ann.call("POST", "/api/decks", { name: "Shared", format: "modern" })).json().id as string;
    expect((await ann.call("PATCH", `/api/notes/pages/${page}/move`, { parentId: null, kind: "deck", itemId: deck })).statusCode).toBe(200);
    expect((await ben.call("GET", url)).statusCode).toBe(404);
  } finally { await end(); }
});

it("finds the words of a PDF and names their page, only for its readers", async () => {
  const { account, end } = await start();
  try {
    const ann = await account("ann"), ben = await account("ben");
    const page = await ann.page("Rulebook");
    await ann.add(page, "book.pdf", pdf);
    await ann.call("PUT", `/api/notes/documents/${page}/text`, { pages: ["Setup", "Shuffle the  widgets\nwell", "End"] });
    expect((await ann.call("GET", "/api/notes/search?q=widgets%20shuffle")).json()).toEqual([{ id: page, title: "Rulebook", snippet: "Page 2: Shuffle the widgets well", page: 2 }]);
    expect((await ann.call("GET", "/api/notes/search?q=book.pdf")).json()).toHaveLength(1);
    expect((await ben.call("GET", "/api/notes/search?q=widgets")).json()).toEqual([]);
    expect((await ann.call("GET", "/api/notes")).json().pages.find((item: { id: string }) => item.id === page).document).toEqual({ name: "book.pdf", type: "application/pdf", size: pdf.length });
  } finally { await end(); }
});

it("keeps a document while its delete can be undone, and drops it with its page", async () => {
  const { database, account, end } = await start();
  try {
    const ann = await account("ann");
    const page = await ann.page("Rulebook");
    await ann.add(page, "book.pdf", pdf);
    const { undo } = (await ann.call("DELETE", `/api/notes/pages/${page}`)).json();
    expect((await ann.call("GET", `/api/notes/documents/${page}`)).statusCode).toBe(404);
    dropLooseDocuments(database);
    await ann.call("POST", "/api/notes/restore", undo);
    expect((await ann.call("GET", `/api/notes/documents/${page}`)).statusCode).toBe(200);
    database.prepare("DELETE FROM note_pages WHERE id = ?").run(page);
    dropLooseDocuments(database);
    expect(database.prepare("SELECT COUNT(*) AS n FROM note_documents").get()!.n).toBe(0);
  } finally { await end(); }
});

it("puts documents back on their pages when a backup is restored, but never someone else's", async () => {
  const { database, account, end } = await start();
  try {
    const ann = await account("ann"), ben = await account("ben");
    const idOf = (name: string) => Number(database.prepare("SELECT id FROM users WHERE name = ?").get(name)!.id);
    const page = await ann.page("Rulebook");
    await ann.add(page, "book.pdf", pdf);
    const backup = createBackup(database, idOf("ann"));
    expect(JSON.stringify(backup)).not.toContain(pdf.toString("base64"));
    restoreBackup(database, JSON.stringify(backup), idOf("ben"));
    const copy = (await ben.call("GET", "/api/notes")).json().pages.find((item: { title: string }) => item.title === "Rulebook");
    expect(copy.document).toBeNull();
    restoreBackup(database, JSON.stringify(backup), idOf("ann"));
    const again = (await ann.call("GET", "/api/notes")).json().pages.find((item: { title: string }) => item.title === "Rulebook");
    expect(again.document.name).toBe("book.pdf");
    expect((await ann.call("GET", `/api/notes/documents/${again.id}`)).rawPayload.equals(pdf)).toBe(true);
  } finally { await end(); }
});

it("keeps each save of a page in its history, and goes back to any of them", async () => {
  const { account, database, end } = await start();
  try {
    const ann = await account("ann");
    const link = await ann.page("Goblins");
    const page = await ann.page("Plan", { body: "See [[Goblins]]\n" });
    const url = `/api/notes/pages/${page}`;
    const bodies = async () => ((await ann.call("GET", `${url}/versions`)).json() as Array<{ id: number; body: string }>).map((version) => version.body);
    const save = async (body: string, newVersion: boolean) => (await ann.call("PUT", url, { body, baseVersion: (await ann.call("GET", url)).json().version, ...(newVersion ? { newVersion } : {}) })).statusCode;
    expect(await save("Two\n", true)).toBe(200);
    expect(await save("Three\n", true)).toBe(200);
    expect(await bodies()).toEqual(["Three\n", "Two\n", "See [[Goblins]]\n"]);
    // a rename changes the links of other pages without a save: the changed text is kept before the next one
    expect(await save("Back to [[Goblins]]\n", true)).toBe(200);
    expect((await ann.call("PUT", `/api/notes/pages/${link}`, { title: "Elves" })).statusCode).toBe(200);
    expect(await save("Four\n", true)).toBe(200);
    expect((await bodies()).slice(0, 3)).toEqual(["Four\n", "Back to [[Elves]]\n", "Back to [[Goblins]]\n"]);
    // a page from before versions keeps its text too
    database.prepare("DELETE FROM note_versions").run();
    const versions = async () => (await ann.call("GET", `${url}/versions`)).json() as Array<{ id: number }>;
    expect(await save("Five\n", true)).toBe(200);
    expect(await bodies()).toEqual(["Five\n", "Four\n"]);
    expect((await ann.call("POST", `${url}/versions/${(await versions())[1]!.id}/restore`)).json().body).toBe("Four\n");
    expect(await bodies()).toEqual(["Four\n", "Five\n", "Four\n"]);
  } finally { await end(); }
});
