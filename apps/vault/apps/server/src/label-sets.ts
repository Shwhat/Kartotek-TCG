// ---------- label sets: sets of labels made by hand, and each account's label print sheet ----------
// Labels are kept apart from the card tables, so they never show up in a card search, a collection or a deck.
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";

export const LABELS_IN_SET = 1000;
const LABELS_AT_ONCE = 200;
const SHEET_LINES = 1000;
const DESIGN_SIZE = 60_000;
const ITEMS = 60;
/** A 3D set opens in the editor as a whole, so it holds fewer labels. */
export const SOLIDS_IN_SET = 200;
const SOLID_SIZE = 600_000;
const PROJECT_SIZE = 2 * 1024 * 1024;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function initializeLabelTables(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS label_sets (
      id TEXT PRIMARY KEY,
      owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'paper',
      project TEXT NOT NULL DEFAULT '{}',
      revision INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f', 'now'))
    );
    CREATE TABLE IF NOT EXISTS labels (
      id TEXT PRIMARY KEY,
      set_id TEXT NOT NULL REFERENCES label_sets(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      design TEXT NOT NULL,
      position INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS labels_set ON labels(set_id, position);
    CREATE TABLE IF NOT EXISTS label_sheets (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      lines TEXT NOT NULL DEFAULT '[]'
    );
  `);
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const cleanName = (value: unknown, limit: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "");

/** Labels of paper, or labels and dividers to print in 3D, made in the Forge editor. */
export type LabelKind = "paper" | "3d";
const readKind = (value: unknown): LabelKind => (value === "3d" ? "3d" : "paper");
/** A 3D label: the document of the editor and a picture of it, which the editor drew. The editor checks the document again. */
function readSolid(value: unknown): string | null {
  if (!isRecord(value) || !isRecord(value.doc) || (value.doc.kind !== "label" && value.doc.kind !== "divider") || !isRecord(value.doc.size)) return null;
  const picture = typeof value.picture === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]*$/.test(value.picture) ? value.picture : "";
  const text = JSON.stringify({ doc: value.doc, picture });
  return text.length <= SOLID_SIZE ? text : null;
}
/** What a 3D set keeps next to its labels: filament colors, saved layouts and other settings of the editor. */
function readProject(value: unknown): string | null {
  const text = JSON.stringify(isRecord(value) ? value : {});
  return text.length <= PROJECT_SIZE ? text : null;
}

/** The design as text to keep, or null when it is not one. The page reads every field of it again before it draws it. */
function readDesign(value: unknown): string | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > ITEMS || !value.items.every(isRecord)) return null;
  if (![value.width, value.height].every((size) => typeof size === "number" && size >= 10 && size <= 500)) return null;
  const text = JSON.stringify(value);
  return text.length <= DESIGN_SIZE ? text : null;
}

type NewLabel = { name: string; design: string };
function readLabel(value: unknown, kind: LabelKind): NewLabel | null {
  const design = isRecord(value) ? (kind === "3d" ? readSolid : readDesign)(value.design) : null;
  return design ? { name: cleanName((value as Record<string, unknown>).name, 160) || "Label", design } : null;
}

/** A line of the print sheet: a label of a set by its id, or a copy of an automatic label. */
export type SheetLine = { id: string; count: number; labelId?: string; name?: string; design?: unknown };
function readLines(value: unknown): SheetLine[] | null {
  if (!Array.isArray(value) || value.length > SHEET_LINES) return null;
  const lines: SheetLine[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string" || !ID.test(item.id)) return null;
    const line = { id: item.id, count: Math.min(100, Math.max(1, Math.floor(Number(item.count)) || 1)) };
    if (typeof item.labelId === "string" && ID.test(item.labelId)) lines.push({ ...line, labelId: item.labelId });
    else {
      const label = readLabel(item, "paper");
      if (!label) return null;
      lines.push({ ...line, name: label.name, design: JSON.parse(label.design) });
    }
  }
  return lines;
}
function sheetLines(database: DatabaseSync, userId: number): SheetLine[] {
  const row = database.prepare("SELECT lines FROM label_sheets WHERE user_id = ?").get(userId);
  return row ? JSON.parse(String(row.lines)) as SheetLine[] : [];
}
const saveSheet = (database: DatabaseSync, userId: number, lines: SheetLine[]) => database.prepare(
  "INSERT INTO label_sheets (user_id, lines) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET lines = excluded.lines",
).run(userId, JSON.stringify(lines));

function insertLabels(database: DatabaseSync, setId: string, labels: Array<NewLabel & { id?: string }>): string[] {
  let position = Number(database.prepare("SELECT COALESCE(MAX(position), 0) AS last FROM labels WHERE set_id = ?").get(setId)!.last);
  const insert = database.prepare("INSERT INTO labels (id, set_id, name, design, position) VALUES (?, ?, ?, ?, ?)");
  return labels.map(({ id = randomUUID(), name, design }) => { insert.run(id, setId, name, design, ++position); return id; });
}

// ---------- backups ----------
export type LabelBackup = { sets: Array<{ id: string; name: string; kind: LabelKind; project: unknown; created_at: string; labels: Array<{ id: string; name: string; design: unknown }> }>; sheet: SheetLine[] };

export function labelBackup(database: DatabaseSync, userId: number): LabelBackup {
  return {
    sets: database.prepare("SELECT id, name, kind, project, created_at FROM label_sets WHERE owner_id = ? ORDER BY created_at, rowid").all(userId).map((set) => ({
      id: String(set.id), name: String(set.name), kind: readKind(set.kind), project: JSON.parse(String(set.project)) as unknown, created_at: String(set.created_at),
      labels: database.prepare("SELECT id, name, design FROM labels WHERE set_id = ? ORDER BY position").all(String(set.id))
        .map((row) => ({ id: String(row.id), name: String(row.name), design: JSON.parse(String(row.design)) as unknown })),
    })),
    sheet: sheetLines(database, userId),
  };
}

/** Puts back the account's label sets and print sheet. `art` names the pictures of the art library that got another id. */
export function restoreLabels(database: DatabaseSync, userId: number, value: unknown, art: ReadonlyMap<string, string>): void {
  // backups made before there were label sets leave them as they are
  if (!isRecord(value) || !Array.isArray(value.sets)) return;
  const design = (item: unknown) => {
    if (!isRecord(item) || !isRecord(item.design) || !Array.isArray(item.design.items)) return item;
    return { ...item, design: { ...item.design, items: item.design.items.map((part: unknown) => {
      const picture = isRecord(part) && isRecord(part.picture) ? part.picture : null;
      return picture?.kind === "art" && art.has(String(picture.id)) ? { ...part as object, picture: { ...picture, id: art.get(String(picture.id)) } } : part;
    }) } };
  };
  database.prepare("DELETE FROM label_sets WHERE owner_id = ?").run(userId);
  const ids = new Map<string, string>();
  const free = (table: "label_sets" | "labels", id: unknown) => {
    const kept = typeof id === "string" && ID.test(id) && !database.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id) ? id : randomUUID();
    if (table === "labels" && typeof id === "string") ids.set(id, kept);
    return kept;
  };
  for (const set of value.sets) {
    if (!isRecord(set) || !Array.isArray(set.labels)) throw new Error("Backup label sets are invalid");
    const id = free("label_sets", set.id);
    const kind = readKind(set.kind);
    database.prepare("INSERT INTO label_sets (id, owner_id, name, kind, project, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, userId, cleanName(set.name, 100) || "Labels", kind, readProject(set.project) ?? "{}", typeof set.created_at === "string" ? set.created_at.slice(0, 40) : new Date().toISOString());
    insertLabels(database, id, set.labels.slice(0, LABELS_IN_SET).map((item: unknown) => {
      const label = readLabel(design(item), kind);
      if (!label) throw new Error("Backup label sets are invalid");
      return { ...label, id: free("labels", (item as Record<string, unknown>).id) };
    }));
  }
  const lines = readLines(Array.isArray(value.sheet) ? value.sheet.map(design) : []);
  if (!lines) throw new Error("Backup label sheet is invalid");
  saveSheet(database, userId, lines.map((line) => (line.labelId ? { ...line, labelId: ids.get(line.labelId) ?? line.labelId } : line)));
}

export function registerLabelRoutes(app: FastifyInstance, database: DatabaseSync): void {
  const userOf = (request: FastifyRequest) => request.user!.id;
  const listed = (request: FastifyRequest) => (row: Record<string, unknown>) => ({
    id: String(row.id), name: String(row.name), ownerName: String(row.owner_name ?? ""), kind: readKind(row.kind), canEdit: Number(row.owner_id) === userOf(request), labelCount: Number(row.label_count),
  });
  const SETS = `SELECT s.id, s.name, s.kind, s.owner_id, u.name AS owner_name, (SELECT COUNT(*) FROM labels l WHERE l.set_id = s.id) AS label_count
    FROM label_sets s LEFT JOIN users u ON u.id = s.owner_id`;
  const setOf = (request: FastifyRequest, id: string) => {
    const row = database.prepare(`${SETS} WHERE s.id = ?`).get(id);
    return row ? listed(request)(row) : null;
  };
  /** Everyone can look at a label set and print from it, only the account that made it changes it. */
  const ownSet = (request: FastifyRequest, reply: FastifyReply, id: string | undefined) => {
    const set = id ? setOf(request, id) : null;
    if (set?.canEdit) return set;
    void reply.code(set ? 403 : 404).send({ error: set ? "Only the account that made this label set can change it" : "Label set not found" });
    return null;
  };
  const setOfLabel = (id: string) => database.prepare("SELECT set_id FROM labels WHERE id = ?").get(id)?.set_id as string | undefined;
  // a set that is open in the editor is not saved over changes made elsewhere
  const changed = (id: string) => database.prepare("UPDATE label_sets SET revision = revision + 1 WHERE id = ?").run(id);
  const BAD_LABEL = "This label could not be read. It may hold too much text or too many parts";

  app.get("/api/label-sets", async (request) => database.prepare(`${SETS} ORDER BY s.name COLLATE NOCASE, s.rowid`).all().map(listed(request)));
  app.post<{ Body: { name?: unknown; kind?: unknown } }>("/api/label-sets", async (request, reply) => {
    const name = cleanName(request.body?.name, 100);
    if (!name) return reply.code(400).send({ error: "Give the label set a name" });
    const id = randomUUID();
    database.prepare("INSERT INTO label_sets (id, owner_id, name, kind) VALUES (?, ?, ?, ?)").run(id, userOf(request), name, readKind(request.body?.kind));
    return reply.code(201).send(setOf(request, id));
  });
  app.patch<{ Params: { id: string }; Body: { name?: unknown } }>("/api/label-sets/:id", async (request, reply) => {
    if (!ownSet(request, reply, request.params.id)) return reply;
    const name = cleanName(request.body?.name, 100);
    if (!name) return reply.code(400).send({ error: "Give the label set a name" });
    database.prepare("UPDATE label_sets SET name = ? WHERE id = ?").run(name, request.params.id);
    return setOf(request, request.params.id);
  });
  app.delete<{ Params: { id: string } }>("/api/label-sets/:id", async (request, reply) => {
    if (!ownSet(request, reply, request.params.id)) return reply;
    database.prepare("DELETE FROM label_sets WHERE id = ?").run(request.params.id);
    return { status: "deleted" };
  });

  const LABELS = "SELECT id, name, design FROM labels";
  const label = (row: Record<string, unknown>) => ({ id: String(row.id), name: String(row.name), design: JSON.parse(String(row.design)) as unknown });
  app.get<{ Params: { id: string } }>("/api/label-sets/:id/labels", async (request, reply) => (setOf(request, request.params.id)
    ? database.prepare(`${LABELS} WHERE set_id = ? ORDER BY position`).all(request.params.id).map(label)
    : reply.code(404).send({ error: "Label set not found" })));
  app.post<{ Params: { id: string }; Body: { labels?: unknown } }>("/api/label-sets/:id/labels", { bodyLimit: 16 * 1024 * 1024 }, async (request, reply) => {
    const set = ownSet(request, reply, request.params.id);
    if (!set) return reply;
    const sent = Array.isArray(request.body?.labels) ? request.body.labels : [];
    if (!sent.length || sent.length > LABELS_AT_ONCE) return reply.code(400).send({ error: `Add 1 to ${LABELS_AT_ONCE} labels at a time` });
    const most = set.kind === "3d" ? SOLIDS_IN_SET : LABELS_IN_SET;
    if (set.labelCount + sent.length > most) return reply.code(400).send({ error: `This label set holds up to ${most} labels` });
    const labels = sent.map((item) => readLabel(item, set.kind));
    if (!labels.every((item) => item !== null)) return reply.code(400).send({ error: BAD_LABEL });
    database.exec("BEGIN");
    try {
      const ids = insertLabels(database, set.id, labels);
      changed(set.id);
      database.exec("COMMIT");
      return reply.code(201).send(ids.map((id) => label(database.prepare(`${LABELS} WHERE id = ?`).get(id)!)));
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });
  app.put<{ Params: { id: string }; Body: Record<string, unknown> }>("/api/labels/:id", async (request, reply) => {
    const set = ownSet(request, reply, setOfLabel(request.params.id));
    if (!set) return reply;
    const next = readLabel(request.body, set.kind);
    if (!next) return reply.code(400).send({ error: BAD_LABEL });
    database.prepare("UPDATE labels SET name = ?, design = ? WHERE id = ?").run(next.name, next.design, request.params.id);
    changed(set.id);
    return { status: "saved" };
  });
  app.delete<{ Params: { id: string } }>("/api/labels/:id", async (request, reply) => {
    const set = ownSet(request, reply, setOfLabel(request.params.id));
    if (!set) return reply;
    database.prepare("DELETE FROM labels WHERE id = ?").run(request.params.id);
    changed(set.id);
    return { status: "deleted" };
  });

  // a 3D set is opened and saved as a whole, because the editor works on all its labels at once
  const revisionOf = (id: string) => Number(database.prepare("SELECT revision FROM label_sets WHERE id = ?").get(id)!.revision);
  app.get<{ Params: { id: string } }>("/api/label-sets/:id/content", async (request, reply) => {
    const set = setOf(request, request.params.id);
    if (!set || set.kind !== "3d") return reply.code(404).send({ error: "Label set not found" });
    const row = database.prepare("SELECT project, revision FROM label_sets WHERE id = ?").get(set.id)!;
    return { ...set, revision: Number(row.revision), project: JSON.parse(String(row.project)) as unknown, labels: database.prepare(`${LABELS} WHERE set_id = ? ORDER BY position`).all(set.id).map(label) };
  });
  app.put<{ Params: { id: string }; Body: { name?: unknown; revision?: unknown; project?: unknown; labels?: unknown } }>("/api/label-sets/:id/content", { bodyLimit: 64 * 1024 * 1024 }, async (request, reply) => {
    const set = ownSet(request, reply, request.params.id);
    if (!set) return reply;
    const sent = Array.isArray(request.body?.labels) ? request.body.labels : [];
    const name = cleanName(request.body?.name, 100), project = readProject(request.body?.project);
    if (set.kind !== "3d" || !name || !project || !sent.length) return reply.code(400).send({ error: "This label set could not be read" });
    if (sent.length > SOLIDS_IN_SET) return reply.code(400).send({ error: `This label set holds up to ${SOLIDS_IN_SET} labels` });
    if (Number(request.body.revision) !== revisionOf(set.id)) return reply.code(409).send({ error: "This label set was changed in another window" });
    const labels = sent.map((item) => readLabel(item, "3d"));
    if (!labels.every((item) => item !== null)) return reply.code(400).send({ error: BAD_LABEL });
    const mine = new Set(database.prepare("SELECT id FROM labels WHERE set_id = ?").all(set.id).map((row) => String(row.id)));
    // a label keeps its id, so the print sheet still finds it; an id of another set is not taken over
    const kept = labels.map((item, index) => {
      const id = String((sent[index] as Record<string, unknown>).id ?? "");
      return mine.delete(id) ? { ...item, id } : item;
    });
    database.exec("BEGIN");
    try {
      database.prepare("DELETE FROM labels WHERE set_id = ?").run(set.id);
      const ids = insertLabels(database, set.id, kept);
      database.prepare("UPDATE label_sets SET name = ?, project = ? WHERE id = ?").run(name, project, set.id);
      changed(set.id);
      database.exec("COMMIT");
      return { revision: revisionOf(set.id), ids };
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  });

  // the print sheet; a label of a set shows as it is now, and leaves the sheet when it is deleted
  app.get("/api/label-sheet", async (request) => sheetLines(database, userOf(request)).flatMap((line) => {
    if (!line.labelId) return [line];
    const row = database.prepare("SELECT l.name, l.design, l.set_id, s.kind FROM labels l JOIN label_sets s ON s.id = l.set_id WHERE l.id = ?").get(line.labelId);
    return row ? [{ ...line, setId: String(row.set_id), kind: readKind(row.kind), name: String(row.name), design: JSON.parse(String(row.design)) as unknown }] : [];
  }));
  app.put<{ Body: { lines?: unknown } }>("/api/label-sheet", { bodyLimit: 16 * 1024 * 1024 }, async (request, reply) => {
    const lines = readLines(request.body?.lines);
    if (!lines) return reply.code(400).send({ error: `The print sheet holds up to ${SHEET_LINES} labels` });
    saveSheet(database, userOf(request), lines);
    return { status: "saved" };
  });
}
