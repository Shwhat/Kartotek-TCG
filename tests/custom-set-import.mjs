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
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  // A second import path reads Egg exports and keeps the exact pixels of each face.
  const upload = async (label, files) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: label, exact: true }).click();
    await (await chooser).setFiles(files);
  };
  const sample = { name: 'Shoreline', cards: [{ position: '0', number: 5, set: 'sho', rarity: 'rare',
    shape: 'double faced', card_name: 'Dawn', type: 'Land', card_name2: 'Dusk', type2: 'Land' }] };
  const pictures = await page.evaluate(() => ['red', 'blue'].map(color => {
    const canvas = document.createElement('canvas');
    canvas.width = 75;
    canvas.height = 105;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 75, 105);
    return canvas.toDataURL().split(',')[1];
  }));
  await page.getByRole('button', { name: 'Import MSE...' }).click();
  await upload('Set JSON...', { name: 'sho.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sample)) });
  await upload('Pictures...', ['front', 'back'].map((side, i) => ({
    name: '0_' + side + '.png', mimeType: 'image/png', buffer: Buffer.from(pictures[i], 'base64'),
  })));
  await dialog.getByRole('button', { name: 'Check files' }).click();
  await dialog.getByRole('button', { name: 'Import new set' }).click();
  await dialog.waitFor({ state: 'hidden' });
  const imported = (await here.get('/api/custom/cards')).find(c => c.setCode === 'sho');
  assert.equal(imported.name, 'Dawn // Dusk');
  assert.equal(imported.hasBack, true);
  const path = '/api/custom/cards/' + imported.id;
  const detail = await here.get(path);
  assert.equal(detail.design.importedPicture, true);
  const edit = await here.context.request.put(path, { headers, data: {
    card: { setCode: 'sho', collectorNumber: '6', front: { name: 'Dawn', typeLine: 'Land' }, back: { name: 'Dusk', typeLine: 'Land' } },
    design: { ...detail.design, collectorNumber: '6' },
  } });
  assert.ok(edit.ok(), await edit.text());
  for (const [i, side] of ['front', 'back'].entries()) {
    const image = await here.context.request.get(path + '/picture?face=' + side);
    assert.deepEqual(await image.body(), Buffer.from(pictures[i], 'base64'));
  }
  console.log('MSE import and metadata-only picture preservation passed');

  const sharedStyle = 'magic-test.mse-style';
  const preview = 'data:image/png;base64,' + pictures[0];
  await page.route('**/api/mse/styles', route => route.fulfill({ json: {
    enabled: true, styles: { [sharedStyle]: { name: 'Shared template', group: 'magic/Samples', preview, width: 375, height: 523 } },
  } }));
  const jobs = [];
  await page.route('**/api/mse/render', async route => {
    jobs.push(route.request().postDataJSON());
    await route.fulfill({ json: { picture: preview } });
  });
  await page.getByRole('tab', { name: 'Card maker', exact: true }).click();
  await page.getByRole('region', { name: 'Custom cards' }).getByText('Dawn // Dusk', { exact: true }).first().click();
  await page.getByText(/The imported picture stays fixed/).waitFor();
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.getByText('Fonts and templates', { exact: true }).click();
  const font = 'crimson-pro-latin-400-normal.woff2';
  await upload('Add fonts...', resolve('node_modules/@fontsource/crimson-pro/files', font));
  const editor = page.getByRole('region', { name: 'Card fields' });
  await editor.getByRole('button', { name: 'Remove', exact: true }).waitFor();
  await page.locator('#cm-titleFont').click();
  await page.getByRole('option', { name: font, exact: true }).click();
  assert.match(await page.locator('#cm-titleFont').getAttribute('data-value'), /^ktfont-/);
  await editor.getByRole('button', { name: 'Remove', exact: true }).click();
  await editor.getByText(/A font is missing/).waitFor();
  assert.equal(await editor.getByRole('button', { name: 'Save to card database' }).isDisabled(), true);
  console.log('Local font selection and missing-font protection passed');
  await page.locator('#cm-mse').click();
  const choice = page.getByRole('option', { name: /Shared template/ });
  assert.equal(await choice.locator('img').getAttribute('src'), preview);
  assert.equal(jobs.length, 0, 'browsing uses shared thumbnails');
  await choice.click();
  await page.locator('#cm-name').fill('Nightfall');
  await page.locator('img[alt="MSE render"]').waitFor();
  assert.equal(jobs.at(-1).face.name, 'Nightfall');
  assert.equal(jobs.at(-1).style, sharedStyle);
  assert.equal(await editor.getByRole('button', { name: 'Save to card database' }).isEnabled(), true);
  console.log('Shared thumbnails and automatic preview passed');
} finally {
  await browser.close();
  for (const app of apps) await app.close();
}
