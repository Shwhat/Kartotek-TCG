// Opens, searches and follows links in the Magic rules of the Wiki, on a desktop and a phone, with a made-up rulebook.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import { buildApp } from './apps/server/src/app.js';
import { sampleRules } from './apps/server/src/rules-sample.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

let offline = true;
const file = 'https://media.wizards.com/2030/downloads/MagicCompRules 20300102.txt';
const notesFetcher = async (url) => {
  if (offline) throw new Error('The site was not found');
  return { url, type: '', bytes: Buffer.from(url.endsWith('/rules') ? `<a href="${file}">TXT</a>` : sampleRules('January 2, 2030')) };
};
const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false, notesFetcher });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const made = await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'judge', password: 'synthetic test' } });
  assert.ok(made.ok());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10_000);
  // the first account starts in Administration
  await page.goto('/');
  await page.getByRole("button", { name: "Download the rules" }).click();
  await page.getByText("The rules could not be downloaded: The site was not found").waitFor();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.getByRole('tab', { name: 'Wiki', exact: true }).or(page.getByRole('button', { name: 'Wiki', exact: true })).first().click();

  // no connection at first, then Try again
  await page.getByText('The rules could not be downloaded: The site was not found').waitFor();
  offline = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  const tree = page.getByRole('tree', { name: 'Magic rules' });
  await tree.getByText('1. Basics').click();
  await tree.getByText('100. Setup').click();
  await page.getByRole('heading', { name: '100. Setup' }).waitFor();
  await page.getByText('Example: Ann places a blue widget.').waitFor();
  assert.match(page.url(), /item=rules%3A100$/);
  await shot(page, 'rules-page');
  // an open page asks for the contents once, not over and over
  let asked = 0;
  page.on('request', (request) => { if (request.url().endsWith('/api/rules')) asked += 1; });
  await page.waitForTimeout(1000);
  assert.ok(asked <= 1, `asked ${asked} times`);

  // a rule number in the text opens that rule, and Back returns
  await page.getByRole('button', { name: '200.2a', exact: true }).first().click();
  await page.getByRole('heading', { name: '200. General' }).waitFor();
  await page.locator('.rulerow.on[data-rule="200.2a"]').waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: '100. Setup' }).waitFor();

  // the search box finds notes and rules
  const search = page.getByRole('textbox', { name: 'Search notes' });
  await search.fill('gizmo');
  const found = page.getByRole('listbox', { name: 'Rules found' });
  await found.getByText('Gizmo').first().click();
  await page.locator('.rulerow.on[data-rule="Gizmo"]').waitFor();
  await search.fill('blue widget');
  await found.getByText('100.1a').waitFor();
  await shot(page, 'rules-search');
  await search.fill('500.7a');
  await found.getByText('500.7a').click();
  const target = page.locator('.rulerow.on[data-rule="500.7a"]');
  await target.waitFor();
  assert.ok(await target.isVisible());
  await search.fill('');

  // the address opens the same rule after a reload
  await page.reload();
  await target.waitFor();
  await page.getByRole('button', { name: 'Check for new rules' }).click();
  await page.getByText('These are the current rules').first().waitFor();

  // the other pages still open beside the rules
  await page.getByRole('tree', { name: 'Using Kartotek' }).getByText('Start here').click();
  await page.locator('.guidepage').waitFor();

  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await context.storageState() });
  const small = await phone.newPage();
  small.on('pageerror', (error) => errors.push(error.message));
  await small.goto('/app/wiki?item=rules%3A100.1a');
  await small.locator('.rulerow.on[data-rule="100.1a"]').waitFor();
  assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot(small, 'rules-phone');
  await small.getByRole('button', { name: 'Pages', exact: true }).click();
  await small.getByRole('tree', { name: 'Magic rules' }).getByText('101. Widgets').click();
  await small.getByRole('heading', { name: '101. Widgets' }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Wiki rules journey passed');
} finally {
  await browser.close();
  await app.close();
}
