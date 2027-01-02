// The Android app downloads the Magic rules when it opens and reads them without a connection, also after a restart.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from './apps/server/src/app.js';
import { sampleRules } from './apps/server/src/rules-sample.js';

assert.equal(process.env.NODE_ENV, 'test');
let edition = ['20300102', 'January 2, 2030'];
const notesFetcher = async (url) => ({ url, type: '', bytes: Buffer.from(url.endsWith('/rules')
  ? `<a href="https://media.wizards.com/2030/downloads/MagicCompRules ${edition[0]}.txt">TXT</a>` : sampleRules(edition[1])) });
const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, pictureDownloads: false, mtgjsonSchedule: false, notesFetcher });
const server = await app.listen({ host: '127.0.0.1', port: 0 });
// Android's web view has no local network checks
const browser = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks'] });
try {
  const post = async (path, body, headers = {}) => {
    const response = await fetch(server + path, { method: 'POST', headers: { 'x-mana-vault': '1', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    assert.ok(response.ok, path);
    return response.json();
  };
  const account = { name: 'mobile', password: 'synthetic test' };
  await post('/api/signup', account);
  const device = await post('/api/devices', { ...account, device: 'test' });
  await post("/api/rules/check", {}, { authorization: `Bearer ${device.token}` });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // the app's own files are on the phone, so they load with or without a connection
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
    };
  }, { server, token: device.token, user: account.name, userId: device.id, notifications: false, wifiOnly: false });
  // the app makes its storage itself, so this looks only after a sync has used it
  const onPhone = async (effective) => {
    await page.getByRole('button', { name: /^Synced/ }).waitFor();
    const kept = () => page.evaluate(() => new Promise((done) => {
      const opening = indexedDB.open('mana-vault-app');
      opening.onsuccess = () => {
        const asked = opening.result.transaction('meta').objectStore('meta').get('rules');
        asked.onsuccess = () => { opening.result.close(); done(asked.result?.book.effective); };
      };
    }));
    for (let look = 0; look < 40 && await kept() !== effective; look += 1) await page.waitForTimeout(250);
    assert.equal(await kept(), effective);
  };

  // the server already holds the rules and the Wiki stays closed
  await page.goto('https://localhost/');
  await onPhone('January 2, 2030');

  // the app is closed, the connection is lost, the app opens again
  connected = false;
  await page.goto('about:blank');
  await page.goto('https://localhost/');
  await page.getByRole('button', { name: /Offline/ }).first().waitFor();
  await page.getByRole('button', { name: 'Wiki', exact: true }).click();
  const tree = page.getByRole('tree', { name: 'Magic rules' });
  await tree.getByText('1. Basics').click();
  await tree.getByText('100. Setup').click();
  await page.getByRole('heading', { name: '100. Setup' }).waitFor();
  await page.getByText('Example: Ann places a blue widget.').waitFor();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/android-rules-offline.png` });
  await page.getByRole('button', { name: 'Pages', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search notes' }).fill('blue widget');
  await page.getByRole('listbox', { name: 'Rules found' }).getByText('100.1a').waitFor();

  // newer rules on the server reach the phone at the next opening
  edition = ['20300301', 'March 1, 2030'];
  await post('/api/rules/check', {}, { authorization: `Bearer ${device.token}` });
  connected = true;
  await page.goto('https://localhost/');
  await onPhone('March 1, 2030');
  assert.deepEqual(errors, []);
  console.log('Android rules journey passed');
} finally {
  await browser.close();
  await app.close();
}
