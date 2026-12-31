import Fastify from "fastify";
import { expect, it, vi } from "vitest";
import { registerMseRoutes } from "./mse-render.js";

const style = "magic-sample.mse-style";
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const styles = { [style]: { options: { tint: ["gold"] }, preview: "data:image/png;base64," + png } };

function setup(installed = false) {
  const api = Fastify();
  api.addHook("onRequest", async request => {
    Object.assign(request, { user: { id: Number(request.headers.account ?? 2) } });
  });
  const engine = {
    enabled: true,
    load: async () => installed ? styles : {},
    install: vi.fn(async () => { installed = true; return Buffer.alloc(0); }),
    render: vi.fn(async (_job: string) => Buffer.from(png, "base64")),
  };
  registerMseRoutes(api, id => id === 1, engine);
  const sync = (account: string) => api.inject({ method: "POST", url: "/api/mse/sync", headers: { account } });
  const list = async (account: string) => (await api.inject({ url: "/api/mse/styles", headers: { account } })).json();
  return { api, engine, sync, list };
}

it("syncs once for everyone and serves previews to another account without rendering", async () => {
  const { api, engine, sync, list } = setup();
  try {
    expect((await sync("2")).statusCode).toBe(403);
    expect((await list("1")).canSync).toBe(true);
    expect((await sync("1")).statusCode).toBe(202);
    await vi.waitFor(async () => expect((await list("2")).styles).toEqual(styles));
    expect((await list("2")).canSync).toBe(false);
    expect((await list("1")).styles).toEqual(styles);
    await sync("1");
    expect(engine.install).toHaveBeenCalledTimes(1);
    expect(engine.render).not.toHaveBeenCalled();
  } finally { await api.close(); }
});

it("recovers from a failed sync", async () => {
  const { api, engine, sync, list } = setup();
  try {
    engine.install.mockRejectedValueOnce(new Error("offline"));
    await sync("1");
    await vi.waitFor(async () => expect((await list("1")).failed).toBe(true));
    await sync("1");
    await vi.waitFor(async () => expect((await list("2")).styles).toEqual(styles));
  } finally { await api.close(); }
});

it("validates fields and styles, limits work and returns exact PNG bytes", async () => {
  const { api, engine } = setup(true);
  try {
    const submit = (value: string, options = {}) => api.inject({ method: "POST", url: "/api/mse/render",
      payload: { style: value, options, face: { name: "Dawn", typeLine: "Land", ignored: "extra" } } });
    expect((await submit("../" + style)).statusCode).toBe(400);
    expect((await submit("magic-unknown.mse-style")).statusCode).toBe(400);
    expect((await submit(style, { arbitrary: "value" })).statusCode).toBe(400);
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    engine.render.mockImplementationOnce(async () => { await wait; return Buffer.from(png, "base64"); });
    const result = submit(style).then(response => response.json());
    await vi.waitFor(() => expect(engine.render).toHaveBeenCalledTimes(1));
    expect((await submit(style)).statusCode).toBe(429);
    const input = JSON.parse(engine.render.mock.calls[0]![0]);
    expect(input.face.name).toBe("Dawn");
    expect(input.face.ignored).toBeUndefined();
    release();
    expect(await result).toEqual({ picture: "data:image/png;base64," + png });
    expect(engine.install).not.toHaveBeenCalled();
  } finally { await api.close(); }
});
