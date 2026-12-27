// ---------- host: saved data, the set list and private symbols ----------
// In Kartotek, bridge.js replaces read, write and library with the open project and the Vault catalog.
// The bare page (used by the tests) keeps saved data in the browser's local storage and has no sets.
let SAVED = { labels: [], arrangements: [], presets: { sizes: [], depths: [], palettes: [], dividers: [], shortNames: {} } };
let LIB = { ready: false, meta: {}, sets: [], watermarks: [], mana: [], fonts: [] };
let SETS_BY_CODE = new Map();
let UPLOADS = [];
const uploadById = id => UPLOADS.find(u => u.id === id) || null;

const SAVED_READ_ERRORS = new Set();
const host = {
  async read(name) { return JSON.parse(localStorage.getItem('toplabel:' + name) || 'null'); },
  async write(name, value) {
    if(SAVED_READ_ERRORS.has(name)) throw new Error('Saving '+name+' is blocked because it could not be loaded. Reload to retry.');
    try { localStorage.setItem('toplabel:' + name, JSON.stringify(value)); } catch (e) { flash('Could not save in this browser'); throw e; }
  },
  async library() {},
};

async function loadSaved() {
  const [labels, arrangements, presets, prefs] = await Promise.all(['labels.json', 'arrangements.json', 'presets.json', 'prefs.json'].map(async n => {try {const value=await host.read(n);SAVED_READ_ERRORS.delete(n);return value;} catch(e) {SAVED_READ_ERRORS.add(n);flash('Could not load '+n+'. Saving it is blocked. Reload to retry.');return undefined;}}));
  if(!SAVED_READ_ERRORS.has('labels.json')) SAVED.labels = Array.isArray(labels) ? labels : [];
  if(!SAVED_READ_ERRORS.has('arrangements.json')) SAVED.arrangements = Array.isArray(arrangements) ? arrangements : [];
  if(!SAVED_READ_ERRORS.has('presets.json')) SAVED.presets = Object.assign({ sizes: [], depths: [], palettes: [], dividers: [], shortNames: {} }, presets || {});
  if (prefs && typeof prefs === 'object') PREFS = Object.assign(clone(PREFS_DEFAULT), prefs, { panels: Object.assign({}, PREFS_DEFAULT.panels, prefs.panels), dock: Object.assign({}, PREFS_DEFAULT.dock, prefs.dock), dockTab: Object.assign({}, PREFS_DEFAULT.dockTab, prefs.dockTab), sizes: Object.assign({}, PREFS_DEFAULT.sizes, prefs.sizes), floats: prefs.floats && typeof prefs.floats === 'object' ? prefs.floats : {}, workspaces: Array.isArray(prefs.workspaces) ? prefs.workspaces : [] });
  for (const [key, value] of Object.entries(PREFS.partOpacity || {})) {
    if (Number.isFinite(value) && value >= 0 && value <= 1) LAYER_OPACITY.set(key, value);
  }
}
let prefsTimer = 0;
function savePrefs() { clearTimeout(prefsTimer); prefsTimer = setTimeout(() => host.write('prefs.json', PREFS).catch(e => flash(e.message)), 400); }
let autosaveTimer = 0;
function scheduleAutosave() { clearTimeout(autosaveTimer); autosaveTimer = setTimeout(() => { PREFS.autosave = { label: L, id: labelId, dirty, project: projectAutosave() }; savePrefs(); }, 1500); }

// ---------- symbol and font files, fetched once and kept ----------
const FILE_CACHE = new Map();
let assetLoadFailures = 0;
function fetchText(url) {
  if (!FILE_CACHE.has(url)) FILE_CACHE.set(url, fetch(url).then(r => { if (!r.ok) throw new Error('missing ' + url); return r.text(); }).catch(e => { FILE_CACHE.delete(url); assetLoadFailures++; throw e; }));
  return FILE_CACHE.get(url);
}
const FONT_CACHE = new Map();
function fontInfo(id) { return (LIB.fonts || []).find(f => f.id === id) || (LIB.fonts || []).find(f => f.id === DEFAULT_FONT) || (LIB.fonts || [])[0]; }
// the font file for a family and style; key is 400, 700, 400i or 700i. Missing styles fall back to the nearest one.
function fontKey(info, bold, italic) {
  const want = (bold ? '700' : '400') + (italic ? 'i' : '');
  const order = [want, (bold ? '700' : '400'), (italic ? '400i' : '400'), '400', '700'];
  return order.find(k => info.files[k]) || Object.keys(info.files)[0];
}
function loadFont(id, key) {
  const info = fontInfo(id); if (!info) return Promise.reject(new Error('No fonts are available'));
  const k = info.id + '/' + key;
  if (!FONT_CACHE.has(k)) FONT_CACHE.set(k, fetch(`/fonts/${info.id}/${info.files[key]}`).then(r => { if (!r.ok) throw new Error('Font missing'); return r.arrayBuffer(); }).then(b => opentype.parse(b)).catch(e => { FONT_CACHE.delete(k); assetLoadFailures++; throw e; }));
  return FONT_CACHE.get(k);
}
// the SVG of a symbol source: the label's own (l.symbol with l.set), or a symbol item with its own source
function symbolURL(l, it) {
  const s = it && it.src && it.src !== 'label' ? it : l.symbol;
  if (Object.hasOwn(BRAND.symbols, s.src)) return 'data:image/svg+xml,' + encodeURIComponent(BRAND.symbols[s.src].svg);
  if (s.src === 'upload') return s.up && uploadById(s.up) ? `/api/uploads/${encodeURIComponent(uploadById(s.up).file)}` : '';
  if (s.src === 'wm') return s.wm ? `/api/library/watermark/${encodeURIComponent(s.wm)}.svg` : '';
  const st = s === l.symbol ? l.set : (s.set ? (SETS_BY_CODE.get(s.set) || null) : null); if (!st) return '';
  if (st.src === 'vectors') {
    const rs = st.rarities || [], want = (s === l.symbol && it && it.variant) || s.rarity || 'C', r = rs.length && !rs.includes(want) ? (rs.includes('C') ? 'C' : rs[0]) : want;
    return `/api/library/set/${encodeURIComponent(st.folder)}/${encodeURIComponent(r)}.svg`;
  }
  if (st.src === 'scryfall') return `/api/library/icon/${encodeURIComponent(String(st.icon).toLowerCase())}.svg`;
  return '';
}
