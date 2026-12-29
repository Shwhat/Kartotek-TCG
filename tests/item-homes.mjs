// The phone's home screens of Collections and Decks: covers as a grid or a list, opening one, and the ways back.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build.
import { buildApp } from './apps/server/src/app.js';
import { cardInsertStatement } from './apps/server/src/database.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const insert = cardInsertStatement(db);
const cards = [['a', 'Angel', 4, '#d9c27a'], ['d', 'Dragon', 20, '#b4452f'], ['f', 'Forest', 1, '#3f7d4c'], ['w', 'Wizard', 7, '#3b6ea8'], ['z', 'Zombie', 3, '#54465e']];
const picture = (name) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#1b1b1b"/>
<rect x="24" y="24" width="440" height="632" rx="12" fill="${cards.find((card) => card[1] === name)[3]}"/><rect x="44" y="96" width="400" height="290" fill="#0003"/><text x="48" y="78" font-family="sans-serif" font-size="46" fill="#fff">${name}</text></svg>`);
for (const [id, name, usd] of cards) {
  insert.run(id, `o-${id}`, name, null, 3, 'Creature', '', '', '', '{}', 'aaa', 'Set aaa', id, 'rare', null, '2024-01-01', 'Artist');
  db.prepare('UPDATE cards SET image_url = ?, price_usd = ? WHERE id = ?').run(picture(name), usd, id);
}
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const headers = { 'x-mana-vault': '1' };
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  // the first account is the administrator, whose reload opens the server's first-run setup
  await send('/api/signup', { name: 'admin', password: 'synthetic test' });
  await send('/api/signup', { name: 'owner', password: 'synthetic test' });
  for (const [name, ids] of [['Trade binder', ['a', 'd', 'f']], ['Blue box', ['w']], ['New box', []]]) {
    const made = await send('/api/collections', { name });
    if (ids.length) await send(`/api/collections/${made.id}/cards/add`, { items: ids.map((cardId) => ({ cardId, foil: 0, quantity: 1 })) });
  }
  for (const [name, format, cardId, zone] of [['Angel tribal', 'commander', 'a', 'commander'], ['Blue tempo', 'modern', 'w', 'main'], ['Dragon hoard', 'commander', 'd', 'commander'],
    ['Graveyard shift', 'modern', 'z', 'main'], ['Untitled ideas', 'casual', null], ['Mono green', 'pauper', 'f', 'main']]) {
    const deck = await send('/api/decks', { name, format });
    if (cardId) await send(`/api/decks/${deck.id}/cards`, { cardId, quantity: 1, zone });
  }

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  const shot = async (name) => { if (process.env.SHOTS) { await page.waitForTimeout(3000); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
  const tab = (name) => page.locator('#ptabs').getByRole('button', { name, exact: true }).tap();
  const item = (name) => page.locator('.ihitem', { hasText: name });
  const home = (kind) => page.locator(`#view-${kind}-home`);
  const filters = page.locator('#pbar').getByRole('button', { name: 'Filters' });
  const query = () => new URL(page.url()).search;
  await page.goto('/');

  // Decks: the home screen first, as a grid with every deck's cover
  await tab('Decks');
  await item('Angel tribal').waitFor();
  assert.equal(await page.locator('.ihitem').count(), 6);
  assert.equal(await item('Dragon hoard').locator('img').getAttribute('src'), picture('Dragon'));
  assert.equal(await item('Untitled ideas').locator('.ihcover.none').count(), 1, 'a deck without cards keeps the space');
  assert.equal(await page.locator('.ihitems.grid').count(), 1);
  assert.equal(await filters.count(), 0);
  assert.equal(query(), '');
  const [first, second] = [await page.locator('.ihitem').nth(0).boundingBox(), await page.locator('.ihitem').nth(1).boundingBox()];
  assert.equal(first.y, second.y, 'the grid has two covers in a row');
  await shot('decks-grid');

  // finding, then the list
  await page.getByLabel('Find a deck').fill('blue');
  assert.equal(await page.locator('.ihitem').count(), 1);
  await page.getByLabel('Find a deck').fill('');
  await page.getByRole('button', { name: 'List', exact: true }).tap();
  await page.locator('.ihitems.list').waitFor();
  await shot('decks-list');

  // opening one shows the deck with its switcher; the other tabs leave it open
  await item('Blue tempo').tap();
  const switcher = page.locator('#view-deck .switcher');
  await switcher.waitFor();
  assert.match(await switcher.textContent(), /Blue tempo/);
  assert.match(query(), /item=/);
  await filters.waitFor();
  await shot('deck-open');
  await switcher.tap();
  await page.locator('.swrow', { hasText: 'Angel tribal' }).tap();
  await page.waitForFunction(() => document.querySelector('#view-deck .switcher')?.textContent.includes('Angel tribal'));
  await tab('Search');
  await tab('Decks');
  await switcher.waitFor();

  // three ways back: the button, the tab and the browser's Back
  await page.getByRole('button', { name: 'Back to all decks' }).tap();
  await home('deck').waitFor();
  assert.equal(query(), '');
  assert.equal(await page.locator('.ihitems.list').count(), 1, 'the list is kept');
  await item('Dragon hoard').tap();
  await switcher.waitFor();
  await tab('Decks');
  await home('deck').waitFor();
  await item('Dragon hoard').tap();
  await switcher.waitFor();
  await page.goBack();
  await home('deck').waitFor();
  await page.goForward();
  await page.waitForFunction(() => document.querySelector('#view-deck .switcher')?.textContent.includes('Dragon hoard'));

  // Collections has its own choice of grid or list
  await tab('Collection');
  await item('Trade binder').waitFor();
  assert.equal(await page.locator('.ihitems.grid').count(), 1);
  assert.equal(await item('Trade binder').locator('img').getAttribute('src'), picture('Dragon'));
  assert.equal(await item('All collections').locator('img').count(), 2, 'All collections shows the covers together');
  await shot('collections-grid');
  await item('Trade binder').tap();
  await page.locator('#view-collection .switcher').waitFor();
  assert.match(await page.locator('#view-collection .switcher').textContent(), /Trade binder/);
  await page.getByRole('listbox', { name: 'Collection' }).getByAltText('Dragon').waitFor();

  // a reload opens the same collection, and the choices are kept
  await page.waitForTimeout(900);
  await page.reload();
  await page.locator('#view-collection .switcher').waitFor();
  await tab('Collection');
  await item('All collections').tap();
  await page.waitForFunction(() => document.querySelector('#view-collection .switcher')?.textContent.includes('All collections'));
  await tab('Decks');
  await page.locator('.ihitems.list').waitFor();

  // a new deck opens at once, and deleting it goes back
  await page.getByRole('button', { name: 'New...', exact: true }).tap();
  await page.locator('dialog input').first().fill('Fresh deck');
  await page.locator('dialog button[type=submit], dialog .primary').first().tap();
  await page.waitForFunction(() => document.querySelector('#view-deck .switcher')?.textContent.includes('Fresh deck'));
  await tab('Decks');
  await item('Fresh deck').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete' }).tap();
  await page.locator('dialog').getByRole('button', { name: 'Delete deck' }).tap();
  await item('Fresh deck').waitFor({ state: 'detached' });

  // the wide layout has no home screens
  const desk = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, storageState: await context.storageState() });
  const wide = await desk.newPage();
  await wide.goto('/app/collection');
  await wide.locator('#view-collection .switcher').waitFor();
  assert.equal(await wide.locator('.itemhome, .homeback').count(), 0);
  // narrowing the window keeps the open collection
  await wide.setViewportSize({ width: 390, height: 844 });
  await wide.locator('#app.phone #view-collection .switcher').waitFor();
  assert.deepEqual(errors, []);
  console.log('item homes: ok');
} finally {
  await browser.close();
  await app.close();
}
