import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { isAdmin } from "./admin.js";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";

const stride = 561;
type Manifest = {
  schema: number; game: string; precision: string; dimensions: number[]; metric: string;
  model: string; preprocessing: string; modelDigest: string; preprocessingDigest: string;
  layout: string; calibration: string; rows: number; bytes: number; stride: number;
  catalog: string; images: string; sha256: string;
};
type Pack = { manifest: Manifest; bytes: Buffer };
const release = "https://api.github.com/repos/Shwhat/Kartotek-Data/releases/tags/scanner-mtg";

async function load(offline: () => boolean, previous?: Pack): Promise<Pack> {
  const dir = process.env.KARTOTEK_SCANNER_DIR;
  const token = process.env.KARTOTEK_DATA_TOKEN;
  if (!dir && (offline() || !token)) throw new Error("Scanner source not configured");
  const headers = { Authorization: "Bearer " + token };
  const assets: { name: string; id: number; size: number }[] = [];
  if (!dir) {
    const response = await fetch(release, { headers, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Private scanner release unavailable");
    assets.push(...(await response.json() as { assets: typeof assets }).assets);
  }
  async function read(name: string, max: number) {
    if (dir) {
      const path = join(dir, name);
      if ((await stat(path)).size > max) throw new Error("Oversized scanner file");
      return readFile(path);
    }
    if (offline()) throw new Error("Server offline mode is on");
    const file = assets.find(item => item.name === name);
    if (!file || !Number.isSafeInteger(file.id) || !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > max) throw new Error("Invalid asset");
    const response = await fetch("https://api.github.com/repos/Shwhat/Kartotek-Data/releases/assets/" + file.id,
      { headers: { ...headers, Accept: "application/octet-stream" }, signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error("Download failed");
    if (!response.body) throw new Error("Empty scanner download");
    const bytes = Buffer.alloc(file.size);
    let offset = 0;
    for await (const chunk of response.body) {
      if (offset + chunk.length > bytes.length) throw new Error("Oversized asset");
      bytes.set(chunk,offset);
      offset += chunk.length;
    }
    if (offset !== bytes.length) throw new Error("Incomplete scanner download");
    return bytes;
  }
  const manifest = validate(JSON.parse((await read("scanner.json", 16384)).toString("utf8")));
  if (previous?.manifest.sha256 === manifest.sha256) return { manifest, bytes: previous.bytes };
  const bytes = await read("scanner-" + manifest.sha256 + ".bin", manifest.bytes);
  if (bytes.length !== manifest.bytes || createHash("sha256").update(bytes).digest("hex") !== manifest.sha256)
    throw new Error("Invalid scanner index");
  return { manifest, bytes };
}

function validate(manifest: Manifest): Manifest {
  const m = manifest;
  if (!Array.isArray(m.dimensions) || !(m.schema === 1 && m.game === "mtg" && m.precision === "int8" && m.metric === "cosine" &&
    m.model === "fixed-rgb-and-edge-grid-1" && m.preprocessing === "rgb-box32-full-art10-13-90-54-v1" &&
    m.modelDigest === "65b33d347d904628efb340637c212f7c0087990108b910d9fc20e34342bdf4da" &&
    m.preprocessingDigest === "7a46e886cd0b0493c0820b8886a18c090af2d9ea20d3fea296c23109a6dd9b65" &&
    m.layout === "uuid-oracle-face-source-full-art" && m.calibration === "pilot-1" &&
    m.dimensions.join(",") === "256,256" && m.stride === stride && Number.isSafeInteger(m.rows) &&
    m.rows >= 2 && m.rows <= 300000 && m.bytes === m.rows * stride &&
    [m.catalog, m.images, m.sha256].every(s => /^[a-f0-9]{64}$/.test(s)))) throw new Error("Invalid manifest");
  const { schema, game, rows, bytes, sha256, precision, metric, model, preprocessing,
    modelDigest, preprocessingDigest, layout, calibration, catalog, images } = m;
  return { schema, game, stride, rows, bytes, sha256, precision, metric, model, preprocessing,
    modelDigest, preprocessingDigest, layout, calibration, catalog, images, dimensions:[256,256] };
}

export function registerScannerIndex(app: FastifyInstance, db: DatabaseSync, offline: () => boolean) {
  db.exec("CREATE TABLE IF NOT EXISTS scanner_pack(id INTEGER PRIMARY KEY CHECK(id=1), manifest TEXT NOT NULL, payload BLOB NOT NULL, installed TEXT NOT NULL)");
  let active: Pack | undefined;
  try {
    const saved = db.prepare("SELECT manifest,payload FROM scanner_pack WHERE id=1").get();
    if (saved) {
      const manifest = validate(JSON.parse(String(saved.manifest)));
      const bytes = Buffer.from(saved.payload as Uint8Array);
      if (bytes.length === manifest.bytes && createHash("sha256").update(bytes).digest("hex") === manifest.sha256) active = {manifest,bytes};
    }
  } catch { app.log.warn("Invalid saved visual index"); }
  let updating: Promise<void> | undefined;
  function install() {
    return updating ??= load(offline,active).then(pack => {
      db.prepare("INSERT OR REPLACE INTO scanner_pack VALUES(1,?,?,datetime('now'))").run(JSON.stringify(pack.manifest),pack.bytes);
      active = pack;
    }).finally(() => { updating = undefined; });
  }
  const local = !!process.env.KARTOTEK_SCANNER_DIR;
  const source = local ? "Local folder" : process.env.KARTOTEK_DATA_TOKEN ? "Kartotek Data" : null;
  const status = () => ({ source, installed: active?.manifest ?? null, local });
  app.get("/api/admin/scanner-pack", async (req, reply) => {
    if (!isAdmin(db,req.user?.id)) return reply.code(403).send();
    return status();
  });
  app.post("/api/admin/scanner-pack", async (req, reply) => {
    if (!isAdmin(db,req.user?.id)) return reply.code(403).send();
    try { await install(); return status(); }
    catch { return reply.code(409).send({error:"Check the visual index source and available space. The previous index was kept."}); }
  });
  app.get("/api/scan/index", async (_, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (!active && local) await install().catch(() => undefined);
    if (!active) return reply.code(503).send({ error: "Visual index unavailable" });
    return active.manifest;
  });
  app.get<{ Params: { digest: string } }>("/api/scan/index/:digest", async (req, reply) => {
    if (!active || req.params.digest !== active.manifest.sha256) return reply.code(404).send();
    reply.header("Cache-Control", "private, no-store");
    return reply.type("application/octet-stream").send(active.bytes);
  });
}
