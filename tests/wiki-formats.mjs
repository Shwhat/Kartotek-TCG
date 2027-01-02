// Opens the format pages of the Wiki, follows their links to the rules, the brackets and the card search, on a desktop and a phone.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import { buildApp } from './apps/server/src/app.js';
import { cardInsertStatement } from './apps/server/src/database.js';
import { sampleRules } from './apps/server/src/rules-sample.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const db = new DatabaseSync(':memory:');
const notesFetcher = async (url) => ({ url, type: '', bytes: Buffer.from(url.endsWith('/rules')
  ? '<a href="https://media.wizards.com/2030/downloads/MagicCompRules 20300102.txt">TXT</a>' : sampleRules('January 2, 2030')) });
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false, notesFetcher });
const insert = cardInsertStatement(db);
[['Old Card', '{"modern":"not_legal"}'], ['New Card', '{"modern":"legal"}']].forEach(([name, legalities], index) => insert.run(`c${index}`, `o${index}`, name,
  '{R}', 1, 'Instant', '', 'R', 'R', legalities, 'tst', 'Test Set', String(index + 1), 'common', null, '2024-01-01', 'Artist'));
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  assert.ok((await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'judge', password: 'synthetic test' } })).ok());
  assert.ok((await context.request.post('/api/rules/check', { headers: { 'x-mana-vault': '1' }, data: {} })).ok());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10_000);
  const heading = (name) => page.getByRole('heading', { name, exact: true });
  // the first account starts in Administration, wherever the address points
  await page.goto('/');
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.goto('/app/wiki');

  const tree = page.getByRole('tree', { name: 'Formats' });
  await tree.getByText('All formats').click();
  await heading('All formats').waitFor();
  await shot(page, 'formats-all');
  await page.getByRole('cell', { name: 'Modern', exact: true }).getByRole('button').click();
  await heading('Modern').waitFor();
  await tree.getByText('Pauper', { exact: true }).waitFor(); // the group of the open page is unfolded
  assert.match(page.url(), /item=formats%3Amodern$/);

  await tree.getByText('Brawl', { exact: true }).click();
  await tree.getByText('Standard Brawl', { exact: true }).waitFor();
  await tree.getByRole('button', { name: 'Show formats under Commander' }).click();
  await tree.getByText('Commander', { exact: true }).nth(1).click();
  await heading('Commander').waitFor();
  await page.getByRole('row', { name: 'Starting life 40' }).waitFor();
  await shot(page, 'formats-commander');
  await page.getByRole('button', { name: 'The five brackets' }).click();
  await heading('The five brackets').waitFor();
  await page.goBack();
  await heading('Commander').waitFor();

  const search = page.getByRole('textbox', { name: 'Search notes' });
  await search.fill('signature spell');
  await page.getByRole('listbox', { name: 'Formats found' }).getByText('Oathbreaker', { exact: true }).click();
  await heading('Oathbreaker').waitFor();
  await search.fill('');

  // a rule opens in the Magic rules
  await page.goto('/app/wiki?item=formats%3Acanadian');
  await page.getByRole('button', { name: '100 General' }).click();
  await heading('100. Setup').waitFor();

  await page.goto('/app/wiki?item=formats%3Amodern');
  await page.getByRole('button', { name: 'Search cards legal in Modern' }).click();
  await page.getByText('New Card').first().waitFor();
  await page.waitForFunction(() => !document.body.innerText.includes('Old Card'));

  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await context.storageState() });
  const small = await phone.newPage();
  small.on('pageerror', (error) => errors.push(error.message));
  await small.goto('/app/wiki?item=formats%3Atwoheaded');
  await small.getByRole('heading', { name: 'Two-Headed Giant', exact: true }).waitFor();
  assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot(small, 'formats-phone');
  assert.deepEqual(errors, []);
  console.log('Wiki formats journey passed');
} finally {
  await browser.close();
  await app.close();
}
