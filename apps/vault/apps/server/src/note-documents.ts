// ---------- documents in the Wiki: an original file (a PDF, a Word file or any other) kept with a notes page ----------
// The page holds its place in the tree, its title, its sharing and its text; the file is kept beside it. A document is
// only served to a signed-in account that can read its page.
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { DatabaseSync } from "node:sqlite";

export const DOCUMENT_LIMIT = 100 * 1024 * 1024;
/** The words of a PDF kept for the search, over all its pages. */
export const DOCUMENT_TEXT_LIMIT = 5_000_000;
const PAGE_BREAK = "\f";

export type DocumentInfo = { name: string; type: string; size: number };
type OpenPage = { id: string; parent_id: string | null; item_id: string | null; builtin: string | null };

export function initializeDocuments(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS note_documents (
      id TEXT PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      size INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now')),
      bytes BLOB NOT NULL
    );
  `);
  const columns = new Set(database.prepare("PRAGMA table_info(note_pages)").all().map((row) => String(row.name)));
  if (!columns.has("document_id")) database.exec("ALTER TABLE note_pages ADD COLUMN document_id TEXT");
  dropLooseDocuments(database);
}

/** Documents whose page is gone for good. A deleted page keeps its document while the delete can be undone. */
export function dropLooseDocuments(database: DatabaseSync): void {
  database.prepare("DELETE FROM note_documents WHERE id NOT IN (SELECT document_id FROM note_pages WHERE document_id IS NOT NULL)").run();
}

/** A file name without folders or control characters. */
export function documentName(value: unknown): string {
  const name = (typeof value === "string" ? value : "").split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const ending = /\.[^.]{1,10}$/.exec(name)?.[0] ?? "";
  // half of a two-part character (left by the cut, or in a broken name) cannot be sent in a header
  return (name.length <= 200 ? name : name.slice(0, 200 - ending.length) + ending).replace(/[\ud800-\udfff]/gu, "") || "document";
}

/** What the file is. A PDF is known by its first bytes, so a renamed file is not opened as one. */
function documentType(name: string, bytes: Buffer): string {
  if (bytes.subarray(0, 1024).includes("%PDF-")) return "application/pdf";
  if (/\.docx$/i.test(name) && bytes.subarray(0, 2).toString("latin1") === "PK") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return "application/octet-stream";
}

export function documentInfo(database: DatabaseSync, id: unknown): DocumentInfo | null {
  if (typeof id !== "string") return null;
  const row = database.prepare("SELECT name, type, size FROM note_documents WHERE id = ?").get(id);
  return row ? { name: String(row.name), type: String(row.type), size: Number(row.size) } : null;
}

/** The first place in a document that holds the words: its page number, and the text around them. */
export function findInDocument(text: string, words: string[]): { page: number; text: string } | null {
  const pages = text.split(PAGE_BREAK);
  const hit = (page: string) => { const lower = page.toLowerCase(); return words.every((word) => lower.includes(word)); };
  let index = pages.findIndex(hit);
  // the words can be spread over the document: the page with the first of them is shown
  if (index < 0) index = pages.findIndex((page) => words.some((word) => page.toLowerCase().includes(word)));
  return index < 0 ? null : { page: index + 1, text: pages[index]! };
}

/** The documents an account can read now, for putting them back on their pages after a backup is restored. */
export function readableDocuments(database: DatabaseSync, readable: string, userId: number): Set<string> {
  return new Set(database.prepare(`SELECT p.document_id FROM note_pages p WHERE p.document_id IS NOT NULL AND ${readable}`).all({ me: userId }).map((row) => String(row.document_id)));
}

export function registerDocumentRoutes(app: FastifyInstance, database: DatabaseSync, pageFor: (id: string, userId: number) => OpenPage | null): void {
  const documentOf = (pageId: string) => {
    const id = database.prepare("SELECT document_id FROM note_pages WHERE id = ?").get(pageId)?.document_id;
    return typeof id === "string" ? id : null;
  };

  void app.register(async (routes) => {
    routes.addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: DOCUMENT_LIMIT }, (_request, body, done) => done(null, body));

    /** Adds the file to a page that has none. */
    routes.put<{ Params: { page: string }; Querystring: { name?: string } }>("/api/notes/documents/:page", { bodyLimit: DOCUMENT_LIMIT }, async (request, reply) => {
      const userId = request.user!.id;
      const page = pageFor(request.params.page, userId);
      if (!page) return reply.code(404).send({ error: "Page not found" });
      if (page.builtin || (page.item_id !== null && page.parent_id === null)) return reply.code(400).send({ error: "This page cannot hold a document" });
      if (documentOf(page.id)) return reply.code(409).send({ error: "This page already holds a document" });
      const bytes = request.body;
      if (!Buffer.isBuffer(bytes) || !bytes.length) return reply.code(400).send({ error: "The document is empty" });
      const name = documentName(request.query.name);
      const id = randomUUID();
      database.exec("BEGIN");
      try {
        database.prepare("INSERT INTO note_documents (id, owner_id, name, type, size, bytes) VALUES (?, ?, ?, ?, ?, ?)").run(id, userId, name, documentType(name, bytes), bytes.length, bytes);
        // a new version, so phones fetch the page again
        database.prepare("UPDATE note_pages SET document_id = ?, version = version + 1 WHERE id = ?").run(id, page.id);
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
      return reply.code(201).send(documentInfo(database, id));
    });
  });

  /** The words of a PDF, one text for each of its pages, read by the browser that added it. */
  app.put<{ Params: { page: string }; Body: { pages?: unknown } }>("/api/notes/documents/:page/text", { bodyLimit: DOCUMENT_TEXT_LIMIT * 4 }, async (request, reply) => {
    const page = pageFor(request.params.page, request.user!.id);
    const id = page && documentOf(page.id);
    if (!id) return reply.code(404).send({ error: "Document not found" });
    const pages = Array.isArray(request.body?.pages) ? request.body.pages : [];
    const text = pages.map((item) => (typeof item === "string" ? item.replace(/\s+/g, " ").trim() : "")).join(PAGE_BREAK).slice(0, DOCUMENT_TEXT_LIMIT);
    database.prepare("UPDATE note_documents SET text = ? WHERE id = ?").run(text, id);
    return { status: "saved" };
  });

  app.get<{ Params: { page: string } }>("/api/notes/documents/:page", async (request, reply) => {
    const page = pageFor(request.params.page, request.user!.id);
    const id = page && documentOf(page.id);
    const row = id ? database.prepare("SELECT name, bytes FROM note_documents WHERE id = ?").get(id) : undefined;
    if (!row) return reply.code(404).send({ error: "Document not found" });
    // always a download: a file someone added never opens as a page of this site
    const name = String(row.name);
    reply.header("content-type", "application/octet-stream");
    reply.header("content-disposition", `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\%]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)}`);
    reply.header("content-security-policy", "default-src 'none'; sandbox");
    reply.header("cache-control", "private, no-store");
    return reply.send(Buffer.from(row.bytes as Uint8Array));
  });
}
