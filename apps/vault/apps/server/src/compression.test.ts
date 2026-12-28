// Large JSON answers are compressed for whoever accepts it, and everything else is sent as it is.
import { gunzipSync } from "node:zlib";
import Fastify from "fastify";
import { expect, it } from "vitest";
import { registerCompression } from "./compression.js";

const cards = Array.from({ length: 500 }, (_, index) => ({ id: index, name: `Card é ${index}` }));

async function server() {
  const app = Fastify();
  app.addHook("onSend", async (_request, _reply, payload) => (typeof payload === "string" ? payload.split("Card").join("Picture") : payload));
  registerCompression(app);
  app.get("/cards", async (_request, reply) => { reply.header("vary", "Origin"); return cards; });
  app.get("/small", async () => ({ ok: true }));
  app.get("/ready", async (_request, reply) => reply.header("content-encoding", "gzip").type("application/json").send("x".repeat(9000)));
  app.get("/page", async (_request, reply) => reply.type("text/html").send("x".repeat(9000)));
  return app;
}
const accepts = (value: string) => ({ "accept-encoding": value });

it("compresses a large JSON answer after other hooks changed it", async () => {
  const app = await server();
  const answer = await app.inject({ url: "/cards", headers: accepts("gzip, deflate, br") });
  expect(answer.headers["content-encoding"]).toBe("gzip");
  expect(answer.headers.vary).toBe("Origin, Accept-Encoding");
  expect(Number(answer.headers["content-length"])).toBe(answer.rawPayload.length);
  expect((JSON.parse(gunzipSync(answer.rawPayload).toString()) as typeof cards)[7]!.name).toBe("Picture é 7");
  await app.close();
});

it("leaves other answers alone", async () => {
  const app = await server();
  for (const headers of [{}, accepts("br"), accepts("gzip;q=0, br")]) {
    const answer = await app.inject({ url: "/cards", headers });
    expect(answer.headers["content-encoding"]).toBeUndefined();
    expect(answer.json()).toHaveLength(500);
  }
  expect((await app.inject({ url: "/small", headers: accepts("gzip") })).json()).toEqual({ ok: true });
  expect((await app.inject({ url: "/ready", headers: accepts("gzip") })).payload).toBe("x".repeat(9000));
  expect((await app.inject({ url: "/page", headers: accepts("gzip") })).headers["content-encoding"]).toBeUndefined();
  await app.close();
});
