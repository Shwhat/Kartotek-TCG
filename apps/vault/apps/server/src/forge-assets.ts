import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import {
  ContractError, LIMITS, parseAssetId, parseAssetMetadata, parseCursor, parseUploadMetadata
} from "../../../../../packages/shared-contracts/dist/index.js";

const hash = (data: Buffer) => createHash("sha256").update(data).digest("hex");
function invalid(): never { throw new ContractError("INVALID_INPUT"); }
function unavailable(): never { throw new ContractError("DEPENDENCY_UNAVAILABLE"); }

// Accept only inert geometric SVG. No declarations, entities, links, CSS,
// animation or foreign namespaces. Do not pass untrusted font binaries to
// renderers until an isolated font sanitizer is available.
function checkSvg(bytes: Buffer) {
  const xml = bytes.toString("utf8").trim();
  let offset = 0, nodes = 0;
  const stack: string[] = [];
  const token = /<\/?([A-Za-z]+)([^<>]*)>/y;
  const attribute = /\s+([a-zA-Z0-9-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  while (offset < xml.length) {
    token.lastIndex = offset;
    const tag = token.exec(xml);
    if (!tag || ++nodes > 4096) invalid();
    const name = tag[1]!;
    const closing = tag[0].startsWith("</");
    let attrs = tag[2]!;
    if (closing) {
      if (stack.pop() !== name || attrs.trim()) invalid();
    } else {
      if ((nodes === 1 ? name !== "svg" : !stack.length || !/^(g|path|rect|circle|ellipse|line|polyline|polygon)$/.test(name))) invalid();
      const empty = attrs.endsWith("/");
      if (empty) attrs = attrs.slice(0, -1);
      else {
        if (!/^(svg|g)$/.test(name) && !xml.startsWith("</" + name + ">", token.lastIndex)) invalid();
        if (stack.length >= 24) invalid();
        stack.push(name);
      }
      const seen = new Set<string>();
      let i = 0;
      while (i < attrs.length) {
        attribute.lastIndex = i;
        const pair = attribute.exec(attrs);
        if (!pair) {
          if (attrs.slice(i).trim()) invalid();
          break;
        }
        const key = pair[1]!, value = pair[2] ?? pair[3]!;
        if (seen.has(key) || value.length > 65536) invalid();
        seen.add(key);
        if (key === "xmlns") {
          if (nodes !== 1 || value !== "http://www.w3.org/2000/svg") invalid();
        } else if (/^(fill|stroke)$/.test(key)) {
          if (!/^(none|black|white|currentColor|#[0-9a-fA-F]{3,8})$/.test(value)) invalid();
        } else if (key === "fill-rule") {
          if (value !== "nonzero" && value !== "evenodd") invalid();
        } else {
          if (!/^(viewBox|d|points|width|height|x|y|x1|x2|y1|y2|r|rx|ry|cx|cy|stroke-width)$/.test(key)) invalid();
          if (!/^[0-9., +\-MmZzLlHhVvCcSsQqTtAa]+$/.test(value) || /\d{8}/.test(value)) invalid();
        }
        i = attribute.lastIndex;
      }
    }
    offset = token.lastIndex;
    while (offset < xml.length && /\s/.test(xml[offset]!)) offset++;
  }
  if (!nodes || stack.length) invalid();
}

export function registerAssets(app: FastifyInstance, db: DatabaseSync, directory: string) {
  db.exec("CREATE TABLE IF NOT EXISTS forge_assets (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(public_id) ON DELETE CASCADE, metadata TEXT NOT NULL, removed INTEGER);" +
    "CREATE INDEX IF NOT EXISTS forge_assets_owner ON forge_assets(owner,removed,id)");
  function checkDirectory() {
    if (!directory) unavailable();
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (!lstatSync(directory).isDirectory()) unavailable();
  }

  app.post("/assets", { bodyLimit: Math.ceil(LIMITS.svgBytes / 3) * 4 + 8192 }, async request => {
    const owner = request.principal!.identity.userId;
    const body = request.body as Record<string,unknown>;
    if (!body || Object.keys(body).sort().join(",") !== "base64,metadata,rights") invalid();
    const fields = parseUploadMetadata(body.metadata);
    if (fields.contentType !== "image/svg+xml" || /[\\/:]/.test(fields.name) || typeof body.base64 !== "string") invalid();
    const bytes = Buffer.from(body.base64, "base64");
    if (bytes.length !== fields.size || bytes.toString("base64") !== body.base64 || hash(bytes) !== fields.sha256) invalid();
    checkSvg(bytes);
    const id = randomUUID();
    const metadata = parseAssetMetadata({ ...fields, id, scope: "private",
      provenance: { source: "user-upload", reference: id, rights: body.rights } });
    const stage = join(directory, id + ".part"), file = join(directory, id);
    let moved = false;
    try {
      checkDirectory();
      writeFileSync(stage, bytes, { mode: 0o600, flag: "wx", flush: true });
      if (hash(readFileSync(stage)) !== fields.sha256) unavailable();
      renameSync(stage,file);
      moved = true;
      db.prepare("INSERT INTO forge_assets(id,owner,metadata) VALUES(?,?,?)").run(id,owner,JSON.stringify(metadata));
    } catch {
      try { if (directory && lstatSync(directory).isDirectory()) rmSync(moved ? file : stage, { force: true }); }
      catch { /* Unreferenced files stay private for maintenance. */ }
      unavailable();
    }
    return metadata;
  });

  app.get("/assets", async request => {
    const query = request.query as Record<string,unknown>;
    const cursor = query.cursor === undefined ? "" : parseCursor(query.cursor);
    const rows = db.prepare("SELECT metadata FROM forge_assets WHERE owner=? AND removed IS NULL AND id>? ORDER BY id LIMIT 51")
      .all(request.principal!.identity.userId,cursor);
    const items = rows.slice(0,50).map(row => parseAssetMetadata(JSON.parse(String(row.metadata))));
    return {items,nextCursor:rows.length > 50 ? items.at(-1)!.id : null};
  });

  app.get("/assets/:id", async (request,reply) => {
    const id = parseAssetId((request.params as {id:string}).id);
    const row = db.prepare("SELECT metadata FROM forge_assets WHERE owner=? AND id=? AND removed IS NULL")
      .get(request.principal!.identity.userId,id);
    if (!row) throw new ContractError("NOT_FOUND");
    const metadata = parseAssetMetadata(JSON.parse(String(row.metadata)));
    try {
      checkDirectory();
      const file = join(directory,id);
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size !== metadata.size) unavailable();
      const bytes = readFileSync(file);
      if (hash(bytes) !== metadata.sha256) unavailable();
      reply.header("Cache-Control","private, no-store").header("X-Content-Type-Options","nosniff");
      return { metadata, base64: bytes.toString("base64") };
    } catch { unavailable(); }
  });

  // Keep immutable bytes until backup retention and reference checks permit GC.
  app.delete("/assets/:id", async (request,reply) => {
    const id = parseAssetId((request.params as {id:string}).id);
    const result = db.prepare("UPDATE forge_assets SET removed=? WHERE owner=? AND id=? AND removed IS NULL")
      .run(Date.now(),request.principal!.identity.userId,id);
    if (!result.changes) throw new ContractError("NOT_FOUND");
    return reply.code(204).send();
  });
}


// The downloadable SQLite snapshot owns a private copy of each live blob.
// Run synchronously while the single writer is quiescent. Restores only add
// verified immutable files, never overwrite existing content or trust paths.
export function snapshotAssets(db:DatabaseSync, directory:string, restoring:boolean, verifyOnly=false) {
  if (restoring) {
    for (const table of ["users","forge_designs","forge_assets","forge_preferences","forge_receipts","forge_backup_v1"]) {
      if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) invalid();
    }
    db.prepare("SELECT public_id FROM users LIMIT 0").all();
  }
  if (!restoring) db.exec("CREATE TABLE forge_backup_v1(id TEXT PRIMARY KEY, bytes BLOB NOT NULL)");
  for (const row of db.prepare("SELECT id,metadata FROM forge_assets WHERE removed IS NULL").iterate()) {
    const id = parseAssetId(row.id), metadata = parseAssetMetadata(JSON.parse(String(row.metadata)));
    if (!/^[a-f0-9-]{36}$/.test(id) || metadata.id !== id || metadata.contentType !== "image/svg+xml") invalid();
    mkdirSync(directory,{recursive:true,mode:0o700});
    if (!lstatSync(directory).isDirectory()) invalid();
    const file = join(directory,id);
    const read = () => {
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.size !== metadata.size || stat.nlink !== 1) invalid();
      return readFileSync(file);
    };
    if (restoring) {
      const data = db.prepare("SELECT bytes FROM forge_backup_v1 WHERE id=? AND length(bytes)=?").get(id,metadata.size)?.bytes;
      if (!(data instanceof Uint8Array) || hash(Buffer.from(data)) !== metadata.sha256) invalid();
      checkSvg(Buffer.from(data));
      if (verifyOnly) continue;
      if (!existsSync(file)) {
        const temp = join(directory,randomUUID()+".part");
        try {
          writeFileSync(temp,data,{flag:"wx",mode:0o600,flush:true});
          renameSync(temp,file);
        } finally { rmSync(temp,{force:true}); }
      }
    }
    const bytes = read();
    if (hash(bytes) !== metadata.sha256) invalid();
    if (!restoring) db.prepare("INSERT INTO forge_backup_v1 VALUES(?,?)").run(id,bytes);
  }
}
