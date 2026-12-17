import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect } from "vitest";
import { applyPendingRestore } from "./admin.js";
import { buildApp } from "./app.js";

it("isolates private projects, receipts and preferences and restores a quiescent WAL snapshot with blobs", async () => {
  const root = mkdtempSync(join(tmpdir(),"forge-test-"));
  const file = join(root,"test.sqlite"), restored = join(root,"restored.sqlite");
  const start = async (databasePath:string) => {
    const db = new DatabaseSync(databasePath);
    const web = join(root,"web");
    mkdirSync(web,{recursive:true});
    const app = await buildApp(db,web,undefined,undefined,{databasePath,passwordIterations:1000,
      pictureDownloads:false,mtgjsonSchedule:false,bootstrapToken:"TEST_BOOTSTRAP_123456789012345678901234"});
    return {app,db};
  };
  let {app,db} = await start(file);
  const call = (cookie:string,url:string,method:"GET"|"POST"|"PATCH"|"DELETE"="GET",payload?:object) =>
    app.inject({url,method,headers:{cookie,"x-mana-vault":"1"},payload});
  const signup = async (name:string,invite:string) => String((await call("","/api/signup","POST",
    {name,invite,password:"synthetic fixture"})).headers["set-cookie"]).split(";")[0]!;
  try {
    const admin = await signup("alice","TEST_BOOTSTRAP_123456789012345678901234");
    const user = await signup("bobby",(await call(admin,"/api/admin/invites","POST",{note:"test"})).json().code);
    const designs = "/api/v1/designs", prefs = "/api/v1/prefs/forge", assets = "/api/v1/assets";
    const doc = {kind:"label",size:{w:76,h:100,t:1}};
    const design = {kind:"project",schemaVersion:1,units:"mm",name:"Test",
      parameters:{schema:1,active:"label",tabs:{label:{doc}},lists:{}}};
    const create = {operation:"create",idempotencyKey:"one",design};
    expect((await call("",designs)).statusCode).toBe(401);
    expect((await call(user,designs,"POST",{...create,owner:"forged"})).statusCode).toBe(400);
    doc.size.w = -1;
    expect((await call(user,designs,"POST",create)).statusCode).toBe(400);
    doc.size.w = 76;
    const response = await call(user,designs,"POST",create);
    expect(response.statusCode,response.body).toBe(200);
    const saved = response.json(), path = designs+"/"+saved.id;
    expect((await call(user,designs,"POST",create)).json()).toEqual(saved);
    design.name = "Edited";
    expect((await call(user,designs,"POST",create)).statusCode).toBe(409);
    const update = {...create,operation:"update",id:saved.id,expectedRevision:saved.revision,idempotencyKey:"two"};
    expect((await call(admin,designs)).json().items).toEqual([]);
    expect((await call(admin,path)).statusCode).toBe(404);
    expect((await call(admin,path,"PATCH",update)).statusCode).toBe(404);
    const results = await Promise.all(["two","three"].map(idempotencyKey=>call(user,path,"PATCH",{...update,idempotencyKey})));
    expect(results.map(r=>r.statusCode).sort()).toEqual([200,409]);
    const latest = results.find(r=>r.statusCode===200)!.json();
    const page = (await call(user,designs+"?limit=1")).json();
    expect(page.items[0].id).toBe(saved.id);
    expect(page.items[0].parameters).toBeUndefined();
    const patch = {changes:{guides:false},expectedRevision:(await call(user,prefs)).json().revision};
    expect((await call(user,prefs,"PATCH",patch)).json().guides).toBe(false);
    expect((await call(user,prefs,"PATCH",patch)).statusCode).toBe(409);
    expect((await call(admin,prefs)).json().guides).toBe(true);
    const svg = Buffer.from('<svg><path d="M0 0L1 1"/></svg>');
    const asset = (await call(user,assets,"POST",{metadata:{name:"Shape",contentType:"image/svg+xml",size:svg.length,
      sha256:createHash("sha256").update(svg).digest("hex")},base64:svg.toString("base64"),rights:"Synthetic test"})).json();
    const assetPath = assets+"/"+asset.id;
    expect((await call(admin,assetPath)).statusCode).toBe(404);
    expect(db.prepare("PRAGMA journal_mode").get()?.journal_mode).toBe("wal");
    const snapshot = await call(admin,"/api/admin/backups","POST",{});
    expect(snapshot.statusCode,snapshot.body).toBe(200);
    const download = await call(admin,"/api/admin/backups/"+snapshot.json().name);
    expect(download.statusCode).toBe(200);
    const stage = await call(admin,"/api/admin/restore?from="+snapshot.json().name,"POST",{});
    expect(stage.statusCode,stage.body).toBe(200);
    await app.close(); db.close();
    const {renameSync} = await import("node:fs");
    renameSync(file+".restore",restored+".restore");
    expect(applyPendingRestore(restored)).toBe(true);
    ({app,db} = await start(restored));
    expect(db.prepare("PRAGMA integrity_check").get()?.integrity_check).toBe("ok");
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect((await call(user,assetPath)).json().base64).toBe(svg.toString("base64"));
    expect((await call(user,path)).json()).toEqual(latest);
    const del = {id:saved.id,expectedRevision:latest.revision};
    expect((await call(admin,path,"DELETE",del)).statusCode).toBe(404);
    expect((await call(user,path,"DELETE",del)).statusCode).toBe(204);
    expect((await call(user,path)).statusCode).toBe(404);
  } finally {
    await app.close(); db.close(); rmSync(root,{recursive:true,force:true});
  }
});
