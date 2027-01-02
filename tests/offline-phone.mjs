// Copy into a disposable Vault workspace and run NODE_ENV=test node --import tsx offline-phone.mjs.
import { build } from 'vite';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from './apps/server/src/app.js';
import { sampleRules } from './apps/server/src/rules-sample.js';

assert.equal(process.env.NODE_ENV, 'test');
let edition = ['20300102', 'January 2, 2030'];
const notesFetcher = async (url) => ({ url, type: '', bytes: Buffer.from(url.endsWith('/rules')
  ? `<a href="https://media.wizards.com/2030/downloads/MagicCompRules ${edition[0]}.txt">TXT</a>` : sampleRules(edition[1])) });
const temp = mkdtempSync(resolve(tmpdir(),'offline-phone-'));
const db = new DatabaseSync(':memory:');
const blocked = [];
const deny = async url => { blocked.push(String(url)); throw new Error('external request'); };
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  databasePath:resolve(temp,'phone.db'), passwordIterations: 1000, allowUnprotectedBootstrap: true, pictureDownloads: false, mtgjsonSchedule: false, fetcher:deny, mtgjsonFetcher:deny, notesFetcher });
const server = await app.listen({ host: '127.0.0.1', port: 0 });
// Android's web view has no local network checks
const browser = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks'] });

try {
  const entry = resolve(temp,'entry.ts');
  writeFileSync(entry, ['platform','offline','installed','idb'].map((file,i) =>
    `import * as m${i} from ${JSON.stringify(resolve('apps/web/src/android', file+'.ts'))}; Object.assign(window,m${i});`).join('\n'));
  await build({configFile:false,define:{'process.env.NODE_ENV':JSON.stringify('production')},worker:{format:'es'}, build:{outDir:resolve(temp,'dist'),
    lib:{entry,formats:['es'],fileName:()=> 'phone.js'}}});
  db.exec("INSERT INTO cards(id,oracle_id,name,type_line,set_code,set_name,collector_number,rarity,finishes) VALUES ('card','oracle','Test','Land','tst','Test','1','common','nonfoil')");
  const face = '00000000-0000-4000-8000-000000000001.jpg';
  const folder = resolve(temp,'pictures/small/front/0/0');
  mkdirSync(folder,{recursive:true});
  writeFileSync(resolve(folder,face),'test image');
  db.prepare("UPDATE cards SET image_url=?").run('https://cards.scryfall.io/normal/front/0/0/'+face);
  db.prepare("INSERT INTO sealed_decks(code,name,file_name,cards,issues) VALUES ('TST','Twin','Twin_TST',?,'[]')").run(
    JSON.stringify([{scryfallId:'card',count:2,zone:'main',foil:false,setCode:'tst',number:'1'}]));
  const post = async (path, body, headers = {}) => {
    const response = await fetch(server + path, { method: 'POST', headers: { 'x-mana-vault': '1', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    assert.ok(response.ok, path);
    return response.json();
  };
  const account = { name: 'mobile', password: 'synthetic test' };
  await post('/api/signup', account);
  const device = await post('/api/devices', { ...account, device: 'test' });
  await post("/api/rules/check", {}, { authorization: `Bearer ${device.token}` });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === server) return connected ? route.continue() : route.abort('internetdisconnected');
    if (url.origin !== 'https://localhost') { blocked.push(url.origin); return route.abort(); }
    if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:'<script type="module" src="/phone.js"></script>'});
    return route.fulfill({path:resolve(temp,'dist',url.pathname.slice(1))});
  });
  let connected = true;
  await page.addInitScript((settings) => {
    window.__manaVaultApp = {
      getSettings: async () => settings, setSettings: async () => {}, clearSettings: async () => {}, setPendingSync: async () => {},
      appInfo: async () => ({ version: 'test', android: '15', device: 'Test phone' }), addListener: async () => ({ remove: async () => {} }),
      takeLaunchOffer: async () => ({ offer: null }), takeSharedFile: async () => ({ file: null }), minimize: async () => {},
    };
  }, { server, token: device.token, user: account.name, userId: device.id, notifications: false, wifiOnly: false });
  const open = async () => {
    await page.goto('https://localhost/');
    await page.evaluate(() => window.loadSettings());
  };
  await open();
  await page.evaluate(async () => {
    await window.syncNow(true);
    await window.installPhone(()=>{},false);
    await window.installSet('tst',true,true,true,()=>{});
  });
  connected = false;
  await page.goto('about:blank');
  await open();
  const result = await page.evaluate(async () => {
    const decks = await window.appRequest('/api/precons?q=Twin');
    const card = await window.appRequest('/api/cards/card');
    if (!card.image_url.startsWith('blob:') || await (await fetch(card.image_url)).text() !== 'test image') throw new Error('Missing picture');
    const deck = await window.appRequest('/api/precons/deck',{method:'POST',body:JSON.stringify({name:'Twin',code:'TST'})});
    const detail = await window.appRequest('/api/decks/'+deck.id);
    const guards = await Promise.all(['/api/physical-library','/api/sealed-inventory'].map(url =>
      window.appRequest(url).then(()=>false,e=>e.message.includes('server connection'))));
    return [decks.length,card.name,detail.cards[0].quantity,guards,await window.idbAll('queue')];
  });
  assert.deepEqual(result.slice(0,4),[1,'Test',2,[true,true]]);
  assert.equal(result[4].length,1);
  connected = true;
  // Commit once without acknowledging it on the phone, then retry the same change.
  const first = await post('/api/sync',{changes:result[4]},{authorization:'Bearer '+device.token});
  assert.ok(first.results[0].status < 300,JSON.stringify(first));
  await page.evaluate(async () => { await window.syncNow(true); await window.syncNow(true); });
  assert.equal(db.prepare("SELECT count(*) n FROM decks WHERE name='Twin'").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM sync_changes").get().n,1);
  assert.deepEqual(await page.evaluate(()=>window.idbAll('queue')),[]);
  connected = false;
  await page.evaluate(()=>window.appRequest('/api/precons/deck',{method:'POST',body:JSON.stringify({name:'Twin',code:'TST'})}));
  db.exec("UPDATE sealed_decks SET cards=json_set(cards,'$[0].count',3)");
  connected = true;
  await page.evaluate(()=>window.syncNow(true));
  assert.equal(await page.evaluate(async ()=>(await window.recoveredDecks())[0].detail.cards[0].quantity),2);
  assert.equal(db.prepare("SELECT count(*) n FROM decks WHERE name='Twin'").get().n,1);
  assert.equal(await page.evaluate(async () => {
    await window.saveSettings({userId:999});
    return !!await window.installed() || !!(await window.recoveredDecks()).length;
  }),false);
  await page.evaluate(()=>window.idbWipe());
  assert.deepEqual(await page.evaluate(()=>window.idbKeys('meta')),[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked,[]);
  console.log('Disconnected phone precon, replay, isolation and guards passed');
} finally {
  await browser.close();
  await app.close();
  rmSync(temp,{recursive:true,force:true});
}
