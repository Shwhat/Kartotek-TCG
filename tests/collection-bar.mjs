// The collection's options sit on its bar, and move behind an Options button on a phone or a narrow bar.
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
const names = ['Alpha', 'Bravo', 'Carol', 'Delta'];
const insert = cardInsertStatement(db);
names.forEach((name, index) => insert.run(`c${index}`, `o${index}`, name, '{R}', 1, 'Instant', '', 'R', 'R', '{}', 'tst', 'Test Set',
  String(index + 1), 'common', null, '2024-01-01', 'Artist'));
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1600, height: 900 }, deviceScaleFactor: process.env.SCREENSHOTS ? 2 : 1 });
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers: { 'x-mana-vault': '1' }, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await send('/api/signup', { name: 'bar', password: 'synthetic test' });
  const main = (await (await context.request.get('/api/collections')).json())[0];
  await send(`/api/collections/${main.id}/cards/add`, { items: names.map((_, index) => ({ cardId: `c${index}`, foil: 0, quantity: index + 1 })) });

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const shot = async (name) => { if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` }); };
  await page.goto('/');
  await page.getByRole('tab', { name: 'Collection', exact: true }).or(page.getByRole('button', { name: 'Collection', exact: true })).first().click();
  const bar = page.getByRole('group', { name: 'Collection options' });
  const options = page.locator('.colhead').getByRole('button', { name: /^Options/ });
  const list = page.getByRole('listbox', { name: 'Collection' });
  await list.getByRole('option').first().waitFor();

  // on a wide window every option is on the bar and works from there
  assert.equal(await options.count(), 0, 'no Options button on a wide bar');
  await shot('wide');
  const choose = async (label, option) => {
    await bar.getByRole('button', { name: `${label}: ` }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
  };
  await bar.getByRole('button', { name: 'Large', exact: true }).click();
  await bar.getByRole('button', { name: 'List', exact: true }).click();
  assert.equal(await bar.getByRole('group', { name: 'Card size' }).count(), 0, 'card size is only for Grid');
  await choose('Sort', 'Quantity');
  await choose('Group by', 'Rarity');
  await list.getByText('Common').first().waitFor();
  await choose('Filter by deck', 'In a deck');
  await page.getByText('No rows match the filter tags').waitFor();
  await choose('Filter by deck', 'In decks or not');
  await bar.getByLabel('For trade only').check();
  await page.getByText('No rows match the filter tags').waitFor();
  await bar.getByLabel('For trade only').uncheck();
  await bar.getByLabel('Select several cards').check();
  await page.getByRole('toolbar', { name: 'Picked cards' }).waitFor();
  assert.equal(await list.locator('.rowcheck').count(), names.length);
  await shot('selecting');
  await bar.getByLabel('Select several cards').uncheck();

  // nothing on the bar runs past its edge at desktop widths
  for (const width of [1920, 1400, 1100, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(200);
    const fits = await page.locator('.colhead').evaluate((element) => element.scrollWidth <= element.clientWidth
      && [...element.querySelectorAll('button, input')].every((item) => item.getBoundingClientRect().right <= element.getBoundingClientRect().right + 1));
    assert.ok(fits, `bar fits at ${width}`);
    if (process.env.SCREENSHOTS) console.log(width, await page.locator('.colhead').evaluate((element) => [element.clientWidth, element.clientHeight]), 'Options:', await options.count());
    await shot(`w${width}`);
  }

  // on a phone the same options are behind the button, with the count of active filters
  await page.setViewportSize({ width: 390, height: 844 });
  await options.click();
  assert.equal(await bar.count(), 0, 'no options on the phone bar');
  const panel = page.getByRole('dialog', { name: 'Collection options' });
  await panel.getByLabel('For trade only').check();
  await shot('phone');
  await panel.getByRole('button', { name: 'Done', exact: true }).click();
  assert.match(await options.innerText(), /1/);
  console.log('Collection options verified on the bar and behind Options on a phone.');
} finally {
  await browser.close();
  await app.close();
}
