/** Disposable local Docker integration test. No existing containers or volumes are reused. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash, randomUUID} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";

const [image = "kartotek-tcg:phase7-local", previous = image] = process.argv.slice(2);
const docker = (...args) => execFileSync("docker", args, {encoding:"utf8",timeout:60000}).trim();
const prefix = "kartotek-test-" + randomUUID();
const volumes = [prefix+"-source", prefix+"-destination"];
const password = randomUUID();
let url, running = false;
async function start(tag, volume) {
  const platform = docker("image","inspect","-f","{{.Os}}/{{.Architecture}}",tag);
  const begin = performance.now();
  docker("run","--pull=never","--platform",platform,"--name",prefix,"--init","-d",
    "--read-only","--tmpfs","/tmp","--cap-drop=ALL","--security-opt","no-new-privileges",
    "-v",volume+":/data","-p","127.0.0.1::3000",tag);
  running = true;
  url = "http://" + docker("port",prefix,"3000/tcp");
  for (let i=0; i<180; i++) {
    if (await fetch(url+"/api/health",{signal:AbortSignal.timeout(1500)}).then(r=>r.ok,()=>false)) {
      console.log(tag,platform,"healthy in",Math.round(performance.now()-begin),"ms");
      return;
    }
    await sleep(500);
  }
  throw Error("Startup timed out");
}
function remove() {
  if (running) docker("rm","-f",prefix);
  running = false;
}
async function call(cookie, path, data, status=200) {
  const binary = Buffer.isBuffer(data);
  const r = await fetch(url+"/api/"+path,{
    headers:{cookie,"x-mana-vault":"1",...(data && {"content-type":binary?"application/vnd.sqlite3":"application/json"})},
    method:data?"POST":"GET",body:binary?data:JSON.stringify(data),signal:AbortSignal.timeout(30000)
  });
  assert.equal(r.status,status,path+" got "+r.status);
  if (path==="signup" || path==="login") return r.headers.get("set-cookie").split(";")[0];
  if (path.startsWith("admin/backups/")) return Buffer.from(await r.arrayBuffer());
  return r.json();
}
const bootstrap = name => call("","signup",{name,password,invite:docker("exec",prefix,"cat","/data/first-admin-code")});
const login = name => call("","login",{name,password});
const designs = "v1/designs";
const svg = Buffer.from('<svg><path d="M0 0L1 1"/></svg>');
const upload = {metadata:{name:"Shape",contentType:"image/svg+xml",size:svg.length,
  sha256:createHash("sha256").update(svg).digest("hex")},base64:svg.toString("base64"),rights:"Synthetic test"};
async function restart(volume) {
  assert.equal(docker("wait",prefix),"0");
  remove();
  await start(image,volume);
}
try {
  await start(previous,volumes[0]);
  let admin = await bootstrap("alice");
  const invite = (await call(admin,"admin/invites",{note:"test"})).code;
  let member = await call("","signup",{name:"bobby",password,invite});
  const doc = {kind:"label",size:{w:76,h:100,t:1}};
  const design = {kind:"project",schemaVersion:1,units:"mm",name:"Test",
    parameters:{schema:1,active:"label",tabs:{label:{doc}},lists:{}}};
  const saved = await call(member,designs,{operation:"create",idempotencyKey:"one",design});
  const path = designs+"/"+saved.id;
  const asset = "v1/assets/"+(await call(member,"v1/assets",upload)).id;
  // Leave a write transaction open and terminate its process before commit.
  docker("exec",prefix,"node","-e",`
    const db = new (require('node:sqlite').DatabaseSync)(process.env.DATABASE_PATH);
    db.exec("BEGIN IMMEDIATE; DELETE FROM forge_designs");
    process.exit(0);
  `);
  docker("kill",prefix);
  remove();
  await start(image,volumes[0]);
  admin = await login("alice");
  member = await login("bobby");
  async function verify() {
    await call(admin,path,undefined,404);
    await call(admin,asset,undefined,404);
    assert.deepEqual(await call(member,path),saved);
    assert.equal((await call(member,asset)).base64,upload.base64);
  }
  await verify();
  await call(admin,"admin/restore?from=mana-vault-20000101-000000.sqlite",{},404);
  const first = await call(admin,"admin/backups",{});
  const second = await call(admin,"admin/backups",{});
  assert.notEqual(first.name,second.name);
  const bytes = await call(admin,"admin/backups/"+first.name);
  await call(admin,"admin/restore",bytes.subarray(0,512),400);
  await verify();
  await call(admin,"admin/restore?from="+second.name,{});
  await restart(volumes[0]);
  await verify();
  remove();
  await start(image,volumes[1]);
  const temp = await bootstrap("temporary");
  const original = "v1/assets/"+(await call(temp,"v1/assets",upload)).id;
  await call(temp,"admin/restore",bytes);
  await restart(volumes[1]);
  admin = await login("alice");
  member = await login("bobby");
  await verify();
  const times = [];
  for (let i=0;i<30;i++) {
    const t = performance.now();
    assert.deepEqual(await call(member,path),saved);
    times.push(performance.now()-t);
  }
  times.sort((a,b)=>a-b);
  console.log("Project GET n=30 ms p50",times[14].toFixed(2),"p95",times[28].toFixed(2));
  const rollback = docker("exec",prefix,"ls","/data").split("\n").find(n=>n.startsWith("kartotek.sqlite.before-restore-"));
  assert.ok(rollback);
  const copy = execFileSync("docker",["exec",prefix,"cat","/data/"+rollback],{maxBuffer:64*1024*1024});
  await call(admin,"admin/restore",copy);
  await restart(volumes[1]);
  assert.equal((await call(await login("temporary"),original)).base64,upload.base64);
  console.log("PASS crash recovery, reopen, isolation, missing/truncated backups, named and portable restore, rollback");
} finally {
  remove();
  for (const volume of volumes) {
    if (docker("volume","ls","-q").split("\n").includes(volume)) docker("volume","rm",volume);
  }
}
