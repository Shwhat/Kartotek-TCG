// A long collection in the Android app shows a part at a time, and the card list is kept and searched in a worker.
// Run from a disposable Vault workspace with NODE_ENV=test.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {networkInterfaces} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {buildApp} from './apps/server/src/app.js';

assert.equal(process.env.NODE_ENV, 'test');
// Loopback counts as secure, so the test needs the address this computer has on its network.
const address = Object.values(networkInterfaces()).flat().find(item => item.family === 'IPv4' && !item.internal)?.address;
assert(address, 'This test needs a network address');
const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations:1000, allowUnprotectedBootstrap:true, pictureDownloads:false, mtgjsonSchedule:false
});
const COUNT = 400;
const id = index => `${String(index).padStart(8, '0')}-1111-4111-8111-111111111111`;
const insert = db.prepare(`INSERT INTO cards (id, oracle_id, name, type_line, oracle_text, mana_cost, mana_value, colors, color_identity, legalities,
  set_code, set_name, collector_number, rarity, image_url, released_at, artist) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
for (let index = 0; index < COUNT; index++) insert.run(id(index), 'oracle-' + index, `Sample ${String(index).padStart(3, '0')}`, index % 2 ? 'Creature' : 'Instant',
  'Synthetic rules text.', '{G}', 1, 'G', 'G', '{"modern":"legal"}', 'tst', 'Test Set', String(index), 'rare', null, '2014-09-26', 'Artist');
db.prepare("INSERT OR REPLACE INTO catalog_metadata (key, value) VALUES ('updated_at', '2026-01-01')").run();
// The flags match Android's web view: scripts may use the plain HTTP server, and local network checks are off.
// Playwright's default headless shell ignores the first flag, so this uses the full browser.
const browser = await chromium.launch({channel:'chromium', args:['--allow-running-insecure-content','--no-proxy-server','--disable-features=LocalNetworkAccessChecks,MixedContentAutoupgrade']});
try {
  await app.listen({host:'0.0.0.0', port:0});
  const server = `http://${address}:${app.server.address().port}`;
  let token = '';
  const post = async (path, body) => {
    const response = await fetch(server + path, {method:'POST', headers:{'x-mana-vault':'1','content-type':'application/json', ...(token ? {authorization:`Bearer ${token}`} : {})}, body:JSON.stringify(body)});
    assert(response.ok, path);
    return response.json();
  };
  const account = {name:'mobile', password:'synthetic test'};
  await post('/api/signup', account);
  const device = await post('/api/devices', {...account, device:'test'});
  token = device.token;
  const collection = crypto.randomUUID();
  await post('/api/collections', {id:collection, name:'Long'});
  for (let start = 0; start < COUNT; start += 200) await post(`/api/collections/${collection}/cards/add`, {items:Array.from({length:200},
    (_, index) => ({cardId:id(start + index), foil:0, condition:'NM', language:'en', proxy:false, quantity:1}))});
  const auth = {authorization:`Bearer ${token}`};
  const prefs = await (await fetch(server + '/api/prefs', {headers:auth})).json();
  const saved = await fetch(server + '/api/prefs', {method:'PUT', headers:{...auth, 'x-mana-vault':'1', 'content-type':'application/json'},
    body:JSON.stringify({...prefs, openCollection:collection, collectionLayoutPhone:'list'})});
  assert(saved.ok);
  const page = await browser.newPage({viewport:{width:390, height:844}});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('https://localhost/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/_server/')) {
      return route.fulfill({contentType:'image/png', body:image});
    }
    return route.fulfill({path:resolve('apps/web/dist' + (url.pathname === '/' ? '/index.html' : url.pathname))});
  });
  await page.addInitScript(settings => {
    window.__manaVaultApp = {
      getSettings:async()=>settings, setSettings:async()=>{}, clearSettings:async()=>{}, setPendingSync:async()=>{},
      appInfo:async()=>({version:'test', android:'15', device:'Test phone'}), addListener:async()=>({remove:async()=>{}}),
      takeLaunchOffer:async()=>({offer:null}), takeSharedFile:async()=>({file:null}), minimize:async()=>{}
    };
  }, {server, token:device.token, user:account.name, userId:device.id, notifications:false, wifiOnly:false});
  await page.goto('https://localhost/');
  await page.locator('.ptab', {hasText:'Collection'}).click();
  await page.locator('.ihitem').nth(1).click();
  const rows = page.locator('#pmain .glist .row');
  await rows.first().waitFor();
  const first = await rows.count();
  assert(first < COUNT / 2, `${first} rows at once`);
  const list = page.locator('#pmain .list').first();
  await page.waitForFunction(count => {
    const element = document.querySelector('#pmain .list');
    element.scrollTop = element.scrollHeight;
    return document.querySelectorAll('#pmain .glist .row').length === count;
  }, COUNT);
  assert.equal(await page.getByText('Loading more cards').count(), 0);
  // another tab and back keeps the place
  const place = await list.evaluate(element => element.scrollTop);
  await page.locator('.ptab', {hasText:'Home'}).click();
  await page.locator('.ptab', {hasText:'Collection'}).click();
  await page.waitForFunction(top => Math.abs((document.querySelector('#pmain .list')?.scrollTop ?? 0) - top) < 5, place);
  // the card list on the phone answers a search without the server
  assert.equal(page.workers().length, 1);
  const kept = () => page.evaluate(() => new Promise(done => {
    const open = indexedDB.open('mana-vault-app');
    open.onsuccess = () => {
      const get = open.result.transaction('meta').objectStore('meta').get('catalogVersion');
      get.onsuccess = () => { open.result.close(); done(!!get.result); };
    };
  }));
  for (let look = 0; look < 50 && !await kept(); look++) await new Promise(done => setTimeout(done, 100));
  assert(await kept());
  await page.context().setOffline(true);
  await page.locator('.ptab', {hasText:'Search'}).click();
  const search = page.locator('#pmain input').first();
  await search.fill('sample 123');
  await search.press('Enter');
  await page.locator('#pmain').getByText('Sample 123').first().waitFor({timeout:30000});
  assert.deepEqual(errors, []);
  console.log('A long collection shows a part at a time and the card list is searched in a worker');
} finally {await browser.close(); await app.close(); db.close();}
