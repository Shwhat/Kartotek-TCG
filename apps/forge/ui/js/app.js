// ---------- startup, panels and the status bar (this file is loaded last) ----------
// Panel keys refer to their original docks, even after they are moved.
const PANELS = {
  left: { title: 'Sets', el: '#setspanel', icon: '<path d="M10 2.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.8l5-.7z" fill="#f4d58d" stroke="#8a6d1d" stroke-width="1.2" stroke-linejoin="round"/>' },
  right: { title: 'Properties', el: '#props', icon: '<path d="M3 6h14M3 14h14" stroke="#2b3442" stroke-width="1.4"/><circle cx="7" cy="6" r="2.4" fill="#dbe6f7" stroke="#2b4f91" stroke-width="1.2"/><circle cx="13" cy="14" r="2.4" fill="#dbe6f7" stroke="#2b4f91" stroke-width="1.2"/>' },
  bottom: { title: 'Saved labels', el: '#labelspanel', icon: '<path d="M2.5 3.5h7l8 8-6 6-8-8z" fill="#fff3d6" stroke="#8a6d1d" stroke-width="1.2" stroke-linejoin="round"/><circle cx="6.3" cy="7.3" r="1.4" fill="#fff" stroke="#8a6d1d"/>' },
};
const DOCK_NAMES = { left: 'left', right: 'right', bottom: 'bottom' };
const PANEL_KEYS = Object.keys(PANELS);
const DOCKS = ['left', 'right', 'bottom'];
function floatRect(k) {
  const f = PREFS.floats[k] || {};
  return { x: clamp(num(f.x, 100), 0, Math.max(0, $('#main').clientWidth - 80)), y: clamp(num(f.y, 40), 0, Math.max(0, $('#main').clientHeight - 40)), w: clamp(num(f.w, 330), 200, Math.max(200, $('#main').clientWidth)), h: clamp(num(f.h, 300), 120, Math.max(120, $('#main').clientHeight)) };
}
function panelTab(k, active) {
  return `<div class="dtab ${active ? 'active' : ''}" data-ptab="${k}" title="Drag to move this panel"><svg class="nicon" viewBox="0 0 20 20" aria-hidden="true">${PANELS[k].icon}</svg>${PANELS[k].title}<button class="dmove" data-pmove="${k}" title="Panel options" aria-label="${PANELS[k].title} panel options">&#8644;</button><button class="tabx" data-hidepanel="1" data-pk="${k}" title="Close ${PANELS[k].title}" aria-label="Close the ${PANELS[k].title} panel">&#215;</button></div>`;
}
function applyPanels() {
  const P = PREFS.panels, S = PREFS.sizes, D = PREFS.dock, T = PREFS.dockTab;
  for (const dk of DOCKS) {
    const dock = $('#dock-' + dk), mine = PANEL_KEYS.filter(k => D[k] === dk), shown = mine.filter(k => P[k]);
    for (const k of mine) { const el = $(PANELS[k].el); if (el.parentElement !== dock) dock.insertBefore(el, dock.querySelector('.dedge')); }
    if (!shown.includes(T[dk])) T[dk] = shown[0] || mine[0] || dk;
    for (const k of mine) $(PANELS[k].el).classList.toggle('hidden', k !== T[dk] || !P[k]);
    dock.querySelector('.dtabs').innerHTML = shown.map(k => panelTab(k, k === T[dk])).join('');
    dock.classList.toggle('hidden', !shown.length);
  }
  for (const k of PANEL_KEYS) {
    const win = $(`[data-float="${k}"]`), floating = D[k] === 'float', el = $(PANELS[k].el);
    if (floating && el.parentElement !== win) win.insertBefore(el, win.querySelector('.float-resize'));
    if (floating) {
      const f = floatRect(k);
      Object.assign(win.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' });
      win.querySelector('.dtabs').innerHTML = panelTab(k, true);
      el.classList.remove('hidden');
    }
    win.classList.toggle('hidden', !floating || !P[k]);
  }
  $('#dock-left').style.width = clamp(S.left, 200, 700) + 'px'; $('#dock-right').style.width = clamp(S.right, 240, 700) + 'px'; $('#dock-bottom').style.height = clamp(S.bottom, 60, 600) + 'px';
  requestAnimationFrame(() => { size3D(); paint3D(); });
}
function showPanel(k) { PREFS.panels[k] = true; if (PREFS.dock[k] !== 'float') PREFS.dockTab[PREFS.dock[k]] = k; savePrefs(); applyPanels(); }
function movePanel(k, dk) { PREFS.dock[k] = dk; PREFS.panels[k] = true; if (dk !== 'float') PREFS.dockTab[dk] = k; savePrefs(); applyPanels(); flash(dk === 'float' ? `${PANELS[k].title} panel is floating` : `${PANELS[k].title} panel moved to the ${DOCK_NAMES[dk]}`); }
function resetDock() {
  const preset = builtinWorkspaces().find(w => w.name === PREFS.workspace) || builtinWorkspaces()[0];
  applyWorkspace(preset.layout, false); PREFS.workspace = preset.name; savePrefs(); flash('Panel layout reset');
}
// click a tab to show its panel; drag it to a dock to move it there; the arrows button moves it from a menu
document.addEventListener('click', e => {
  const mv = e.target.closest('[data-pmove]');
  if (mv) {
    e.stopPropagation(); const k = mv.dataset.pmove, dd = $('#dropdown');
    dd.innerHTML = DOCKS.filter(d => d !== PREFS.dock[k]).map(d => menuRow('Move to the ' + d, `data-dockto="${d}" data-pk="${k}"`)).join('') + (PREFS.dock[k] === 'float' ? '' : menuRow('Float panel', `data-dockto="float" data-pk="${k}"`)) + '<div class="ddsep"></div>' + menuRow('Hide this panel', `data-pk="${k}" data-hidepanel="1"`);
    const r = mv.getBoundingClientRect(); dd.classList.remove('hidden'); dd.style.left = Math.min(r.left, window.innerWidth - dd.offsetWidth - 4) + 'px'; dd.style.top = r.bottom + 'px'; return;
  }
  const to = e.target.closest('[data-dockto]'); if (to) { closeMenus(); movePanel(to.dataset.pk, to.dataset.dockto); return; }
  const hp = e.target.closest('[data-hidepanel]'); if (hp) { closeMenus(); togglePanel(hp.dataset.pk); return; }
  const ws = e.target.closest('[data-ws-use]');
  if (ws) { const choice = workspaceEntries()[Number(ws.dataset.wsUse)]; closeMenus(); if (choice && applyWorkspace(choice.layout)) { PREFS.workspace = choice.name; savePrefs(); flash('Workspace: ' + choice.name); } return; }
  const t = e.target.closest('[data-ptab]'); if (t && PREFS.dock[t.dataset.ptab] !== 'float') { PREFS.dockTab[PREFS.dock[t.dataset.ptab]] = t.dataset.ptab; savePrefs(); applyPanels(); }
});
document.addEventListener('pointerdown', e => {
  const t = e.target.closest('[data-ptab]'); if (!t || e.target.closest('[data-pmove],[data-hidepanel]') || e.button !== 0) return;
  const k = t.dataset.ptab, x0 = e.clientX, y0 = e.clientY, wasFloat = PREFS.dock[k] === 'float', initial = floatRect(k); let target = null, moving = false;
  // while dragging, every dock is shown so a panel can go to an empty side
  const mv = ev => {
    if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
    if (!moving) { moving = true; $$('.dock').forEach(d => d.classList.remove('hidden')); }
    if (wasFloat) { PREFS.floats[k] = { ...initial, x: initial.x + ev.clientX - x0, y: initial.y + ev.clientY - y0 }; applyPanels(); }
    const win = $(`[data-float="${k}"]`); win.style.pointerEvents = 'none';
    const el = document.elementFromPoint(ev.clientX, ev.clientY), d = el && el.closest('.dock');
    win.style.pointerEvents = '';
    target = d ? d.dataset.dock : el && el.closest('#dockmid') ? 'float' : null;
    $$('.dock').forEach(x => x.classList.toggle('droptarget', x === d));
    if (!wasFloat && target === 'float') { const r = $('#main').getBoundingClientRect(); PREFS.floats[k] = { ...initial, x: ev.clientX - r.left - 60, y: ev.clientY - r.top - 12 }; }
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); $$('.dock').forEach(x => x.classList.remove('droptarget')); if (moving) { if (target && target !== PREFS.dock[k]) movePanel(k, target); else { savePrefs(); applyPanels(); } } };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
document.addEventListener('pointerdown', e => {
  const grip = e.target.closest('.float-resize'); if (!grip || e.button !== 0) return;
  e.preventDefault(); const k = grip.parentElement.dataset.float, start = floatRect(k), x = e.clientX, y = e.clientY;
  const mv = ev => { PREFS.floats[k] = { ...start, w: start.w + ev.clientX - x, h: start.h + ev.clientY - y }; applyPanels(); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); PREFS.floats[k] = floatRect(k); savePrefs(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
// drag the inner edge of a panel to resize it
document.addEventListener('pointerdown', e => {
  const ed = e.target.closest('.dedge'); if (!ed) return;
  e.preventDefault(); const k = ed.dataset.edge, el = ed.parentElement, x0 = e.clientX, y0 = e.clientY, w0 = el.offsetWidth, h0 = el.offsetHeight;
  const mv = ev => {
    if (k === 'left') PREFS.sizes.left = clamp(w0 + ev.clientX - x0, 200, 700);
    else if (k === 'right') PREFS.sizes.right = clamp(w0 - (ev.clientX - x0), 240, 700);
    else PREFS.sizes.bottom = clamp(h0 - (ev.clientY - y0), 60, 600);
    applyPanels();
  };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); savePrefs(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
function workspaceSnapshot() {
  return { panels: clone(PREFS.panels), dock: clone(PREFS.dock), dockTab: clone(PREFS.dockTab), sizes: clone(PREFS.sizes), floats: clone(PREFS.floats), view: PREFS.view, design: PROJECT.active };
}
function builtinWorkspaces() {
  const layout = { panels: clone(PREFS_DEFAULT.panels), dock: clone(PREFS_DEFAULT.dock), dockTab: clone(PREFS_DEFAULT.dockTab), sizes: clone(PREFS_DEFAULT.sizes), floats: {}, view: '3d', design: 'label' };
  const focused = clone(layout); focused.panels.left = false; focused.panels.bottom = false;
  const library = clone(layout); library.panels.right = false;
  return [{ name: 'Design', layout }, { name: 'Focused', layout: focused }, { name: 'Library', layout: library }];
}
function validWorkspace(w) {
  return !!w && typeof w === 'object' && w.panels && w.dock && w.dockTab && w.sizes && w.floats && typeof w.floats === 'object'
    && PANEL_KEYS.every(k => typeof w.panels[k] === 'boolean' && [...DOCKS, 'float'].includes(w.dock[k]))
    && DOCKS.every(k => PANEL_KEYS.includes(w.dockTab[k]) && Number.isFinite(w.sizes[k]))
    && ['2d', '3d', 'both'].includes(w.view) && DESIGN_KINDS.includes(w.design);
}
function workspaceEntries() {
  return builtinWorkspaces().concat(PREFS.workspaces.filter(w => w && typeof w.name === 'string' && validWorkspace(w.layout)));
}
function applyWorkspace(layout, changeView = true) {
  if (!validWorkspace(layout)) { flash('Cannot use an invalid workspace.'); return false; }
  for (const key of ['panels', 'dock', 'dockTab', 'sizes', 'floats']) PREFS[key] = clone(layout[key]);
  applyPanels();
  if (changeView) { switchDesign(layout.design); setView(layout.view); }
  savePrefs(); return true;
}
function saveWorkspaceDlg() {
  dialog('Save workspace', [['name', 'Workspace name', '', 'text']], v => {
    if (!v.name) { alert('Enter a workspace name.'); return false; }
    if (builtinWorkspaces().some(w => w.name.toLowerCase() === v.name.toLowerCase())) { alert('Choose a name other than a built-in workspace.'); return false; }
    const existing = PREFS.workspaces.find(w => w && typeof w.name === 'string' && w.name.toLowerCase() === v.name.toLowerCase());
    if (existing && !confirm(`Replace the saved workspace "${existing.name}"?`)) return false;
    PREFS.workspaces = PREFS.workspaces.filter(w => w !== existing).concat([{ name: v.name, layout: workspaceSnapshot() }]);
    PREFS.workspace = v.name; savePrefs(); flash('Workspace saved as ' + v.name);
  }, 'Save', '<div class="note">Saves panel positions, sizes, visibility and the current design and preview view, not project contents.</div>');
}
function manageWorkspaces() {
  const saved = PREFS.workspaces.filter(w => w && typeof w.name === 'string' && validWorkspace(w.layout));
  const all = workspaceEntries();
  dialog('Manage workspaces', [['name', 'Workspace', all.some(w => w.name === PREFS.workspace) ? PREFS.workspace : 'Design', 'select', all.map(w => [w.name, w.name])]], v => {
    const chosen = all.find(w => w.name === v.name);
    if (!chosen || !applyWorkspace(chosen.layout)) return false;
    PREFS.workspace = chosen.name; savePrefs(); flash('Workspace: ' + chosen.name);
  }, 'Use', '<button type="button" class="btn" id="delete-workspace">Delete saved workspace</button><div class="note">Built-in workspaces cannot be deleted. Workspace changes do not replace project designs.</div>');
  $('#delete-workspace').onclick = () => {
    const name = $('#f_name').value, item = saved.find(w => w.name === name);
    if (!item) { flash('Choose a saved workspace to delete.'); return; }
    if (!confirm(`Delete the saved workspace "${name}"?`)) return;
    PREFS.workspaces = PREFS.workspaces.filter(w => w !== item);
    if (PREFS.workspace === name) PREFS.workspace = 'Design';
    savePrefs(); $('#dlg').close('cancel'); manageWorkspaces();
  };
}
$('#st-warn').addEventListener('click', () => { showPanel('right'); const w = $('#propwarn'); if (w) w.scrollIntoView({ block: 'nearest' }); });

function renderStatus() {
  if (!L) return;
  if (L.kind === 'drawers') {
    const d=L.drawers, dims=drawerDimensions(d);
    $('#st-size').textContent=`Interior ${r2(d.width)} x ${r2(d.depth)} x ${r2(d.height)} mm; outside ${r2(dims.housingW)} x ${r2(dims.housingD)} x ${r2(dims.outsideH)} mm`;
  } else {
    $('#st-size').textContent = `${r2(num(L.size.w))} x ${r2(num(L.size.h))} mm, ${L.kind==='label' ? r2(num(L.size.t)) : MODEL ? r2(MODEL.height) : r2(num(L.size.t))} mm tall`;
  }
  const st = MESHES.length ? meshStats(MESHES) : null;
  $('#st-parts').textContent = building ? 'Building...' : st ? `${MESHES.length} parts, ${st.tris.toLocaleString()} triangles` : '';
  const n = (MODEL ? MODEL.warnings.length : 0) + (BUILD_ERR ? 1 : 0);
  $('#st-warn').textContent = n ? `${n} warning${n > 1 ? 's' : ''}` : '';
  $('#st-lib').textContent = LIB.ready ? `Library ${libDate()}, ${LIB.sets.length} sets` : 'Library not downloaded';
  const viewed=VIEW_DOC||L, t = (VIEW_MODEL && VIEW_MODEL.info) || {};
  $('#whname').textContent = labelTitle(viewed);
  $('#whsub').textContent = viewed.kind === 'drawers' ? 'Configurable card storage' :
    [viewed.set ? `${viewed.set.code}, ${viewed.set.date || ''}` : '', viewed.arr.name, t.text ? `text ${t.text.size} mm` : '', t.symbol ? `symbol ${t.symbol.w} x ${t.symbol.h} mm` : '', t.mana ? `${t.mana} mana` : ''].filter(Boolean).join('  |  ');
  renderWarnings();
}

async function start() {
  if (host.has) { const a = $('#accountmenu'); a.classList.remove('hidden'); a.textContent = host.user.name; }
  await loadSaved();
  applyTheme(); applyPanels();
  await host.library();
  const as = PREFS.autosave;
  let restoreError = '';
  if (as && as.label) {
    try { L = normalizeLabel(as.label); labelId = SAVED.labels.some(x => x.id === as.id) ? as.id : ''; dirty = !!as.dirty || !labelId; }
    catch (e) { console.error(e); restoreError = 'Could not restore the saved design: ' + e.message; }
  }
  if (!L) {
    L = newLabel();
    const first = LIB.sets.find(s => s.src === 'vectors' && MAIN_TYPES.has(s.type) && s.date <= new Date().toISOString().slice(0, 10));
    if (first) applySet(L, first);
    dirty = false;
  }
  try { initProject(as && as.project); } catch (e) { console.error(e); initProject(); restoreError = 'Could not restore the project: ' + e.message; }
  render(); applyView(); renderSets(true);
  if (restoreError) flash(restoreError);
  if (/^#about(\/|$)/.test(location.hash)) openAbout(location.hash.slice(7));
  // a new server downloads the library by itself; show it arriving
  if (!LIB.ready && host.has) pollFirstLibrary();
  if(SAVED_READ_ERRORS.size) flash('Some saved data could not be loaded. Saving affected data is blocked. Reload to retry.');
  window.TL_READY = true;
}
async function pollFirstLibrary() {
  for (let i = 0; i < 600 && !LIB.ready; i++) {
    let st; try { st = await host.status(); } catch (e) { return; }
    $('#st-lib').textContent = st.running ? 'Downloading the library: ' + st.step : st.error ? 'Library download failed' : 'Library not downloaded';
    if (!st.running) { await host.library(); if (LIB.ready) { renderSets(true); render(); flash('Library downloaded'); } return; }
    await new Promise(r => setTimeout(r, 1500));
  }
}
window.addEventListener('beforeunload', e => { if (dirty && labelId) { PREFS.autosave = { label: L, id: labelId, dirty, project: projectAutosave() }; } });
start();
