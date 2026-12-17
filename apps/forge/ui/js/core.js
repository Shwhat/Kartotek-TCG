'use strict';
// ---------- core: version, helpers, preferences, the open label, undo ----------
const APP_VERSION = '0.39.0';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const natCmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;
const GEOMETRY_DIAGNOSTICS = new URLSearchParams(location.search).get('geometryDiagnostics') === '1'
  ? { caches: {}, timings: {}, renders: 0, lastRenderMs: null, lastRenderAt: null, frameIntervalMs: null }
  : null;
function geometryDiagnosticCache(name, hit, reason) {
  if (!GEOMETRY_DIAGNOSTICS) return;
  const entry = GEOMETRY_DIAGNOSTICS.caches[name] || (GEOMETRY_DIAGNOSTICS.caches[name] = { hits: 0, misses: 0, lastReason: '' });
  entry[hit ? 'hits' : 'misses']++;
  entry.lastReason = reason;
}
function geometryDiagnosticDuration(name, start) {
  if (!GEOMETRY_DIAGNOSTICS) return;
  const entry = GEOMETRY_DIAGNOSTICS.timings[name] || (GEOMETRY_DIAGNOSTICS.timings[name] = { count: 0, totalMs: 0, lastMs: 0 });
  entry.lastMs = performance.now() - start;
  entry.totalMs += entry.lastMs;
  entry.count++;
}

const PREFS_DEFAULT = { theme: 'light', surface: 'auto', surfaceLight: '#dfe3e8', surfaceDark: '#383b40', view: '3d', workView: '', guides: true, panels: { left: true, right: true, bottom: true }, dock: { left: 'left', right: 'right', bottom: 'bottom' }, dockTab: { left: 'left', right: 'right', bottom: 'bottom' }, sizes: { left: 330, right: 330, bottom: 150 }, floats: {}, workspaces: [], workspace: 'Design', side2d: 'front', palette: null, defaultArr: 'stack', exportFmt: '3mfasm', bed: 'h2d', colors3mf: true, namePattern: '{code} - {name}', setSort: { col: 'date', dir: -1 }, setFilter: { types: 'main', q: '' }, setsView: 'sets', autosave: null };
let PREFS = clone(PREFS_DEFAULT);

// the open label and where it is saved
let L = null;          // label document (see newLabel in presets.js)
let labelId = '';      // id in the saved label list, '' when not saved yet
let dirty = false;
let undoStack = [], redoStack = [];

function commit(fn) {
  const before=JSON.stringify(L), oldRedo=redoStack;
  undoStack.push(before);
  redoStack = [];
  fn();
  try {
    const drawer=PROJECT && PROJECT.tabs.drawers && PROJECT.tabs.drawers.doc.drawers;
    if (projectDrawerFits(drawer,L.kind)) fitDocumentToDrawer(L,drawer,true);
  } catch(e) { L=JSON.parse(before); undoStack.pop(); redoStack=oldRedo; flash(e.message); render(); return; }
  if (undoStack.length > 150) undoStack.shift();
  dirty = true; projectChanged(); render(); scheduleAutosave();
}
function restoreHistory(from,to,empty) {
  if (!from.length) { flash(empty); return; }
  const next=JSON.parse(from[from.length-1]); let fits=[];
  try {
    if(next.kind==='drawers') {
      fits=fitProjectDocuments(next.drawers,L.kind==='drawers'?L.drawers:null);
    }
    else {
      const drawer=PROJECT && PROJECT.tabs.drawers && PROJECT.tabs.drawers.doc.drawers;
      if (projectDrawerFits(drawer,next.kind)) fitDocumentToDrawer(next,drawer,true);
    }
  } catch(e) { flash(e.message); return; }
  to.push(JSON.stringify(L)); from.pop(); L=next; applyProjectFits(fits);
  dirty = true; projectChanged(); render(); scheduleAutosave();
}
function undo() { restoreHistory(undoStack,redoStack,'Nothing to undo'); }
function redo() { restoreHistory(redoStack,undoStack,'Nothing to redo'); }

let flashTimer = 0;
function flash(msg) { const el = $('#st-msg'); if (!el) return; el.textContent = msg; clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.textContent = ''; }, 2600); }

// render redraws the interface from state, then rebuilds the label geometry in the background
function render() {
  if (!L) return;
  renderProps(); renderSets(false); renderLabels(); updateTitle(); renderStatus();
  scheduleBuild();
}
function updateTitle() {
  const n = labelTitle(L);
  document.title = (dirty ? '* ' : '') + n + ' - ' + BRAND.name;
  const d = $('#docname'); if (d) d.textContent = n + (labelId ? '' : ' (not saved)') + (dirty && labelId ? ' (changed)' : '');
}
function labelTitle(l) { return (l && (l.name || (l.set && l.set.name))) || 'Untitled label'; }

function download(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  LAST_DOWNLOAD = { name, size: blob.size, blob };
}
let LAST_DOWNLOAD = null;
const safeFile = s => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'label';
