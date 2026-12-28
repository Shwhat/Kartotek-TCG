// Shows a Commander deck's estimated bracket with its reasons, sets the deck's own bracket and goes back to the estimate.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. SHOTS=folder also saves screenshots.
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
const names = ['Vito, Thorn of the Dusk Rose', 'Exquisite Blood', 'Demonic Tutor', 'Mana Vault', 'Swamp'];
names.forEach((name, index) => insert.run(`c${index}`, `o${index}`, name, '{B}', 1, index ? 'Sorcery' : 'Legendary Creature', '', 'B', 'B', '{}', 'tst', 'Test Set',
  String(index + 1), 'common', null, '2024-01-01', 'Artist'));
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers: { 'x-mana-vault': '1' }, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  await send('/api/signup', { name: 'brackets', password: 'synthetic test' });
  const deck = await send('/api/decks', { name: 'Blood Moon Rising', format: 'commander' });
  for (const index of names.keys()) await send(`/api/decks/${deck.id}/cards`, { cardId: `c${index}`, quantity: 1, zone: index ? 'main' : 'commander' });

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  await page.goto('/');
  const openDecks = () => page.getByRole('tab', { name: 'Decks', exact: true }).first().click();
  await openDecks();
  await page.locator('.switcher').click();
  const row = page.locator('.swrow').filter({ hasText: 'Blood Moon Rising' });
  await row.getByText('Est. bracket 4').waitFor();
  await row.click();

  const badge = page.locator('.deckhead').getByRole('button', { name: /bracket \d$/i });
  assert.equal(await badge.textContent(), 'Est. bracket 4');
  await badge.click();
  const dialog = page.locator('dialog#dlg[open]');
  await dialog.getByText('Estimate from the cards: 4, High-Power').waitFor();
  for (const text of ['Two-card combo', 'Exquisite Blood + Vito, Thorn of the Dusk Rose', '1 fast mana Game Changer', '2 Game Changers', 'Demonic Tutor, Mana Vault']) {
    await dialog.getByText(text, { exact: true }).waitFor();
  }
  assert.equal(await dialog.getByRole('radio').first().isChecked(), true);
  await shot('bracket-window');
  await dialog.getByRole('radio', { name: /^3\. Clash/ }).check();
  await dialog.getByText('not allowed in bracket 3').waitFor();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('.deckhead').getByRole('button', { name: 'Bracket 3', exact: true }).waitFor();
  await shot('deck-header');
  await page.reload();
  // a new server opens its setup page
  await openDecks();
  await badge.waitFor();
  assert.equal(await badge.textContent(), 'Bracket 3');

  await badge.click();
  await dialog.getByRole('radio', { name: /^Use the estimate/ }).check();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('.deckhead').getByRole('button', { name: 'Est. bracket 4', exact: true }).waitFor();

  await page.setViewportSize({ width: 390, height: 800 });
  await badge.click();
  await dialog.getByText('Estimate from the cards: 4, High-Power').waitFor();
  const box = await dialog.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, 'the window fits a phone');
  await shot('bracket-phone');
  assert.deepEqual(errors, []);
  console.log('deck bracket passed');
} finally {
  await browser.close();
  await app.close();
}
