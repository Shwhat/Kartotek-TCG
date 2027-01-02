// The Android app's scanner against a drawn camera picture: real text recognition (Tesseract in place of the phone's),
// the real matching rules on a server, and made-up cards. Run from a disposable Vault workspace with NODE_ENV=test.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {DatabaseSync} from 'node:sqlite';
import {createWorker, PSM} from 'tesseract.js';
import {buildApp} from './apps/server/src/app.js';

assert.equal(process.env.NODE_ENV, 'test');
const id = digit => `${digit}1111111-1111-4111-8111-111111111111`;
// one name in five printings; only the newest prints its set code, and the last two have the same picture
const cards = {
  newest:{id:id(1), set:'xyz', number:'187', released:'2022-06-10', art:1, border:'#111', info:['0187/361 R', 'XYZ • EN']},
  numbered:{id:id(2), set:'qrs', number:'146', released:'2009-07-17', art:2, border:'#111', info:['1993-2009 Wizards 146/249']},
  bare:{id:id(3), set:'old', number:'161', released:'1995-04-01', art:3, border:'#f4f4f0', info:[]},
  other:{id:id(4), set:'abc', number:'12', released:'2015-04-01', art:4, border:'#111', info:[]},
  reprint:{id:id(6), set:'twn', number:'13', released:'2016-04-01', art:4, border:'#111', info:[]},
  german:{id:id(7), set:'qrs', number:'146', released:'2009-07-17', art:2, border:'#111', info:['1993-2009 Wizards 146/249'], name:'Hafenlaterne', lang:'de'}
};
// what a camera may show besides: a foil held at an angle, and a card with another card's name and an old card's number
const foil = {...cards.newest, info:['0187/361 R', 'XYZ', 'EN'], star:true, turn:7};
const stranger = {...cards.numbered, art:9};
const db = new DatabaseSync(':memory:');
const root = mkdtempSync(resolve(tmpdir(), 'scanner-test-'));
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations:1000, allowUnprotectedBootstrap:true, pictureDownloads:false, mtgjsonSchedule:false,
  databasePath:resolve(root,'test.db'),
});
const insert = db.prepare(`INSERT INTO cards (id, oracle_id, name, type_line, oracle_text, mana_cost, mana_value, colors, color_identity, legalities,
  set_code, set_name, collector_number, rarity, image_url, released_at, artist) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
for (const card of Object.values(cards)) {
  insert.run(card.id, 'oracle-1', 'Harbor Lantern', 'Artifact', '', '{2}', 2, '', '', '{}', card.set, `Set ${card.set}`, card.number, 'rare',
    `https://cards.scryfall.io/normal/front/${card.id[0]}/1/${card.id}.jpg?1`, card.released, 'Artist');
  if (card.lang) db.prepare('UPDATE cards SET lang = ?, printed_name = ? WHERE id = ?').run(card.lang, card.name, card.id);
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
      .map(line => ({text:line.text.trim(), left:line.bbox.x0, top:line.bbox.y0, right:line.bbox.x1, bottom:line.bbox.y1,
        symbols:line.words.flatMap(word => word.symbols).map(({text, bbox}) => ({text, left:bbox.x0, top:bbox.y0, right:bbox.x1, bottom:bbox.y1}))}));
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
      takeLaunchOffer:async()=>({offer:null}), takeSharedFile:async()=>({file:null}), minimize:async()=>{}, saveFile:async file=>{ window.saved = file; },
      recognize:({image})=>window.readText(image)
    };
    window.drawCard = (context, card, x, y, width) => {
      const unit = width / 63;
      context.save();
      if (card.turn) {
        context.translate(x + width / 2, y + 44 * unit);
        context.rotate(card.turn * Math.PI / 180);
        context.translate(-x - width / 2, -y - 44 * unit);
      }
      const box = (color, left, top, w, h) => { context.fillStyle = color; context.fillRect(x + left * unit, y + top * unit, w * unit, h * unit); };
      const text = (value, left, base, size, color) => { context.fillStyle = color; context.font = `600 ${size * unit}px sans-serif`; context.fillText(value, x + left * unit, y + base * unit); };
      box(card.border, 0, 0, 63, 88);
      box('#c9c2b0', 3, 3, 57, 76);
      box('#efe9da', 4, 4, 55, 5.5);
      text(card.name ?? 'Harbor Lantern', 5, 8.2, 3.6, '#111');
      for (let row = 0; row < 8; row++) for (let column = 0; column < 11; column++) {
        box(`hsl(${(card.art * 97 + row * 23 * card.art + column * 11) % 360} 65% ${30 + ((row * card.art * 13 + column * 7 * card.art) % 45)}%)`, 4 + column * 5, 10.5 + row * 5, 5.1, 5.1);
      }
      box('#f3efe4', 4, 58, 55, 20);
      const print = card.border === '#111' ? '#eee' : '#111';
      if (card.star) {
        text(card.info[0], 4, 82.2, 1.7, print);
        text(card.info[1], 4, 84.8, 1.7, print);
        text(card.info[2], 10.4, 84.8, 1.7, print);
        context.beginPath();
        for (let point = 0; point < 10; point++) {
          const angle = point * Math.PI / 5 - Math.PI / 2, reach = (point % 2 ? 0.35 : 0.75) * unit;
          context.lineTo(x + 9 * unit + Math.cos(angle) * reach, y + 84.2 * unit + Math.sin(angle) * reach);
        }
        context.fill();
      } else card.info.forEach((line, index) => text(line, 4, 82.2 + index * 2.6, 1.7, print));
      context.restore();
    };
    const canvas = document.createElement('canvas');
    canvas.width = 1440;
    canvas.height = 2560;
    const context = canvas.getContext('2d');
    // everything below is placed in a picture of 2160 by 3840
    context.scale(2 / 3, 2 / 3);
    window.table = (card, hand = false) => {
      context.fillStyle = '#5b5148';
      context.fillRect(0, 0, 2160, 3840);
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
    const folder = resolve(root, 'pictures/small/front', card.id[0], '1');
    mkdirSync(folder, {recursive:true});
    writeFileSync(resolve(folder, card.id+'.jpg'), Buffer.from(await page.evaluate(card => {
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
    return JSON.parse(localStorage.getItem(key) ?? '[]').map(item => `${item.quantity} ${item.card.set_code}${item.foil ? ' foil' : ''}${item.language === 'en' ? '' : ` ${item.language}`}${item.check ? ' check' : ''}`).sort();
  });
  const until = async (expected, what) => {
    expected = [...expected].sort();
    for (let tries = 0; tries < 60; tries++) {
      if (JSON.stringify(await list()) === JSON.stringify(expected)) return;
      await page.waitForTimeout(250);
    }
    assert.deepEqual(await list(), expected, `${what}: ${await page.locator('.scanstatus').textContent()}`);
  };
  await page.locator('.ptab', {hasText:'Scan'}).click();
  await page.locator('.scancam video').waitFor();
  assert.equal(await page.evaluate(() => window.asked[0]), 2560);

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

  const clear = async () => { await show(null); await page.waitForTimeout(1500); };
  const evidence = name => process.env.KARTOTEK_EVIDENCE && page.screenshot({path:resolve(process.env.KARTOTEK_EVIDENCE, `android-scan-${name}.png`)});
  const status = text => page.waitForFunction(text => document.querySelector('.scanstatus')?.textContent.includes(text), text);
  await clear();
  await show(cards.bare);
  await until(['1 old', '1 qrs', '2 xyz'], 'the printing whose picture clearly wins, without asking');

  // two printings with the same picture: the person chooses
  await clear();
  await show(cards.other);
  await page.locator('.scanpicker').waitFor();
  const labels = await page.locator('.scanpicklabel').allTextContents();
  assert.equal(labels.length, 5, 'one picture for each printing, whatever its languages');
  assert.deepEqual(labels.slice(0, 2).map(label => /ABC|TWN/.test(label)), [true, true], `the printings that look like the card come first: ${labels}`);
  await evidence('picker');
  await page.locator('.scanpick', {hasText:'ABC'}).click();
  await until(['1 abc', '1 old', '1 qrs', '2 xyz'], 'the picked printing');

  // a foil with the star beside its set code, held at an angle
  await clear();
  await show(foil);
  await until(['1 xyz foil', '1 abc', '1 old', '1 qrs', '2 xyz'], 'a foil held at an angle');

  await clear();
  await show(cards.german);
  await until(['1 qrs de', '1 xyz foil', '1 abc', '1 old', '1 qrs', '2 xyz'], 'a name printed in German');

  // the name and number of one card with the picture of another: read again, then asked about, never added by itself
  await clear();
  await show(stranger);
  await status('Reading again');
  await page.locator('.scandoubt').waitFor();
  await evidence('doubt');
  await page.getByRole('button', {name:'Skip this card'}).click();
  await clear();
  assert.equal((await list()).length, 6);

  // the last scan was wrong: another printing takes its place, and what the scanner saw is kept
  await page.getByRole('button', {name:'Wrong card?'}).click();
  await page.locator('.scanpick.on').waitFor();
  await page.locator('.scanphoto').waitFor();
  await evidence('wrong');
  await page.getByLabel('Name of the card').fill('Harvest Lantern');
  await page.locator('.scanpick', {hasText:'#188'}).click();
  await until(['1 xyz de', '1 xyz foil', '1 abc', '1 old', '1 qrs', '2 xyz'], 'the right card');

  // a card taken away as soon as it was added, with two printings that look the same: its row asks for a look
  await clear();
  await show(cards.other);
  await page.waitForFunction(() => document.querySelector('.scanstatus').textContent.includes('Reading its set and number'), null, {polling:20});
  await show(null);
  const before = ['1 xyz de', '1 xyz foil', '1 abc', '1 old', '1 qrs', '2 xyz'];
  for (let tries = 0; tries < 40 && !(await list()).some(item => item.endsWith('check')); tries++) await page.waitForTimeout(100);
  assert.equal((await list()).filter(item => item.endsWith('check')).length, 1, `a guessed printing is marked: ${await list()}`);
  await evidence('check');
  // the wrong finish is changed in the same window, and the scan can be saved from it
  await page.getByRole('button', {name:'Wrong card?'}).click();
  await page.getByRole('button', {name:'Save scan as file'}).click();
  await page.waitForFunction(() => window.saved);
  assert.equal(await page.evaluate(() => window.saved.choose), true);
  await status('Scan saved');
  await page.evaluate(() => { window.saved = undefined; });
  await page.getByRole('button', {name:'Change to foil'}).click();
  await until(before.map(item => item === '1 xyz foil' ? '2 xyz foil' : item), 'the guessed card as a foil');
  await page.getByRole('button', {name:'Wrong card?'}).click();
  await page.getByRole('button', {name:'Remove this scan'}).click();
  await until(before, 'the list without the guessed card');
  await page.getByRole('button', {name:'Scanner settings'}).click();
  await page.getByText('3 kept on this device').waitFor();
  await page.locator('.scanmisses').scrollIntoViewIfNeeded();
  await evidence('settings');
  await page.getByRole('button', {name:'Save as file'}).click();
  await page.waitForFunction(() => window.saved);
  const {name, data} = await page.evaluate(() => window.saved);
  assert.match(name, /^kartotek-wrong-scans-.*\.zip$/);
  const files = unzipSync(Buffer.from(data, 'base64'));
  assert(files['scan-01.jpg'].length > 10000);
  const {scans:[miss], times} = JSON.parse(Buffer.from(files['scans.json']).toString());
  assert(times.length > 5 && times.every(item => item.settled >= item.added && item.reads.length), 'how long each scan took');
  assert.equal(miss.added.set_code, 'qrs');
  assert.equal(miss.correct.name, 'Harvest Lantern');
  assert.match(miss.lines.join(), /Hafenlaterne/);
  if (process.env.KARTOTEK_EVIDENCE) writeFileSync(resolve(process.env.KARTOTEK_EVIDENCE, 'scan-01.jpg'), files['scan-01.jpg']);
  await page.getByRole('button', {name:'Delete', exact:true}).click();
  await page.getByText('None kept').waitFor();
  assert.deepEqual(errors, []);
  console.log('The Android scanner finds printings by number and picture, reads tilted cards, foils and German names, doubts a wrong picture and corrects a wrong card');
} finally {await browser.close(); await reader.terminate(); await app.close(); db.close(); rmSync(root,{recursive:true,force:true});}
