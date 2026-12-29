// Cover cards in the Collections and Decks panels: each panel's switch, choosing a collection's cover card, and both after a reload.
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
const palette = { Angel: '#d9c27a', Dragon: '#b4452f', Forest: '#3f7d4c', Wizard: '#3b6ea8' };
const picture = (name) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#1b1b1b"/>
<rect x="24" y="24" width="440" height="632" rx="12" fill="${palette[name]}"/><rect x="44" y="96" width="400" height="290" fill="#0003"/><text x="48" y="78" font-family="sans-serif" font-size="46" fill="#fff">${name}</text></svg>`);
const price = db.prepare('UPDATE cards SET image_url = ?, price_usd = ? WHERE id = ?');
for (const [id, name, usd] of [['a', 'Angel', 4], ['d', 'Dragon', 20], ['f', 'Forest', 1], ['w', 'Wizard', 7]]) {
  insert.run(id, `o-${id}`, name, null, 3, 'Creature', '', '', '', '{}', 'aaa', 'Set aaa', id, 'rare', null, '2024-01-01', 'Artist');
  price.run(picture(name), usd, id);
}
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const headers = { 'x-mana-vault': '1' };
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await send('/api/signup', { name: 'owner', password: 'synthetic test' });
  const binder = await send('/api/collections', { name: 'Trade binder' });
  await send('/api/collections', { name: 'New box' });
  await send(`/api/collections/${binder.id}/cards/add`, { items: ['a', 'd', 'f'].map((cardId) => ({ cardId, foil: 0, quantity: 1 })) });
  const commander = await send('/api/decks', { name: 'Angel tribal', format: 'commander' });
  await send(`/api/decks/${commander.id}/cards`, { cardId: 'a', quantity: 1, zone: 'commander' });
  const modern = await send('/api/decks', { name: 'Blue tempo', format: 'modern' });
  for (const cardId of ['f', 'w']) await send(`/api/decks/${modern.id}/cards`, { cardId, quantity: 1, zone: 'main' });

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  const tab = (name) => page.getByRole('tab', { name, exact: true }).or(page.getByRole('button', { name, exact: true })).first();
  const row = (name) => page.locator('.colitem', { hasText: name });
  const cover = (name) => row(name).locator('img.navcover');
  const shows = async (name, card) => {
    await page.waitForFunction(([text, src]) => [...document.querySelectorAll('.colitem')].some((item) => item.textContent.includes(text)
      && item.querySelector('img.navcover')?.getAttribute('src') === src), [name, picture(card)]);
  };
  // the Decks panel is behind Filters
  const openDecks = () => page.locator('[data-panel="decks"]').click({ position: { x: 20, y: 10 } });
  await tab('Collection').click();
  await row('Trade binder').waitFor();
  assert.equal(await page.locator('.navcover').count(), 0, 'covers start off');
  const covers = (name) => page.locator('.pbody').filter({ has: row(name) }).getByRole('button', { name: 'Covers', exact: true });
  await covers('Trade binder').click();
  await shows('Trade binder', 'Dragon');
  assert.equal(await row('New box').locator('.navcover.none').count(), 1, 'an empty collection keeps the space');

  // another card becomes the cover card
  await row('Trade binder').click();
  const target = page.getByRole('listbox', { name: 'Collection' }).getByAltText('Forest');
  await target.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Use as cover card' }).click();
  await shows('Trade binder', 'Forest');
  await target.click({ button: 'right' });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu.png` });
  await page.getByRole('menuitem', { name: 'Stop using as cover card' }).click();
  await shows('Trade binder', 'Dragon');

  // the Decks panel has its own switch
  await openDecks();
  await row('Angel tribal').waitFor();
  assert.equal(await cover('Angel tribal').count(), 0, 'the Decks panel has its own switch');
  await covers('Angel tribal').click();
  await shows('Angel tribal', 'Angel');
  await shows('Blue tempo', 'Wizard');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/panels.png` });

  // both choices are kept
  await page.waitForTimeout(900);
  await page.reload();
  await openDecks();
  await shows('Blue tempo', 'Wizard');
  await shows('Trade binder', 'Dragon');
  await covers('Trade binder').click();
  await page.waitForFunction(() => ![...document.querySelectorAll('.colitem')].some((item) => item.textContent.includes('Trade binder') && item.querySelector('.navcover')));
  assert.deepEqual(errors, []);
  console.log('panel covers: ok');
} finally {
  await browser.close();
  await app.close();
}
