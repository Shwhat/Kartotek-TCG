import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import Fastify from "fastify";
import { afterEach, expect, it } from "vitest";
import { ContractError, errorResponse, parseHostedIdentity } from "../../../../../packages/shared-contracts/dist/index.js";
import { registerAssets } from "./forge-assets.js";

const clean: (()=>Promise<void>)[] = [];
afterEach(async () => { for (const close of clean.splice(0)) await close(); });
function fixture() {
  const root = mkdtempSync(join(tmpdir(),"forge-assets-test-"));
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE users(public_id TEXT PRIMARY KEY); INSERT INTO users VALUES ('alice'),('bob')");
  const app = Fastify();
  let userId = "alice";
  app.addHook("onRequest", async request => {
    request.principal = { accountId:userId === "alice" ? 1 : 2, mustChange:false,
      identity:parseHostedIdentity({userId,displayName:userId,role:userId === "alice" ? "member" : "admin",authentication:"session"}) };
  });
  app.setErrorHandler((error,_,reply)=>{
    if (!(error instanceof ContractError)) throw error;
    const result = errorResponse(error.code,"test");
    reply.code(result.status).send(result.body);
  });
  registerAssets(app,db,root);
  clean.push(async()=>{ await app.close(); db.close(); rmSync(root,{recursive:true,force:true}); });
  return {app,db,root,actAs:(id:string)=>{userId=id;}};
}
function upload(xml = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><g><path fill="#abc" d="M0 0 L1 1 Z"/></g></svg>') {
  const bytes = Buffer.from(xml);
  return {metadata:{name:"sample.svg",contentType:"image/svg+xml",size:bytes.length,
    sha256:createHash("sha256").update(bytes).digest("hex")},base64:bytes.toString("base64"),rights:"Synthetic test fixture"};
}

it("isolates private immutable blobs even from administrators and detects damaged storage",async()=>{
  const {app,root,actAs} = fixture();
  const payload = upload();
  const result = await app.inject({method:"POST",url:"/assets",payload});
  expect(result.statusCode).toBe(200);
  const metadata = result.json(), url = "/assets/" + metadata.id;
  expect(metadata.provenance.rights).toBe(payload.rights);
  expect((await app.inject(url)).json()).toEqual({metadata,base64:payload.base64});
  expect((await app.inject("/assets")).json().items).toEqual([metadata]);
  actAs("bob");
  expect((await app.inject("/assets")).json().items).toEqual([]);
  expect((await app.inject(url)).statusCode).toBe(404);
  expect((await app.inject({method:"DELETE",url})).statusCode).toBe(404);
  actAs("alice");
  writeFileSync(join(root,metadata.id),Buffer.alloc(payload.metadata.size));
  expect((await app.inject(url)).statusCode).toBe(503);
  expect((await app.inject({method:"DELETE",url})).statusCode).toBe(204);
  expect((await app.inject(url)).statusCode).toBe(404);
});

it("rejects unsafe content and paths before staging, cleans blobs after failed metadata insert",async()=>{
  const {app,db,root} = fixture();
  const post = (payload:object) => app.inject({method:"POST",url:"/assets",payload});
  for(const xml of ["<svg><script/></svg>",'<svg onload="alert(1)"/>','<svg><path fill="url(x)"/></svg>',
    "<svg><use/></svg>","<svg><g></svg>","<!DOCTYPE svg><svg/>","not a font"]) {
    expect((await post(upload(xml))).statusCode).toBe(400);
  }
  for(const change of [{name:"../x"},{contentType:"font/ttf"},{sha256:"0".repeat(64)},{owner:"bob"}]) {
    expect((await post({...upload(),metadata:{...upload().metadata,...change}})).statusCode).toBe(400);
  }
  expect((await post({...upload(),metadata:{...upload().metadata,size:2097153}})).statusCode).toBe(413);
  expect(readdirSync(root)).toEqual([]);
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON forge_assets BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
  expect((await post(upload())).statusCode).toBe(503);
  expect(readdirSync(root)).toEqual([]);
  expect((await app.inject("/assets")).json().items).toEqual([]);
});
