// ---------- menus, actions and keyboard shortcuts ----------
// The commands of an open project. Vault draws them as lists on the Forge page (see bridge.js) and
// sends back the chosen command. Items are [label, action, shortcut, checked, disabled].
const MENUS = {
  new: () => [['Label', 'newLabel', 'Ctrl+N'], ['Divider', 'newDivider', 'Ctrl+Shift+N'], ['Drawer system', 'newDrawers']],
  open: () => [['Saved design...', 'openDlg', 'Ctrl+O'], ['Project or settings file...', 'openProjectFile']],
  export: () => [
    ['Export...', 'exportDlg', 'Ctrl+E'], ['Export many...', 'batchDlg', 'Ctrl+Shift+E'], '-',
    ['Save project file...', 'saveProject'], ['Export current settings', 'exportSettings'], ['Export all settings', 'exportAllSettings']],
  view: () => [
    ['2D layout', 'view2d', '2', PREFS.view === '2d'], ['3D preview', 'view3d', '3', PREFS.view === '3d'], ['Both views', 'viewBoth', 'B', PREFS.view === 'both'],
    ['Fit to view', 'fitView', 'F'], ['Front of the divider (2D)', 'side2dFront'], ['Back of the divider (2D)', 'side2dBack'], '-',
    ['Layout guides', 'toggleGuides', 'G', PREFS.guides], ['Preview background colors...', 'surfaceColors'], '-',
    ['Show sets', 'showSets'], ['Show lands and watermarks', 'showWatermarks'], '-',
    ...PANEL_KEYS.map(k => [PANELS[k].title + ' panel', { left: 'panelLeft', right: 'panelRight', bottom: 'panelBottom' }[k], '', PREFS.panels[k]])],
  options: () => [
    ['Save design', 'save', 'Ctrl+S'], ['Save design as...', 'saveAs', 'Ctrl+Shift+S'], ['Rename label...', 'renameLabel'], ['Delete saved label...', 'deleteLabel'], '-',
    ['Manage presets...', 'managePresets'], ['Save project profile...', 'saveProjectProfile'], ['Manage project profiles...', 'manageProjectProfiles'], '-',
    ['Reset label to defaults', 'resetLabel'], ['Reset project to defaults', 'newProject'], '-',
    ['Open demo labels', 'demo'], ['Fonts and notices...', 'fontsDlg']],
};
// one row of a drop-down list: a check mark column, the label and the shortcut, laid out as in Vault
const menuRow = (label, attrs, key = '', on = false) => `<div class="dd" ${attrs}><span class="ck">${on ? '&#10003;' : ''}</span><span class="dl">${esc(label)}</span><span class="k">${esc(key || '')}</span></div>`;
function closeMenus() { $('#dropdown').classList.add('hidden'); }
document.addEventListener('mousedown', e => { if (!e.target.closest('#dropdown')) closeMenus(); });

function addRow(type) {
  commit(() => { L.arr.rows.push(row(newItem(type, L))); L.arr.id = 'custom'; L.arr.name = 'Custom'; });
  showPanel('right');
  flash('Added a ' + ITEM_TYPES.find(x => x[0] === type)[1].toLowerCase() + ' row');
}
function setSide(v) { if (!VIEW_DOC || VIEW_DOC.kind !== 'divider') { flash('The back is shown for dividers'); return; } PREFS.side2d = v; savePrefs(); if (PREFS.view === '3d') setView('2d'); draw2D(); flash(v === 'back' ? 'Back of the divider' : 'Front of the divider'); }
function togglePanel(k) { PREFS.panels[k] = !PREFS.panels[k]; savePrefs(); applyPanels(); }
// a new divider starts with the set (or land and watermark) of the label that is open
function keepSet(l) {
  if (!L || !L.symbol) return l;
  if (L.set) { const s = SETS_BY_CODE.get(L.set.code) || L.set; applySet(l, s); l.symbol.rarity = L.symbol.rarity; }
  else if (Object.hasOwn(BRAND.symbols, L.symbol.src)) applyForgeSymbol(l, L.symbol.src);
  else if (L.symbol.src === 'wm' && L.symbol.wm) { l.symbol.src = 'wm'; l.symbol.wm = L.symbol.wm; l.symbol.slot = L.symbol.slot; l.name = L.name; setCustomText(l, resolveLines(L)[0] || L.name); }
  return l;
}
const ACTIONS = {
  newProject: () => newProject((SAVED.presets.projectProfiles||[]).find(p=>p.name===SAVED.presets.defaultProjectProfile)||null),
  saveProjectProfile: () => saveProjectProfile(),
  manageProjectProfiles: () => manageProjectProfiles(),
  exportSettings: () => exportProjectSettings(L.kind).catch(e=>{console.error(e);flash('Could not export settings: '+e.message);}),
  exportAllSettings: () => exportProjectSettings('all').catch(e=>{console.error(e);flash('Could not export settings: '+e.message);}),
  newDrawers: () => { if (!confirmDiscard()) return; openLabel(newDrawerSystem(L),''); showPanel('right'); flash('New drawer system'); },
  exportDrawers: () => exportDrawers().catch(e=>{console.error(e);flash('Export failed: '+e.message);}),
  newLabel: () => { if (!confirmDiscard()) return; openLabel(newLabel(), ''); flash('New label'); },
  newDivider: () => { if (!confirmDiscard()) return; openLabel(keepSet(newDivider()), ''); flash('New divider'); },
  saveDivider: () => { if (L.kind !== 'divider') { flash('Open a divider first'); return; } saveDividerDlg(); },
  saveProject: () => saveProject(),
  openProjectFile: () => openProjectFile(),
  fitDrawer: () => { if (L.kind === 'drawers') { flash('Open Labels or Dividers in the Properties tree first.'); return; } fitDesignToDrawer(L.kind); },
  fitProjectLabel: () => { if (L.kind==='drawers' && L.drawers.labelMode!=='holder') { flash('Choose a removable label holder first.'); return; } switchDesign('label'); fitDesignToDrawer('label'); },
  fitProjectDivider: () => { switchDesign('divider'); fitDesignToDrawer('divider'); },
  openDlg: () => openDlg(), save: () => saveLabel(false), saveAs: () => saveLabel(true), renameLabel: () => renameLabel(), deleteLabel: () => deleteLabelDlg(),
  undo, redo,
  exportDlg: () => exportDlg(), exportBambu: () => exportLabel('bambu'), exportStl: () => exportLabel('stl'),
  ...Object.fromEntries(EXPORT_FORMATS.map(([k]) => ['exp_' + k, () => exportLabel(k)])),
  addLine: () => addRow('text'), addRowSymbol: () => addRow('symbol'), addRowText: () => addRow('text'), addRowCode: () => addRow('code'), addRowMana: () => addRow('mana'), addRowGrid: () => addRow('grid'),
  batchDlg: () => batchDlg(), resetDock: () => resetDock(),
  side2dFront: () => setSide('front'), side2dBack: () => setSide('back'),
  resetLabel: () => { if (!confirm('Reset this label to the default size, arrangement, depth and text? The chosen set stays.')) return; commit(() => { const keep = L.set, wm = L.symbol.src === 'wm' ? L.symbol.wm : '', name = L.name; L = L.kind === 'divider' ? newDivider() : newLabel(); if (keep) applySet(L, keep); else if (wm) { L.symbol.src = 'wm'; L.symbol.wm = wm; L.name = name; } }); },
  sizeDlg: () => sizeDlg(), arrangementDlg: () => arrangementDlg(), saveArrangement: () => saveArrangementDlg(), setDefaultArr: () => setDefaultArr(), manageArrangements: () => manageArrangements(),
  depthDlg: () => depthDlg(), saveDepth: () => saveDepthDlg(), saveSize: () => saveSizeDlg(), managePresets: () => managePresets(),
  paletteDlg: () => paletteDlg(), toggleTwoTone: () => { commit(() => { L.symbol.style = L.symbol.style === 'twotone' ? 'detail' : 'twotone'; }); flash(L.symbol.style === 'twotone' ? 'Two-tone symbol' : 'Detailed symbol'); },
  fontsDlg: () => fontsDlg(),
  showSets: () => { PREFS.setsView = 'sets'; savePrefs(); showPanel('left'); renderSets(true); },
  showWatermarks: () => { PREFS.setsView = 'wm'; savePrefs(); showPanel('left'); renderSets(true); },
  viewDrawings: () => setView('drawings'),
  view2d: () => setView('2d'), view3d: () => setView('3d'), viewBoth: () => setView('both'),
  fitView: () => { if (PREFS.view === 'drawings') fitDrawingSheet(); else { fit3D(); draw2D(); } flash('Fit to view'); },
  toggleGuides: () => { PREFS.guides = !PREFS.guides; savePrefs(); draw2D(); flash(PREFS.guides ? 'Layout guides on' : 'Layout guides off'); },
  surfaceColors,
  togglePanels: () => { const all = PREFS.panels.left && PREFS.panels.right && PREFS.panels.bottom; PREFS.panels = { left: !all, right: !all, bottom: !all }; savePrefs(); applyPanels(); },
  panelLeft: () => togglePanel('left'), panelRight: () => togglePanel('right'), panelBottom: () => togglePanel('bottom'),
  workspaceManage: () => manageWorkspaces(), workspaceSave: () => saveWorkspaceDlg(),
  // Vault lists the shortcuts (see bridge.js)
  shortcuts: () => {},
  showWarnings: () => { showPanel('right'); const w = $('#propwarn'); if (w) w.scrollIntoView({ block: 'nearest' }); },
  demo: () => demoDlg(),
};
function runAction(name) {
  closeMenus();
  if (L.kind === 'drawers' && !/^(newProject|saveProjectProfile|manageProjectProfiles|exportSettings|exportAllSettings|newDrawers|exportDlg|exportDrawers|newLabel|newDivider|openDlg|openProjectFile|save|saveAs|saveProject|renameLabel|deleteLabel|undo|redo|view2d|view3d|viewBoth|viewDrawings|side2dFront|side2dBack|fitView|fitProjectLabel|fitProjectDivider|toggleGuides|surfaceColors|togglePanels|panel|resetDock|workspace|shortcuts|showWarnings)/.test(name)) {
    flash('Open a label or divider to use this command. Drawer export uses Export drawer 3MF.'); return;
  }
  ACTIONS[name]();
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a && ACTIONS[a.dataset.act] && !a.disabled) { e.preventDefault(); runAction(a.dataset.act); }
});
document.addEventListener('keydown', e => {
  if ($('#dlg').open) return;
  const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  const go = (name, ev = e) => { ev.preventDefault(); closeMenus(); ACTIONS[name](); };
  if (ctrl && k === 'z' && !e.shiftKey && !typing) return go('undo');
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey)) && !typing) return go('redo');
  if (ctrl && k === 's') return go(e.shiftKey ? 'saveAs' : 'save');
  if (ctrl && k === 'o') return go('openDlg');
  if (ctrl && k === 'n') return go(e.shiftKey ? 'newDivider' : 'newLabel');
  if (ctrl && k === 'e') return go(e.shiftKey ? 'batchDlg' : 'exportDlg');
  if (ctrl && k === 'l') return go('addLine');
  if (e.key === 'F1') return go('shortcuts');
  if (e.key === 'Escape') { closeMenus(); return; }
  if (typing || ctrl || e.altKey) return;
  if (k === '2') return go('view2d'); if (k === '3') return go('view3d'); if (k === 'b') return go('viewBoth');
  if (k === 'f') return go('fitView'); if (k === 'g') return go('toggleGuides');
  if (k === '/') { e.preventDefault(); showPanel('left'); const s = $('#setsearch'); if (s) s.focus(); }
});
