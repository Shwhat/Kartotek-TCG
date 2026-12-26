// Imports a custom set from a backup file in the Custom sets tab, keeping the account's own collections.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build.
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const headers = { 'x-mana-vault': '1' };
const browser = await chromium.launch();
const apps = [];
/** A server with one account, and a browser signed in to it. */
const server = async (name) => {
  const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
    passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
  apps.push(app);
  const context = await browser.newContext({ baseURL: await app.listen({ host: '127.0.0.1', port: 0 }), viewport: { width: 1400, height: 900 } });
  const send = async (url, data) => {
    const response = await context.request.post(url, { headers, data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  const get = async (url) => (await context.request.get(url)).json();
  await send('/api/signup', { name, password: 'synthetic test' });
  return { context, send, get };
};
try {
  const old = await server('maker');
  const face = { name: 'Harbor Drake', manaCost: '{2}{U}', typeLine: 'Creature', oracleText: 'Flying', power: '2', toughness: '2', loyalty: '' };
  await old.send('/api/custom/sets', { code: 'tide', name: 'Tidewater', symbol: PNG });
  await old.send('/api/custom/cards', { card: { setCode: 'tide', collectorNumber: '1', rarity: 'rare', finishes: ['nonfoil'], front: face }, design: {}, picture: PNG, art: PNG });
  await old.send('/api/custom/sets', { code: 'emb', name: 'Embers' });
  await old.send('/api/collections', { name: 'Stays behind' });
  const backup = Buffer.from(await (await old.context.request.get('/api/backup')).body());

  const here = await server('importer');
  await here.send('/api/collections', { name: 'Binder' });
  await here.send('/api/custom/sets', { code: 'emb', name: 'Something else' });
  const page = await here.context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Proxies', exact: true }).or(page.getByRole('button', { name: 'Proxies', exact: true })).first().click();
  await page.getByRole('tab', { name: 'Custom sets', exact: true }).click();
  const dialog = page.locator('dialog#dlg[open]');
  const choose = async (name, buffer) => {
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Choose file...' }).click();
    await (await chooser).setFiles({ name, mimeType: 'application/json', buffer });
  };
  const run = dialog.getByRole('button', { name: 'Import sets', exact: true });
  await page.getByRole('button', { name: 'Import sets...' }).click();
  await choose('wrong.json', Buffer.from('{}'));
  await dialog.getByRole('alert').getByText('Choose the file saved by Download backup').waitFor();

  await choose('mana-vault-backup.json', backup);
  await dialog.getByText('EMB is used by Something else. Give this set another code.').waitFor();
  assert.equal(await run.isDisabled(), true, 'a taken code must be changed first');
  await dialog.getByLabel('New code').fill('ember');
  await run.click();
  await page.getByText('Imported 1 card in 2 custom sets').first().waitFor();
  await page.getByRole('region', { name: 'Set fields' }).getByRole('cell', { name: 'Harbor Drake' }).or(page.getByRole('region', { name: 'Custom sets' }).getByText('Tidewater')).first().waitFor();
  assert.deepEqual((await here.get('/api/custom/sets')).map((set) => `${set.code} ${set.name} ${set.cardCount} ${set.ownerName}`),
    ['ember Embers 0 importer', 'emb Something else 0 importer', 'tide Tidewater 1 importer']);
  const names = (await here.get('/api/collections')).map((item) => item.name);
  assert.ok(names.includes('Binder') && !names.includes('Stays behind'), names.join(', '));

  await page.getByRole('button', { name: 'Import sets...' }).click();
  await choose('mana-vault-backup.json', backup);
  await dialog.getByText('Already here').first().waitFor();
  console.log('Custom set import passed');
} finally {
  await browser.close();
  for (const app of apps) await app.close();
}
