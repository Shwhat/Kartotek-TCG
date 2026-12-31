import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import Fastify from "fastify";
import { expect, it } from "vitest";
import { registerMseRoutes } from "./mse-render.js";

it("only queues installed styles, bounds concurrent renders and returns exact PNG bytes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mse-"));
  const api = Fastify();
  try {
    api.addHook("onRequest", async request => { Object.assign(request, { user: { id: 1 } }); });
    registerMseRoutes(api, directory);
    const style = "magic-sample.mse-style";
    const submit = (value: string) => api.inject({ method: "POST", url: "/api/mse/render",
      payload: { style: value, face: { name: "Dawn", typeLine: "Land", ignored: "extra" } } });
    expect((await submit(style)).statusCode).toBe(400);
    await writeFile(join(directory, "styles.json"), JSON.stringify({ [style]: { name: "Sample" } }));
    expect((await submit("../" + style)).statusCode).toBe(400);
    expect((await api.inject({ method: "POST", url: "/api/mse/render",
      payload: { style, face: { name: "Dawn" }, options: { arbitrary: "value" } } })).statusCode).toBe(400);
    const result = submit(style).then(response => response.json());
    let job: string | undefined;
    for (let i = 0; i < 100 && !job; i++) {
      await delay(10);
      job = (await readdir(directory)).find(path => path.endsWith(".job"));
    }
    expect(job).toBeTruthy();
    const input = JSON.parse(await readFile(join(directory, job!), "utf8"));
    expect(input.face.name).toBe("Dawn");
    expect(input.face.ignored).toBeUndefined();
    expect((await submit(style)).statusCode).toBe(429);
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    await writeFile(join(directory, job!.replace(".job", ".png")), Buffer.from(png, "base64"));
    expect(await result).toEqual({ picture: "data:image/png;base64," + png });
    expect(await readdir(directory)).toEqual(["styles.json"]);
  } finally {
    await api.close();
    await rm(directory, { recursive: true, force: true });
  }
});
