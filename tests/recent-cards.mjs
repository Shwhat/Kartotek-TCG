// Shows only recently added cards in card searches: the choice, the days back, the tag that ends it, and what it leaves alone.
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
const card = (id, oracle, name, set, daysAgo) => {
  insert.run(id, oracle, name, null, 0, 'Artifact', '', '', '', '{}', set, `Set ${set}`, '1', 'common', null, '2024-01-01', 'Artist');
  if (daysAgo !== null) db.prepare('UPDATE cards SET added_on = ? WHERE id = ?').run(new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10), id);
};
card('old', 'ring', 'Old Ring', 'aaa', null);
card('reprint', 'ring', 'Old Ring', 'bbb', 2);
card('lamp', 'lamp', 'Late Lamp', 'bbb', 20);
card('never', 'never', 'Never New', 'aaa', null);
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const signup = await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'owner', password: 'synthetic test' } });
  assert.ok(signup.ok());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/');
  const search = page.getByRole('tab', { name: 'Search', exact: true }).or(page.getByRole('button', { name: 'Search', exact: true })).first();
  await search.click();
  const results = page.getByRole('listbox', { name: 'Search results' }).getByRole('option');
  const count = async (n) => { await page.waitForFunction((want) => document.querySelectorAll('[aria-label="Search results"] [role=option]').length === want, n); };
  await count(3);
  const summary = page.getByText('Show in search results', { exact: true });
  if (!await summary.isVisible()) await page.getByRole('button', { name: 'Filters', exact: true }).first().click();
  await summary.click();
  const only = page.getByLabel('Only recently added cards');
  const saved = () => page.waitForResponse((response) => response.url().includes('/api/cards?') && response.ok());
  await Promise.all([saved(), only.check()]);
  await count(1);
  await page.getByText('Added in the last 7 days', { exact: false }).waitFor();
  const days = page.getByLabel('Days back');
  await days.fill('30');
  await count(2);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/recent-cards.png` });
  await days.fill('');
  await days.blur();
  assert.equal(await days.inputValue(), '30', 'an empty number is not saved');
  await days.fill('1');
  await count(0);

  // adding a recent reprint still offers its older printing
  await days.fill('7');
  await count(1);
  await results.first().dblclick();
  await page.getByText('2 of 2 printings', { exact: true }).waitFor();
  await page.keyboard.press('Escape');

  // the choice stays after a reload, and its tag ends it
  await page.waitForTimeout(1500);
  await page.reload();
  await search.click();
  await count(1);
  await page.getByRole('button', { name: 'Remove filter Added in the last 7 days', exact: true }).click();
  await count(3);
  assert.deepEqual(errors, []);
  console.log('Searches showed only recently added cards, for the chosen days');
} finally {
  await browser.close();
  await app.close();
  db.close();
}
