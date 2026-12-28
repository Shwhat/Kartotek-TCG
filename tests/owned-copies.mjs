// Opens the copies behind OWNED in card search: every printing or one printing, across collections, without proxies or wishlists.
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
const card = (id, oracle, name, set, number, released) => insert.run(id, oracle, name, null, 0, 'Basic Land', '', '', 'U', '{}', set, `Set ${set}`,
  number, 'common', null, released, 'Artist');
card('i1', 'island', 'Island', 'aaa', '1', '2023-01-01');
card('i2', 'island', 'Island', 'bbb', '2', '2024-01-01');
card('f1', 'forest', 'Forest', 'aaa', '3', '2023-01-01');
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
  await send('/api/signup', { name: 'owner', password: 'synthetic test' });
  const binder = await send('/api/collections', { name: 'Binder' });
  const box = await send('/api/collections', { name: 'Box' });
  const wishes = await send('/api/collections', { name: 'Wishes', kind: 'wishlist' });
  const add = (id, items) => send(`/api/collections/${id}/cards/add`, { items });
  await add(binder.id, [{ cardId: 'i1', foil: 0, quantity: 40 }, { cardId: 'i2', foil: 1, quantity: 5 }, { cardId: 'f1', foil: 0, quantity: 3 },
    { cardId: 'i1', foil: 0, quantity: 9, proxy: true }]);
  await add(box.id, [{ cardId: 'i2', foil: 0, quantity: 25 }]);
  await add(wishes.id, [{ cardId: 'i2', foil: 0, quantity: 7 }]);

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  const tab = (name) => page.getByRole('tab', { name, exact: true }).or(page.getByRole('button', { name, exact: true })).first();
  // the Collection tab starts on one collection with a filter that would hide the copies
  await tab('Collection').click();
  await page.getByText('Binder', { exact: true }).first().click();
  const filter = page.getByRole('textbox', { name: 'Filter collection' });
  await filter.fill('Forest');
  const list = page.getByRole('listbox', { name: 'Collection' });
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  await tab('Search').click();
  const owned = (name) => page.getByRole('button', { name: new RegExp(`^Owned \\d+, show the copies of ${name}$`) });
  const tag = (label) => page.getByRole('button', { name: `Remove filter Owned: ${label}`, exact: true });
  const copies = async () => (await list.locator('.qn').allInnerTexts()).reduce((sum, text) => sum + Number(text), 0);
  await owned('Island').first().waitFor();
  assert.equal(await owned('Island').count(), 1);
  assert.equal(await owned('Island').innerText(), 'OWNED 70');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/search.png` });
  await owned('Island').click();
  await tag('Island').waitFor();
  assert.equal(await filter.inputValue(), '');
  await list.getByRole('option').nth(2).waitFor();
  assert.equal(await list.getByRole('option').count(), 3, 'every printing, without the proxies and the wishlist');
  assert.equal(await copies(), 70);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/owned.png` });

  // Back returns to the search, and the copies can be acted on
  await page.goBack();
  await owned('Island').click();
  await list.getByRole('option').filter({ hasText: 'Box' }).getByRole('button', { name: 'Move Island to another collection' }).click();
  const dialog = page.locator('dialog#dlg[open]');
  await dialog.getByRole('button', { name: 'Move', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await list.getByRole('option').filter({ hasText: 'Box' }).getByRole('button', { name: 'Remove Island from collection' }).click();
  await dialog.getByRole('button', { name: 'Remove all' }).click();
  await list.getByRole('option').filter({ hasText: 'Box' }).waitFor({ state: 'detached' });
  assert.equal(await list.getByRole('option').count(), 2);
  await page.keyboard.press('Control+z');
  await list.getByRole('option').filter({ hasText: 'Box' }).waitFor();

  // opening one collection ends the list
  await page.getByText('Binder', { exact: true }).first().click();
  await list.getByRole('option').filter({ hasText: 'Forest' }).waitFor();
  assert.equal(await tag('Island').count(), 0);

  // with Show every printing the number and the list are for one printing
  await tab('Search').click();
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByLabel('Show every printing').check();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByText('OWNED 30', { exact: true }).click();
  await tag('Island (BBB) 2').waitFor();
  await list.getByRole('option').nth(1).waitFor();
  assert.equal(await copies(), 30);
  assert.deepEqual(errors, []);
  console.log('OWNED opened the copies it counts, and they could be moved and removed');
} finally {
  await browser.close();
  await app.close();
  db.close();
}
