import type { FastifyInstance } from "fastify";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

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

const runtime = "/opt/kartotek/mse/";
const enabled = process.platform === "linux" && process.arch === "x64" && existsSync(runtime + "install.py");
type Styles = Record<string, { options?: Record<string, string[]> }>;

function launch(script: "install" | "export") {
  const child = spawn("/usr/bin/python3", ["-B", runtime + script + ".py", ...(script === "export" ? ["--session"] : [])], {
    cwd: runtime, detached: true, stdio: ["pipe", "pipe", "inherit"],
    env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8", GIT_TERMINAL_PROMPT: "0", HOME: "/nonexistent" },
  });
  const stop = () => {
    if (child.pid) {
      try { process.kill(-child.pid, "SIGKILL"); } catch { /* already exited */ }
    }
  };
  child.stdin.on("error", stop);
  return { child, stop };
}

function install() {
  return new Promise<Buffer>((resolve, reject) => {
    const { child, stop } = launch("install");
    const timer = setTimeout(stop, 30 * 60_000);
    child.stdin.end();
    child.stdout.resume();
    child.on("error", reject);
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.alloc(0));
      else reject(new Error("Template sync failed"));
    });
  });
}

// One pipe per editing session. The route serializes requests, so exactly one
// bounded PNG response belongs to the current edit. There is no listening service.
function exporter() {
  let session: ReturnType<typeof launch> | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const close = () => {
    clearTimeout(idle);
    session?.child.stdin.end();
    session = undefined;
  };
  const render = (job: string) => new Promise<Buffer>((resolve, reject) => {
    clearTimeout(idle);
    if (!session) {
      const started = launch("export");
      session = started;
      const discard = () => { if (session === started) session = undefined; };
      started.child.on("error", discard);
      started.child.on("close", discard);
    }
    const { child, stop } = session;
    let output = "";
    const timer = setTimeout(stop, 120_000);
    const finish = () => {
      clearTimeout(timer);
      child.stdout.off("data", receive);
      child.off("close", failed);
    };
    const failed = () => {
      finish();
      reject(new Error("Preview stopped"));
    };
    const receive = (chunk: Buffer) => {
      output += chunk.toString("ascii");
      if (output.length > 8 * 1024 * 1024 + 1) { stop(); return; }
      if (!output.endsWith("\n")) return;
      finish();
      idle = setTimeout(close, 120_000);
      if (output.length === 1) {
        close();
        reject(new Error("Preview failed"));
      } else resolve(Buffer.from(output.trim(), "base64"));
    };
    child.once("close", failed);
    child.stdout.on("data", receive);
    child.stdin.write(job + "\n");
  });
  return { render, close };
}

const builtIn = () => ({
  enabled,
  async load(): Promise<Styles> {
    if (!enabled) return {};
    try {
      const data = JSON.parse(await readFile("/data/mse/pack/styles.json", "utf8")) as Styles;
      if (Object.keys(data).length === 370 && Object.keys(data).every(key => STYLE.test(key))) return data;
    } catch { /* first use or interrupted sync */ }
    return {};
  },
  install,
  ...exporter(),
});

export function registerMseRoutes(app: FastifyInstance, admin: (id: number) => boolean, engine: Omit<ReturnType<typeof builtIn>, "close"> & { close?: () => void } = builtIn()) {
  app.addHook("onClose", async () => { engine.close?.(); });
  const pending = new Set<number>();
  let tail = Promise.resolve();
  let catalog = engine.load();
  let syncing = false;
  let failed = false;

  app.get("/api/mse/styles", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!request.user) return reply.code(401).send({ error: "Sign in to view templates." });
    const styles = await catalog;
    return { enabled: engine.enabled, styles, canSync: admin(request.user.id), syncing, failed };
  });

  app.post("/api/mse/sync", async (request, reply) => {
    if (!request.user || !admin(request.user.id)) return reply.code(403).send({ error: "Only an administrator can add templates." });
    if (!engine.enabled) return reply.code(503).send({ error: "This server does not support the Magic pack." });
    if (Object.keys(await catalog).length) return { syncing: false };
    if (!syncing) {
      syncing = true;
      failed = false;
      void engine.install().then(async () => {
        const styles = await engine.load();
        if (!Object.keys(styles).length) throw new Error("Empty template list");
        catalog = Promise.resolve(styles);
      }).catch(() => {
        failed = true;
        app.log.warn("Full Magic Pack sync failed");
      }).finally(() => { syncing = false; });
    }
    return reply.code(202).send({ syncing: true });
  });

  app.post<{ Body: Input }>("/api/mse/render", { bodyLimit: 28 * 1024 * 1024 }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const owner = request.user?.id;
    if (owner == null) return reply.code(401).send({ error: "Sign in to render." });
    if (!engine.enabled) return reply.code(503).send({ error: "The MSE renderer is disabled." });
    const data = request.body;
    const style = data?.style;
    const styles = await catalog;
    if (typeof style !== "string" || !STYLE.test(style) || !Object.hasOwn(styles, style)) {
      return reply.code(400).send({ error: "This template is unavailable. Refresh the template list." });
    }
    if (pending.size >= 4 || pending.has(owner)) return reply.code(429).send({ error: "Waiting for another preview." });
    let job: string;
    try {
      const allowed = styles[style]!.options ?? {};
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
    // A single Wine prefix is shared by all accounts. Only one export runs at a time.
    pending.add(owner);
    const result = tail.then(() => {
      if (reply.raw.destroyed) throw new Error("Client disconnected");
      return engine.render(job);
    });
    tail = result.then(() => {}, () => {});
    try {
      const bytes = await result;
      if (bytes.subarray(0, 8).equals(PNG)) return { picture: "data:image/png;base64," + bytes.toString("base64") };
    } catch { /* Never expose paths or artwork in errors. */ }
    finally { pending.delete(owner); }
    return reply.code(502).send({ error: "Could not update this preview. Check the artwork and template or try again." });
  });
}
