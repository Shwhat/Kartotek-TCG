import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { buildApp, type AppOptions } from "./app.js";
import { canAccessResource, resolvePrincipal, type ResourcePolicy } from "./identity.js";
import { AuthStore } from "./auth.js";
import { cardInsertStatement } from "./database.js";
import { initializeNotes } from "./notes.js";
import { parseHostedIdentity } from "../../../../../packages/shared-contracts/dist/index.js";

const clean: Array<() => Promise<void>> = [];
afterEach(async () => { for (const close of clean.splice(0)) await close(); });
const setupCode = "SYNTHETIC_TEST_BOOTSTRAP_CODE_0123456789";
const guard = {"x-mana-vault":"1","content-type":"application/json"};
const cookieOf = (r: {headers: Record<string, unknown>}) => String(r.headers["set-cookie"] ?? "").split(";")[0]!;
async function setup(options: AppOptions = {}) {
  const root = await mkdtemp(join(tmpdir(),"kartotek-identity-"));
  await writeFile(join(root,"index.html"),"<!doctype html><title>App</title>");
  await writeFile(join(root,"login.html"),"<!doctype html><title>Login</title>");
  const db = new DatabaseSync(":memory:");
  const app = await buildApp(db,root,undefined,undefined,{passwordIterations:1000,pictureDownloads:false,mtgjsonSchedule:false,bootstrapToken:setupCode,...options});
  clean.push(async()=>{await app.close();db.close();await rm(root,{recursive:true,force:true});});
  const signup=(name:string,invite?:string)=>app.inject({method:"POST",url:"/api/signup",headers:guard,payload:{name,password:"correct horse",invite}});
  const me=(cookie:string)=>app.inject({method:"GET",url:"/api/v1/me",headers:{cookie}});
  return {db,app,signup,me};
}
it("requires explicit initial setup and serializes competing first-admin requests", async()=>{
  const {db,app,signup,me}=await setup();
  expect((await app.inject("/api/config")).json().signupMode).toBe("invite");
  expect((await signup("alice")).statusCode).toBe(403);
  expect((await signup("alice","wrong")).statusCode).toBe(403);
  const results=await Promise.all([signup("alice",setupCode),signup("bobby",setupCode)]);
  expect(results.map(r=>r.statusCode).sort()).toEqual([200,403]);
  expect(db.prepare("SELECT COUNT(*) AS n FROM users").get()?.n).toBe(1);
  const winner=results.find(r=>r.statusCode===200)!;
  expect(parseHostedIdentity((await me(cookieOf(winner))).json()).role).toBe("admin");
  expect((await signup("third",setupCode)).statusCode).toBe(403);
  expect(db.prepare("SELECT detail FROM activity WHERE kind='Account created'").get()?.detail).toBe("Initial setup");
});
it("fails closed on an unconfigured fresh instance",async()=>{
  const {app,signup}=await setup({bootstrapToken:undefined});
  expect((await app.inject("/api/config")).json().signupMode).toBe("closed");
  expect((await signup("alice")).statusCode).toBe(403);
});
it("consumes invites once and separates member, admin and private resources",async()=>{
  const {db,app,signup,me}=await setup();
  const admin=cookieOf(await signup("alice",setupCode));
  expect((await signup("bobby")).statusCode).toBe(403);
  const invitation=await app.inject({method:"POST",url:"/api/admin/invites",headers:{...guard,cookie:admin},payload:{note:"fixture"}});
  expect(invitation.statusCode).toBe(200);
  const code=invitation.json().code as string;
  const second=await signup("bobby",code);
  expect(second.statusCode).toBe(200);
  expect((await signup("carol",code)).statusCode).toBe(403);
  const member=cookieOf(second);
  const a=parseHostedIdentity((await me(admin)).json()), b=parseHostedIdentity((await me(member)).json());
  expect(a.role).toBe("admin");expect(b.role).toBe("member");expect(a.userId).not.toBe(b.userId);
  const id=String(db.prepare("SELECT id FROM collections WHERE owner_id=?").get(second.json().id)?.id);
  expect((await app.inject({url:"/api/collections/"+id,headers:{cookie:admin}})).statusCode).toBe(404);
  expect((await app.inject({url:"/api/collections/"+id,headers:{cookie:member}})).statusCode).toBe(200);
  expect((await app.inject({url:"/api/admin/accounts",headers:{cookie:member}})).statusCode).toBe(403);
  const pa=resolvePrincipal(db,1,"session"),pb=resolvePrincipal(db,second.json().id,"session");
  const privateResource:ResourcePolicy={ownerId:b.userId,scope:"private",grants:[{userId:a.userId,role:"editor"}]};
  expect(canAccessResource(pa,privateResource,"read")).toBe(false);
  expect(canAccessResource(pb,privateResource,"write")).toBe(true);
  expect(canAccessResource(null,privateResource,"read")).toBe(false);
  expect(canAccessResource(pa,{...privateResource,scope:"shared"},"write")).toBe(true);
  expect(canAccessResource(pa,{...privateResource,scope:"shared"},"delete")).toBe(false);
  expect(canAccessResource(pa,{...privateResource,scope:"shared",grants:[]},"read")).toBe(false);
  expect(canAccessResource(pa,{...privateResource,scope:"shared",grants:[{userId:a.userId,role:"viewer"}]},"write")).toBe(false);
  expect(JSON.stringify(db.prepare("SELECT detail FROM activity").all())).not.toContain(code);
});
it("does not trust forged identities, malformed cookies, origins or forwarded TLS headers",async()=>{
  const {app,signup,me}=await setup();
  const first=await app.inject({method:"POST",url:"/api/signup",headers:{...guard,"x-forwarded-proto":"https"},payload:{name:"alice",password:"correct horse",invite:setupCode}});
  expect(first.statusCode).toBe(200);
  expect(String(first.headers["set-cookie"])).not.toContain("Secure");
  const cookie=cookieOf(first);
  const forged=await app.inject({url:"/api/v1/me",headers:{"x-user-id":"1","x-role":"admin"}});
  expect(forged.statusCode).toBe(401);expect(forged.json().code).toBe("UNAUTHENTICATED");
  expect((await me("mana_vault_session=%ZZ")).statusCode).toBe(401);
  expect((await me(cookie+"; "+cookie)).statusCode).toBe(401);
  expect((await app.inject({url:"/api/v1/me",headers:{cookie,authorization:"Bearer invalid"}})).statusCode).toBe(401);
  expect((await app.inject({method:"PUT",url:"/api/prefs",headers:{...guard,cookie,origin:"https://evil.invalid"},payload:{theme:"dark"}})).statusCode).toBe(403);
  expect((await app.inject({url:"/api/v1/me",headers:{cookie,origin:"https://localhost"}})).statusCode).toBe(403);
  expect((await me(cookie)).statusCode).toBe(200);
  void signup;
});
it("uses one opaque identity across session and device; rejects URL tokens, expiry and revocation",async()=>{
  const {db,app,signup,me}=await setup();
  const cookie=cookieOf(await signup("alice",setupCode));
  const id=parseHostedIdentity((await me(cookie)).json()).userId;
  const enroll=await app.inject({method:"POST",url:"/api/devices",headers:guard,payload:{name:"alice",password:"correct horse",device:"fixture"}});
  expect(enroll.statusCode).toBe(200);
  const device=enroll.json(), authorization="Bearer "+device.token;
  const dev=await app.inject({url:"/api/v1/me",headers:{authorization,origin:"https://localhost"}});
  expect(dev.statusCode).toBe(200);expect(dev.json()).toMatchObject({userId:id,authentication:"device"});
  expect((await app.inject({url:"/api/events?device="+device.token})).statusCode).toBe(400);
  db.prepare("UPDATE devices SET expires_at=0 WHERE id=?").run(device.device);
  expect((await app.inject({url:"/api/v1/me",headers:{authorization}})).statusCode).toBe(401);
  db.prepare("UPDATE devices SET expires_at=? WHERE id=?").run(Date.now()+60000,device.device);
  expect((await app.inject({method:"DELETE",url:"/api/devices/"+device.device,headers:{"x-mana-vault":"1",cookie}})).statusCode).toBe(200);
  expect((await app.inject({url:"/api/v1/me",headers:{authorization}})).statusCode).toBe(401);
  await app.inject({method:"POST",url:"/api/logout",headers:{...guard,cookie},payload:{}});
  expect((await me(cookie)).statusCode).toBe(401);
});
it("rolls back invite consumption when account initialization fails",async()=>{
  const {db,app,signup}=await setup();
  const admin=cookieOf(await signup("alice",setupCode));
  const inv=await app.inject({method:"POST",url:"/api/admin/invites",headers:{...guard,cookie:admin},payload:{}});
  const code=inv.json().code as string;
  db.exec("CREATE TRIGGER synthetic_collection_failure BEFORE INSERT ON collections BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
  expect((await signup("bobby",code)).statusCode).toBe(500);
  expect(db.prepare("SELECT used_by FROM invites WHERE code=?").get(code)?.used_by).toBeNull();
  expect(db.prepare("SELECT COUNT(*) AS n FROM users").get()?.n).toBe(1);
  db.exec("DROP TRIGGER synthetic_collection_failure");
  expect((await signup("bobby",code)).statusCode).toBe(200);
});
it("does not silently elevate a member if no admin remains",()=>{
  const db=new DatabaseSync(":memory:");
  try {const auth=new AuthStore(db,1000);auth.addUser("alice","correct horse");const b=auth.addUser("bobby","correct horse")!;
    db.exec("UPDATE users SET is_admin=0");new AuthStore(db,1000);const c=auth.addUser("carol","correct horse")!;
    expect(resolvePrincipal(db,b.id,"session")?.identity.role).toBe("member");expect(resolvePrincipal(db,c.id,"session")?.identity.role).toBe("member");
  } finally {db.close();}
});

it("denies data and device enrollment with temporary passwords, then permits password change",async()=>{
  const {app,signup}=await setup();
  const admin=cookieOf(await signup("alice",setupCode));
  const created=await app.inject({method:"POST",url:"/api/admin/accounts",headers:{...guard,cookie:admin},payload:{name:"bobby",password:"temporary password"}});
  expect(created.statusCode).toBe(200);
  const login=await app.inject({method:"POST",url:"/api/login",headers:guard,payload:{name:"bobby",password:"temporary password"}});
  expect(login.statusCode).toBe(200);
  const cookie=cookieOf(login);
  expect((await app.inject({url:"/api/me",headers:{cookie}})).json().mustChange).toBe(true);
  expect((await app.inject({url:"/api/collections",headers:{cookie}})).statusCode).toBe(403);
  const prefs = await app.inject({url:"/api/prefs",headers:{cookie}});
  expect(prefs.statusCode).toBe(200); expect(prefs.json()).toEqual({});
  expect((await app.inject({method:"PUT",url:"/api/prefs",headers:{...guard,cookie},payload:{theme:"dark"}})).statusCode).toBe(403);
  expect((await app.inject({method:"POST",url:"/api/devices",headers:guard,payload:{name:"bobby",password:"temporary password"}})).statusCode).toBe(403);
  const changed=await app.inject({method:"POST",url:"/api/password",headers:{...guard,cookie},payload:{old:"temporary password",new:"replacement password"}});
  expect(changed.statusCode).toBe(200);
  expect((await app.inject({url:"/api/collections",headers:{cookie:cookieOf(changed)}})).statusCode).toBe(200);
});
it("revalidates a live bearer stream before delivering data after revocation",async()=>{
  const {db,app,signup}=await setup();
  const first=await signup("alice",setupCode);
  const userId=first.json().id as number;
  const enrolled=await app.inject({method:"POST",url:"/api/devices",headers:guard,payload:{name:"alice",password:"correct horse",device:"fixture"}});
  expect(enrolled.statusCode).toBe(200);
  const device=enrolled.json();
  const address=await app.listen({host:"127.0.0.1",port:0});
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),4000);
  let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  try {
    const response=await fetch(address+"/api/events?client=fixture",{headers:{Authorization:"Bearer "+device.token},signal:controller.signal});
    expect(response.status).toBe(200);
    reader=response.body!.getReader();
    let initial="";const decoder=new TextDecoder();
    while(!initial.includes("event: hello")) {const chunk=await reader.read();if(chunk.done)throw Error("stream closed early");initial+=decoder.decode(chunk.value,{stream:true});}
    expect(app.events.count).toBe(1);
    db.prepare("DELETE FROM devices WHERE id=?").run(device.device);
    app.events.publish(userId,["library"],null);
    let rest="";
    for(;;){const chunk=await reader.read();if(chunk.done)break;rest+=decoder.decode(chunk.value,{stream:true});}
    expect(rest).not.toContain("event: change");
  }finally {clearTimeout(timer);controller.abort();await reader?.cancel().catch(()=>undefined);}
});

it("opens nothing with only a link, except the sign-in page and a shared trade binder", async () => {
  const {db, app, signup} = await setup();
  const alice = cookieOf(await signup("alice", setupCode));
  const as = (cookie: string, method: "GET" | "POST" | "PUT", url: string, payload?: object) => app.inject({method, url, headers:{...(method === "GET" ? {} : guard), ...(cookie ? {cookie} : {})}, ...(payload ? {payload} : {})});
  const routes = app.printRoutes({commonPrefix:false, includeHooks:false});
  const open: string[] = [];
  const stack: string[] = [];
  let count = 0;
  for (const line of routes.split("\n")) {
    const match = /^((?:[│ ] {3})*)[├└]── (.*?)(?: \(([A-Z, ]+)\))?$/.exec(line);
    if (!match) continue;
    const depth = match[1]!.length / 4;
    stack.length = depth;
    stack[depth] = match[2]!;
    if (!match[3]?.split(", ").includes("GET")) continue;
    count += 1;
    const path = stack.join("").replace(/:[A-Za-z]+/g, "00000000-0000-4000-8000-000000000000").replace("*", "normal/front/0/0/00000000-0000-4000-8000-000000000000.jpg");
    const response = await as("", "GET", path);
    if (response.statusCode !== 401 && !(response.statusCode === 302 && String(response.headers.location).startsWith("/login"))) open.push(path);
  }
  expect(count).toBeGreaterThan(100);
  expect(open.sort()).toEqual(["/api/config", "/api/health", "/login", "/login.html", "/share/00000000-0000-4000-8000-000000000000"]);

  // a Wiki picture: the account that added it, and whoever can read a page with it
  const bobby = cookieOf(await signup("bobby", (await as(alice, "POST", "/api/admin/invites", {})).json().code));
  const page = (await as(alice, "POST", "/api/notes/pages", {title:"Private"})).json().id as string;
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const picture = (await as(alice, "POST", "/api/notes/files", {pageId:page, name:"a.png", type:"image/png", data:png})).json().url as string;
  const status = async (cookie: string) => (await as(cookie, "GET", picture)).statusCode;
  const shown = await as(alice, "GET", picture);
  expect(shown.statusCode).toBe(200);
  expect(shown.headers.vary).toContain("Cookie");
  expect(await status("")).toBe(401);
  expect(await status(bobby)).toBe(404);
  // writing the address into a page of one's own does not open the picture
  await as(bobby, "POST", "/api/notes/pages", {title:"Mine", body:`![x](${picture})`});
  expect(await status(bobby)).toBe(404);
  // a page of a shared deck that shows it does, for as long as the deck is shared
  const deck = (await as(alice, "POST", "/api/decks", {name:"Shared", format:"commander"})).json().id as string;
  const shared = await as(alice, "POST", "/api/notes/pages", {title:"Primer", kind:"deck", itemId:deck, body:`![x](${picture})`});
  expect(shared.statusCode).toBe(201);
  expect(await status(bobby)).toBe(404);
  const id = Number(db.prepare("SELECT id FROM users WHERE name = 'bobby'").get()!.id);
  db.prepare("INSERT INTO members (kind, item_id, user_id) VALUES ('deck', ?, ?)").run(deck, id);
  expect(await status(bobby)).toBe(200);
  db.prepare("DELETE FROM members WHERE user_id = ?").run(id);
  expect(await status(bobby)).toBe(404);

  // databases from before note_file_pages keep showing the pictures their pages have
  db.prepare("INSERT INTO members (kind, item_id, user_id) VALUES ('deck', ?, ?)").run(deck, id);
  db.exec("DROP TABLE note_file_pages");
  initializeNotes(db);
  expect(await status(bobby)).toBe(200);
});

it("says only the count, name, set and finish on a shared trade binder", async () => {
  const {db, app, signup} = await setup();
  const cookie = cookieOf(await signup("alice", setupCode));
  cardInsertStatement(db).run("c1", "o1", "Sol <Ring>", "", 1, "Artifact", "", "", "", "{}", "c21", "Commander 2021", "263x", "rare", "https://img/c1.jpg", "2021-04-23", "Artist");
  const collection = String(db.prepare("SELECT id FROM collections").get()!.id);
  const insert = db.prepare("INSERT INTO collection_cards (collection_id, card_id, foil, condition, language, quantity, trade) VALUES (?, 'c1', ?, ?, ?, 2, ?)");
  insert.run(collection, 0, "NM", "en", 1);
  insert.run(collection, 0, "HP", "de", 2);
  insert.run(collection, 1, "NM", "en", 1);
  const {token} = (await app.inject({method:"POST", url:"/api/trade-share", headers:{...guard, cookie}, payload:{}})).json();
  const page = await app.inject(`/share/${token}`);
  expect(page.statusCode).toBe(200);
  const rows = [...page.body.matchAll(/<tr>(.*?)<\/tr>/g)].map(row => [...row[1]!.matchAll(/<t[dh]>(.*?)<\/t[dh]>/g)].map(cell => cell[1]));
  expect(rows).toEqual([["Count","Card","Set","Finish"], ["3","Sol &lt;Ring&gt;","Commander 2021","Regular"], ["1","Sol &lt;Ring&gt;","Commander 2021","Foil"]]);
  for (const hidden of ["alice", "263x", "HP", "$", "img"]) expect(page.body).not.toContain(hidden);
});

it("reports update checks unavailable without querying a release service", async () => {
  const urls: string[] = [];
  const {app, signup} = await setup({version:"0.64.0", fetcher:async (url) => {
    urls.push(String(url));
    return new Response("{}", {status:200});
  }});
  const cookie = cookieOf(await signup("alice", setupCode));
  const response = await app.inject({url:"/api/admin/server", headers:{cookie}});
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    version:"0.64.0", scryfall:true,
    update:{latest:null, newer:false, error:"Update checks are not available yet"},
  });
  expect(urls).toEqual(["https://api.scryfall.com/sets/lea"]);
});
