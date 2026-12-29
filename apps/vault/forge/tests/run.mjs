// Forge editor tests. Opens the assembled editor page in headless Chromium and runs every suite in tests/suites.
// The page has no server and no card catalog. Tests that need set, land, mana or brand symbols or card back
// pictures are skipped, because those files are not in this repository.
// Build it first: npm run build:manifold, then python3 scripts/assemble-forge.py at the repository root.
// Usage: npm test            (all suites)
//        npm test -- export  (only suites whose file name contains "export")
//        npm test -- export stl  (and only the tests whose name matches "stl")
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fonts = path.join(ROOT, 'assets', 'fonts');
const html = fs.readFileSync(path.join(ROOT, 'build', 'toplabel.html'), 'utf8')
  .replace('mana: [], fonts: []', () => 'mana: [], fonts: ' + fs.readFileSync(path.join(fonts, 'fonts.json'), 'utf8'));
const NEEDS_SYMBOLS = /pickSet|LIB\.sets|data-land|LANDS|DEMOS|BRAND|data-forge-symbol|newMana|\/api\/library|\bNEO\b|t: 'grid'|builtin_wubrg|cardImage|'mana'|brand-arcane-core|label-1-symbol|WUBRG|design-act="sets"/;
const URL = 'http://localhost'; // a secure context, so the browser offers its save window

class Tester {
  constructor(page) { this.page = page; this.root = ROOT; this.url = URL; }
  async open(hash = '') {
    await this.page.goto(URL + '/' + hash);
    await this.page.waitForFunction(() => window.TL_READY === true);
    await this.built();
  }
  // wait until the label geometry is rebuilt after the last change
  async built() { await this.page.waitForFunction(() => !pendingBuild && building === 0 && MODEL, null, { timeout: 20000 }); }
  eval(fn, arg) { return this.page.evaluate(fn, arg); }
  eq(actual, expected, msg = '') { const a = JSON.stringify(actual), e = JSON.stringify(expected); if (a !== e) throw new Error(`${msg}\n  expected ${e}\n  got      ${a}`); }
  ok(v, msg = 'expected true') { if (!v) throw new Error(msg); }
  near(a, b, tol, msg = '') { if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg}: expected ${b} +/- ${tol}, got ${a}`); }
  key(k) { return this.page.keyboard.press(k); }
  // designs with fixed dimensions (see plain-project.js)
  async plainProject() { await this.page.evaluate(() => plainProject()); await this.built(); }
  async plainDrawers() { await this.page.evaluate(() => plainDrawers()); await this.built(); }
  async act(name) { await this.page.evaluate(n => ACTIONS[n](), name); await this.built(); }
  // the dialog's close handler runs in a later task, so wait a moment before waiting for the rebuild
  async confirm() { await this.page.click('#dlgbtns .primary'); await this.page.waitForFunction(() => !$('#dlg').open); await this.page.waitForTimeout(60); await this.built(); }
  async enter() { await this.key('Enter'); await this.page.waitForFunction(() => !$('#dlg').open); await this.page.waitForTimeout(60); await this.built(); }
  // Vault draws the menus, so a test runs the command that the menu item names
  async menu(menu, act) { await this.page.evaluate(([menu, act]) => { if (!MENUS[menu]().some(i => i[1] === act)) throw new Error('No ' + act + ' in ' + menu); runAction(act); }, [menu, act]); }
  // open a tab of the Properties panel and leave the preview as it is
  async tab(name) { await this.eval(name => openProperties(name, '', { keepView: true }), name); await this.built(); }
  async previewOptions() { await this.eval(() => showPreviewOptions(true)); }
  // set a setting the way a person does: open its section, type and leave the field
  async prop(p, value) {
    const sel = `:is(#props, #preview-options) [data-p="${p}"]`;
    const previous = await this.eval(p => {
      const kind = L.kind, previous = p.startsWith('drawers.') && kind !== 'drawers' ? kind : null;
      if (previous) openProperties('drawers', '', { keepView: true });
      return previous;
    }, p);
    await this.built();
    await this.eval(p => {
      if (/^drawers\.(card(PreviewType|Image|Opacity)|sleeve|toploaderOpacity)/.test(p)) return showPreviewOptions(true);
      const tabs = L.kind === 'drawers' ? ['drawers', 'assembly'] : [L.kind];
      for (const tab of tabs) for (const s of propertySections(tab))
        if ((s.body + (s.more || '')).includes(`data-p="${p}"`)) return openProperties(tab, s.key, { keepView: true, path: p });
    }, p);
    const type = await this.page.getAttribute(sel, 'type');
    if (type === 'checkbox') { const on = await this.page.isChecked(sel); if (on !== value) await this.page.click(sel); }
    else if ((await this.page.evaluate(s => document.querySelector(s).tagName, sel)) === 'SELECT') await this.page.selectOption(sel, String(value));
    else { await this.page.fill(sel, String(value)); await this.page.press(sel, 'Enter'); }
    await this.built();
    if (previous) { await this.eval(kind => switchDesign(kind), previous); await this.built(); }
  }
  async pickSet(code) { await this.page.click(`#setspanel tr[data-set="${code}"]`); await this.built(); }
  async download(fn) { const [d] = await Promise.all([this.page.waitForEvent('download'), fn()]); const p = await d.path(); return { name: d.suggestedFilename(), bytes: fs.readFileSync(p) }; }
}

const filter = process.argv[2] || '', only = process.argv[3] || '';
const dir = path.join(ROOT, 'tests', 'suites');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.mjs') && f.includes(filter)).sort();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let pass = 0, skipped = 0;
const failures = [];
for (const f of files) {
  const suite = await import(pathToFileURL(path.join(dir, f)).href);
  for (const [name, fn] of Object.entries(suite.tests)) {
    if (!new RegExp(only).test(name)) continue;
    if (suite.needsSymbols || NEEDS_SYMBOLS.test(String(fn))) { skipped++; continue; }
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 }, acceptDownloads: true });
    ctx.setDefaultTimeout(15000);
    await ctx.route('**/*', route => {
      const url = new globalThis.URL(route.request().url());
      if (url.origin !== URL) return route.abort();
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
      const font = url.pathname.startsWith('/fonts/') && path.join(fonts, url.pathname.slice(7));
      return font && fs.existsSync(font) ? route.fulfill({ path: font }) : route.fulfill({ status: 404, body: '' });
    });
    const page = await ctx.newPage();
    await page.addInitScript({ path: path.join(ROOT, 'tests', 'plain-project.js') });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    try {
      await fn(new Tester(page));
      if (errors.length) throw new Error('page error: ' + errors.join(' | '));
      pass++;
      console.log(`  ok    ${f.replace('.mjs', '')}: ${name}`);
    } catch (e) {
      failures.push(`${f}: ${name}\n        ${String(e.message).split('\n').slice(0, 6).join('\n        ')}`);
      console.log(`  FAIL  ${f.replace('.mjs', '')}: ${name}`);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`\n${pass} passed, ${failures.length} failed, ${skipped} skipped (need pictures that are not in this repository)`);
if (failures.length) { console.log('\nFailures:\n  ' + failures.join('\n  ')); process.exit(1); }
