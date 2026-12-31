// The Android app has no Forge, so its labels stay in Proxies: a label set, the label editor, the print sheet and its PDF.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from './apps/server/src/app.js';

assert.equal(process.env.NODE_ENV, 'test');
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
  await page.getByRole('button', { name: /^Proxies/ }).first().click();
  await page.getByRole('tab', { name: 'Labels', exact: true }).click();
  await page.getByLabel('Your own labels').fill('530 | Burn');
  await page.locator('.labelrow').first().waitFor();
  assert.equal(await page.getByRole('button', { name: '3D print in Forge...' }).count(), 0);
  await page.getByRole('button', { name: 'Add to print sheet', exact: true }).click();
  await page.getByRole('tab', { name: 'Label sets', exact: true }).click();
  await page.getByRole('button', { name: 'New label set...', exact: true }).click();
  const dialog = page.locator('dialog#dlg[open]');
  await dialog.getByLabel('Name').fill('Boxes');
  await dialog.getByRole('button', { name: 'Create set', exact: true }).click();
  await page.locator('.labelpart').first().waitFor();
  await page.getByRole('button', { name: 'Add text', exact: true }).tap();
  // a part is moved with a finger, without the page scrolling away
  const part = page.locator('.labelpart.on');
  await part.scrollIntoViewIfNeeded();
  const from = await part.boundingBox();
  const touch = await context.newCDPSession(page);
  const at = (x, y) => [{ x: from.x + from.width / 2 + x, y: from.y + from.height / 2 + y }];
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0, 0) });
  for (let step = 1; step <= 6; step += 1) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(0, step * 8) });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.ok((await part.boundingBox()).y > from.y + 30);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/android-label.png` });
  await page.getByRole('button', { name: 'Add to print sheet', exact: true }).click();
  await page.getByRole('tab', { name: /^Print sheet/ }).click();
  await page.getByText('2 to print').waitFor();
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  await page.waitForFunction(() => window.savedFile);
  assert.deepEqual(await page.evaluate(() => [window.savedFile.name, window.savedFile.mime]), ['labels.pdf', 'application/pdf']);
  assert.deepEqual(errors, []);
  console.log('Labels in the Android app passed');
} finally {
  await browser.close();
  await app.close();
}
