// The options of the collection and the other card views sit on their bars, and move behind an Options button on a phone or a narrow bar.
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

  const deck = await send('/api/decks', { name: 'Burn', format: 'casual' });
  await send(`/api/decks/${deck.id}/cards`, { cardId: 'c0', quantity: 2, zone: 'main' });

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

  // the other views: each has its options on the bar, and none runs past the edge
  await page.setViewportSize({ width: 1600, height: 900 });
  const open = async (name) => page.getByRole('tab', { name, exact: true }).or(page.getByRole('button', { name, exact: true })).first().click();
  const views = [
    ['Search', 'Search options', ['Group by', 'Search results layout', 'Show every printing']],
    ['Library', 'Library options', ['Library cards layout']],
    ['Decks', 'Deck options', ['Show cards as', 'Group by', 'Sort by', 'Edit as text...']],
    ['Trade', 'Search options', ['Group by', 'Search results layout', 'Show every printing']],
    ['Proxies', 'Print list options', ['Group by', 'Print list layout']],
  ];
  // the print list shows its options once it holds a card
  await list.getByRole('option').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Add to print list' }).click();
  for (const [name, title, controls] of views) {
    await open(name);
    if (name === 'Decks') {
      await page.locator('#view-deck .switcher').click();
      await page.locator('.swpop').getByText('Burn', { exact: true }).dblclick();
    }
    const group = page.getByRole('group', { name: title, exact: true });
    await group.waitFor();
    for (const control of controls) {
      const item = group.getByRole('button', { name: control }).or(group.getByRole('group', { name: control })).or(group.getByLabel(control)).first();
      assert.ok(await item.isVisible(), `${name}: ${control}`);
    }
    const inside = () => group.evaluate((element) => {
      const edge = element.parentElement.getBoundingClientRect().right + 1;
      return [...element.parentElement.querySelectorAll('button, input')].every((item) => item.getBoundingClientRect().right <= edge);
    });
    assert.ok(await inside(), `${name} fits`);
    await shot(`tab-${name}`);
    await page.setViewportSize({ width: 1300, height: 900 });
    await page.waitForTimeout(200);
    if (await group.count()) assert.ok(await inside(), `${name} fits a smaller window`);
    await shot(`tab-${name}-1300`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.view').getByRole('button', { name: /^Options/ }).first().waitFor();
    assert.equal(await group.count(), 0, `${name} has no options on the phone bar`);
    await page.setViewportSize({ width: 1600, height: 900 });
  }
  await open('Collection');

  // on a phone the same options are behind the button, with the count of active filters
  await page.setViewportSize({ width: 390, height: 844 });
  await options.click();
  assert.equal(await bar.count(), 0, 'no options on the phone bar');
  const panel = page.getByRole('dialog', { name: 'Collection options' });
  await panel.getByLabel('For trade only').check();
  await shot('phone');
  await panel.getByRole('button', { name: 'Done', exact: true }).click();
  assert.match(await options.innerText(), /1/);
  console.log('View options verified on every bar and behind Options on a phone.');
} finally {
  await browser.close();
  await app.close();
}
