import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";

type Manifest = { bytes: number; rows: number; sha256: string; schema: number; stride: number; game: string };
type Pack = { manifest: Manifest; bytes: Buffer };
const release = "https://api.github.com/repos/Shwhat/Kartotek-Data/releases/tags/scanner-mtg";

async function load(previous?: Pack): Promise<Pack> {
  const dir = process.env.KARTOTEK_SCANNER_DIR;
  const token = process.env.KARTOTEK_DATA_TOKEN;
  if (!dir && !token) throw new Error("Scanner source not configured");
  const headers = { Authorization: "Bearer " + token };
  const assets: { name: string; id: number; size: number }[] = [];
  if (!dir) {
    const response = await fetch(release, { headers, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Private scanner release unavailable");
    assets.push(...(await response.json() as { assets: typeof assets }).assets);
  }
  async function read(name: string, max: number) {
    if (dir) return readFile(join(dir, name));
    const file = assets.find(item => item.name === name);
    if (!file || !Number.isSafeInteger(file.id) || file.size > max) throw new Error("Invalid asset");
    const response = await fetch("https://api.github.com/repos/Shwhat/Kartotek-Data/releases/assets/" + file.id,
      { headers: { ...headers, Accept: "application/octet-stream" }, signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error("Download failed");
    return Buffer.from(await response.arrayBuffer());
  }
  const manifest: Manifest = JSON.parse((await read("scanner.json", 16384)).toString("utf8"));
  if (manifest.schema !== 1 || manifest.game !== "mtg" || manifest.stride !== 561 ||
      !Number.isSafeInteger(manifest.rows) || manifest.rows < 2 || manifest.rows > 300000 ||
      manifest.bytes !== manifest.rows * manifest.stride || !/^[a-f0-9]{64}$/.test(manifest.sha256)) throw new Error("Invalid manifest");
  if (previous?.manifest.sha256 === manifest.sha256) return { manifest, bytes: previous.bytes };
  const bytes = await read("scanner-" + manifest.sha256 + ".bin", manifest.bytes);
  if (bytes.length !== manifest.bytes || createHash("sha256").update(bytes).digest("hex") !== manifest.sha256)
    throw new Error("Invalid scanner index");
  return { manifest, bytes };
}

// Inherit Vault's session/device authentication. Only the server ever contacts GitHub.
export function registerScannerIndex(app: FastifyInstance) {
  let active: Pack | undefined;
  let updating: Promise<void> | undefined;
  let next = 0;
  app.get("/api/scan/index", async (_, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (!updating && Date.now() >= next) {
      updating = load(active).then(value => {
        active = value;
        next = Date.now() + 3600000;
      }).catch(() => { next = Date.now() + 300000; }).finally(() => { updating = undefined; });
    }
    if (!active) await updating;
    if (!active) return reply.code(503).send({ error: "Visual index unavailable" });
    return active.manifest;
  });
  app.get<{ Params: { digest: string } }>("/api/scan/index/:digest", async (req, reply) => {
    if (!active || req.params.digest !== active.manifest.sha256) return reply.code(404).send();
    reply.header("Cache-Control", "private, no-store");
    return reply.type("application/octet-stream").send(active.bytes);
  });
}
