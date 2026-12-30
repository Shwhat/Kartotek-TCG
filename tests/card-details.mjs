// Checks that card pictures show every detail the card layout places, for an account saved before layout version 4 (prices off).
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build.
import { buildApp } from './apps/server/src/app.js';
import { cardInsertStatement, cardPricesStatement } from './apps/server/src/database.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const insert = cardInsertStatement(db);
const price = cardPricesStatement(db);
['Alpha', 'Bravo'].forEach((name, index) => {
  insert.run(`c${index}`, `o${index}`, name, '{R}', 1, 'Instant', '', 'R', 'R', '{}', 'tst', 'Test Set', String(index + 1), 'common', null, '2024-01-01', 'Artist');
  price.run('1.50', '3.25', null, null, null, null, `c${index}`);
});
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 } });
  const headers = { 'x-mana-vault': '1' };
  const send = async (url, data, method = 'post') => {
    const response = await context.request[method](url, { headers, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json().catch(() => null);
  };
  await send('/api/signup', { name: 'details', password: 'synthetic test' });
  const [main] = await (await context.request.get('/api/collections')).json();
  // Alpha is one regular copy; Bravo is a regular and a foil copy
  await send(`/api/collections/${main.id}/cards/add`, { items: [
    { cardId: 'c0', foil: 0, quantity: 1 }, { cardId: 'c1', foil: 0, quantity: 1 }, { cardId: 'c1', foil: 1, quantity: 1 }] });
  const deck = await send('/api/decks', { name: 'Burn', format: 'casual' });
  await send(`/api/decks/${deck.id}/cards`, { cardId: 'c0', quantity: 1, zone: 'main', finish: 0 });
  await send('/api/prefs', { appVersion: '0.65.4', pricesOnPictures: false, cardLayout: { version: 3, same: true }, openCollection: main.id, lastDeckId: deck.id,
    collectionLayout: 'grid', libraryLayout: 'grid', searchLayout: 'grid', deckView: 'grid' }, 'put');

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto('/');
  const tab = (name) => page.getByRole('tab', { name, exact: true }).or(page.getByRole('button', { name, exact: true })).first().click();
  const frame = (name) => page.locator('.cardframe').filter({ has: page.locator(`.pocketname:text-is("${name}")`) }).first();
  const shows = async (name, texts, where) => {
    await frame(name).waitFor();
    for (const text of texts) assert.ok(await frame(name).getByText(text, { exact: true }).first().isVisible(), `${where}: ${name} shows ${text}`);
  };
  await tab('Search');
  await shows('Alpha', ['OWNED 1', '$1.50', '+ Wishlist'], 'Search');
  await tab('Library');
  await shows('Alpha', ['1x', 'REGULAR', '$1.50', 'Unclassified', 'Edit library details'], 'Library');
  await tab('Decks');
  await shows('Alpha', ['1x', 'REGULAR', '$1.50'], 'Decks');
  await tab('Collection');
  await page.getByText('Main collection', { exact: true }).first().click();
  await shows('Alpha', ['1x', 'REGULAR', '$1.50'], 'Collection');
  await shows('Bravo', ['2x', 'REGULAR', 'FOIL', '$1.50'], 'Collection');

  // prices off: the price sits in Hidden, and stays off after a reload
  const viewMenu = async (name) => {
    await page.getByRole('menuitem', { name: 'View', exact: true }).or(page.getByRole('button', { name: 'View', exact: true })).first().click();
    await page.getByText(name, { exact: true }).last().click();
  };
  await viewMenu('Prices on pictures');
  await frame('Alpha').getByText('$1.50').waitFor({ state: 'detached' });
  await page.waitForResponse((response) => response.url().endsWith('/api/prefs') && response.request().method() === 'PUT');
  await page.reload();
  await tab('Collection');
  await frame('Alpha').waitFor();
  assert.equal(await frame('Alpha').getByText('$1.50').count(), 0, 'a price turned off stays off');

  // giving the price a place turns prices on
  await viewMenu('Card layout...');
  const dialog = page.locator('dialog#dlg[open]');
  const hidden = dialog.getByRole('group', { name: 'Hidden' });
  await hidden.getByRole('button', { name: 'Price' }).click();
  await dialog.getByRole('group', { name: 'Top right of the picture' }).click();
  assert.ok(await frame('Alpha').locator('.cfcorner.tr').getByText('$1.50').isVisible());

  // hidden in the layout, the menu puts the price back
  await dialog.getByRole('button', { name: 'Price' }).click();
  await hidden.click();
  assert.equal(await frame('Alpha').getByText('$1.50').count(), 0, 'a price in Hidden is not shown');
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  await viewMenu('Prices on pictures');
  await viewMenu('Prices on pictures');
  await shows('Alpha', ['$1.50'], 'Collection, prices turned on again');

  // the Library's own lines are part of the layout, and can be changed for the Library alone
  await tab('Library');
  await shows('Alpha', ['Main collection | TST #1', 'Call number: None until the card has a class'], 'Library');
  await viewMenu('Card layout...');
  await dialog.getByLabel('Same layout everywhere').uncheck();
  assert.ok(await dialog.getByRole('button', { name: 'Library', exact: true }).or(dialog.getByRole('radio', { name: 'Library', exact: true })).first().isVisible());
  const place = async (item, where) => {
    await dialog.getByRole('button', { name: item, exact: true }).click();
    await dialog.getByRole('group', { name: where, exact: true }).click({ position: { x: 5, y: 5 } });
  };
  assert.ok(await hidden.getByRole('button', { name: 'Library locations' }).isVisible(), 'locations are off to begin with');
  await place('Library call number', 'Hidden');
  await frame('Alpha').getByText('Call number:').waitFor({ state: 'detached' });
  await place('Library collection and set', 'Bottom left of the picture');
  await frame('Alpha').locator('.cfcorner.bl').getByText('TST #1').waitFor();
  await place('Library locations', 'Second line');
  await frame('Alpha').getByText('No location: 1').waitFor();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/window.png` });
  await dialog.getByRole('button', { name: 'Decks', exact: true }).or(dialog.getByRole('radio', { name: 'Decks', exact: true })).first().click();
  assert.equal(await dialog.getByRole('button', { name: 'Library call number' }).count(), 0, 'Library items are only in the Library section');
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/after.png` });

  // the checkbox on the bar puts hidden locations back
  await viewMenu('Card layout...');
  await place('Library locations', 'Hidden');
  await frame('Alpha').getByText('No location: 1').waitFor({ state: 'detached' });
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  await page.getByLabel('Show where cards are stored').uncheck();
  await page.getByLabel('Show where cards are stored').check();
  await frame('Alpha').getByText('No location: 1').waitFor();
  console.log('Card pictures show the details the card layout places');
} finally {
  await browser.close();
  await app.close();
  db.close();
}
