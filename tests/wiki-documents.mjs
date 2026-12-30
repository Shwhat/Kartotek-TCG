// Uploads a PDF, a Word file and another file to the Wiki, reads and searches them, on a desktop and a phone.
// Run from a disposable Vault workspace with NODE_ENV=test, after the web build. Set SHOTS to a folder for screenshots.
import { buildApp } from './apps/server/src/app.js';
import { chromium } from 'playwright';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { strToU8, zipSync } from 'fflate';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const book = await PDFDocument.create();
const font = await book.embedFont(StandardFonts.TimesRoman);
for (let number = 1; number <= 40; number += 1) {
  const page = book.addPage([612, 792]);
  page.drawText(`Chapter ${number}`, { x: 60, y: 700, size: 28, font, color: rgb(0.1, 0.2, 0.4) });
  page.drawText(number === 27 ? 'The zeppelin moves two spaces each turn.' : 'Place the pieces on the board.', { x: 60, y: 650, size: 14, font });
}
const pdf = Buffer.from(await book.save());

const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const p = (text, style = '') => `<w:p>${style && `<w:pPr>${style}</w:pPr>`}${text}</w:p>`;
const t = (text, look = '') => `<w:r>${look && `<w:rPr>${look}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const li = (text, id, depth = 0) => p(t(text), `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${id}"/></w:numPr>`);
const cell = (text, more = '') => `<w:tc><w:tcPr>${more}</w:tcPr>${p(t(text))}</w:tc>`;
const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAiCwH/3m0QHQAAAABJRU5ErkJggg==', 'base64');
const word = Buffer.from(zipSync({
  'word/document.xml': strToU8(`<w:document ${w}><w:body>
    ${p(t('House rules'), '<w:pStyle w:val="Kop1"/>')}
    ${p(t('Always ') + t('shuf', '<w:b/>') + t('fle', '<w:b/>') + t(' first, ') + t('not', '<w:b w:val="0"/><w:i/>') + t(' last.') + '<w:del><w:r><w:delText>GONE</w:delText></w:r></w:del>' + '<w:hyperlink r:id="link">' + t('Site') + '</w:hyperlink><w:r><w:footnoteReference w:id="2"/></w:r>')}
    ${li('Apples', 1)}${li('Green', 1, 1)}${li('Pears', 1)}${li('First', 2)}${li('Second', 2)}
    <w:tbl><w:tr>${cell('Name')}${cell('Points')}</w:tr><w:tr>${cell('Win')}${cell('3')}</w:tr><w:tr>${cell('Wide', '<w:gridSpan w:val="2"/>')}</w:tr></w:tbl>
    <w:p><w:r><w:drawing><a:blip r:embed="dot"/></w:drawing></w:r></w:p></w:body></w:document>`),
  'word/styles.xml': strToU8(`<w:styles ${w}><w:style w:styleId="Kop1"><w:name w:val="heading 1"/></w:style></w:styles>`),
  'word/numbering.xml': strToU8(`<w:numbering ${w}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>
    <w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>
    <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`),
  'word/footnotes.xml': strToU8(`<w:footnotes ${w}><w:footnote w:id="2">${p(t('Seven times is enough.'))}</w:footnote></w:footnotes>`),
  'word/_rels/document.xml.rels': strToU8('<Relationships><Relationship Id="link" Target="https://example.com/rules" TargetMode="External"/><Relationship Id="dot" Target="media/image1.png"/></Relationships>'),
  'word/media/image1.png': new Uint8Array(dot),
}));

const app = await buildApp(new DatabaseSync(':memory:'), resolve('apps/web/dist'), undefined, undefined, {
  passwordIterations: 1000, allowUnprotectedBootstrap: true, signup: true, pictureDownloads: false, mtgjsonSchedule: false });
const baseURL = await app.listen({ host: '127.0.0.1', port: 0 });
const browser = await chromium.launch();
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const drawn = (page, number) => page.waitForFunction((wanted) => {
  const canvas = document.querySelector(`.pdfpage[data-number="${wanted}"] canvas`);
  return canvas && canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 0 && value < 120);
}, number);
try {
  const context = await browser.newContext({ baseURL, viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  assert.ok((await context.request.post('/api/signup', { headers: { 'x-mana-vault': '1' }, data: { name: 'judge', password: 'synthetic test' } })).ok());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const outside = [];
  page.on('request', (request) => { if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL)) outside.push(request.url()); });
  page.setDefaultTimeout(10_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await page.goto('/app/wiki');
  const mine = page.getByRole('tree', { name: 'My pages' });
  const upload = async (files, button = page.locator('.wikihead').getByRole('button', { name: 'Upload document...' })) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button.click()]);
    await chooser.setFiles(files);
  };

  // a PDF opens in the Wiki
  await upload({ name: 'Board game.pdf', mimeType: 'application/pdf', buffer: pdf });
  await mine.getByText('Board game').waitFor();
  await drawn(page, 1);
  assert.equal(await page.locator('.pdfpage').count(), 40);
  assert.ok(await page.locator('.pdfpage canvas').count() < 8, 'only pages near the view are drawn');
  await page.getByRole('textbox', { name: 'Page number' }).fill('12');
  await page.keyboard.press('Enter');
  await drawn(page, 12);
  await shot(page, 'pdf');
  await page.getByRole('button', { name: 'Larger' }).click();
  await page.waitForFunction(() => document.querySelector('.pdfnumber').value === '12');

  // what pdf.js loads for unusual PDFs comes from this server
  for (const file of ['wasm/openjpeg.wasm', 'wasm/jbig2.wasm', 'cmaps/UniJIS-UTF16-H.bcmap', 'standard_fonts/FoxitSerif.pfb']) assert.equal((await context.request.get(`/pdf/${file}`)).status(), 200, file);

  // the search opens the page with the words
  const search = page.getByRole('textbox', { name: 'Search notes' });
  await search.fill('zeppelin');
  await page.getByRole('listbox', { name: 'Pages found' }).getByText('Page 27: ').waitFor();
  await page.getByRole('listbox', { name: 'Pages found' }).getByText('Board game').click();
  await drawn(page, 27);
  await page.locator('.pdfpage[data-number="27"] .found').waitFor();
  await page.waitForFunction(() => document.querySelector('.pdfnumber').value === '27');
  await shot(page, 'pdf-search');
  await search.fill('');

  // notes beside the PDF
  await page.getByRole('button', { name: 'Notes (empty)' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('.notebody').click();
  await page.keyboard.type('House changes');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Document', exact: true }).click();
  await page.locator('.pdfpage').first().waitFor();

  // a Word file becomes a page with the file attached
  await upload({ name: 'House rules.docx', mimeType: 'application/octet-stream', buffer: word });
  await page.locator('.notebody h1', { hasText: 'House rules' }).waitFor();
  const wordId = await mine.locator('[data-page]', { hasText: 'House rules' }).getAttribute('data-page');
  const text = (await (await context.request.get(`/api/notes/pages/${wordId}`)).json()).body;
  assert.match(text, /^# House rules\n\nAlways \*\*shuffle\*\* first, \*not\* last\.\[Site\]\(https:\/\/example\.com\/rules\) \(note 1\)\n/);
  assert.ok(!text.includes('GONE'));
  assert.match(text, /- Apples\n\s+- Green\n- Pears\n\n1\. First\n2\. Second/);
  assert.match(text, /\|\s*Name\s*\|\s*Points\s*\|\n\|[\s-|]+\|\n\|\s*Win\s*\|\s*3\s*\|\n\|\s*Wide\s*\|\s*\|/);
  assert.match(text, /!\[[^\]]*\]\(\/api\/notes\/files\/[0-9a-f-]{36}\)/);
  assert.match(text, /## Notes\n\n1\. Seven times is enough\./);
  await page.waitForFunction(() => document.querySelector('.notebody img')?.naturalWidth === 1);
  await shot(page, 'word');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.docline').getByRole('button', { name: 'Download' }).click()]);
  assert.equal(download.suggestedFilename(), 'House rules.docx');
  assert.ok(readFileSync(await download.path()).equals(word));

  // files dropped on a page go under it; a file that is not a Word file inside is kept without text
  const drop = async (target, name, text) => {
    const data = await page.evaluateHandle(([fileName, content]) => { const transfer = new DataTransfer(); transfer.items.add(new File([content], fileName)); return transfer; }, [name, text]);
    await target.dispatchEvent('dragover', { dataTransfer: data });
    await target.dispatchEvent('drop', { dataTransfer: data });
  };
  await drop(mine.locator('[data-page]', { hasText: 'House rules' }), 'Scores.xlsx', 'not really a sheet');
  const scores = mine.locator('[data-page]', { hasText: 'Scores' });
  await scores.waitFor();
  assert.equal(await scores.getAttribute('aria-level'), '2');
  await page.locator('.docline').getByText('Scores.xlsx').waitFor();
  await drop(mine, 'Broken.docx', 'nothing');
  await page.getByText('Broken.docx was added without its text').waitFor();
  await drop(mine, 'Plain.md', '# Plain page');
  await mine.getByText('Plain', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, []);

  // undo takes an upload back
  await upload({ name: 'Mistake.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3]) });
  await mine.getByText('Mistake').waitFor();
  await page.keyboard.press('Control+z');
  await mine.getByText('Mistake').waitFor({ state: 'detached' });

  // no file opens without a sign-in
  const pdfId = await mine.locator('[data-page]', { hasText: 'Board game' }).getAttribute('data-page');
  const stranger = await browser.newContext({ baseURL });
  assert.equal((await stranger.request.get(`/api/notes/documents/${pdfId}`)).status(), 401);

  const phone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await context.storageState() });
  const small = await phone.newPage();
  await small.goto(`/app/wiki?item=${pdfId}`);
  await drawn(small, 1);
  assert.ok(await small.evaluate(() => document.querySelector('.pdfpage').getBoundingClientRect().right <= innerWidth));
  assert.ok(await small.evaluate(() => document.querySelector('.pdfscroll').clientHeight > innerHeight * 0.4), 'the pages have room on a phone');
  await shot(small, 'pdf-phone');
  console.log('Wiki documents work.');
} finally {
  await browser.close();
  await app.close();
}
