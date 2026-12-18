import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance, FastifyRequest } from "fastify";
import * as c from "../../../../../packages/shared-contracts/dist/index.js";
import { cleanSvg } from "./svg.js";
import { registerAssets } from "./forge-assets.js";

function fail(code: c.ErrorCode): never { throw new c.ContractError(code); }
function object(value: unknown): value is c.JsonObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
// Check persisted millimetre dimensions and the native projectAutosave graph.
// Forge retains the detailed fit, joint and manufacturing checks at export.
function geometry(kind: string, doc: c.JsonObject): boolean {
  if (kind === "project") {
    const {active, tabs, lists, library} = doc;
    const kinds = ["label","divider","drawers"];
    const tab = (k:string, t:unknown) => kinds.includes(k) && object(t) && object(t.doc) && geometry(k,t.doc);
    return doc.schema === 1 && typeof active === "string" && object(tabs) && Object.hasOwn(tabs,active)
      && Object.entries(tabs).every(([k,t]) => tab(k,t))
      && object(lists) && Object.entries(lists).every(([k,a]) => ["label","divider"].includes(k) && Array.isArray(a) && a.every(t => tab(k,t)))
      && (library === undefined || (object(library) && Object.entries(library).every(([k,v]) =>
        ["labels","arrangements"].includes(k) ? Array.isArray(v) : ["presets","settings"].includes(k) && object(v))));
  }
  const size = kind === "drawers" ? doc.drawers : doc.size;
  const fields = kind === "drawers" ? ["width","depth","height","wall","columns","rows"] : ["w","h","t"];
  return doc.kind === kind && object(size) && fields.every(key => {
    const n = size[key];
    return typeof n === "number" && Number.isFinite(n) && n > 0;
  });
}

export function registerForge(server: FastifyInstance, db: DatabaseSync, directory: string, live:(request:FastifyRequest)=>()=>boolean) {
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS forge_designs(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(public_id) ON DELETE CASCADE,
      document TEXT NOT NULL CHECK(json_valid(document)));
    CREATE INDEX IF NOT EXISTS forge_owner ON forge_designs(owner,id);
    CREATE TABLE IF NOT EXISTS forge_receipts(
      owner TEXT NOT NULL REFERENCES users(public_id) ON DELETE CASCADE, key TEXT NOT NULL,
      digest TEXT NOT NULL, design TEXT NOT NULL, revision TEXT NOT NULL,
      created INTEGER NOT NULL DEFAULT(unixepoch()), PRIMARY KEY(owner,key));
    CREATE INDEX IF NOT EXISTS forge_expiry ON forge_receipts(owner,created);
    CREATE TABLE IF NOT EXISTS forge_preferences(
      owner TEXT PRIMARY KEY REFERENCES users(public_id) ON DELETE CASCADE, settings TEXT NOT NULL);`);
  function atomic<T>(write:()=>T) {
    db.exec("BEGIN IMMEDIATE");
    try { const result = write(); db.exec("COMMIT"); return result; }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  function read(owner:string,id:string) {
    const row = db.prepare("SELECT document FROM forge_designs WHERE owner=? AND id=?").get(owner,id);
    if (!row) fail("NOT_FOUND");
    return c.parseDesignDocument(JSON.parse(String(row.document)),geometry);
  }
  function prefs(owner:string) {
    const row = db.prepare("SELECT settings FROM forge_preferences WHERE owner=?").get(owner);
    return c.parseWorkspacePreferences(row ? JSON.parse(String(row.settings)) :
      {theme:"light",view:"2d",side2d:"front",guides:true,revision:"initial"});
  }
  const user = (req:FastifyRequest) => req.principal?.identity.userId ?? fail("UNAUTHENTICATED");
  const routeId = (req:FastifyRequest) => c.parseDesignId((req.params as {id:string}).id);
  server.register(async app => {
    app.setErrorHandler((error,_,reply) => {
      const status = (error as {statusCode?:number}).statusCode;
      const e = c.errorResponse(error instanceof c.ContractError ? error.code :
        status === 413 ? "LIMIT_EXCEEDED" : status && status < 500 ? "INVALID_INPUT" : "INTERNAL_ERROR",randomUUID());
      return reply.code(e.status).send(e.body);
    });
    app.addHook("preHandler",async req => { if (!live(req)()) fail("UNAUTHENTICATED");
      const expected = req.headers["x-kartotek-account"];
      if (expected !== undefined && expected !== user(req)) fail("FORBIDDEN"); });
    registerAssets(app,db,directory);
    // Read only the canonical, already cached Vault catalog. Never proxy a URL.
    app.get("/catalog/symbols", async req => {
      // Fastify's parsed query is not a plain object; copy it as /designs does.
      const q = req.query as Record<string,unknown>;
      if (q.limit !== undefined) fail("INVALID_INPUT");
      const {cursor} = c.parseDesignListRequest({...q});
      const rows = db.prepare(`SELECT s.code,s.name,s.set_type AS type,s.released_at AS date,
        CASE WHEN length(CAST(y.svg AS BLOB))<=262144 THEN y.svg END AS svg, y.saved_at AS cachedAt
        FROM sets s LEFT JOIN set_symbols y ON y.code=s.code AND y.uri=s.icon_svg_uri
        WHERE s.set_type!='custom' AND s.code>? AND length(s.code) BETWEEN 1 AND 64
        AND s.code NOT GLOB '*[^a-zA-Z0-9_-]*' AND s.code GLOB '[a-zA-Z0-9]*'
        ORDER BY s.code LIMIT 101`).all(cursor ?? "");
      const items = [];
      // Reserve the envelope and a maximum-length ASCII set code as cursor.
      let size = Buffer.byteLength(JSON.stringify({items:[],nextCursor:"x".repeat(64)}));
      for (const row of rows.slice(0,100)) {
        const svg = typeof row.svg==="string" && cleanSvg(row.svg);
        const encoded = svg ? Buffer.from(svg).toString("base64") : null;
        const item = {code:String(row.code),name:String(row.name).slice(0,256),type:String(row.type).slice(0,64),
          date:String(row.date??"").slice(0,10),svg:encoded,provider:"scryfall",cachedAt:String(row.cachedAt??"").slice(0,64)||null};
        size += Buffer.byteLength(JSON.stringify(item)) + (items.length ? 1 : 0);
        if (size>c.LIMITS.jsonBytes) break;
        items.push(item);
      }
      return {items,nextCursor:items.length<rows.length ? items.at(-1)?.code : null};
    });
    app.get("/designs",async req => {
      const q = req.query as Record<string,string>;
      if (q.limit !== undefined && (typeof q.limit !== "string" || !/^\d+$/.test(q.limit))) fail("INVALID_INPUT");
      const {limit,cursor} = c.parseDesignListRequest({...q,...(q.limit === undefined ? {} : {limit:Number(q.limit)})});
      const items = db.prepare(`SELECT id, json_extract(document,'$.name') AS name,
        json_extract(document,'$.kind') AS kind, 1 AS schemaVersion,
        json_extract(document,'$.revision') AS revision, json_extract(document,'$.updatedAt') AS updatedAt
        FROM forge_designs WHERE owner=? AND id>? ORDER BY id LIMIT ?`).all(user(req),cursor ?? "",limit+1);
      return c.parseDesignPage({items:items.slice(0,limit),nextCursor:items.length>limit ? items[limit-1]!.id : null});
    });
    app.get("/designs/:id",async req => read(user(req),routeId(req)));
    const save = async (req:FastifyRequest) => {
      const input = c.parseSaveDesign(req.body,geometry), owner = user(req);
      if (input.operation === "create" ? req.method !== "POST" : req.method !== "PATCH" || routeId(req) !== input.id)
        fail("INVALID_INPUT");
      if (input.design.kind !== "project") fail("INVALID_INPUT");
      const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      return atomic(() => {
        db.prepare("DELETE FROM forge_receipts WHERE owner=? AND created < unixepoch()-604800").run(owner);
        const prior = db.prepare("SELECT * FROM forge_receipts WHERE owner=? AND key=?").get(owner,input.idempotencyKey);
        if (prior) {
          if (prior.digest !== digest) fail("IDEMPOTENCY_CONFLICT");
          const doc = read(owner,String(prior.design));
          c.assertRevision(prior.revision,doc.revision);
          return doc;
        }
        if (input.operation === "update") c.assertRevision(input.expectedRevision,read(owner,input.id).revision);
        const id = input.operation === "create" ? randomUUID() : input.id;
        const doc = c.parseDesignDocument({...input.design,id,revision:randomUUID(),updatedAt:new Date().toISOString()},geometry);
        if (input.operation === "create") db.prepare("INSERT INTO forge_designs VALUES(?,?,?)").run(id,owner,JSON.stringify(doc));
        else db.prepare("UPDATE forge_designs SET document=? WHERE owner=? AND id=?").run(JSON.stringify(doc),owner,id);
        db.prepare("INSERT INTO forge_receipts(owner,key,digest,design,revision) VALUES(?,?,?,?,?)")
          .run(owner,input.idempotencyKey,digest,id,doc.revision);
        return doc;
      });
    };
    app.post("/designs",{bodyLimit:c.LIMITS.jsonBytes+4096},save);
    app.patch("/designs/:id",{bodyLimit:c.LIMITS.jsonBytes+4096},save);
    app.delete("/designs/:id",async (req,reply) => {
      const owner = user(req), {id,expectedRevision} = c.parseDeleteDesign(req.body);
      if (routeId(req)!==id) fail("INVALID_INPUT");
      atomic(() => {
        c.assertRevision(expectedRevision,read(owner,id).revision);
        db.prepare("DELETE FROM forge_designs WHERE owner=? AND id=?").run(owner,id);
      });
      return reply.code(204).send();
    });
    app.get("/prefs/forge",async req => prefs(user(req)));
    app.patch("/prefs/forge",async req => atomic(() => {
      const owner = user(req), current = prefs(owner), patch = c.parsePreferencePatch(req.body);
      c.assertRevision(patch.expectedRevision,current.revision);
      const next = {...current,...patch.changes,revision:randomUUID()};
      db.prepare("INSERT INTO forge_preferences VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET settings=excluded.settings")
        .run(owner,JSON.stringify(next));
      return next;
    }));
  },{prefix:c.API_ROOT});
}
