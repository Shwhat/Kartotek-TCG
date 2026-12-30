// Opens the Using Kartotek pages of the Wiki from the card search, the Filters panel, the Library and the Wiki itself, on a desktop and a phone.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import { buildApp } from './apps/server/src/app.js';
import { sampleRules } from './apps/server/src/rules-sample.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const db = new DatabaseSync(':memory:');
const notesFetcher = async (url) => ({ url, type: '', bytes: Buffer.from(url.endsWith('/rules')
  ? '<a href="https://media.wizards.com/2030/downloads/MagicCompRules 20300102.txt">TXT</a>' : sampleRules('January 2, 2030')) });
const app = await buildApp(db, resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false, notesFetcher });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll('.rulesbody')].every((box) => box.scrollWidth <= box.clientWidth));
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  assert.ok((await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'reader', password: 'synthetic test' } })).ok());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10_000);
  const heading = (name) => page.getByRole('heading', { name, exact: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Finish setup' }).click();

  // from the card search
  await page.goto('/app/cards');
  await shot(page, 'search-link');
  await page.getByRole('button', { name: 'Syntax help', exact: true }).click();
  await heading('Search syntax').waitFor();
  assert.match(page.url(), /wiki\?item=guide%3Asearch-syntax$/);
  await shot(page, 'search-syntax');
  await page.goBack();
  await page.getByRole('button', { name: 'Search syntax help' }).click();
  await heading('Search syntax').waitFor();

  // from the Library
  await page.goto('/app/library');
  await page.getByRole('button', { name: 'How filing works' }).click();
  await heading('Filing cards by number').waitFor();
  await page.getByRole('cell', { name: '500', exact: true }).waitFor();
  await shot(page, 'filing-cards');

  // the tree, the links between pages and the full guide
  const tree = page.getByRole('tree', { name: 'Using Kartotek' });
  await tree.getByText('Building decks').click();
  await page.getByRole('link', { name: 'how a deck gets its bracket' }).click();
  await heading('How a deck gets its bracket').waitFor();
  await tree.getByText('Start here').click();
  await shot(page, 'start-here');
  await page.getByRole('link', { name: 'open the full guide' }).click();
  await page.locator('#view-about').waitFor();
  await page.goBack();
  await heading('Start here').waitFor();
  // the full guide is not listed among the notes any more, and an old link to it opens the first page
  assert.equal(await page.locator('.ntree').getByText('About Kartotek TCG').count(), 0);
  const about = (await (await context.request.get('/api/notes')).json()).pages.find((item) => item.builtin === 'about');
  await page.goto(`/app/wiki?item=${about.id}`);
  await heading('Start here').waitFor();

  await page.getByRole('textbox', { name: 'Search notes' }).fill('dewey');
  await page.getByRole('listbox', { name: 'Guides found' }).getByText('Filing cards by number').click();
  await heading('Filing cards by number').waitFor();

  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await context.storageState() });
  const small = await phone.newPage();
  small.on('pageerror', (error) => errors.push(error.message));
  small.setDefaultTimeout(10_000);
  await small.goto('/app/cards');
  await small.getByRole('button', { name: 'Filters', exact: true }).click();
  await small.getByRole('button', { name: 'Search syntax help' }).click();
  await small.getByRole('heading', { name: 'Search syntax', exact: true }).waitFor();
  assert.equal(await small.getByRole('dialog').count(), 0);
  assert.ok(await fits(small), 'the search syntax fits a phone');
  await shot(small, 'search-syntax-phone');
  await small.goto('/app/library');
  await small.getByRole('button', { name: 'How filing works' }).click();
  await small.getByRole('heading', { name: 'Filing cards by number', exact: true }).waitFor();
  assert.ok(await fits(small), 'the filing page fits a phone');
  await small.getByRole('cell', { name: '500', exact: true }).scrollIntoViewIfNeeded();
  await shot(small, 'filing-cards-phone');
  assert.deepEqual(errors, []);
  console.log('Wiki guides journey passed');
} finally {
  await browser.close();
  await app.close();
}
