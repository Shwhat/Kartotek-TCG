import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { open, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const STYLE = /^magic-[A-Za-z0-9_-]+\.mse-style$/;
const PNG = Buffer.from("89504e470d0a1a0a", "hex");
type Input = Record<string, unknown>;

function scalar(value: unknown, limit: number) {
  if (value == null) return "";
  if (typeof value !== "string" || value.length > limit) throw new Error("Invalid field");
  return value;
}

function face(input: unknown) {
  if (!input || typeof input !== "object") throw new Error("A face is required");
  const raw = input as Input;
  const art = scalar(raw.art, 14_000_000);
  if (art && !/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(art)) throw new Error("Invalid picture");
  return {
    kind: scalar(raw.kind, 20), name: scalar(raw.name, 150), nickname: scalar(raw.nickname, 100), manaCost: scalar(raw.manaCost, 100),
    typeLine: scalar(raw.typeLine, 200), rulesText: scalar(raw.rulesText, 4000), flavorText: scalar(raw.flavorText, 1000),
    power: scalar(raw.power, 10), toughness: scalar(raw.toughness, 10), loyalty: scalar(raw.loyalty, 10), art,
  };
}

// Only consume regular files in the dedicated queue. The renderer never has access to /data.
async function read(path: string, limit: number) {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit || stat.mtimeMs < Date.now() - 120000) throw new Error("Stale or oversized response");
    return await handle.readFile();
  } finally { await handle.close(); }
}

export function registerMseRoutes(app: FastifyInstance, directory = process.env.KARTOTEK_MSE_QUEUE) {
  const pending = new Set<number>();
  async function catalog(): Promise<Record<string, unknown>> {
    if (!directory) return {};
    try {
      const value = JSON.parse((await read(join(directory, "styles.json"), 10_000_000)).toString());
      return Object.fromEntries(Object.entries(value).filter(([key]) => STYLE.test(key)));
    } catch { return {}; }
  }

  app.get("/api/mse/styles", async (_, reply) => {
    reply.header("Cache-Control", "no-store");
    return { enabled: !!directory, styles: await catalog() };
  });

  app.post<{ Body: Input }>("/api/mse/render", { bodyLimit: 28 * 1024 * 1024 }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const owner = request.user?.id;
    if (owner == null) return reply.code(401).send({ error: "Sign in to render." });
    if (!directory) return reply.code(503).send({ error: "The MSE renderer is disabled." });
    const data = request.body;
    const style = data?.style;
    const styles = await catalog();
    if (typeof style !== "string" || !STYLE.test(style) || !Object.hasOwn(styles, style)) {
      return reply.code(400).send({ error: "This MSE template is unavailable. Check your installation." });
    }
    if (pending.size >= 2 || pending.has(owner)) return reply.code(429).send({ error: "Renderer busy. Please retry shortly." });
    let job;
    try {
      const allowed = (styles[style] as { options?: Record<string, string[]> }).options ?? {};
      const options: Record<string, string> = {};
      for (const [key, choice] of Object.entries(data.options ?? {})) {
        if (!Object.hasOwn(allowed, key) || typeof choice !== "string" || !allowed[key]?.includes(choice)) {
          return reply.code(400).send({ error: "An option changed in the installed MSE template. Reset the options and try again." });
        }
        options[key] = choice;
      }
      job = JSON.stringify({ style, options, face: face(data.face), second: data.second ? face(data.second) : null,
        setCode: scalar(data.setCode, 6), setName: scalar(data.setName, 100), number: scalar(data.number, 10),
        rarity: scalar(data.rarity, 20), artist: scalar(data.artist, 100) });
    } catch {
      return reply.code(400).send({ error: "Check the dimensions of your pictures and the length of the card text." });
    }
    const path = join(directory, randomUUID());
    pending.add(owner);
    try {
      await writeFile(path + ".input", job, { flag: "wx", mode: 0o600 });
      await rename(path + ".input", path + ".job");
      const deadline = Date.now() + 75000;
      while (Date.now() < deadline && !reply.raw.destroyed) {
        await delay(200);
        try {
          const bytes = await read(path + ".png", 6 * 1024 * 1024);
          if (!bytes.subarray(0, 8).equals(PNG)) break;
          return { picture: "data:image/png;base64," + bytes.toString("base64") };
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") break;
        }
        try { await read(path + ".error", 100); break; }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") break; }
      }
    } catch { /* Return a user-facing error without server paths or artwork. */ }
    finally {
      pending.delete(owner);
      await Promise.allSettled([".input", ".job", ".error", ".png"].map(ext => rm(path + ext, { force: true })));
    }
    return reply.code(502).send({ error: "MSE could not render this face. Check the pack, artwork and template, then retry." });
  });
}
