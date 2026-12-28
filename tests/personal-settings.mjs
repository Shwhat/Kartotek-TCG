// The personal Settings page: apart from Administration, saved per account, and in step with the View menu.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build.
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const failures = [];
try {
  const open = async (name, viewport) => {
    const context = await browser.newContext({ baseURL, viewport, deviceScaleFactor: 2 });
    const response = await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name, password: 'synthetic test' } });
    assert.ok(response.ok(), await response.text());
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => failures.push(error.message));
    await page.goto('/app/collection');
    return { context, page };
  };
  const capture = async (page, name) => {
    if (process.env.KARTOTEK_EVIDENCE) await page.screenshot({ path: resolve(process.env.KARTOTEK_EVIDENCE, `${name}.png`) });
  };
  const until = async (check, what) => {
    for (let tries = 0; tries < 50; tries += 1) {
      if (await check()) return;
      await new Promise((done) => setTimeout(done, 100));
    }
    assert.fail(what);
  };
  const prefs = async ({ context }) => (await context.request.get('/api/prefs')).json();
  const inMenu = (page, id) => page.locator(`[data-action="${id}"]`);

  // the first account is the admin; the second is not
  const admin = await open('keeper', { width: 1400, height: 900 });
  // an unfinished setup would open Administration on every visit
  const setup = await admin.context.request.put('/api/admin/settings', { headers: { 'x-mana-vault': '1' }, data: { setupDone: true } });
  assert.ok(setup.ok(), await setup.text());
  await admin.page.goto('/app/collection');
  const member = await open('reader', { width: 1400, height: 900 });
  const { page } = admin;
  await page.locator('#acct').click();
  await inMenu(page, 'settings').waitFor();
  assert.equal(await inMenu(page, 'admin').count(), 1);
  assert.equal(await inMenu(page, 'password').count(), 0);
  await capture(page, 'account-menu');
  await inMenu(page, 'settings').click();
  const view = page.locator('#view-settings');
  await view.getByRole('button', { name: 'Change password...' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/app/settings');
  await capture(page, 'settings-account');

  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const go = (name) => view.getByRole('navigation').getByText(name, { exact: true }).click();
  const pick = async (label, choice) => {
    await view.getByRole('button', { name: new RegExp(`^${label}:`) }).click();
    await page.getByRole('option', { name: choice, exact: true }).click();
  };
  await go('Appearance');
  await pick('Theme', 'Dark');
  await until(() => page.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'the theme changes at once');
  await capture(page, 'settings-appearance-dark');
  const style = () => page.evaluate(() => document.documentElement.dataset.style ?? 'kartotek');
  assert.equal(await style(), 'kartotek');
  await view.getByLabel('Kartotek colors').uncheck();
  await until(async () => await style() === 'plain', 'the colors change at once');
  await pick('Theme', 'Light');
  await view.getByLabel('Prices on pictures').check();
  await go('Prices');
  await pick('Main price source', 'Card Kingdom');
  // what only one tab uses is in that tab
  assert.deepEqual(await view.getByRole('navigation').locator('a').allTextContents(), ['Account', 'Appearance', 'Prices']);
  // beside docked panels in a narrow window, every choice stays readable and inside the page
  const toc = view.getByRole('navigation');
  for (const width of [1400, 1100, 960]) {
    await page.setViewportSize({ width, height: 900 });
    await until(async () => await toc.isVisible() === (width === 1400), 'the list of pages makes room');
    for (const name of ['Account', 'Appearance', 'Prices']) {
      if (width === 1400) await go(name);
      else await pick('Settings page', name);
      await view.getByRole('heading', { name, exact: true, level: 1 }).waitFor();
      const cut = () => view.locator('.setpage').evaluate((box) => {
        const edge = box.getBoundingClientRect().right;
        return [...box.querySelectorAll('.prow .btn, .prow .picker, .prow input, .prow .seg')].filter((item) => item.getBoundingClientRect().right > edge
          || [...item.querySelectorAll('.pkval')].some((part) => part.scrollWidth > part.clientWidth + 1)).map((item) => item.textContent || item.id);
      });
      assert.deepEqual(await cut(), [], `${name} at ${width}`);
      if (width !== 1400 && name === 'Appearance') await capture(page, `settings-narrow-${width}`);
    }
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  await toc.waitFor();
  await tab('Search');
  await page.getByLabel('Show every printing').check();
  await tab('Proxies');
  await page.getByRole('button', { name: /^Paper:/ }).click();
  await page.getByRole('option', { name: 'A4 (210 x 297 mm)', exact: true }).click();
  await tab('Library');
  await page.getByLabel('Show where cards are stored').check();
  await capture(page, 'library-bar');
  const kept = (value) => value.pricesOnPictures && value.mainPriceSource === 'cardkingdom' && value.searchAllPrintings && value.proxySheet?.paper === 'a4' && value.libraryTracking && value.theme === 'plain-light';
  await until(async () => kept(await prefs(admin)), 'the choices are saved');

  // the View menu changes the same setting
  await tab('Collection');
  await page.locator('#acct').click();
  await inMenu(page, 'settings').click();
  await go('Appearance');
  await page.locator('[data-menu=View]').click();
  await inMenu(page, 'prices.pictures').click();
  await until(async () => !(await view.getByLabel('Prices on pictures').isChecked()), 'the View menu changes the same setting');
  await view.getByRole('button', { name: 'Close Settings' }).click();
  await page.waitForURL(/\/app\/collection/);
  await page.goto('/app/settings');
  await view.waitFor();
  await page.keyboard.press('Escape');
  await view.waitFor({ state: 'detached' });

  // the Library tab keeps only what belongs to a collection
  await tab('Library');
  await page.getByRole('button', { name: 'Sharing and filing codes' }).click();
  const codes = page.getByRole('region', { name: 'Sharing and filing codes' });
  await codes.getByLabel("Share this collection's roles").waitFor();
  assert.equal(await codes.getByRole('checkbox').count(), 1);
  await capture(page, 'library-sharing-codes');

  // the other account keeps its own settings and is not offered Administration
  const other = await prefs(member);
  assert.notEqual(other.mainPriceSource, 'cardkingdom');
  assert.notEqual(other.libraryTracking, true);
  await member.page.locator('#acct').click();
  await inMenu(member.page, 'settings').waitFor();
  assert.equal(await inMenu(member.page, 'admin').count(), 0);

  // the phone layout
  await member.page.setViewportSize({ width: 390, height: 844 });
  await member.page.goto('/app/home');
  await member.page.getByRole('button', { name: 'Menu', exact: true }).click();
  await inMenu(member.page, 'settings').click();
  await member.page.locator('#view-settings').getByRole('button', { name: 'Change password...' }).waitFor();
  await capture(member.page, 'settings-phone');
  for (const name of ['Appearance', 'Prices']) {
    await member.page.getByRole('button', { name: /^Settings page:/ }).click();
    await member.page.getByRole('option', { name, exact: true }).click();
    assert.ok(await member.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits a phone`);
  }
  assert.deepEqual(failures, []);
  console.log('Personal settings: pass');
} finally {
  await browser.close();
  await app.close();
}
