// Reads, edits, saves and restores Wiki pages, keeps unsaved changes, shows pictures in place, and folds the page list.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const headers = { 'x-mana-vault': '1' };
  assert.ok((await context.request.post('/api/signup', { headers, data: { name: 'judge', password: 'synthetic test' } })).ok());
  const make = async (title, body = '', parentId = null) => (await (await context.request.post('/api/notes/pages', { headers, data: { title, body, parentId } })).json()).id;
  const read = async (id) => (await context.request.get(`/api/notes/pages/${id}`)).json();
  const versions = async (id) => (await context.request.get(`/api/notes/pages/${id}/versions`)).json();
  const plan = await make('Game plan', '# Game plan\n\nPlay lands.\n\n- [ ] Buy sleeves\n');
  const child = await make('Mulligans', 'Keep three lands.\n', plan);
  await make('Seven card hands', 'Never.\n', child);

  const page = await context.newPage();
  // two saves of the same text are refused by the server on purpose
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' && !message.text().includes('409 (Conflict)')) errors.push(message.text()); });
  page.setDefaultTimeout(10_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.goto(`/app/wiki?item=${plan}`);
  const button = (name) => page.locator('.npage').getByRole('button', { name, exact: true });
  /** Edit puts the cursor in the text. */
  const edit = async () => { await button('Edit').click(); await page.waitForFunction(() => document.activeElement?.classList.contains('notebody')); };
  const mine = page.getByRole('tree', { name: 'My pages' });
  const row = (title) => mine.locator('[data-page]', { hasText: title });
  const text = page.locator('.notebody');
  const png = (color) => page.evaluate((fill) => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360;
    const pen = canvas.getContext('2d'); pen.fillStyle = fill; pen.fillRect(0, 0, 640, 360); pen.fillStyle = '#fff'; pen.font = '48px serif'; pen.fillText('Board', 40, 190);
    return canvas.toDataURL('image/png').split(',')[1];
  }, color).then((data) => Buffer.from(data, 'base64'));

  // a page opens for reading
  await text.getByText('Play lands.').waitFor();
  assert.equal(await text.getAttribute('contenteditable'), 'false');
  assert.equal(await page.getByRole('toolbar', { name: 'Formatting' }).count(), 0);
  await shot(page, 'reading');

  // nothing is saved until Save, and each save is a version
  await edit();
  await text.getByText('Play lands.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Then attack.');
  await page.getByRole('status', { name: 'Save status' }).getByText('Not saved yet').waitFor();
  await page.waitForTimeout(1500);
  assert.ok(!(await read(plan)).body.includes('attack'));
  await shot(page, 'editing');
  await button('Save').click();
  await button('Edit').waitFor();
  assert.ok((await read(plan)).body.includes('Play lands. Then attack.'));
  assert.equal((await versions(plan)).length, 2);

  // the title is changed with the text, and Ctrl+S saves
  await edit();
  await page.getByRole('textbox', { name: 'Page title' }).fill('Winning plan');
  await page.keyboard.press('Control+s');
  await page.getByRole('heading', { name: 'Winning plan' }).waitFor();
  await row('Winning plan').waitFor();
  assert.equal((await versions(plan)).length, 3);

  // Cancel goes back to the saved text
  await edit();
  await text.getByText('Play lands.').click();
  await page.keyboard.type('MISTAKE');
  await button('Cancel').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard changes' }).click();
  await button('Edit').waitFor();
  assert.ok(!(await text.textContent()).includes('MISTAKE'));

  // changes stay when another page is opened, and after a reload
  await edit();
  await text.getByText('Play lands.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Win.');
  await row('Mulligans').click();
  await text.getByText('Keep three lands.').waitFor();
  await row('Winning plan').getByText('Not saved').waitFor();
  await row('Winning plan').click();
  await button('Save').waitFor();
  await page.reload();
  await page.getByRole('note', { name: 'Changes not saved' }).waitFor();
  assert.ok(!(await text.textContent()).includes('Win.'));
  await shot(page, 'unsaved');
  // a rename elsewhere does not get in the way
  assert.ok((await context.request.put(`/api/notes/pages/${plan}`, { headers, data: { title: 'Final plan' } })).ok());
  await page.getByRole('button', { name: 'Continue editing' }).click();
  await button('Save').click();
  await button('Edit').waitFor();
  assert.match((await read(plan)).body, /attack\. Win\./);
  assert.equal((await read(plan)).title, 'Final plan');

  // another save of the same text asks, and asks again until it is answered
  await edit();
  await text.getByText('Play lands.').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Mine.');
  assert.ok((await context.request.put(`/api/notes/pages/${plan}`, { headers, data: { body: 'Theirs\n' } })).ok());
  for (const answer of ['Decide later', 'Keep theirs']) {
    await button('Save').click();
    await page.getByRole('dialog').getByRole('button', { name: answer }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    if (answer === 'Decide later') await page.getByRole('status', { name: 'Save status' }).getByText('Not saved', { exact: true }).waitFor();
  }
  await button('Edit').waitFor();
  await text.getByText('Theirs').waitFor();

  // History goes back to an earlier version, which can be undone the same way
  const before = (await versions(plan)).length;
  await button('History...').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('option').last().click();
  await dialog.getByText('Play lands.').waitFor();
  await shot(page, 'history');
  await dialog.getByRole('button', { name: 'Restore this version' }).click();
  await text.getByText('Play lands.').waitFor();
  assert.equal((await versions(plan)).length, before + 1);

  // a box ticks while reading
  await text.getByRole('checkbox').click();
  await page.waitForTimeout(1500);
  assert.match((await read(plan)).body, /- \[x\] Buy sleeves/);
  assert.equal(await text.getAttribute('contenteditable'), 'false');

  // pictures go into the text, in order, and open over the page
  await edit();
  await text.getByText('Play lands.').click();
  await page.keyboard.press('End');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Picture', exact: true }).click()]);
  await chooser.setFiles([{ name: 'First.png', mimeType: 'image/png', buffer: await png('#246') }, { name: 'Second.png', mimeType: 'image/png', buffer: await png('#642') }]);
  await page.waitForFunction(() => [...document.querySelectorAll('.notebody img')].filter((image) => image.naturalWidth === 640).length === 2);
  await button('Save').click();
  await button('Edit').waitFor();
  assert.match((await read(plan)).body, /!\[First\][^]*!\[Second\]/);
  await shot(page, 'pictures');
  await text.locator('img').first().click();
  await page.waitForFunction(() => document.querySelector('dialog .bigpic')?.naturalWidth === 640);
  await page.keyboard.press('Escape');
  assert.equal(context.pages().length, 1);

  // a picture dropped on a page being read opens it for editing
  const drop = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], 'Third.png', { type: 'image/png' }));
    return transfer;
  }, (await png('#264')).toString('base64'));
  await page.locator('.notescroll').dispatchEvent('drop', { dataTransfer: drop });
  await page.waitForFunction(() => document.querySelectorAll('.notebody img').length === 3);
  await button('Save').click();
  await button('Edit').waitFor();
  assert.match((await read(plan)).body, /!\[Third\]/);

  // an uploaded picture shows on its page
  const [files] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.wikihead').getByRole('button', { name: 'Upload document...' }).click()]);
  await files.setFiles({ name: 'Playmat.PNG', mimeType: 'image/png', buffer: await png('#426') });
  await page.waitForFunction(() => document.querySelector('.docpic')?.naturalWidth === 640);
  await shot(page, 'uploaded-picture');

  // a new page opens for writing; there is one New page button in the Wiki header
  assert.equal(await page.locator('.ntree').getByRole('button', { name: /New page/ }).count(), 0);
  await page.locator('.wikihead').getByRole('button', { name: 'New page...' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Title' }).fill('Fresh');
  await page.getByRole('dialog').getByRole('button', { name: 'Create page' }).click();
  await page.getByRole('heading', { name: 'Fresh' }).or(page.getByRole('textbox', { name: 'Page title' })).waitFor();
  await page.waitForFunction(() => document.activeElement?.classList.contains('notebody'));
  await page.keyboard.type('Hello');
  await button('Save').click();
  await button('Edit').waitFor();

  // the list folds and unfolds as a whole, and Recent is last
  const heads = await page.locator('.tsechead').allTextContents();
  assert.match(heads.at(-1), /Recent/);
  await page.getByRole('button', { name: 'Collapse all' }).click();
  assert.equal(await page.locator('.ntree .trow').count(), 0);
  await shot(page, 'collapsed');
  // the search still shows what it finds
  await page.getByRole('textbox', { name: 'Search notes' }).fill('three lands');
  await page.getByRole('listbox', { name: 'Pages found' }).getByText('Mulligans').waitFor();
  await page.getByRole('textbox', { name: 'Search notes' }).fill('');
  await page.locator('.tsechead', { hasText: 'My pages' }).click();
  assert.equal(await row('Mulligans').count(), 0);
  await page.getByRole('button', { name: 'Expand all' }).click();
  await row('Seven card hands').waitFor();
  await page.getByRole('tree', { name: 'Formats' }).getByText('Modern', { exact: true }).waitFor();
  await page.getByRole('tree', { name: 'Formats' }).getByText('The five brackets').waitFor();
  await shot(page, 'expanded');

  // a phone has the same buttons
  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await context.storageState() });
  const small = await phone.newPage();
  small.setDefaultTimeout(10_000);
  await small.goto(`/app/wiki?item=${child}`);
  await small.locator('.notebody').getByText('Keep three lands.').waitFor();
  await small.getByRole('button', { name: 'Edit', exact: true }).click();
  await small.locator('.notebody').click();
  await small.keyboard.type('Phone ');
  await shot(small, 'phone-editing');
  await small.getByRole('button', { name: 'Save', exact: true }).click();
  await small.getByRole('button', { name: 'Edit', exact: true }).waitFor();
  assert.match((await read(child)).body, /Phone/);
  assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('Wiki pages work.');
} finally {
  await browser.close();
  await app.close();
}
