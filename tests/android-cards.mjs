// The Android app's card pages against a real plain HTTP server, with the native picture reader stood in for by a route.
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
const id = '11111111-1111-4111-8111-111111111111';
const picture = `/pictures/normal/front/1/1/${id}.jpg?1`;
db.prepare(`INSERT INTO cards (id, oracle_id, name, type_line, oracle_text, mana_cost, mana_value, colors, color_identity, legalities,
  set_code, set_name, collector_number, rarity, image_url, released_at, artist) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  .run(id, 'oracle-1', 'Sample Ascendancy', 'Enchantment', 'Synthetic rules text.', '{W}{B}{G}', 3, 'BGW', 'BGW',
    '{"modern":"legal"}', 'tst', 'Test Set', '160', 'rare', 'https://cards.scryfall.io' + picture.slice('/pictures'.length), '2014-09-26', 'Artist');
// The flags match Android's web view: scripts may use the plain HTTP server, and local network checks are off.
// Playwright's default headless shell ignores the first flag, so this uses the full browser.
const browser = await chromium.launch({channel:'chromium', args:['--allow-running-insecure-content','--no-proxy-server','--disable-features=LocalNetworkAccessChecks,MixedContentAutoupgrade']});
try {
  await app.listen({host:'0.0.0.0', port:0});
  const server = `http://${address}:${app.server.address().port}`;
  const post = async (path, body) => {
    const response = await fetch(server + path, {method:'POST', headers:{'x-mana-vault':'1','content-type':'application/json'}, body:JSON.stringify(body)});
    assert(response.ok, path);
    return response.json();
  };
  const account = {name:'mobile', password:'synthetic test'};
  await post('/api/signup', account);
  const device = await post('/api/devices', {...account, device:'test'});
  const page = await browser.newPage({viewport:{width:390, height:844}});
  page.setDefaultTimeout(10000);
  const errors = [];
  const native = [];
  page.on('pageerror', error => errors.push(error.message));
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('https://localhost/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/_server/')) {
      native.push(url.pathname.slice('/_server'.length) + url.search);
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
  await page.locator('.ptab', {hasText:'Search'}).click();
  const search = page.locator('#pmain input').first();
  await search.fill('sample');
  await search.press('Enter');
  // The reason for /_server: the web view blocks an image element that uses the server's own address.
  assert.equal(await page.evaluate(src => new Promise(done => {
    const probe = new Image();
    probe.onload = () => done('loaded');
    probe.onerror = () => done('blocked');
    probe.src = src;
  }), server + '/icon-512.png'), 'blocked');
  const loaded = selector => page.waitForFunction(query => document.querySelector(query)?.naturalWidth > 0, selector);
  await loaded('#pmain img[src*="/pictures/"]');
  await page.locator('#pmain img[src*="/pictures/"]').first().click();
  await loaded('#view-card .cardimg');
  assert(native.includes(picture), native.join());
  // the sharper picture takes over, and the picture fills the width without being cut off
  await page.waitForFunction(() => document.querySelector('#view-card .cardimg')?.src.includes('/large/'));
  assert(!native.some(path => path.includes('/art_crop/')), native.join());
  const fits = async () => page.locator('#view-card').evaluate(view => {
    const box = view.querySelector('.cardimg').getBoundingClientRect(), list = view.querySelector('.cpbody').getBoundingClientRect();
    return {width:box.width, share:box.width / list.width, inside:box.top >= list.top && box.bottom <= list.bottom, details:view.querySelector('.cptype').getBoundingClientRect().left >= box.right};
  });
  const upright = await fits();
  assert(upright.share > 0.94 && upright.inside, JSON.stringify(upright));
  await page.setViewportSize({width:1000, height:700});
  const sideways = await fits();
  assert(sideways.inside && sideways.details && sideways.width > 300, JSON.stringify(sideways));
  await page.setViewportSize({width:390, height:844});
  const sections = await page.locator('#view-card summary').allTextContents();
  assert.deepEqual(sections, ['Card','Format legality','Printed text and leadership','Rulings','Versions','Printing','Store prices','Price history','Found in','Prices','Owned']);
  for (const name of sections) {
    const section = page.locator('#view-card details', {has:page.getByText(name, {exact:true})});
    if (!await section.evaluate(item => item.open)) await section.locator('summary').click();
  }
  await page.locator('.cardlegalities').getByText('Modern', {exact:true}).waitFor();
  await page.locator('.cpver.on').waitFor();
  await page.locator('.cpstores').waitFor();
  await page.getByText('No product lists this printing.').waitFor();
  assert.equal(await page.locator('#view-card [role=alert]').count(), 0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
  if (process.env.KARTOTEK_EVIDENCE) await page.screenshot({path:resolve(process.env.KARTOTEK_EVIDENCE, 'android-card.png')});
  // an admin sees in the app too what the server is downloading
  await page.getByRole('button', {name:'Menu', exact:true}).click();
  await page.locator('[data-action=admin]').click();
  await page.getByRole('button', {name:/^Administration page:/}).click();
  await page.getByRole('option', {name:'Cards and pictures', exact:true}).click();
  await page.getByText('Nothing is downloading or updating.').waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
  if (process.env.KARTOTEK_EVIDENCE) await page.screenshot({path:resolve(process.env.KARTOTEK_EVIDENCE, 'android-downloads.png')});
  assert.deepEqual(errors, []);
  console.log('Android card images load from a plain HTTP server and the card page has every card section');
} finally {await browser.close(); await app.close(); db.close();}
