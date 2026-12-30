// The Advanced search field and the filter boxes fill each other in, and both find the same cards.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. SCREENSHOTS names a folder for pictures.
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
const card = (id, name, type, color, set, setName, rarity) => insert.run(id, `o${id}`, name, '{1}', 1, type, '', color, color, '{}', set, setName,
  id, rarity, null, '2024-01-01', 'Artist');
card('1', 'Llanowar Elves', 'Creature - Elf Druid', 'G', 'fdn', 'Foundations', 'common');
card('2', 'Goblin Boarders', 'Creature - Goblin Pirate', 'R', 'fdn', 'Foundations', 'common');
card('3', 'Burst Lightning', 'Instant', 'R', 'fdn', 'Foundations', 'common');
card('4', 'Mons Goblin Raiders', 'Creature - Goblin', 'R', 'lea', 'Limited Edition Alpha', 'common');
card('5', 'Arena Goblin', 'Creature - Goblin', 'R', 'pal', 'Arena League', 'rare');
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1600, height: 900 }, deviceScaleFactor: process.env.SCREENSHOTS ? 2 : 1 });
  const signup = await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'syntax', password: 'synthetic test' } });
  assert.ok(signup.ok());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('tab', { name: 'Search', exact: true }).or(page.getByRole('button', { name: 'Search', exact: true })).first().click();
  const syntax = page.locator('#flt-syntax');
  if (!await syntax.isVisible()) await page.getByText('Filters', { exact: true }).first().click();
  const set = page.locator('#flt-set');
  const found = async (count) => {
    await page.locator('#view-cards .phpos').filter({ hasText: new RegExp(`^${count} `) }).waitFor();
  };
  await found(5);

  // a box writes its term
  await set.pressSequentially('FDN');
  assert.equal(await syntax.inputValue(), 'set:fdn');
  await found(3);
  await page.locator('#flt-color').click();
  await page.getByRole('option', { name: 'Red', exact: true }).click();
  assert.equal(await syntax.inputValue(), 'set:fdn c:r');
  await found(2);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/filled.png` });

  // typed terms fill the boxes, and the text stays as typed
  await syntax.fill('');
  assert.equal(await set.inputValue(), '');
  await found(5);
  await syntax.pressSequentially('(t:elf or t:goblin) set:lea');
  assert.equal(await syntax.inputValue(), '(t:elf or t:goblin) set:lea');
  assert.equal(await set.inputValue(), 'lea');
  assert.equal(await page.locator('#flt-type').inputValue(), '');
  await found(1);

  // changing a box changes only its own term
  await set.fill('fdn');
  assert.equal(await syntax.inputValue(), '(t:elf or t:goblin) set:fdn');
  await found(2);

  // typing in the middle keeps the cursor there
  await syntax.fill('t:elf set:fdn');
  await syntax.evaluate((input) => input.setSelectionRange(2, 2));
  await syntax.pressSequentially('creature t:');
  assert.equal(await syntax.inputValue(), 't:creature t:elf set:fdn');
  assert.equal(await page.locator('#flt-type').inputValue(), 'creature');
  assert.equal(await page.locator('#flt-creature').inputValue(), 'elf');
  await found(1);

  // a set can also be found by its name
  await syntax.fill('set:foundations');
  assert.equal(await set.inputValue(), 'foundations');
  await found(3);

  // the search box at the top is linked the same way
  const search = page.getByRole('textbox', { name: 'Search cards' }).or(page.getByRole('combobox', { name: 'Search cards' }));
  assert.equal(await search.inputValue(), 'set:foundations');
  await search.fill('');
  assert.equal(await set.inputValue(), '');
  await search.pressSequentially('goblin boarders ');
  assert.equal(await search.inputValue(), 'goblin boarders ');
  assert.equal(await syntax.inputValue(), '');
  await found(1);
  await search.fill('');
  await search.pressSequentially('goblin set:lea');
  assert.equal(await set.inputValue(), 'lea');
  assert.equal(await syntax.inputValue(), 'set:lea');
  await found(1);
  await set.fill('FDN');
  assert.equal(await search.inputValue(), 'goblin set:fdn');
  await page.locator('#flt-color').click();
  await page.getByRole('option', { name: 'Red', exact: true }).click();
  assert.equal(await search.inputValue(), 'goblin set:fdn c:r');
  await found(1);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/search-box.png` });
  // it is still there after another tab
  await page.getByRole('tab', { name: 'Decks', exact: true }).or(page.getByRole('button', { name: 'Decks', exact: true })).first().click();
  await page.getByRole('tab', { name: 'Search', exact: true }).or(page.getByRole('button', { name: 'Search', exact: true })).first().click();
  assert.equal(await search.inputValue(), 'goblin set:fdn c:r');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await syntax.inputValue(), '');
  assert.equal(await set.inputValue(), '');
  await found(5);
  assert.deepEqual(errors, []);
  console.log('filter syntax: boxes and Advanced search field stay in step');
} finally {
  await browser.close();
  await app.close();
}
