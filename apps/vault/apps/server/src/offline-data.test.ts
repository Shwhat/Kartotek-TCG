import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, it, vi } from "vitest";
import { openDatabase } from "./database.js";
import { importAllPrintings } from "./mtgjson.js";
import { deckList, saveDeckList } from "./sealed.js";
import { buildApp } from "./app.js";

it("opens unseen precons after restart without outbound requests or partial writes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "precons-"));
  const path = join(dir, "catalog.db");
  const source = join(dir, "printings.gz");
  const deny = vi.fn(async (): Promise<Response> => { throw new Error("external request"); });
  vi.stubGlobal("fetch", deny);
  let db = openDatabase(path);
  try {
    db.exec("INSERT INTO cards(id,oracle_id,name,type_line,set_code,set_name,collector_number,rarity,finishes) VALUES ('card','oracle','Test','Land','z','Z','1','common','foil,nonfoil')");
    const data = ["A","B","C"].map(code => ({ code, name: "Twin", fileName: "Twin_"+code }));
    saveDeckList(db, { data });
    const line = { uuid: "u", count: 1 };
    const install = async (count: number) => {
      writeFileSync(source, gzipSync(JSON.stringify({ data: {
        A: { decks: [{ code: "A", name: "Twin", mainBoard: [{ ...line, count, isFoil: true }],
          commander: [line], sideBoard: [line], displayCommander: [line], planes: [line], schemes: [line] }] },
        B: { decks: [{ code: "B", name: "Twin", mainBoard: [line] }] },
        C: { decks: [{ code: "C", name: "Twin", mainBoard: [line, { uuid: "unknown", count: 2 }] }] },
        Z: { cards: [{ uuid: "u", identifiers: { scryfallId: "card" } }] },
      } })));
      await importAllPrintings(db, source);
    };
    await install(2);
    await install(3);
    await install(3);
    db.close();
    db = openDatabase(path);
    const app = await buildApp(db, dir, undefined, undefined, { databasePath: path, requireSignIn: false, pictureDownloads: false, mtgjsonSchedule: false, fetcher: deny });
    try {
      const make = (code: string) => app.inject({ method: "POST", url: "/api/precons/deck", payload: { code, name: "Twin" } });
      expect((await make("A")).json()).toMatchObject({ cards: 5, missing: 0 });
      expect((await deckList(db,"A","Twin"))?.list.map(x => x.zone)).toEqual(["commander","main","sideboard","planes","schemes","displayCommander"]);
      expect(db.prepare("SELECT printing_id,quantity,finish FROM deck_cards WHERE zone='main'").get()).toMatchObject({ printing_id:"card", quantity:3, finish:1 });
      expect((await make("B")).json()).toMatchObject({ cards: 1 });
      expect((await make("C")).statusCode).toBe(409);
      expect((await make("D")).statusCode).toBe(404);
      expect(db.prepare("SELECT count(*) n FROM decks").get()?.n).toBe(2);
      const collectionId = (await app.inject({ method: "POST", url: "/api/collections", payload: { name: "Test" } })).json().id;
      const add = (code: string) => app.inject({ method: "POST", url: "/api/precons/collection", payload: { collectionId, name: "Twin", code } });
      expect((await add("C")).statusCode).toBe(409);
      expect((await add("A")).json()).toMatchObject({ cards: 7 });
      expect(db.prepare("SELECT sum(quantity) n FROM collection_cards").get()?.n).toBe(7);
      await install(0);
      expect((await deckList(db,"A","Twin"))?.list[1]?.count).toBe(3);
      expect(db.prepare("SELECT sum(quantity) n FROM collection_cards").get()?.n).toBe(7);
      expect(deny).not.toHaveBeenCalled();
    } finally { await app.close(); }
  } finally {
    vi.unstubAllGlobals();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
