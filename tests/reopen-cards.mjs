// A card opens again right after its page was closed (the app and narrow screens), and the Library keeps its place without loading again.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {networkInterfaces} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {buildApp} from './apps/server/src/app.js';
import {cardInsertStatement} from './apps/server/src/database.js';

assert.equal(process.env.NODE_ENV, 'test');
const address = Object.values(networkInterfaces()).flat().find(item => item.family === 'IPv4' && !item.internal)?.address;
assert(address, 'This test needs a network address');
const COUNT = 150;
const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations:1000, allowUnprotectedBootstrap:true, signup:true, pictureDownloads:false, mtgjsonSchedule:false
});
const insert = cardInsertStatement(db);
const names = Array.from({length:COUNT}, (_, index) => `Sample ${String(index + 1).padStart(3, '0')}`);
names.forEach((name, index) => insert.run(`c${index}`, `o${index}`, name, '{R}', 1, 'Instant', '', 'R', 'R', '{}', 'tst', 'Test Set',
  String(index + 1), 'common', null, '2024-01-01', 'Artist'));
const browser = await chromium.launch({channel:'chromium', args:['--allow-running-insecure-content','--no-proxy-server','--disable-features=LocalNetworkAccessChecks,MixedContentAutoupgrade']});
try {
  await app.listen({host:'0.0.0.0', port:0});
  const server = `http://${address}:${app.server.address().port}`;
  const account = {name:'reader', password:'synthetic test'};
  const post = async (path, body, headers = {}) => {
    const response = await fetch(server + path, {method:'POST', headers:{'x-mana-vault':'1', 'content-type':'application/json', ...headers}, body:JSON.stringify(body)});
    assert(response.ok, `${path}: ${response.status}`);
    return response.json();
  };
  await post('/api/signup', account);
  const device = await post('/api/devices', {...account, device:'test'});
  const auth = {authorization:`Bearer ${device.token}`};
  const collection = (await (await fetch(server + '/api/collections', {headers:auth})).json())[0].id;
  await post(`/api/collections/${collection}/cards/add`, {items:names.map((_, index) => ({cardId:`c${index}`, foil:0, quantity:1}))}, auth);
  const deck = await post('/api/decks', {name:'Burn', format:'casual'}, auth);
  await post(`/api/decks/${deck.id}/cards`, {cardId:'c0', quantity:2, zone:'main'}, auth);
  await post(`/api/decks/${deck.id}/cards`, {cardId:'c1', quantity:2, zone:'main'}, auth);

  const errors = [];
  const watch = page => {
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    const loads = {count:0};
    page.on('request', request => { if (request.method() === 'GET' && new URL(request.url()).pathname === '/api/physical-library') loads.count++; });
    return loads;
  };
  const cardPage = page => page.locator('#view-card');
  const back = async page => { await cardPage(page).getByRole('button', {name:'Back', exact:true}).click(); await cardPage(page).waitFor({state:'detached'}); };

  /** Opens and closes a card far down the Library and checks that nothing is loaded again and the place is kept. */
  const library = async (page, loads) => {
    const view = page.locator('#view-library');
    const cards = view.locator('.library-card');
    await cards.first().waitFor();
    await view.getByRole('textbox', {name:'Search Library'}).fill('sample');
    await page.getByRole('button', {name:'Show more catalog cards'}).click();
    assert.equal(await cards.count(), 120);
    const target = cards.nth(100).locator('button[aria-label^="Sample"]');
    await target.scrollIntoViewIfNeeded();
    const name = await target.getAttribute('aria-label');
    const place = await view.evaluate(element => element.scrollTop);
    assert(place > 1000, `scrolled to ${place}`);
    const before = loads.count;
    for (let time = 0; time < 2; time++) {
      await target.click();
      await cardPage(page).getByRole('heading', {name}).waitFor();
      await back(page);
      // read at once: a Library that loads again would be empty here
      assert.equal(await cards.count(), 120, 'the cards show at once');
      assert.equal(await view.getByRole('textbox', {name:'Search Library'}).inputValue(), 'sample');
      await page.waitForTimeout(200);
      assert(Math.abs(await view.evaluate(element => element.scrollTop) - place) < 5, 'the place is kept');
    }
    assert.equal(loads.count, before, 'the Library is not loaded again');
    // a card changed from its page is loaded behind the cards that show
    await target.click();
    await cardPage(page).getByRole('button', {name:'Card actions'}).click();
    const added = page.waitForResponse(response => response.request().method() === 'POST' && response.url().includes('/api/collections/'));
    await page.getByRole('menuitem', {name:'Add as proxy'}).click();
    assert((await added).ok());
    await back(page);
    assert.equal(await cards.count(), 120);
    await page.waitForFunction(count => document.querySelector('#view-library')?.textContent.includes(`${count} cards in 151 entries`), ++copies);
    assert(Math.abs(await view.evaluate(element => element.scrollTop) - place) < 5, 'the place is kept after a change');
    // the tab's button starts over
    await page.locator('.ptab, .mtab, [role=tab], button').filter({hasText:/^Library$/}).first().click();
    await page.waitForFunction(() => document.querySelector('#view-library input[aria-label="Search Library"]')?.value === '');
  };
  let copies = COUNT;

  const phone = await browser.newPage({viewport:{width:390, height:844}});
  const phoneLoads = watch(phone);
  await phone.route('https://localhost/**', route => {
    const url = new URL(route.request().url());
    return route.fulfill({path:resolve('apps/web/dist' + (url.pathname === '/' ? '/index.html' : url.pathname))});
  });
  await phone.addInitScript(settings => {
    window.__manaVaultApp = {
      getSettings:async()=>settings, setSettings:async()=>{}, clearSettings:async()=>{}, setPendingSync:async()=>{},
      appInfo:async()=>({version:'test', android:'15', device:'Test phone'}), addListener:async(name, run)=>{ if (name === 'backButton') window.pressBack = run; return {remove:async()=>{}}; },
      takeLaunchOffer:async()=>({offer:null}), takeSharedFile:async()=>({file:null}), minimize:async()=>{}
    };
  }, {server, token:device.token, user:account.name, userId:device.id, notifications:false, wifiOnly:false});
  await phone.goto('https://localhost/');
  const tab = name => phone.locator('.ptab', {hasText:name}).click();
  const twice = async (where, card) => {
    for (let time = 1; time <= 3; time++) {
      await card.click();
      await cardPage(phone).getByRole('heading', {name:'Sample 001'}).waitFor({timeout:5000}).catch(() => { throw new Error(`${where}: the card did not open, try ${time}`); });
      await back(phone);
    }
  };
  await tab('Collection');
  await phone.locator('.ihitem').nth(1).click();
  await twice('Collection', phone.locator('#pmain [data-key^="c0"]').first());
  await tab('Decks');
  await phone.locator('.ihitem').first().click();
  await twice('Decks', phone.locator('#view-deck [role=option]', {hasText:'Sample 001'}).locator('.rowtitle'));
  // the phone's Back leaves the deck for the covers, then the covers for Home
  await phone.evaluate(() => window.pressBack());
  await phone.locator('#view-deck-home').waitFor();
  await phone.evaluate(() => window.pressBack());
  await phone.locator('.ptab.on', {hasText:'Home'}).waitFor();
  await tab('Search');
  const search = phone.locator('#pmain input').first();
  await search.fill('sample 001');
  await search.press('Enter');
  await twice('Search', phone.locator('#pmain [data-key="c0"]').first());
  await tab('Library');
  await library(phone, phoneLoads);

  const context = await browser.newContext({baseURL:server, viewport:{width:1500, height:900}});
  assert((await context.request.post('/api/login', {headers:{'x-mana-vault':'1'}, data:account})).ok());
  const page = await context.newPage();
  const loads = watch(page);
  await page.goto('/');
  await page.getByRole('tab', {name:'Library', exact:true}).or(page.getByRole('button', {name:'Library', exact:true})).first().click();
  await library(page, loads);

  assert.deepEqual(errors, []);
  console.log('A card opens again after closing it, and the Library keeps its place without loading again');
} finally {await browser.close(); await app.close(); db.close();}
