// On a phone, and always in the Android app, the Trade view has a full-screen tab for each person and a summary.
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
for (let index = 0; index < 48; index++) {
  insert.run(`c${index}`, `o${index}`, `Card ${String(index + 1).padStart(2, '0')}`, '{R}', 1, 'Instant', '', 'R', 'R', '{}', 'tst', 'Test Set',
    String(index + 1), 'common', null, '2024-01-01', 'Artist');
}
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const options = { baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SCREENSHOTS ? 2 : 1, hasTouch: true, isMobile: true };
  const context = await browser.newContext(options);
  const other = await browser.newContext(options);
  const send = async (who, url, data) => {
    const response = await who.request.post(url, { headers: { 'x-mana-vault': '1' }, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await send(context, '/api/signup', { name: 'Alex', password: 'synthetic test' });
  await send(other, '/api/signup', { name: 'Robin', password: 'synthetic test' });
  for (const who of [context, other]) {
    const main = (await (await who.request.get('/api/collections')).json())[0];
    await send(who, `/api/collections/${main.id}/cards/add`, { items: Array.from({ length: 48 }, (_, index) => ({ cardId: `c${index}`, foil: 0, quantity: 2 })) });
  }
  const openTrade = async (who) => {
    const page = await who.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto('/');
    await page.locator('#ptabs').getByRole('button', { name: 'Home', exact: true }).click();
    await page.locator('.homeparts').getByRole('button', { name: 'Trade', exact: true }).click();
    return page;
  };
  const shot = async (page, name) => { if (process.env.SCREENSHOTS) await page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` }); };
  const page = await openTrade(context);
  const tab = (name) => page.getByRole('tab', { name });
  const mine = page.getByRole('listbox', { name: 'Cards you can give' });
  const theirs = page.getByRole('listbox', { name: 'Cards you can get' });

  // the first tab is yours, and only its cards are on the screen
  assert.equal(await page.getByRole('tab').count(), 3);
  assert.equal(await tab(/^You give/).getAttribute('aria-selected'), 'true');
  await page.getByLabel('All cards, not only for trade').check();
  await mine.getByRole('option').first().waitFor();
  assert.equal(await theirs.count(), 0, 'the other person is not on your tab');
  const fills = async (list, name) => {
    const [box, bar] = [await list.locator('xpath=..').boundingBox(), await page.locator('#ptabs').boundingBox()];
    assert.ok(Math.abs(box.y + box.height - bar.y) <= 1, `${name}: the cards reach the bottom bar`);
    assert.ok(box.height > 844 * 0.6, `${name}: the cards take most of the screen, ${box.height}`);
    const [search, sort] = await Promise.all([page.getByLabel(name === 'You give' ? 'Search cards you give' : 'Search cards you get'), page.getByRole('button', { name: /^Sort/ })]
      .map((item) => item.filter({ visible: true }).boundingBox()));
    assert.ok(sort.y < search.y + search.height, `${name}: search and sort share a line`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name}: nothing runs off the side`);
  };
  await shot(page, 'first');
  await fills(mine, 'You give');

  // adding a card with no trade open starts one and stays on the tab
  await mine.getByRole('option', { name: 'Card 01' }).locator('xpath=ancestor::*[.//button][1]').getByRole('button', { name: '+ Give' }).click();
  await tab(/^You give ?1 cards?,/).waitFor();
  assert.equal(await tab(/^You give/).getAttribute('aria-selected'), 'true');
  await shot(page, 'you-give');

  // each tab keeps its place and its own search
  await mine.locator('xpath=..').evaluate((element) => { element.scrollTop = 400; });
  await tab(/^They give/).click();
  await theirs.getByRole('option').first().waitFor();
  assert.equal(await mine.count(), 0);
  await fills(theirs, 'They give');
  await page.getByLabel('Search cards you get').fill('Card 07');
  await theirs.getByRole('option', { name: 'Card 08' }).waitFor({ state: 'detached' });
  await theirs.locator('xpath=..').getByRole('button', { name: '+ Get' }).first().click();
  await tab(/^They give ?1 cards?,/).waitFor();
  await shot(page, 'they-give');
  await tab(/^You give/).click();
  assert.equal(await page.getByLabel('Search cards you give').inputValue(), '');
  assert.equal(await mine.locator('xpath=..').evaluate((element) => element.scrollTop), 400, 'the cards stay where they were');

  // the summary holds both lists, the balance and the commands
  await tab(/^Summary/).click();
  const give = page.getByRole('region', { name: 'You give' });
  const get = page.getByRole('region', { name: 'You get' });
  await give.getByText('Card 01').waitFor();
  await get.getByText('Card 07').waitFor();
  await page.getByRole('group', { name: 'Trade balance' }).waitFor();
  assert.equal(await page.getByRole('searchbox').or(page.getByLabel('Search cards you give')).filter({ visible: true }).count(), 0, 'no search on the summary');
  await give.getByRole('button', { name: 'Add one Card 01' }).click();
  await tab(/^You give ?2 cards?,/).waitFor();
  assert.ok(await give.locator('.tlines').evaluate((element) => element.scrollHeight <= element.clientHeight + 1), 'every control of a line shows');
  await shot(page, 'summary');

  // a trade with another account names that person, and opens on the summary for the one who has to answer
  const [trade] = await (await context.request.get('/api/trades')).json();
  const people = await (await context.request.get('/api/users')).json();
  const collection = (await (await context.request.get('/api/collections')).json())[0];
  await send(context, `/api/trades/${trade.id}/send`, { userId: people.find((person) => person.name === 'Robin').id, collectionId: collection.id });
  const answer = await openTrade(other);
  await answer.getByRole('button', { name: 'Accept trade...' }).waitFor();
  assert.equal(await answer.getByRole('tab', { name: /^Summary/ }).getAttribute('aria-selected'), 'true');
  await answer.getByRole('tab', { name: /^Alex gives ?2 cards?,/ }).click();
  await answer.getByText('Choose where the cards you get go before changing the offer.').filter({ visible: true }).waitFor();
  await shot(answer, 'answer');

  // a new trade goes to your cards
  await answer.getByRole('tab', { name: /^Summary/ }).click();
  await answer.getByRole('button', { name: 'New...' }).click();
  await answer.getByRole('button', { name: 'Start trade' }).click();
  await answer.getByRole('tab', { name: /^You give ?0 cards?,/, selected: true }).waitFor();

  // the wide website keeps both sides next to each other
  const wide = await browser.newContext({ baseURL, viewport: { width: 1500, height: 900 }, storageState: await context.storageState() });
  const desk = await wide.newPage();
  await desk.goto('/');
  await desk.getByRole('tab', { name: 'Trade', exact: true }).click();
  await desk.getByRole('listbox', { name: 'Cards you can give' }).waitFor();
  await desk.getByRole('listbox', { name: 'Cards you can get' }).waitFor();
  assert.equal(await desk.locator('.tradetabs').count(), 0, 'no person tabs on a wide window');
  await shot(desk, 'wide');
  console.log('Trade tabs verified: one full-screen tab for each person, a summary, and both sides together on a wide window.');
} finally {
  await browser.close();
  await app.close();
}
