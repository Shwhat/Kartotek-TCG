// Label sets: made and changed by one account, printed by all, kept out of card search and inside backups.
import { describe, expect, it } from "vitest";
import { server } from "./release-090.test.js";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const design = (text: string, picture: unknown = null) => ({ width: 67, height: 100, items: [{ type: "text", text }, { type: "picture", picture }] });

describe("label sets", () => {
  it("lets only the maker change a set, and everyone print from it", async () => {
    const { call, signUp } = await server();
    const ben = await signUp("ben");
    expect((await call("POST", "/api/label-sets", { name: " " })).statusCode).toBe(400);
    const set = (await call("POST", "/api/label-sets", { name: "Drawer one" })).json() as { id: string };
    const [first, second] = (await call("POST", `/api/label-sets/${set.id}/labels`, { labels: [{ name: "Burn", design: design("Burn") }, { name: "Zed", design: design("Zed") }] })).json() as Array<{ id: string }>;
    expect((await ben("GET", "/api/label-sets")).json()).toEqual([expect.objectContaining({ name: "Drawer one", ownerName: "ann", canEdit: false, labelCount: 2 })]);
    expect((await ben("PUT", `/api/labels/${first!.id}`, { name: "x", design: design("x") })).statusCode).toBe(403);
    expect((await ben("DELETE", `/api/label-sets/${set.id}`)).statusCode).toBe(403);
    expect((await call("PUT", `/api/labels/${first!.id}`, { name: "Fire", design: design("Fire") })).statusCode).toBe(200);
    for (const bad of [{}, { design: { width: 67, height: 100 } }, { design: { ...design("x"), width: 9000 } }, { design: design("x".repeat(70_000)) }]) {
      expect((await call("PUT", `/api/labels/${first!.id}`, bad)).statusCode).toBe(400);
    }
    // nothing of it is a card
    expect((await call("GET", "/api/cards?q=Fire")).json()).toEqual([]);
    expect((await call("GET", "/api/custom/sets")).json()).toEqual([]);

    // a label on the sheet follows its set; a copied one stays
    const lines = [{ id: "a", count: 3, labelId: first!.id }, { id: "b", count: 500, name: "Copy", design: design("Copy") }, { id: "c", count: 1, labelId: second!.id }];
    expect((await ben("PUT", "/api/label-sheet", { lines })).statusCode).toBe(200);
    expect((await call("GET", "/api/label-sheet")).json()).toEqual([]);
    await call("DELETE", `/api/labels/${second!.id}`);
    expect((await ben("GET", "/api/label-sheet")).json()).toEqual([
      expect.objectContaining({ id: "a", count: 3, name: "Fire", design: design("Fire") }), expect.objectContaining({ id: "b", count: 100, name: "Copy" }),
    ]);
    expect((await ben("PUT", "/api/label-sheet", { lines: [{ id: "a", count: 1 }] })).statusCode).toBe(400);
    expect((await call("DELETE", `/api/label-sets/${set.id}`)).statusCode).toBe(200);
    expect((await ben("GET", "/api/label-sheet")).json()).toHaveLength(1);
  });

  it("comes back from a backup with its pictures and print sheet", async () => {
    const first = await server();
    const art = (await first.call("POST", "/api/art", { name: "Dragon", picture: PNG })).json() as { id: string };
    const set = (await first.call("POST", "/api/label-sets", { name: "Drawer one" })).json() as { id: string };
    const made = design("Burn", { kind: "art", id: art.id, name: "Dragon" });
    const [label] = (await first.call("POST", `/api/label-sets/${set.id}/labels`, { labels: [{ name: "Burn", design: made }] })).json() as Array<{ id: string }>;
    await first.call("PUT", "/api/label-sheet", { lines: [{ id: "a", count: 2, labelId: label!.id }] });
    const backup = (await first.call("GET", "/api/backup")).body;
    const second = await server();
    // the same picture is there already, under another id
    const other = await second.signUp("ben");
    const there = (await other("POST", "/api/art", { name: "Mine", picture: PNG })).json() as { id: string };
    const headers = { "content-type": "application/vnd.mana-vault.backup+json" };
    for (let turn = 0; turn < 2; turn++) {
      expect((await second.call("POST", "/api/backup/restore", backup, headers)).statusCode).toBe(200);
      const sets = (await second.call("GET", "/api/label-sets")).json() as Array<{ id: string }>;
      expect(sets).toEqual([expect.objectContaining({ name: "Drawer one", canEdit: true, labelCount: 1 })]);
      const sheet = (await second.call("GET", "/api/label-sheet")).json();
      expect(sheet).toEqual([expect.objectContaining({ count: 2, name: "Burn", design: design("Burn", { kind: "art", id: there.id, name: "Dragon" }) })]);
    }
  });

  it("keeps 3D sets as a whole, without saving over a change made elsewhere", async () => {
    const { call, signUp } = await server();
    const ben = await signUp("ben");
    const solid = (kind: string, picture = PNG) => ({ doc: { kind, size: { w: 76, h: 100, t: 2 } }, picture });
    const paper = (await call("POST", "/api/label-sets", { name: "Paper" })).json() as { id: string; kind: string };
    const set = (await call("POST", "/api/label-sets", { name: "Solid", kind: "3d" })).json() as { id: string; kind: string };
    expect([paper.kind, set.kind]).toEqual(["paper", "3d"]);
    // each kind of set takes its own labels only
    expect((await call("POST", `/api/label-sets/${paper.id}/labels`, { labels: [{ name: "x", design: solid("label") }] })).statusCode).toBe(400);
    expect((await call("POST", `/api/label-sets/${set.id}/labels`, { labels: [{ name: "x", design: design("x") }] })).statusCode).toBe(400);
    expect((await call("GET", `/api/label-sets/${paper.id}/content`)).statusCode).toBe(404);

    const url = `/api/label-sets/${set.id}/content`;
    const { revision } = (await call("GET", url)).json() as { revision: number };
    const project = { library: { settings: { palette: [{ name: "Red", color: "#ff0000" }] } } };
    const saved = (await call("PUT", url, { name: "Solid two", revision, project, labels: [{ name: "One", design: solid("label") }, { id: "made-up", name: "Two", design: solid("divider", "javascript:x") }] })).json() as { revision: number; ids: string[] };
    expect(saved.ids[1]).not.toBe("made-up");
    expect((await call("GET", url)).json()).toMatchObject({ name: "Solid two", kind: "3d", revision: saved.revision, project, labels: [{ id: saved.ids[0], name: "One", design: solid("label") }, { name: "Two", design: solid("divider", "") }] });
    expect((await ben("GET", url)).json()).toMatchObject({ canEdit: false });
    expect((await ben("PUT", url, { name: "x", revision: saved.revision, project, labels: [{ name: "x", design: solid("label") }] })).statusCode).toBe(403);
    expect((await call("PUT", url, { name: "x", revision, project, labels: [{ name: "x", design: solid("label") }] })).statusCode).toBe(409);
    expect((await call("PUT", url, { name: "x", revision: saved.revision, project, labels: [{ name: "x", design: solid("drawers") }] })).statusCode).toBe(400);

    // a label that stays in the set keeps its line on the print sheet
    await ben("PUT", "/api/label-sheet", { lines: [{ id: "a", count: 4, labelId: saved.ids[0] }, { id: "b", count: 1, labelId: saved.ids[1] }] });
    const next = (await call("PUT", url, { name: "Solid", revision: saved.revision, project, labels: [{ name: "New", design: solid("label") }, { id: saved.ids[0], name: "First", design: solid("label") }] })).json() as { ids: string[] };
    expect(next.ids[1]).toBe(saved.ids[0]);
    expect((await ben("GET", "/api/label-sheet")).json()).toEqual([{ id: "a", count: 4, labelId: saved.ids[0], setId: set.id, kind: "3d", name: "First", design: solid("label") }]);
    // a change of one label counts as a change of the set
    const before = (await call("GET", url)).json() as { revision: number };
    await call("DELETE", `/api/labels/${next.ids[0]}`);
    expect(((await call("GET", url)).json() as { revision: number }).revision).toBeGreaterThan(before.revision);

    const backup = (await call("GET", "/api/backup")).body;
    const other = await server();
    expect((await other.call("POST", "/api/backup/restore", backup, { "content-type": "application/vnd.mana-vault.backup+json" })).statusCode).toBe(200);
    expect((await other.call("GET", url)).json()).toMatchObject({ kind: "3d", project, labels: [{ id: saved.ids[0], name: "First", design: solid("label") }] });
  });
});
