// Checks on the source itself, and that the app starts.
import fs from 'fs';
import path from 'path';

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', '.git', 'build', 'vendor', 'fonts', 'fixtures'].includes(e.name)) walk(p, out); }
    else if (/\.(js|mjs|go|md|html|css|txt|py|json|yml|example)$/.test(e.name) || e.name === 'Dockerfile') out.push(p);
  }
  return out;
}

export const tests = {
  'no em dashes anywhere in the source, docs or interface text': async t => {
    const hits = walk(t.root).filter(f => fs.readFileSync(f, 'utf8').includes(String.fromCharCode(0x2014))).map(f => path.relative(t.root, f));
    t.eq(hits, [], 'em dashes found in');
  },
  'manifest lists every script exactly once, app.js last': async t => {
    const m = fs.readFileSync(path.join(t.root, 'ui', 'manifest.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    const js = fs.readdirSync(path.join(t.root, 'ui', 'js')).map(f => 'js/' + f);
    t.eq(js.filter(f => !m.includes(f)), [], 'scripts missing from manifest');
    t.eq(m.filter((f, i) => m.indexOf(f) !== i), [], 'duplicate manifest entries');
    t.eq(m.filter(f => !fs.existsSync(path.join(t.root, 'ui', f))), [], 'manifest entries without a file');
    t.eq(m[m.length - 1], 'js/app.js', 'app.js must be last');
  },
  'version is the same in core.js, package.json and package-lock.json': async t => {
    const v = fs.readFileSync(path.join(t.root, 'ui', 'js', 'core.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
    const pj = JSON.parse(fs.readFileSync(path.join(t.root, 'package.json'), 'utf8')), pl = JSON.parse(fs.readFileSync(path.join(t.root, 'package-lock.json'), 'utf8'));
    t.eq([pj.version, pl.version, pl.packages[''].version], [v, v, v]);
  },
  'app starts with the settings tabs, panels and a built label': async t => {
    await t.open();
    t.eq(await t.eval(() => [...document.querySelectorAll('[data-property-tab]')].map(x => x.textContent)), ['Housing', 'Drawers', 'Labels', 'Dividers', 'Wood cabinet', 'Drawings']);
    t.ok(await t.eval(() => !document.querySelector('#toolbar')), 'no ribbon');
    t.ok(await t.eval(() => MODEL.parts.length && MESHES.length), 'parts built');
    t.ok(await t.eval(() => LIB.fonts.length === 33), 'fonts');
  },
  'every menu item has an action': async t => {
    await t.open();
    t.eq(await t.eval(() => Object.values(MENUS).flatMap(items => items()).filter(i => i !== '-' && !ACTIONS[i[1]])), []);
  },
};
