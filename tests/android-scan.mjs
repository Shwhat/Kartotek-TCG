// The Android app's scanner against a drawn camera picture: real text recognition (Tesseract in place of the phone's),
// the real matching rules on a server, and made-up cards. Run from a disposable Vault workspace with NODE_ENV=test.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createWorker, PSM} from 'tesseract.js';
import {buildApp} from './apps/server/src/app.js';

assert.equal(process.env.NODE_ENV, 'test');
const id = digit => `${digit}1111111-1111-4111-8111-111111111111`;
// one name in four printings with different pictures; only the newest prints its set code
const cards = {
  newest:{id:id(1), set:'xyz', number:'187', released:'2022-06-10', art:1, border:'#111', info:['0187/361 R', 'XYZ • EN']},
  numbered:{id:id(2), set:'qrs', number:'146', released:'2009-07-17', art:2, border:'#111', info:['1993-2009 Wizards 146/249']},
  bare:{id:id(3), set:'old', number:'161', released:'1995-04-01', art:3, border:'#f4f4f0', info:[]},
  other:{id:id(4), set:'abc', number:'12', released:'2015-04-01', art:4, border:'#111', info:['0012/200 R', 'ABC • EN']}
};
const db = new DatabaseSync(':memory:');
const small = new Map();
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations:1000, allowUnprotectedBootstrap:true, pictureDownloads:false, mtgjsonSchedule:false,
  fetcher:async url => {
    const bytes = String(url).includes('/small/') && small.get(/([0-9a-f-]{36})/.exec(String(url))?.[1]);
    return bytes ? new Response(bytes, {headers:{'content-type':'image/jpeg'}}) : new Response('', {status:404});
  }
});
const insert = db.prepare(`INSERT INTO cards (id, oracle_id, name, type_line, oracle_text, mana_cost, mana_value, colors, color_identity, legalities,
  set_code, set_name, collector_number, rarity, image_url, released_at, artist) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
for (const card of Object.values(cards)) {
  insert.run(card.id, 'oracle-1', 'Harbor Lantern', 'Artifact', '', '{2}', 2, '', '', '{}', card.set, `Set ${card.set}`, card.number, 'rare',
    `https://cards.scryfall.io/normal/front/${card.id[0]}/1/${card.id}.jpg?1`, card.released, 'Artist');
}
insert.run(id(5), 'oracle-2', 'Harvest Lantern', 'Artifact', '', '{2}', 2, '', '', '{}', 'xyz', 'Set xyz', '188', 'rare', null, '2022-06-10', 'Artist');

const reader = await createWorker('eng', 1, {langPath:resolve('node_modules/@tesseract.js-data/eng/4.0.0_best_int'), cacheMethod:'none', gzip:true});
await reader.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
const browser = await chromium.launch({channel:'chromium', args:['--no-proxy-server','--disable-features=LocalNetworkAccessChecks']});
try {
  await app.listen({host:'127.0.0.1', port:0});
  const server = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (path, body) => {
    const response = await fetch(server + path, {method:'POST', headers:{'x-mana-vault':'1','content-type':'application/json'}, body:JSON.stringify(body)});
    assert(response.ok, path);
    return response.json();
  };
  const account = {name:'mobile', password:'synthetic test'};
  await post('/api/signup', account);
  const device = await post('/api/devices', {...account, device:'test'});
  const page = await browser.newPage({viewport:{width:390, height:844}});
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.exposeFunction('readText', async image => {
    const {data} = await reader.recognize(Buffer.from(image, 'base64'), {}, {blocks:true});
    const lines = data.blocks.flatMap(block => block.paragraphs.flatMap(item => item.lines))
      .map(line => ({text:line.text.trim(), left:line.bbox.x0, top:line.bbox.y0, right:line.bbox.x1, bottom:line.bbox.y1}));
    return {lines, width:0, height:0};
  });
  await page.route('https://localhost/**', route => {
    const url = new URL(route.request().url());
    return url.pathname.startsWith('/_server/') ? route.fulfill({status:404}) : route.fulfill({path:resolve('apps/web/dist' + (url.pathname === '/' ? '/index.html' : url.pathname))});
  });
  await page.addInitScript(settings => {
    window.__manaVaultApp = {
      getSettings:async()=>settings, setSettings:async()=>{}, clearSettings:async()=>{}, setPendingSync:async()=>{},
      appInfo:async()=>({version:'test', android:'15', device:'Test phone'}), addListener:async()=>({remove:async()=>{}}),
      takeLaunchOffer:async()=>({offer:null}), takeSharedFile:async()=>({file:null}), minimize:async()=>{},
      recognize:({image})=>window.readText(image)
    };
    window.drawCard = (context, card, x, y, width) => {
      const unit = width / 63;
      const box = (color, left, top, w, h) => { context.fillStyle = color; context.fillRect(x + left * unit, y + top * unit, w * unit, h * unit); };
      const text = (value, left, base, size, color) => { context.fillStyle = color; context.font = `600 ${size * unit}px sans-serif`; context.fillText(value, x + left * unit, y + base * unit); };
      box(card.border, 0, 0, 63, 88);
      box('#c9c2b0', 3, 3, 57, 76);
      box('#efe9da', 4, 4, 55, 5.5);
      text('Harbor Lantern', 5, 8.2, 3.6, '#111');
      for (let row = 0; row < 8; row++) for (let column = 0; column < 11; column++) {
        box(`hsl(${(card.art * 97 + row * 23 * card.art + column * 11) % 360} 65% ${30 + ((row * card.art * 13 + column * 7 * card.art) % 45)}%)`, 4 + column * 5, 10.5 + row * 5, 5.1, 5.1);
      }
      box('#f3efe4', 4, 58, 55, 20);
      card.info.forEach((line, index) => text(line, 4, 82.2 + index * 2.6, 1.7, card.border === '#111' ? '#eee' : '#111'));
    };
    const canvas = document.createElement('canvas');
    canvas.width = 2160;
    canvas.height = 3840;
    const context = canvas.getContext('2d');
    window.table = (card, hand = false) => {
      context.fillStyle = '#5b5148';
      context.fillRect(0, 0, canvas.width, canvas.height);
      // a little off the middle of the outline, and a little smaller
      if (card) window.drawCard(context, card, 440, 1100, 1300);
      if (hand) { context.fillStyle = '#c58c6b'; context.fillRect(200, 900, 1500, 2600); }
    };
    window.table(null);
    window.setInterval(() => { context.fillStyle = '#5b5148'; context.fillRect(0, 0, 2, 2); }, 100);
    window.asked = [];
    Object.defineProperty(navigator, 'mediaDevices', {value:{
      getUserMedia:async wanted => { window.asked.push(wanted.video.width.ideal); return canvas.captureStream(10); }, enumerateDevices:async()=>[]
    }});
  }, {server, token:device.token, user:account.name, userId:device.id, notifications:false, wifiOnly:false});
  await page.goto('https://localhost/');
  for (const card of Object.values(cards)) {
    small.set(card.id, Buffer.from(await page.evaluate(card => {
      const canvas = document.createElement('canvas');
      canvas.width = 146;
      canvas.height = 204;
      window.drawCard(canvas.getContext('2d'), card, 0, 0, 146);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
    }, card), 'base64'));
  }
  const show = (card, hand) => page.evaluate(([card, hand]) => window.table(card, hand), [card, hand]);
  const list = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find(item => item.startsWith('mana-vault.scan.'));
    return JSON.parse(localStorage.getItem(key) ?? '[]').map(item => `${item.quantity} ${item.card.set_code}`);
  });
  const until = async (expected, what) => {
    for (let tries = 0; tries < 60; tries++) {
      if (JSON.stringify(await list()) === JSON.stringify(expected)) return;
      await page.waitForTimeout(250);
    }
    assert.deepEqual(await list(), expected, `${what}: ${await page.locator('.scanstatus').textContent()}`);
  };
  await page.locator('.ptab', {hasText:'Scan'}).click();
  await page.locator('.scancam video').waitFor();
  assert.equal(await page.evaluate(() => window.asked[0]), 3840);

  await show(cards.newest);
  await until(['1 xyz'], 'set code and collector number');
  await page.waitForTimeout(2000);
  assert.deepEqual(await list(), ['1 xyz'], 'a card that stays in view counts once');

  // a second copy is laid over the first: a hand passes, but the table is never empty
  await show(cards.newest, true);
  await page.waitForTimeout(600);
  await show(cards.newest);
  await until(['2 xyz'], 'a second copy after a hand passed');

  await show(null);
  await page.waitForTimeout(1500);
  await show(cards.numbered);
  await until(['1 qrs', '2 xyz'], 'collector number without a set code');

  await show(null);
  await page.waitForTimeout(1500);
  await show(cards.bare);
  await page.locator('.scanpicker').waitFor();
  const labels = await page.locator('.scanpicklabel').allTextContents();
  assert.equal(labels.length, 4);
  assert.match(labels[0], /OLD/, `the printing that looks like the card comes first: ${labels}`);
  if (process.env.KARTOTEK_EVIDENCE) await page.screenshot({path:resolve(process.env.KARTOTEK_EVIDENCE, 'android-scan.png')});
  await page.locator('.scanpick').first().click();
  await until(['1 old', '1 qrs', '2 xyz'], 'the picked printing');
  assert.deepEqual(errors, []);
  console.log('The Android scanner finds the exact printing by set and number, by number alone and by picture, and counts a second copy');
} finally {await browser.close(); await reader.terminate(); await app.close(); db.close();}
