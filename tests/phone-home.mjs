// On a phone, Play, Trade and Proxies open from Home, and the bottom bar holds only the main tabs.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. SCREENSHOTS names a folder for pictures.
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 780 }, deviceScaleFactor: process.env.SCREENSHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const signup = await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'Alex', password: 'synthetic test' } });
  assert.ok(signup.ok());
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto('/');
  const shot = async (target, name) => { if (process.env.SCREENSHOTS) await target.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` }); };
  // the first account starts on the server setup page
  await page.locator('#ptabs').getByRole('button', { name: 'Home', exact: true }).click();
  const parts = page.locator('.homeparts button');
  await parts.first().waitFor();
  await shot(page, 'home');
  assert.deepEqual(await page.locator('#ptabs button').allInnerTexts(), ['Home', 'Search', 'Collection', 'Library', 'Decks', 'Scan']);
  assert.deepEqual(await parts.locator('span:last-child').allInnerTexts(), ['Play', 'Trade', 'Proxies', 'Purchases', 'Wiki', 'Forge']);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing runs off the side');

  // each one opens, keeps Home highlighted, and Home goes back
  for (const view of ['play', 'trade', 'proxies', 'purchases', 'wiki', 'forge']) {
    await page.locator('.homeparts').getByText(new RegExp(`^${view}$`, 'i')).click();
    await page.waitForURL(new RegExp(`/app/${view}`));
    assert.equal(await page.locator('#ptabs .on').innerText(), 'Home', view);
    await shot(page, view);
    await page.locator('#ptabs').getByRole('button', { name: 'Home', exact: true }).click();
    await parts.first().waitFor();
  }

  // the desktop keeps its mode tabs, and Home has no phone buttons
  const wide = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, storageState: await context.storageState() });
  const desk = await wide.newPage();
  await desk.goto('/app/home');
  await desk.getByRole('tab', { name: 'Home', exact: true }).click();
  for (const name of ['Play', 'Trade', 'Proxies']) await desk.getByRole('tab', { name, exact: true }).waitFor();
  assert.equal(await desk.locator('.homeparts').count(), 0);
  await desk.locator('.homeacts').getByRole('button', { name: 'Purchases' }).waitFor();
  await shot(desk, 'desktop');
  console.log('Phone home verified: Play, Trade and Proxies open from Home, and the bottom bar holds the main tabs.');
} finally {
  await browser.close();
  await app.close();
}
