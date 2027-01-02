import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import { openDatabase } from "./database.js";

it("uses both local faces, refuses network refresh and preserves the last valid scanner pair across restart", async () => {
  const dir = mkdtempSync(join(tmpdir(),"offline-"));
  const databasePath = join(dir,"test.db");
  const deny = vi.fn(async (): Promise<never> => { throw new Error("external"); });
  vi.stubGlobal("fetch",deny);
  vi.stubEnv("KARTOTEK_SCANNER_DIR",dir);
  const id = "00000000-0000-0000-0000-000000000001";
  const bytes = Buffer.alloc(1122,1);
  bytes[561] = 2;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const manifest = { schema:1, game:"mtg", precision:"int8", metric:"cosine", rows:2, bytes:bytes.length,
    model:"fixed-rgb-and-edge-grid-1", preprocessing:"rgb-box32-full-art10-13-90-54-v1", stride:561,
    modelDigest:"65b33d347d904628efb340637c212f7c0087990108b910d9fc20e34342bdf4da",
    preprocessingDigest:"7a46e886cd0b0493c0820b8886a18c090af2d9ea20d3fea296c23109a6dd9b65",
    dimensions:[256,256], calibration:"pilot-1", layout:"uuid-oracle-face-source-full-art",
    catalog:sha256,images:sha256,sha256,token:"private" };
  writeFileSync(join(dir,"scanner.json"),JSON.stringify(manifest));
  writeFileSync(join(dir,"scanner-"+sha256+".bin"),bytes);
  try {
    for (const first of [true,false]) {
      const db = openDatabase(databasePath);
      const app = await buildApp(db,dir,undefined,undefined,{requireSignIn:false,passwordIterations:1000,databasePath,fetcher:deny,notesFetcher:deny,mtgjsonSchedule:false});
      try {
        if (first) {
          const change = await app.inject({method:"PUT",url:"/api/admin/settings",payload:{offline:true}});
          expect(change.statusCode).toBe(200);
          db.prepare("INSERT INTO cards(id,oracle_id,name,type_line,set_code,set_name,collector_number,rarity,image_url,back_image_url) VALUES(?,?,'Test','Land','z','Z','1','common',?,?)")
            .run(id,id,...["front","back"].map(face => "https://cards.scryfall.io/normal/"+face+"/0/0/"+id+".jpg"));
          for (const face of ["front","back"]) {
            const folder = join(dir,"pictures","small",face,"0","0");
            mkdirSync(folder,{recursive:true});
            writeFileSync(join(folder,id+".jpg"),face);
          }
        }
        expect(app.serverSettings.get().offline).toBe(true);
        for (const face of ["front","back"]) {
          const image = await app.inject("/api/card-images/"+id+"?face="+face);
          expect(image.body).toBe(face);
          expect(image.headers["x-picture-size"]).toBe("small");
        }
        const absent = await app.inject("/pictures/normal/front/1/2/"+id+".jpg");
        expect(absent.headers.location).toBeUndefined();
        expect(absent.headers["x-picture-size"]).toBe("missing");
        expect((await app.inject("/api/scan/index")).json()).not.toHaveProperty("token");
        writeFileSync(join(dir,"scanner.json"),JSON.stringify({...manifest,sha256:"0".repeat(64)}));
        expect((await app.inject({method:"POST",url:"/api/admin/scanner-pack"})).statusCode).toBe(409);
        expect((await app.inject("/api/scan/index/"+sha256)).rawPayload).toEqual(bytes);
        for (const url of ["/api/rules/check","/api/catalog/update","/api/admin/mtgjson/update"])
          expect((await app.inject({method:"POST",url})).statusCode).toBe(409);
        expect(deny).not.toHaveBeenCalled();
      } finally { await app.close(); db.close(); }
    }
  } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); rmSync(dir,{recursive:true,force:true}); }
});

it("restores only printing facts and rolls back a truncated pack", async () => {
  const { exportFacts, importFacts } = await import("./reference-pack.js");
  const { readFileSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(),"pack-"));
  const file = join(dir,"facts");
  const source = openDatabase(join(dir,"source.db")), target = openDatabase(join(dir,"target.db"));
  try {
    const insert = source.prepare("INSERT INTO cards(id,oracle_id,name,type_line,set_code,set_name,collector_number,rarity,finishes,custom) VALUES(?,?,?,'Land','z','Z','1','common','nonfoil',?)");
    for (const custom of [0,1]) {
      const id = "00000000-0000-0000-0000-00000000000"+custom;
      insert.run(id,id,custom ? "personal" : "public",custom);
    }
    exportFacts(source,file);
    const saved = readFileSync(file);
    expect(saved.toString()).not.toContain("personal");
    writeFileSync(file,saved.subarray(0,saved.length-5));
    expect(() => importFacts(target,file)).toThrow();
    expect(target.prepare("SELECT count(*) n FROM cards").get()?.n).toBe(0);
    writeFileSync(file,saved.toString().replace("public","edited"));
    expect(() => importFacts(target,file)).toThrow();
    writeFileSync(file,saved);
    expect(importFacts(target,file).count).toBe(1);
    expect(target.prepare("SELECT name FROM cards").get()?.name).toBe("public");
  } finally { source.close(); target.close(); rmSync(dir,{recursive:true,force:true}); }
});
