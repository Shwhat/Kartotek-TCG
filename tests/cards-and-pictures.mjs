// Administration's Cards and pictures page: first-run setup, and every card database and picture action in one place.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build.
import { buildApp } from './apps/server/src/app.js';
import { BackgroundWork, report } from './apps/server/src/background.js';
import { cardInsertStatement } from './apps/server/src/database.js';
import { sampleRules } from './apps/server/src/rules-sample.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const folder = await mkdtemp(join(tmpdir(), 'kartotek-cards-'));
const kept = join(folder, 'kept');
await mkdir(kept);
const db = new DatabaseSync(join(folder, 'vault.sqlite'));
const work = new BackgroundWork();
// a stand-in for Wizards' site, with a made-up rulebook; no edition is out at first
let edition = null;
const notesFetcher = async (url) => {
  if (!edition) throw new Error('The site was not found');
  return { url, type: '', bytes: Buffer.from(url.endsWith('/rules') ? `<a href="https://media.wizards.com/2030/downloads/MagicCompRules ${edition[0]}.txt">TXT</a>` : sampleRules(edition[1])) };
};
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false, work, notesFetcher,
  databasePath: join(folder, 'vault.sqlite') });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const response = await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'keeper', password: 'synthetic test' } });
  assert.ok(response.ok(), await response.text());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => failures.push(error.message));
  // calls that would reach the internet are answered here and counted
  const sent = [];
  const stub = (path, body, status = 200) => page.route(`**${path}`, (route) => {
    if (route.request().method() === 'GET') return route.fallback();
    sent.push(`${path} ${route.request().postData() ?? ''}`.trim());
    return route.fulfill({ status, json: body });
  });
  await stub('/api/catalog/update', { status: 'started' }, 202);
  await stub('/api/admin/mtgjson/update', { status: 'started' });
  await page.route('**/api/admin/mtgjson/history-size', (route) => route.fulfill({ json: { bytes: 120_000_000 } }));
  const capture = async (name, options = {}) => {
    if (process.env.KARTOTEK_EVIDENCE) await page.screenshot({ path: resolve(process.env.KARTOTEK_EVIDENCE, `${name}.png`), ...options });
  };
  const settings = async () => (await (await context.request.get('/api/admin/overview')).json()).settings;
  const until = async (check, what) => {
    for (let tries = 0; tries < 50; tries += 1) {
      if (await check()) return;
      await new Promise((done) => setTimeout(done, 100));
    }
    assert.fail(what);
  };

  // a new server opens the page by itself, with the setup note
  await page.goto('/');
  const view = page.locator('#view-admin');
  const button = (name) => view.getByRole('button', { name, exact: true });
  const setup = view.getByRole('region', { name: 'Set up this server' });
  await setup.waitFor();
  assert.deepEqual(await view.getByRole('navigation').locator('a').allInnerTexts(),
    ['Accounts', 'Sign-up', 'Cards and pictures', 'Storage and backups', 'Devices', 'Security', 'Server', 'Activity']);
  await button('Download the card database').click();
  await view.getByLabel('Normal', { exact: true }).click();
  await until(async () => (await settings()).pictureSizes.join() === 'normal', 'the picture size is saved');
  await view.getByText('Pictures download after the card database').waitFor();
  await view.getByText('MTGJSON', { exact: true }).waitFor();
  assert.equal(await view.getByText('Known after the card download').count(), 6);
  await capture('setup');

  // the picture folder moves during setup, also when the path is typed before the first folder list arrives
  await page.route('**/api/admin/folders?*', async (route) => {
    await new Promise((done) => setTimeout(done, 500));
    await route.continue();
  }, { times: 1 });
  await button('Choose folder...').click();
  await page.getByLabel('Folder', { exact: true }).fill(kept);
  await page.getByLabel('Folder', { exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Use this folder' }).click();
  await until(async () => (await settings()).picturesDir === kept, 'the picture folder is saved');
  await button('Finish setup').click();
  await setup.waitFor({ state: 'detached' });
  assert.equal((await settings()).setupDone, true);
  await page.reload();
  await page.locator('#acct').waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(await setup.count(), 0, 'setup does not come back');

  // a server with cards
  const insert = cardInsertStatement(db);
  for (let index = 0; index < 60; index += 1) insert.run(`c${index}`, `o${index}`, `Card ${index}`, '{R}', 1, 'Instant', '', 'R', 'R', '{}', 'tst', 'Test Set', String(index + 1), 'common', `https://cards.scryfall.io/normal/front/c/${index}.jpg`, '2024-01-01', 'Artist');
  db.prepare("INSERT OR REPLACE INTO catalog_metadata (key, value) VALUES ('updated_at', ?)").run('2026-12-28T04:00:00.000Z');
  await page.goto('/');
  await page.locator('#acct').click();
  await page.locator('[data-action="admin"]').click();
  await view.getByRole('navigation').getByText('Cards and pictures', { exact: true }).click();
  await view.getByText('for 60 pictures per size').waitFor();
  await button('Update now').click();
  await button('Pause downloads').click();
  await button('Resume downloads').click();
  await button('Pause downloads').waitFor();
  const number = async (label, value, key) => {
    await view.getByLabel(label, { exact: true }).fill(String(value));
    await view.locator('.prow').filter({ hasText: label }).getByRole('button', { name: 'Save', exact: true }).click();
    await until(async () => (await settings())[key] === value, `${label} is saved`);
  };
  await number('Update every', 24, 'updateIntervalHours');
  await number('Minimum free space', 25, 'minFreeGb');
  await view.getByRole('radio', { name: 'Chosen languages' }).check();
  await view.getByLabel('Japanese').check();
  await button('Save languages').click();
  await until(async () => (await settings()).cardLanguages.join() === 'ja', 'the languages are saved');
  await button('Update MTGJSON data now').click();
  await button('Update prices now').click();
  await button('Download price history').click();
  await until(() => sent.length === 5, 'each update is sent');
  assert.deepEqual(sent, ['/api/catalog/update', '/api/catalog/update', '/api/admin/mtgjson/update {"what":"data"}',
    '/api/admin/mtgjson/update {"what":"prices"}', '/api/admin/mtgjson/update {"what":"history"}']);
  await button('Skip').click();
  await button('Download it now').waitFor();

  // the Magic rules: a failed download, the first one, no news, and a new edition
  const rules = view.locator('.admsec').filter({ has: page.getByRole('heading', { name: 'Magic rules', exact: true }) });
  await rules.getByRole('button', { name: 'Download the rules' }).click();
  await rules.getByText('The rules could not be downloaded: The site was not found').waitFor();
  await rules.getByText('Not downloaded yet').waitFor();
  edition = ['20300102', 'January 2, 2030'];
  await rules.getByRole('button', { name: 'Download the rules' }).click();
  await rules.getByText('January 2, 2030').waitFor();
  await rules.getByRole('button', { name: 'Check for new rules' }).click();
  await page.getByText('These are the current rules').first().waitFor();
  edition = ['20300303', 'March 3, 2030'];
  await rules.getByRole('button', { name: 'Check for new rules' }).click();
  await rules.getByText('March 3, 2030').waitFor();
  await page.getByText('Updated to the rules of March 3, 2030').first().waitFor();
  edition = null;
  await rules.getByRole('button', { name: 'Check for new rules' }).click();
  await rules.getByText('Could not check the rules: The site was not found').waitFor();
  await rules.getByText('March 3, 2030').waitFor();
  edition = ['20300303', 'March 3, 2030'];
  await rules.getByRole('button', { name: 'Check for new rules' }).click();
  await rules.getByText('Could not check the rules').waitFor({ state: 'detached' });
  // an open page does not keep asking for the rules
  let asked = 0;
  page.on('request', (request) => { if (new URL(request.url()).pathname === '/api/rules') asked += 1; });
  await page.waitForTimeout(1000);
  assert.ok(asked <= 1, `the rules were asked for ${asked} times in one second`);

  // each piece of information is shown once
  const text = await view.locator('.admpage').innerText();
  for (const once of ['Last update', 'Art tags', 'Oracle tags', 'Picture folder', 'free on the picture drive', 'Estimated download']) {
    assert.equal(text.split(once).length - 1, 1, `${once} is shown once`);
  }
  // what runs, what waits, and how far it is
  await view.getByText('Nothing is downloading or updating.').waitFor();
  let finish;
  void work.add('cards', 'Card database', () => { report('Downloading card data', 125_829_120, 419_430_400); return new Promise((done) => { finish = done; }); });
  void work.add('prices', "Today's prices", () => new Promise((done) => { finish = done; }), true);
  await view.getByText('Downloading card data, 120 MB of 400 MB').waitFor();
  const rows = async () => (await view.locator('table.downloads tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim());
  assert.deepEqual(await rows(), ['Running Card database Downloading card data, 120 MB of 400 MB', "Waiting Today's prices Automatic Starts after the updates above"]);
  await page.locator('#st-downloads').getByText('Card database: Downloading card data, 120 MB of 400 MB (1 waiting)').waitFor();
  await page.route('**/api/admin/downloads', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), pictures: { running: true, paused: false, size: 'art_crop', done: 101_301, total: 121_585, failed: 3, waitingFor: 'update', stoppedForSpace: false, lastError: null } } });
  });
  await view.getByText('101,301 of 121,585, 3 failed').waitFor();
  assert.match((await rows())[2], /^Waiting Art crop pictures .*Continues when the updates end$/);
  await view.getByText('Downloads and updates', { exact: true }).scrollIntoViewIfNeeded();
  await capture('downloads');
  finish();
  await view.locator('table.downloads').getByText('Running').waitFor();
  await until(async () => (await rows())[0].startsWith("Running Today's prices Automatic"), 'the waiting update runs next');
  finish();
  await until(async () => (await rows())[0].startsWith('Running Art crop pictures'), 'the pictures go on');
  await page.unroute('**/api/admin/downloads');
  await view.getByText('Nothing is downloading or updating.').waitFor();

  await page.setViewportSize({ width: 1400, height: 2150 });
  await capture('cards-and-pictures');

  // the phone layout
  await page.setViewportSize({ width: 390, height: 844 });
  // the page chooser shows as soon as the window is narrow, a moment before the phone layout replaces the page
  await page.locator('#app.phone').waitFor();
  await view.getByRole('button', { name: /^Administration page:/ }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page fits a phone');
  await capture('phone');
  await rules.scrollIntoViewIfNeeded();
  await capture('phone-rules');
  assert.deepEqual(failures, []);
  console.log('Cards and pictures: pass');
} finally {
  await browser.close();
  await app.close();
  db.close();
  await rm(folder, { recursive: true, force: true });
}
