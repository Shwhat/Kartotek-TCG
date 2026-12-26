// Moves several picked collection cards at once from the picked bar, the right-click menu and a row's move button.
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
const names = ['Alpha', 'Bravo', 'Carol', 'Delta'];
const insert = cardInsertStatement(db);
names.forEach((name, index) => insert.run(`c${index}`, `o${index}`, name, '{R}', 1, 'Instant', '', 'R', 'R', '{}', 'tst', 'Test Set',
  String(index + 1), 'common', null, '2024-01-01', 'Artist'));
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 } });
  const headers = { 'x-mana-vault': '1' };
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await send('/api/signup', { name: 'picker', password: 'synthetic test' });
  const from = await send('/api/collections', { name: 'Binder' });
  const to = (await (await context.request.get('/api/collections')).json()).find((item) => item.name === 'Main collection');
  await send(`/api/collections/${from.id}/cards/add`, { items: names.map((_, index) => ({ cardId: `c${index}`, foil: 0, quantity: index + 1 })) });
  const held = async (id) => (await (await context.request.get(`/api/collections/${id}/cards`)).json())
    .map((entry) => `${entry.name} ${entry.quantity}`).sort();
  const all = ['Alpha 1', 'Bravo 2', 'Carol 3', 'Delta 4'];

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Collection', exact: true }).or(page.getByRole('button', { name: 'Collection', exact: true })).first().click();
  await page.getByText('Binder', { exact: true }).first().click();
  const list = page.getByRole('listbox', { name: 'Collection' });
  const card = (name) => list.getByRole('option').filter({ has: page.locator(`:text-is("${name}")`) }).first();
  await card('Alpha').waitFor();

  /** Picks Alpha and Carol, opens Move with `open`, moves them, checks both collections, then undoes the move. */
  const check = async (what, open) => {
    await card('Alpha').click();
    await card('Carol').click({ modifiers: ['Control'] });
    await open();
    const dialog = page.locator('dialog#dlg[open]');
    await dialog.getByText('Move 2 entries').waitFor();
    await dialog.getByRole('button', { name: 'Move', exact: true }).click();
    await page.getByText('Moved 4 cards to Main collection').first().waitFor();
    assert.deepEqual(await held(to.id), ['Alpha 1', 'Carol 3'], what);
    assert.deepEqual(await held(from.id), ['Bravo 2', 'Delta 4'], what);
    await page.keyboard.press('Control+z');
    await card('Carol').waitFor();
    assert.deepEqual(await held(to.id), [], `${what}, undone`);
    assert.deepEqual(await held(from.id), all, `${what}, undone`);
  };
  const menu = page.getByRole('menu', { name: '2 picked' });
  const fromMenu = async () => {
    await card('Carol').click({ button: 'right' });
    await menu.getByRole('menuitem', { name: 'Move selected...', exact: true }).click();
  };
  await check('picked bar', () => page.getByRole('toolbar', { name: 'Picked cards' }).getByRole('button', { name: 'Move...', exact: true }).click());
  await check('right-click menu', fromMenu);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.keyboard.press('Escape');
  await check('right-click menu in the list', fromMenu);
  await check('move button', () => card('Alpha').getByRole('button', { name: 'Move 2 picked to another collection' }).click());

  // a card outside the picked ones keeps its own menu
  await card('Alpha').click();
  await card('Carol').click({ modifiers: ['Control'] });
  await card('Bravo').click({ button: 'right' });
  await page.getByRole('menu', { name: 'Bravo' }).getByRole('menuitem', { name: 'Move...', exact: true }).click();
  await page.locator('dialog#dlg[open]').getByText('Move Bravo').waitFor();
  await page.keyboard.press('Escape');

  // on a phone, a long press on a picked card opens the menu for all of them
  await page.getByRole('option', { selected: true }).first().waitFor();
  const row = card('Carol');
  const box = await row.boundingBox();
  await row.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: box.x + 5, clientY: box.y + 5, bubbles: true });
  await menu.waitFor();
  console.log('Picked cards moved together from the bar, the menu and the move button, and undo put them back');
} finally {
  await browser.close();
  await app.close();
  db.close();
}
