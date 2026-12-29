// The Android app adds a PDF to the Wiki, opens and downloads it with the phone's sign-in, and says when it needs a connection.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from './apps/server/src/app.js';

assert.equal(process.env.NODE_ENV, 'test');
const book = await PDFDocument.create();
const font = await book.embedFont(StandardFonts.Helvetica);
for (let number = 1; number <= 5; number += 1) book.addPage([612, 792]).drawText(number === 4 ? 'The zeppelin moves twice.' : `Page ${number}`, { x: 60, y: 700, size: 24, font });
const pdf = Buffer.from(await book.save());

const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, pictureDownloads: false, mtgjsonSchedule: false });
const server = await app.listen({ host: '127.0.0.1', port: 0 });
// Android's web view has no local network checks
const browser = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks'] });
try {
  const post = async (path, body) => (await fetch(server + path, { method: 'POST', headers: { 'x-mana-vault': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const account = { name: 'mobile', password: 'synthetic test' };
  await post('/api/signup', account);
  const device = await post('/api/devices', { ...account, device: 'test' });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('https://localhost/**', (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ path: resolve('apps/web/dist' + (/\.\w+$/.test(pathname) ? pathname : '/index.html')) });
  });
  let connected = true;
  await page.route(`${server}/**`, (route) => (connected ? route.continue() : route.abort('internetdisconnected')));
  await page.addInitScript((settings) => {
    window.__manaVaultApp = {
      getSettings: async () => settings, setSettings: async () => {}, clearSettings: async () => {}, setPendingSync: async () => {},
      appInfo: async () => ({ version: 'test', android: '15', device: 'Test phone' }), addListener: async () => ({ remove: async () => {} }),
      takeLaunchOffer: async () => ({ offer: null }), takeSharedFile: async () => ({ file: null }), minimize: async () => {},
      saveFile: async (file) => { window.savedFile = file; },
    };
  }, { server, token: device.token, user: account.name, userId: device.id, notifications: false, wifiOnly: false });
  await page.goto('https://localhost/');
  await page.getByRole('button', { name: /^Synced/ }).waitFor();
  await page.getByRole('button', { name: 'Wiki', exact: true }).click();
  const upload = page.locator('.wikihead').getByRole('button', { name: 'Upload document...' });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), upload.click()]);
  await chooser.setFiles({ name: 'Board game.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.locator('.pdfpage[data-number="1"] canvas').waitFor();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/android-pdf.png` });
  await page.getByRole('button', { name: 'Download' }).click();
  await page.waitForFunction(() => window.savedFile);
  assert.deepEqual(await page.evaluate(() => [window.savedFile.name, window.savedFile.mime]), ['Board game.pdf', 'application/pdf']);
  assert.ok(Buffer.from(await page.evaluate(() => window.savedFile.data.replace(/^data:[^,]*,/, '')), 'base64').equals(pdf));

  await page.getByRole('button', { name: 'Pages', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search notes' }).fill('zeppelin');
  await page.getByRole('listbox', { name: 'Pages found' }).getByText('Page 4: ').click();
  await page.locator('.pdfpage[data-number="4"] .found').waitFor();

  // without a connection the page is still listed, and says why the file is not shown
  await page.getByRole('button', { name: /^Synced/ }).first().waitFor();
  connected = false;
  await page.goto('about:blank');
  await page.goto('https://localhost/');
  await page.getByRole('button', { name: /Offline/ }).first().waitFor();
  await page.getByRole('button', { name: 'Wiki', exact: true }).click();
  await page.getByRole('tree', { name: 'My pages' }).getByText('Board game').click();
  await page.getByText('Documents need a connection to the server.').waitFor();
  const [again] = await Promise.all([page.waitForEvent('filechooser'), upload.click()]);
  await again.setFiles({ name: 'Other.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByText('Documents need a connection to the server', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Android documents journey passed');
} finally {
  await browser.close();
  await app.close();
}
