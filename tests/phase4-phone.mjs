// Chromium exercises the imported Android web logic with a synthetic native settings bridge.
// Run from a disposable Vault candidate with NODE_ENV=test.
import {buildApp} from './apps/server/src/app.js';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const db=new DatabaseSync(':memory:');
const app=await buildApp(db,resolve('apps/web/dist'),undefined,undefined,{
  passwordIterations:1000,allowUnprotectedBootstrap:true,pictureDownloads:false,mtgjsonSchedule:false});
const baseURL=await app.listen({host:'127.0.0.1',port:0});
const browser=await chromium.launch();
try {
  const code=await build({stdin:{contents:`
    import {appRequest,syncNow,syncStatus} from './offline';
    import {loadSettings} from './platform';
    import {idbAll,idbWipe} from './idb';
    Object.assign(window,{appRequest,syncNow,syncStatus,loadSettings,idbAll,idbWipe});
  `,resolveDir:resolve('apps/web/src/android')},bundle:true,write:false,define:{__APP_VERSION__:'"test"'}});
  const admin=await browser.newContext({baseURL});
  const headers={'x-mana-vault':'1'};
  const data={name:'mobile',password:'synthetic test'};
  assert.ok((await admin.request.post('/api/signup',{headers,data})).ok());
  const enrollment=await admin.request.post('/api/devices',{headers,data:{...data,device:'test'}});
  assert.ok(enrollment.ok());
  const device=await enrollment.json();
  const page=await browser.newPage({baseURL,viewport:{width:390,height:844}});
  await page.route('**/probe',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Phone</title>'}));
  await page.goto('/probe');
  await page.addScriptTag({content:code.outputFiles[0].text});
  await page.evaluate(async settings=>{
    window.__manaVaultApp={getSettings:async()=>settings,setPendingSync:async()=>{}};
    window.addEventListener('mana-vault-signed-out',()=>window.revoked=true);
    await window.loadSettings();
  },{server:baseURL,token:device.token,user:data.name,userId:device.id});
  const queue=async name=>{
    await page.context().setOffline(true);
    await page.evaluate(async name=>{
      await window.appRequest('/api/collections',{method:'POST',body:JSON.stringify({id:crypto.randomUUID(),name})});
    },name);
    assert.equal(await page.evaluate(()=>window.syncStatus().pending),1);
    await page.context().setOffline(false);
  };
  await queue('Queued');
  await page.evaluate(()=>window.syncNow());
  assert.equal(await page.evaluate(()=>window.syncStatus().pending),0);
  const count=async name=>(await (await admin.request.get('/api/collections')).json()).filter(item=>item.name===name).length;
  assert.equal(await count('Queued'),1);
  await queue('Denied');
  assert.ok((await admin.request.delete('/api/devices/'+device.device,{headers})).ok());
  await page.evaluate(()=>window.syncNow());
  assert.equal(await page.evaluate(()=>window.revoked),true);
  assert.equal(await count('Denied'),0);
  await page.evaluate(()=>window.idbWipe());
  assert.equal(await page.evaluate(async()=>(await window.idbAll('queue')).length),0);
  console.log('Phone web layer queued changes, reconnected, rejected revoked replay and cleared storage');
} finally {await browser.close();await app.close();db.close();}
