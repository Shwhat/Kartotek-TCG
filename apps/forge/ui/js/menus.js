// ---------- menus, actions and keyboard shortcuts ----------
const MENUS = {
  file: () => [['New project', 'newProject'], ['Save project profile...', 'saveProjectProfile'], ['Manage project profiles...', 'manageProjectProfiles'], '-', ['New label', 'newLabel', 'Ctrl+N'], ['New divider', 'newDivider', 'Ctrl+Shift+N'], ['New drawer system', 'newDrawers'], ['Open saved design or project...', 'openDlg', 'Ctrl+O'], ['Open project or settings file...', 'openProjectFile'], ['Save', 'save', 'Ctrl+S'], ['Save as...', 'saveAs', 'Ctrl+Shift+S'], ['Save project...', 'saveProject'], ['Rename label...', 'renameLabel'], ['Delete saved label...', 'deleteLabel']],
  edit: () => [['Undo', 'undo', 'Ctrl+Z'], ['Redo', 'redo', 'Ctrl+Y'], '-', ['Reset label to defaults', 'resetLabel']],
  label: () => [['Manage presets...', 'managePresets']],
  library: () => [['Refresh library', 'refreshLibrary'], ['Library information...', 'libraryInfo'], ['Fonts...', 'fontsDlg'], '-', ['Upload SVG symbol...', 'uploadSvg'], ['Upload font...', 'uploadFont'], ['Uploads...', 'manageUploads'], '-', ['Show sets', 'showSets'], ['Show lands and watermarks', 'showWatermarks']],
  export: () => [['Export...', 'exportDlg', 'Ctrl+E'], ['Export many...', 'batchDlg', 'Ctrl+Shift+E'], '-', ['Export current settings', 'exportSettings'], ['Export all settings', 'exportAllSettings']],
  view: () => [['2D layout', 'view2d', '2'], ['3D preview', 'view3d', '3'], ['Both views', 'viewBoth', 'B'], ['Fit the label in the view', 'fitView', 'F'], ['Front of the divider (2D)', 'side2dFront'], ['Back of the divider (2D)', 'side2dBack'], '-', ['Layout guides on or off', 'toggleGuides', 'G'], ['Dark theme on or off', 'toggleTheme'], ['Preview background colors...', 'surfaceColors'], '-', [(PREFS.panels.left ? 'Hide' : 'Show') + ' the Sets panel', 'panelLeft'], [(PREFS.panels.right ? 'Hide' : 'Show') + ' the Properties panel', 'panelRight'], [(PREFS.panels.bottom ? 'Hide' : 'Show') + ' the Saved labels panel', 'panelBottom']],
  workspace: () => [['Manage workspaces...', 'workspaceManage'], ['Save workspace...', 'workspaceSave'], ['Reset panel layout', 'resetDock']],
  help: () => [['Keyboard shortcuts', 'shortcuts', 'F1'], ['Open demo labels', 'demo'], '-', ['About ' + BRAND.name, 'about']],
  account: () => [['About ' + BRAND.name, 'about'], '-', ['Change password...', 'changePassword'], ['Sign out', 'signOut']],
};
// one row of a drop-down list: a check mark column, the label and the shortcut, laid out as in Vault
const menuRow = (label, attrs, key = '', on = false) => `<div class="dd" ${attrs}><span class="ck">${on ? '&#10003;' : ''}</span><span class="dl">${esc(label)}</span><span class="k">${esc(key || '')}</span></div>`;
// menu items are [label, action, shortcut, checked]
function openMenu(el) {
  const items = MENUS[el.dataset.menu](); const dd = $('#dropdown');
  const choices = el.dataset.menu === 'workspace' ? workspaceEntries().map((w, i) => menuRow(w.name, `data-ws-use="${i}"`, '', w.name === PREFS.workspace)).join('') + '<div class="ddsep"></div>' : '';
  dd.innerHTML = choices + items.map(i => i === '-' ? '<div class="ddsep"></div>' : menuRow(i[0], `data-act="${i[1]}"`, i[2], i[3])).join('');
  const r = el.getBoundingClientRect(); dd.classList.remove('hidden');
  dd.style.left = Math.min(r.left, window.innerWidth - dd.offsetWidth - 4) + 'px'; dd.style.top = r.bottom + 'px';
  $$('.menu').forEach(m => m.classList.toggle('open', m === el));
}
function closeMenus() { $('#dropdown').classList.add('hidden'); $$('.menu').forEach(m => m.classList.remove('open')); }
$$('.menu').forEach(m => {
  m.addEventListener('mousedown', e => { e.stopPropagation(); m.classList.contains('open') ? closeMenus() : openMenu(m); });
  m.addEventListener('mouseenter', () => { if (document.querySelector('.menu.open') && !m.classList.contains('open')) openMenu(m); });
});
document.addEventListener('mousedown', e => { if (!e.target.closest('#dropdown') && !e.target.closest('.menu')) closeMenus(); });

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
  batchDlg: () => batchDlg(), uploadSvg: () => uploadDlg('svg'), uploadFont: () => uploadDlg('font'), manageUploads: () => manageUploads(), resetDock: () => resetDock(),
  side2dFront: () => setSide('front'), side2dBack: () => setSide('back'),
  resetLabel: () => { if (!confirm('Reset this label to the default size, arrangement, depth and text? The chosen set stays.')) return; commit(() => { const keep = L.set, wm = L.symbol.src === 'wm' ? L.symbol.wm : '', name = L.name; L = L.kind === 'divider' ? newDivider() : newLabel(); if (keep) applySet(L, keep); else if (wm) { L.symbol.src = 'wm'; L.symbol.wm = wm; L.name = name; } }); },
  sizeDlg: () => sizeDlg(), arrangementDlg: () => arrangementDlg(), saveArrangement: () => saveArrangementDlg(), setDefaultArr: () => setDefaultArr(), manageArrangements: () => manageArrangements(),
  depthDlg: () => depthDlg(), saveDepth: () => saveDepthDlg(), saveSize: () => saveSizeDlg(), managePresets: () => managePresets(),
  paletteDlg: () => paletteDlg(), toggleTwoTone: () => { commit(() => { L.symbol.style = L.symbol.style === 'twotone' ? 'detail' : 'twotone'; }); flash(L.symbol.style === 'twotone' ? 'Two-tone symbol' : 'Detailed symbol'); },
  refreshLibrary: () => refreshDlg(), libraryInfo: () => libraryInfo(), fontsDlg: () => fontsDlg(),
  showSets: () => { PREFS.setsView = 'sets'; savePrefs(); showPanel('left'); renderSets(true); },
  showWatermarks: () => { PREFS.setsView = 'wm'; savePrefs(); showPanel('left'); renderSets(true); },
  viewDrawings: () => { if (!$('#aboutview').classList.contains('hidden')) closeAbout(); setView('drawings'); },
  view2d: () => setView('2d'), view3d: () => setView('3d'), viewBoth: () => setView('both'),
  fitView: () => { if (PREFS.view === 'drawings') fitDrawingSheet(); else { fit3D(); draw2D(); } flash('Fit to view'); },
  toggleGuides: () => { PREFS.guides = !PREFS.guides; savePrefs(); draw2D(); flash(PREFS.guides ? 'Layout guides on' : 'Layout guides off'); },
  toggleTheme, surfaceColors,
  togglePanels: () => { const all = PREFS.panels.left && PREFS.panels.right && PREFS.panels.bottom; PREFS.panels = { left: !all, right: !all, bottom: !all }; savePrefs(); applyPanels(); },
  panelLeft: () => togglePanel('left'), panelRight: () => togglePanel('right'), panelBottom: () => togglePanel('bottom'),
  workspaceManage: () => manageWorkspaces(), workspaceSave: () => saveWorkspaceDlg(),
  shortcuts: () => shortcuts(), demo: () => demoDlg(), about: () => openAbout(),
  changePassword: () => changePasswordDlg(), signOut: () => { if (confirmDiscard()) host.signOut(); },
};
function runAction(name) {
  closeMenus();
  if (L.kind === 'drawers' && !/^(newProject|saveProjectProfile|manageProjectProfiles|exportSettings|exportAllSettings|newDrawers|exportDlg|exportDrawers|newLabel|newDivider|openDlg|openProjectFile|save|saveAs|saveProject|renameLabel|deleteLabel|undo|redo|view2d|view3d|viewBoth|viewDrawings|side2dFront|side2dBack|fitView|fitProjectLabel|fitProjectDivider|toggleGuides|toggleTheme|surfaceColors|togglePanels|panel|resetDock|workspace|shortcuts|about|signOut|changePassword)/.test(name)) {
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
  if (e.key === 'Escape') { if (!$('#aboutview').classList.contains('hidden')) closeAbout(); closeMenus(); return; }
  if (typing || ctrl || e.altKey) return;
  if (k === '2') return go('view2d'); if (k === '3') return go('view3d'); if (k === 'b') return go('viewBoth');
  if (k === 'f') return go('fitView'); if (k === 'g') return go('toggleGuides');
  if (k === '/') { e.preventDefault(); showPanel('left'); const s = $('#setsearch'); if (s) s.focus(); }
});
