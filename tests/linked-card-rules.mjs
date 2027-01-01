// The card maker's Printing of link: the legality and rulings of the real card in the card maker, after a save, and on the card.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. SHOT=folder saves a picture.
import { buildApp } from './apps/server/src/app.js';
import { cardInsertStatement } from './apps/server/src/database.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const db = new DatabaseSync(':memory:');
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const legalities = { commander: 'banned', legacy: 'banned', vintage: 'restricted', modern: 'not_legal', oldschool: 'legal' };
cardInsertStatement(db).run('real', 'o-lotus', 'Ebony Lotus', '{0}', 0, 'Artifact', '', '', '', JSON.stringify(legalities), 'aaa', 'First Set', '7', 'rare', null, '1993-08-05', 'Artist');
db.prepare("INSERT INTO rulings (oracle_id, published_at, source, comment) VALUES ('o-lotus', '2004-10-04', 'wotc', 'This is a mana ability.')").run();
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers: { 'x-mana-vault': '1' }, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await send('/api/signup', { name: 'maker', password: 'synthetic test' });
  await send('/api/custom/sets', { code: 'tide', name: 'Tidewater' });
  const face = { name: 'My Lotus', manaCost: '{0}', typeLine: 'Artifact', oracleText: '', power: '', toughness: '', loyalty: '' };
  const { id } = await send('/api/custom/cards', {
    card: { setCode: 'tide', collectorNumber: '1', rarity: 'rare', finishes: ['nonfoil'], front: face, legalities: { modern: 'legal' } },
    design: { front: { name: 'My Lotus', manaCost: '{0}', typeLine: 'Artifact' }, legal: ['modern'] }, picture: PNG,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  await page.getByRole('tab', { name: 'Proxies', exact: true }).or(page.getByRole('button', { name: 'Proxies', exact: true })).first().click();
  await page.getByRole('tab', { name: 'Card maker', exact: true }).click();
  const modern = page.locator('.legalgrid').getByLabel('Modern', { exact: true });
  // The blank draft also has a legal grid. Wait for the saved fixture before reading it.
  await page.waitForFunction(() => document.querySelector('#cm-name')?.value === 'My Lotus');
  await modern.waitFor();
  assert.ok(await modern.isChecked(), 'an independent card has its own boxes');

  await page.getByRole('button', { name: 'Choose card...' }).click();
  const find = page.getByLabel('Find an existing card');
  await find.fill('Ebony Lotus');
  await find.press('Enter');
  await page.getByTitle('Ebony Lotus (AAA) 7').click();
  const rules = page.locator('.linkedrules');
  await rules.getByText('Format legality').click();
  await rules.getByText('Rulings', { exact: true }).click();
  await rules.getByText('This is a mana ability.').waitFor();
  await rules.locator('.cardlegalities > div', { hasText: 'Commander' }).filter({ hasText: 'banned' }).first().waitFor();
  assert.equal(await page.locator('.legalgrid').count(), 0, 'the boxes give way to the real card');
  await rules.scrollIntoViewIfNeeded();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/card-maker.png` });

  await page.getByRole('button', { name: /^Save/ }).first().click();
  await page.getByText('Not saved yet').waitFor({ state: 'detached' });
  const card = await (await context.request.get(`/api/cards/${id}`)).json();
  assert.deepEqual(JSON.parse(card.legalities), legalities);
  assert.equal((await (await context.request.get(`/api/cards/${id}/rulings`)).json())[0].text, 'This is a mana ability.');

  await page.getByRole('button', { name: 'Remove link' }).click();
  assert.ok(await modern.isChecked(), 'the own choices come back without the link');
  assert.deepEqual(errors, []);
  console.log('Linked custom cards show the real card\'s legality and rulings');
} finally {
  await browser.close();
  await app.close();
}
