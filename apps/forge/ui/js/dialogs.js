// ---------- dialogs ----------
// fields: [key, label, value, type, options]; types: text, number, password, check, select. onOk gets trimmed values;
// returning false reopens the dialog with what was typed.
function dialog(title, fields, onOk, okLabel = 'OK', extraHTML = '') {
  const dlg = $('#dlg'); dlg.style.width = ''; dlg.style.maxWidth = ''; dlg.onkeydown = null; $('#dlgbody').onclick = null; $('#dlgbody').onchange = null; $('#dlgbody').oninput = null;
  $('#dlgtitle').textContent = title;
  let s = '';
  for (const [k, label, v, type, opt] of fields) {
    if (type === 'check') s += `<div class="prow"><label for="f_${esc(k)}">${esc(label)}</label><input id="f_${esc(k)}" type="checkbox" name="${esc(k)}" ${v ? 'checked' : ''}></div>`;
    else if (type === 'select') s += `<div class="prow"><label for="f_${esc(k)}">${esc(label)}</label><select id="f_${esc(k)}" name="${esc(k)}">${opt.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select></div>`;
    else s += `<div class="prow"><label for="f_${esc(k)}">${esc(label)}</label><input id="f_${esc(k)}" name="${esc(k)}" value="${esc(v)}" ${type === 'number' ? `type="number" step="${/%/.test(label) ? 1 : 0.1}"` : type === 'password' ? 'type="password" autocomplete="off"' : type === 'color' ? 'type="color"' : ''}></div>`;
  }
  $('#dlgbody').innerHTML = s + extraHTML;
  if ((title==='Label size' || title==='Divider size') && drivenProperty('size.w')) {
    const keys=['w','h','scale','preset']; if(drivenProperty('size.t')) keys.push('t');
    for (const key of keys) {
      const input=$(`#dlgbody [name="${key}"]`); if(!input) continue;
      const text=input.tagName==='SELECT'?input.options[input.selectedIndex].text:input.value;
      const value=input.value, hidden=document.createElement('input'), output=document.createElement('output');
      hidden.type='hidden'; hidden.name=key; hidden.value=value;
      output.className='read-only-value'; output.title='Driven by automatic project sizing';
      output.append(document.createTextNode(text+' ')); const note=document.createElement('small'); note.textContent='Read-only'; output.appendChild(note);
      input.replaceWith(hidden,output);
    }
  }
  $('#dlgbtns').innerHTML = onOk ? `<button type="button" class="btn" onclick="document.getElementById('dlg').close('cancel')">Cancel</button><button class="btn primary" value="ok">${okLabel}</button>` : `<button class="btn primary" value="cancel">${okLabel === 'OK' ? 'Close' : okLabel}</button>`;
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok' || !onOk) return;
    const v = {}; for (const [k, , , type] of fields) { const el = $('#dlgform').elements[k]; v[k] = type === 'check' ? el.checked : el.value.trim(); }
    if (onOk(v) === false) setTimeout(() => dialog(title, fields.map(f => [f[0], f[1], v[f[0]], f[3], f[4]]), onOk, okLabel, extraHTML), 0);
  };
  dlg.onkeydown = e => { if (e.key === 'Enter' && onOk && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) { e.preventDefault(); dlg.close('ok'); } };
  dlg.returnValue = ''; dlg.showModal();
  dlgFocus();
}
function dlgFocus() {
  const dlg = $('#dlg'); let touched = false;
  const mark = () => { touched = true; };
  dlg.addEventListener('keydown', mark, { once: true }); dlg.addEventListener('pointerdown', mark, { once: true });
  const go = () => {
    if (!dlg.open || (touched && dlg.contains(document.activeElement))) return;
    const first = $('#dlgbody input:not([type=checkbox]):not([type=hidden]):not([type=color]):not([disabled]), #dlgbody textarea, #dlgbody select');
    if (!first) { const b = $('#dlgbtns .primary'); if (b) b.focus(); return; }
    if (document.activeElement !== first) first.focus();
    if (!touched && first.select && first.tagName !== 'SELECT') first.select();
  };
  go(); setTimeout(go, 0); requestAnimationFrame(() => setTimeout(go, 0));
}
document.addEventListener('mouseup', () => { if ($('#dlg') && $('#dlg').open && !$('#dlg').contains(document.activeElement)) dlgFocus(); }, true);
const slotOpts = () => palette().map((s, i) => [String(i + 1), `${i + 1} ${s.name}`]);
const posNum = (v, min = 0) => { const n = parseFloat(v); return Number.isFinite(n) && n >= min ? n : null; };

function confirmDiscard() {
  const unsaved = PROJECT && (PROJECT.id || PROJECT.fileSaved) ? PROJECT.dirty : dirty || (PROJECT && PROJECT.dirty);
  return !unsaved || confirm('This design or project has changes that are not saved. Continue without saving?');
}

function shortcuts() {
  const k = [['Ctrl+N', 'New label'], ['Ctrl+Shift+N', 'New divider'], ['Ctrl+O', 'Open a saved label'], ['Ctrl+S', 'Save the label'], ['Ctrl+Shift+S', 'Save the label under a new name'], ['Ctrl+E', 'Export...'], ['Ctrl+Shift+E', 'Export many...'], ['Ctrl+Z / Ctrl+Y', 'Undo, redo'], ['Ctrl+L', 'Add a text row'], ['2, 3, B', '2D layout, 3D preview, both views'], ['F', 'Fit the label in the view'], ['G', 'Layout guides on or off'], ['/', 'Search the set list'], ['Up, Down', 'In the set list: move through the sets'], ['Enter', 'In the set list: use the highlighted set; in a dialog: confirm'], ['Esc', 'Close a menu, a dialog or the About screen'], ['F1', 'This list'], ['Click, drag (2D)', 'Pick and move an item; its square handle scales it, its round handle turns it'], ['Arrows, Shift+arrows (2D)', 'Move the picked item by 0.1 mm or 1 mm'], ['Delete (2D)', 'Remove the picked item'], ['Drag (3D)', 'Turn the view'], ['Right drag or Shift drag (3D)', 'Move the view'], ['Wheel (3D)', 'Zoom']];
  dialog('Keyboard shortcuts', [], null, 'OK', `<div class="kbd">${k.map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('')}</div>`);
}

// ---------- size, arrangement, depth ----------
function sizeOpts() { return SIZE_PRESETS.concat((SAVED.presets.sizes || [])).map(p => [p.id, `${p.name} (${p.w} x ${p.h} x ${p.t} mm)`]).concat([['custom', 'Custom']]); }
function applySize(p) { L.size.preset = p.id; L.size.w = p.w; L.size.h = p.h; L.size.t = p.t; }
function sizeDlg() {
  const s = L.size, isDiv = L.kind === 'divider';
  dialog(isDiv ? 'Divider size' : 'Label size', [...(isDiv ? [] : [['preset', 'Size preset', sizeById(s.preset) ? s.preset : 'custom', 'select', sizeOpts()]]), ['w', 'Width (mm)', s.w, 'number'], ['h', 'Height (mm)', s.h, 'number'], ['t', isDiv ? 'Thickness (mm)' : 'Base thickness (mm)', s.t, 'number'], ['r', 'Corner radius (mm)', s.r, 'number'], ['scale', 'Scale the whole label (%)', 100, 'number']], v => {
    const p = isDiv ? null : sizeById(v.preset), sc = posNum(v.scale, 1);
    let w = posNum(v.w, 5), h = posNum(v.h, 5), t = posNum(v.t, 0.2), r = posNum(v.r, 0);
    if (p && p.id !== s.preset) { w = p.w; h = p.h; t = p.t; }
    if (w === null || h === null || t === null || r === null || sc === null) { alert('Width and height must be at least 5 mm, the base at least 0.2 mm, and the scale above 1%.'); return false; }
    commit(() => {
      const k = sc / 100;
      L.size.w = r2(w * k); L.size.h = r2(h * k); L.size.t = r2(t); L.size.r = r2(r * k);
      if (k !== 1) { L.text.size = r2(L.text.size * k); L.arr.margin = r2(L.arr.margin * k); L.arr.gap = r2(L.arr.gap * k); }
      if (isDiv) { if (k !== 1) { L.div.band = r2(L.div.band * k); L.div.tabH = r2(L.div.tabH * k); L.div.tabInset = r2(L.div.tabInset * k); } L.div.shape = 'custom'; L.size.preset = 'custom'; return; }
      const match = SIZE_PRESETS.concat(SAVED.presets.sizes || []).find(q => q.w === L.size.w && q.h === L.size.h && q.t === L.size.t);
      L.size.preset = match ? match.id : 'custom';
    });
    flash(`Label size ${L.size.w} x ${L.size.h} mm`);
  }, 'OK', isDiv ? '<div class="note">Scale changes the width, height, corner radius, top band, tab, margins and text size together; the thickness and the pattern stay.</div>' : '<div class="note">Choosing a preset fills in its size. Scale changes the width, height, corner radius, margins and text size together; the base thickness stays.</div>');
}
function arrOpts() { return ARRANGEMENTS.concat(SAVED.arrangements || []).map(a => [a.id, a.name + (SAVED.arrangements.includes(a) ? ' (saved)' : '')]); }
function applyArrangement(a) { L.arr = arrFrom(a); if (a.text) { const tx = clone(a.text); delete tx.lines; Object.assign(L.text, tx); } }
function arrangementDlg() {
  const a = L.arr;
  dialog('Layout', [['id', 'Preset', arrangementById(a.id) ? a.id : '', 'select', [['', 'Keep the current rows']].concat(arrOpts())], ['margin', 'Margin (mm)', a.margin, 'number'], ['gap', 'Gap between rows and items (mm)', a.gap, 'number'], ['symPct', 'Symbol size (% of its space)', a.symPct, 'number']], v => {
    const pick = arrangementById(v.id);
    commit(() => {
      if (pick && pick.id !== a.id) { applyArrangement(pick); return; }
      Object.assign(L.arr, { margin: Math.max(0, num(v.margin, 7)), gap: Math.max(0, num(v.gap, 3)), symPct: clamp(num(v.symPct, 90), 5, 100) });
    });
    flash('Layout: ' + L.arr.name);
  }, 'OK', '<div class="note">Choosing a preset replaces the rows with its own. The rows themselves are edited in the Layout group of the Properties panel.</div>');
}
const rowsSummary = rows => (rows || []).map(r => r.items.map(itemLabel).join(' + ')).join(' / ');
function saveArrangementDlg() {
  dialog('Save layout', [['name', 'Name', SAVED.arrangements.find(a => a.id === L.arr.id) ? L.arr.name : '', 'text'], ['font', 'Also keep the text settings (font, size, spacing, alignment)', true, 'check']], v => {
    if (!v.name) { alert('Enter a name.'); return false; }
    const ex = SAVED.arrangements.find(a => a.name.toLowerCase() === v.name.toLowerCase());
    if (ex && !confirm(`Replace the saved layout "${ex.name}"?`)) return false;
    const a = { id: ex ? ex.id : 'a_' + uid(), name: v.name, margin: L.arr.margin, gap: L.arr.gap, symPct: L.arr.symPct, rows: clone(L.arr.rows) };
    if (v.font) a.text = { font: L.text.font, bold: L.text.bold, italic: L.text.italic, upper: L.text.upper, size: L.text.size, min: L.text.min, spacing: L.text.spacing, align: L.text.align };
    SAVED.arrangements = SAVED.arrangements.filter(x => x !== ex).concat([a]);
    host.write('arrangements.json', SAVED.arrangements).then(() => flash('Layout saved')).catch(e => flash(e.message));
    commit(() => { L.arr.id = a.id; L.arr.name = a.name; });
  }, 'Save', '<div class="note">Saved layouts are shared with everyone on this server and work with any set. They keep the rows with their items, colors and mana symbols, the margin, gap and symbol size, and optionally the text settings; not the set or the symbol.</div>');
}
function setDefaultArr() {
  if (!arrangementById(L.arr.id)) { flash('Save the layout first'); saveArrangementDlg(); return; }
  PREFS.defaultArr = L.arr.id; savePrefs(); flash(`New labels use "${L.arr.name}"`);
}
function manageArrangements() {
  const rows = () => SAVED.arrangements.length ? `<table class="dtab"><tr><th>Name</th><th>Rows</th><th></th></tr>${SAVED.arrangements.map(a => `<tr><td>${esc(a.name)}${PREFS.defaultArr === a.id ? ' <span class="badge">default</span>' : ''}</td><td>${esc(rowsSummary(arrFrom(a).rows))}</td><td><button type="button" class="lnk" data-del="${esc(a.id)}">Delete</button></td></tr>`).join('')}</table>` : '<div class="note">No saved layouts yet. Use Label, Save layout.</div>';
  dialog('Saved layouts', [], null, 'OK', `<div id="marr">${rows()}</div>`);
  $('#dlg').style.width = '600px';
  $('#dlgbody').onclick = e => {
    const d = e.target.closest('[data-del]'); if (!d) return;
    const a = SAVED.arrangements.find(x => x.id === d.dataset.del); if (!a || !confirm(`Delete the saved layout "${a.name}"?`)) return;
    SAVED.arrangements = SAVED.arrangements.filter(x => x !== a); if (PREFS.defaultArr === a.id) { PREFS.defaultArr = 'stack'; savePrefs(); }
    host.write('arrangements.json', SAVED.arrangements).catch(er => flash(er.message)); $('#marr').innerHTML = rows(); renderProps();
  };
}
function depthOpts() { return DEPTH_PROFILES.concat(SAVED.presets.depths || []).map(d => [d.id, d.name]).concat([['custom', 'Custom']]); }
function applyDepth(d) { L.depth = { id: d.id, sync: d.sync !== false && JSON.stringify(d.symbol) === JSON.stringify(d.text), symbol: clone(d.symbol), text: clone(d.text) }; if (L.kind !== 'divider') L.size.t = d.t; }
function depthDlg() {
  const d = L.depth;
  dialog('Depth', [['id', 'Depth profile', depthById(d.id) ? d.id : 'custom', 'select', depthOpts()], ['t', L.kind === 'divider' ? 'Divider thickness (mm)' : 'Base thickness (mm)', L.size.t, 'number'], ['sync', 'Same depth for symbol and text', d.sync, 'check'], ['sr', 'Symbol height above the base (mm)', d.symbol.raise, 'number'], ['ss', 'Symbol sunk into the base (mm)', d.symbol.sink, 'number'], ['se', 'Engrave the symbol (cut only)', d.symbol.engrave, 'check'], ['tr', 'Text height above the base (mm)', d.text.raise, 'number'], ['ts', 'Text sunk into the base (mm)', d.text.sink, 'number'], ['te', 'Engrave the text (cut only)', d.text.engrave, 'check']], v => {
    const p = depthById(v.id);
    commit(() => {
      if (p && p.id !== d.id) { applyDepth(p); return; }
      L.size.t = Math.max(0.2, num(v.t, 2));
      L.depth.sync = v.sync;
      L.depth.symbol = { raise: Math.max(0, num(v.sr)), sink: Math.max(0, num(v.ss)), engrave: v.se };
      L.depth.text = v.sync ? clone(L.depth.symbol) : { raise: Math.max(0, num(v.tr)), sink: Math.max(0, num(v.ts)), engrave: v.te };
      matchDepth();
    });
    flash('Depth: ' + ((depthById(L.depth.id) || {}).name || 'custom'));
  }, 'OK', '<div class="note">Height above the base is how far a part stands up from the top of the base. Sunk into the base cuts a pocket that the part fills, so it prints in its own color flush with or below the surface. Engraved parts cut the pocket and leave it empty. With the same depth for symbol and text, the symbol values are used for both.</div>');
}
function savePreset(kind, item) {
  const list = SAVED.presets[kind] = (SAVED.presets[kind] || []);
  const ex = list.find(x => x.name.toLowerCase() === item.name.toLowerCase());
  if (ex && !confirm(`Replace the saved preset "${ex.name}"?`)) return null;
  if (ex) item.id = ex.id; SAVED.presets[kind] = list.filter(x => x !== ex).concat([item]);
  host.write('presets.json', SAVED.presets).then(() => flash('Preset saved')).catch(e => flash(e.message));
  return item;
}
function saveDepthDlg() {
  dialog('Save depth profile', [['name', 'Name', '', 'text']], v => {
    if (!v.name) { alert('Enter a name.'); return false; }
    const it = savePreset('depths', { id: 'd_' + uid(), name: v.name, t: L.size.t, sync: !!L.depth.sync, symbol: clone(L.depth.symbol), text: clone(L.depth.text) }); if (!it) return false;
    commit(() => { L.depth.id = it.id; });
  }, 'Save', '<div class="note">Saves the base thickness, the symbol and text depths and whether they are kept the same. Saved profiles are shared with everyone on this server.</div>');
}
function saveSizeDlg() {
  dialog('Save size preset', [['name', 'Name', '', 'text']], v => {
    if (!v.name) { alert('Enter a name.'); return false; }
    const it = savePreset('sizes', { id: 's_' + uid(), name: v.name, w: L.size.w, h: L.size.h, t: L.size.t }); if (!it) return false;
    commit(() => { L.size.preset = it.id; });
  }, 'Save', `<div class="note">Saves ${L.size.w} x ${L.size.h} x ${L.size.t} mm as a size preset, shared with everyone on this server.</div>`);
}
function managePresets() {
  const rows = () => {
    const sec = (kind, title, desc) => { const l = SAVED.presets[kind] || []; return `<div class="pgrp"><h4>${title}</h4>${l.length ? `<table class="dtab">${l.map(p => `<tr><td>${esc(p.name)}</td><td class="note">${desc(p)}</td><td><button type="button" class="lnk" data-del="${esc(kind)}:${esc(p.id)}">Delete</button></td></tr>`).join('')}</table>` : '<div class="note">None saved.</div>'}</div>`; };
    return sec('sizes', 'Sizes', p => `${p.w} x ${p.h} x ${p.t} mm`) + sec('dividers', 'Divider shapes', p => `${p.w} x ${p.h} x ${p.t} mm, ${(PATTERNS[p.pattern.kind] || {}).name || ''}`) + sec('depths', 'Depth profiles', p => `base ${p.t}, symbol +${p.symbol.raise}/-${p.symbol.sink}, text +${p.text.raise}/-${p.text.sink} mm`) + sec('palettes', 'Filament color sets', p => p.slots.map(s => s.name).join(', '));
  };
  dialog('Saved presets', [], null, 'OK', `<div id="mpre">${rows()}</div>`);
  $('#dlgbody').onclick = e => {
    const d = e.target.closest('[data-del]'); if (!d) return;
    const [kind, id] = d.dataset.del.split(':'); const p = (SAVED.presets[kind] || []).find(x => x.id === id);
    if (!p || !confirm(`Delete the saved preset "${p.name}"?`)) return;
    SAVED.presets[kind] = SAVED.presets[kind].filter(x => x !== p); host.write('presets.json', SAVED.presets).catch(er => flash(er.message)); $('#mpre').innerHTML = rows(); renderProps();
  };
}

function saveDividerDlg() {
  dialog('Save divider shape', [['name', 'Name', '', 'text']], v => {
    if (!v.name) { alert('Enter a name.'); return false; }
    const d = L.div, it = savePreset('dividers', { id: 'v_' + uid(), name: v.name, w: L.size.w, h: L.size.h, t: L.size.t, r: L.size.r, band: d.band, tabH: d.tabH, tabInset: d.tabInset, pattern: clone(d.pattern) });
    if (!it) return false;
    commit(() => { L.div.shape = it.id; L.size.preset = it.id; });
  }, 'Save', '<div class="note">Saves the outline (width, height, thickness, corners, top band and tab) and the pattern. Saved divider shapes are shared with everyone on this server.</div>');
}

// ---------- filament colors ----------
function paletteDlg() {
  let slots = clone(palette());
  const rows = () => `<table class="dtab"><tr><th>Slot</th><th>Color</th><th>Name</th><th></th></tr>${slots.map((s, i) => `<tr><td>${i + 1}</td><td><input type="color" data-c="${i}" value="${esc(s.color)}"></td><td><input type="text" data-n="${i}" value="${esc(s.name)}"></td><td>${slots.length > 1 ? `<button type="button" class="xbtn" data-rm="${i}" title="Remove this slot">&times;</button>` : ''}</td></tr>`).join('')}</table>
    <div class="btnrow"><button type="button" class="btn small" data-add="1" ${slots.length >= 16 ? 'disabled' : ''}>Add slot</button><button type="button" class="btn small" data-reset="1">Default colors</button>
    ${(SAVED.presets.palettes || []).length ? `<select id="palpick"><option value="">Load a saved set...</option>${SAVED.presets.palettes.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>` : ''}
    <input id="palname" class="search" style="width:150px" placeholder="Name to save as"><button type="button" class="btn small" data-savep="1">Save set</button></div>`;
  dialog('Filament colors', [], () => { PREFS.palette = slots; savePrefs(); render(); flash('Filament colors updated'); }, 'OK', `<div class="note" style="margin-bottom:8px">Slots match the filament slots in your slicer: a part on slot 2 prints with the second filament. The colors are used in the previews and in the 3MF exports.</div><div id="palrows">${rows()}</div>`);
  $('#dlg').style.width = '520px';
  const body = $('#dlgbody');
  const redraw = () => { $('#palrows').innerHTML = rows(); };
  body.oninput = e => { if (e.target.dataset.c !== undefined) slots[+e.target.dataset.c].color = e.target.value.toUpperCase(); if (e.target.dataset.n !== undefined) slots[+e.target.dataset.n].name = e.target.value; };
  body.onchange = e => { if (e.target.id === 'palpick' && e.target.value) { const p = SAVED.presets.palettes.find(x => x.id === e.target.value); if (p) { slots = clone(p.slots); redraw(); } } };
  body.onclick = e => {
    const t = e.target;
    if (t.dataset.add) { slots.push({ name: 'Slot ' + (slots.length + 1), color: '#888888' }); redraw(); }
    else if (t.dataset.rm !== undefined) { slots.splice(+t.dataset.rm, 1); redraw(); }
    else if (t.dataset.reset) { slots = clone(DEFAULT_PALETTE); redraw(); }
    else if (t.dataset.savep) { const n = $('#palname').value.trim(); if (!n) { flash('Enter a name for the color set'); return; } if (savePreset('palettes', { id: 'p_' + uid(), name: n, slots: clone(slots) })) redraw(); }
  };
}

// ---------- library ----------
function libDate() { return LIB.meta && LIB.meta.updated && !String(LIB.meta.updated).startsWith('0001') ? new Date(LIB.meta.updated).toLocaleString() : ''; }
let refreshPoll = 0;
async function refreshDlg() {
  dialog('Refresh library', [], null, 'Close', `<div id="rfstep">Starting...</div><div class="progress"><i id="rfbar"></i></div><div class="note" id="rfnote">${BRAND.name} downloads the newest symbols from mtg-vectors on GitHub and the set list from Scryfall. The current library stays in use until the download is complete. You can close this window; the refresh continues.</div>`);
  try { await host.refresh(); } catch (e) { if (e.status !== 409) { $('#rfstep').textContent = e.message; return; } }
  clearInterval(refreshPoll);
  const poll = async () => {
    let st; try { st = await host.status(); } catch (e) { return; }
    const step = $('#rfstep'), bar = $('#rfbar');
    if (step) step.textContent = st.step + (st.total ? ` (${st.done} of ${st.total})` : st.done ? ` (${st.done} files)` : '');
    if (bar) bar.style.width = (st.running ? (st.total ? 30 + 60 * st.done / st.total : 25) : 100) + '%';
    if (!st.running) {
      clearInterval(refreshPoll);
      if (st.error) { if (step) step.innerHTML = `<b style="color:var(--err)">The refresh failed.</b> ${esc(st.error)}. The current library is still in use.`; flash('Library refresh failed'); return; }
      await host.library(); FILE_CACHE.clear(); renderSets(true); renderStatus(); scheduleBuild();
      if (step) step.textContent = `Done. ${LIB.sets.length} sets, ${(LIB.meta || {}).symbols || 0} symbols.`;
      flash('Library refreshed');
    }
  };
  refreshPoll = setInterval(poll, 700); poll();
}
function libraryInfo() {
  const m = LIB.meta || {}, by = k => LIB.sets.filter(s => s.src === k).length;
  const html = LIB.ready ? `<table class="dtab">
    <tr><td>Downloaded</td><td>${esc(libDate())}</td></tr><tr><td>Symbol source</td><td>github.com/${esc(m.repo || '')}</td></tr>
    <tr><td>Sets on Scryfall</td><td>${LIB.sets.length}</td></tr><tr><td>Sets with an mtg-vectors symbol</td><td>${by('vectors')}</td></tr>
    <tr><td>Sets with a Scryfall icon</td><td>${by('scryfall')}</td></tr><tr><td>Sets without a symbol</td><td>${by('none')}</td></tr>
    <tr><td>Symbol files</td><td>${m.symbols || 0} in ${m.folders || 0} folders</td></tr><tr><td>Watermarks</td><td>${LIB.watermarks.length}</td></tr><tr><td>Fonts</td><td>${LIB.fonts.length} families</td></tr></table>`
    : '<div class="note">The library has not been downloaded yet. Use Refresh library.</div>';
  dialog('Library information', [], null, 'OK', html);
}
function fontsDlg() {
  const groups = [...new Set(LIB.fonts.map(f => f.cat))];
  dialog('Fonts', [], null, 'OK', `<div class="note" style="margin-bottom:6px">These fonts are built into ${BRAND.name} and are free to use (SIL Open Font License). Pick a font for the label text in the Properties panel.</div>${groups.map(g => `<div class="pgrp"><h4>${esc(g)}</h4>${LIB.fonts.filter(f => f.cat === g).map(f => `<div class="fontrow"><span class="fn">${esc(f.name)}</span><span class="fc">${Object.keys(f.files).map(k => ({ 400: 'Regular', 700: 'Bold', '400i': 'Italic', '700i': 'Bold italic' }[k])).join(', ')}</span><span class="note">${esc(f.license)}</span></div>`).join('')}</div>`).join('')}`);
  $('#dlg').style.width = '600px';
}

// ---------- export ----------
function exportDlg() {
  const drawer=L.kind==='drawers';
  const scopes=drawer ? [['all','Entire system'],['separate','Separate files for all pieces'],...(MODEL&&MODEL.kind==='drawers'?drawerExportGroups(MODEL).map(g=>[g.key,g.name]):[])] : [];
  dialog('Export', [['fmt', 'Format', PREFS.exportFmt, 'select', EXPORT_FORMATS], ...(drawer?[['scope','Parts','all','select',scopes]]:[]), ['bed', 'Printer bed (3MF placement)', PREFS.bed, 'select', BEDS.map(b => [b.id, b.name])], ['transparent', 'Transparent background', false, 'check'], ['colors', 'Include filament colors in the Bambu 3MF', PREFS.colors3mf !== false, 'check'], ['pattern', 'File name', PREFS.namePattern, 'text']], v => {
    PREFS.exportFmt = v.fmt; PREFS.bed = v.bed; PREFS.colors3mf = v.colors; PREFS.namePattern = v.pattern || '{code} - {name}'; savePrefs();
    (drawer?exportDrawers(v.fmt,v.scope,v.transparent):exportLabel(v.fmt,v.transparent)).catch(e=>{console.error(e);flash('Export failed: '+e.message);});
  }, 'Export', `<div class="note">${drawer?'Drawer image and vector exports represent the current view; vector exports are projected wireframes. Printable exports use print orientations.':'The file name can use {code}, {name} and {rarity}.'} Standard 3MF does not include slicer profiles. Slicers may lose names or filament assignments, split assemblies or move raised parts onto the bed. Multiple beds are laid out in the model, not saved as slicer plates. With Bambu 3MF colors enabled, the project includes PLA filament types. Check printer, process, filament assignments and part alignment, including height, in the slicer before printing.</div>${drawer?'<div id="drawer-stl-warning" class="note hidden">Drawer STL exports can contain zero-area triangles. Inspect and repair the mesh in the slicer, or choose 3MF, OBJ or AMF.</div>':''}`);
  $('#dlg').style.width = '560px';
  const syncFormatOptions = () => {
    const input = $('#f_transparent');
    input.disabled = $('#f_fmt').value !== 'png' || PREFS.view === '2d' || !V3.renderer;
    input.closest('.prow').classList.toggle('hidden', input.disabled);
    if (input.disabled) input.checked = false;
    if (drawer) $('#drawer-stl-warning').classList.toggle('hidden', !['stl', 'stlcolors'].includes($('#f_fmt').value));
  };
  $('#f_fmt').addEventListener('change', syncFormatOptions);
  syncFormatOptions();
}

// ---------- saved labels ----------
async function writeLabels() { try { await host.write('labels.json', SAVED.labels); } catch (e) { flash(e.message); throw e; } }
let labelSaveQueue=Promise.resolve();
function saveLabel(as) {
  const cur=SAVED.labels.find(x=>x.id===labelId);
  const persist=name=>{
    const project=PROJECT, tab=project?.tabs[project.active], doc=L, before=JSON.stringify(L), snapshot=standaloneDesign();
    const id=cur&&!as?cur.id:'l_'+uid();
    const item={id,name,updated:new Date().toISOString(),label:snapshot};
    const task=labelSaveQueue.then(async()=>{
      const items=SAVED.labels.some(x=>x.id===id)?SAVED.labels.map(x=>x.id===id?item:x):SAVED.labels.concat(item);
      await host.write('labels.json',items);
      SAVED.labels=items;
      if(PROJECT===project&&L===doc) {
        labelId=id;
        if(JSON.stringify(L)===before) dirty=false;
        rememberDesign();updateTitle();
      } else if(tab&&tab.doc===doc) {
        tab.id=id;if(JSON.stringify(tab.doc)===before) tab.dirty=false;
      }
      renderLabels();scheduleAutosave();flash('Saved '+name);
    }).catch(error=>{flash('Could not save label: '+error.message);});
    labelSaveQueue=task;return task;
  };
  if(cur&&!as) return persist(cur.name);
  dialog(as?'Save label as':'Save label',[['name','Name',cur?cur.name+' copy':labelTitle(L),'text']],v=>{
    if(!v.name){alert('Enter a name.');return false;}persist(v.name);
  },'Save','<div class="note">Labels are saved on the server under your account.</div>');
}
function openLabel(lab, id) {
  if (lab.kind === 'project') {
    try { openProject(lab, id); return true; } catch (e) { console.error(e); flash('Could not open project: ' + e.message); return false; }
  }
  if (PROJECT) rememberDesign();
  const next = normalizeLabel(clone(lab)), drawer = PROJECT?.tabs.drawers?.doc.drawers;
  let fits = [];
  try {
    if (next.kind === 'label' && drawerToploaderLocked(drawer)) fitDocumentToDrawer(next,drawer,true);
    if (next.kind === 'drawers' && drawerToploaderLocked(next.drawers)) fits = fitProjectDocuments(next.drawers);
  } catch (error) { flash(error.message); return false; }
  L = next; labelId = id; dirty = false; undoStack = []; redoStack = [];
  if (PROJECT) { PROJECT.active = L.kind; rememberDesign(); applyProjectFits(fits); projectChanged(); }
  PREFS.workView=L.kind==='drawers'?'assembly':L.kind; savePrefs();
  V3.fitted = ''; render(); scheduleAutosave(); return true;
}
function normalizeLabel(l) {
  if (l.kind === 'drawers') return normalizeDrawerSystem(l);
  const d = l.kind === 'divider' ? newDivider() : newLabel();
  l.kind = d.kind;
  const hadSync = l.depth && typeof l.depth.sync === 'boolean';
  // labels from before version 0.3.0: a layout kind and one list of text lines become rows
  if (l.arr && !Array.isArray(l.arr.rows)) {
    const tx = l.text || {}, sy = l.symbol || {};
    l.arr.rows = rowsFromKind(l.arr.kind || 'stack', tx.lines || [{ src: 'name' }, { src: 'code' }], sy.show !== false, tx.show !== false, tx.slot || 2);
    if (!arrangementById(l.arr.id) || l.arr.kind !== undefined) { const a = arrangementById(l.arr.id); if (!a || !a.rows) { l.arr.id = 'custom'; l.arr.name = l.arr.name || 'Custom'; } }
    delete l.arr.kind; delete l.arr.band; delete tx.lines; delete tx.show; delete sy.show;
  }
  for (const k of ['size', 'arr', 'depth', 'base', 'symbol', 'text']) l[k] = Object.assign({}, d[k], l[k] || {});
  l.depth.symbol = Object.assign({}, d.depth.symbol, l.depth.symbol); l.depth.text = Object.assign({}, d.depth.text, l.depth.text);
  if (!hadSync) l.depth.sync = JSON.stringify(l.depth.symbol) === JSON.stringify(l.depth.text);
  if (d.div) { l.div = Object.assign({}, d.div, l.div || {}); l.div.pattern = Object.assign({}, d.div.pattern, l.div.pattern || {}); l.div.back = Object.assign({}, d.div.back, l.div.back || {}); }
  return l;
}
function openDlg() {
  if (!SAVED.labels.length) { flash('No saved labels yet'); return; }
  dialog('Open saved design or project', [['id', 'Design or project', SAVED.labels[SAVED.labels.length - 1].id, 'select', SAVED.labels.slice().sort((a, b) => natCmp(a.name, b.name)).map(x => [x.id, x.name])]], v => {
    const it = SAVED.labels.find(x => x.id === v.id); if (!it || !confirmDiscard()) return;
    if (openLabel(it.label, it.id)) flash('Opened ' + it.name);
  }, 'Open');
}
function renameLabel() {
  const it = SAVED.labels.find(x => x.id === labelId); if (!it) { flash('Save the label first'); return; }
  dialog('Rename label', [['name', 'Name', it.name, 'text']], v => { if (!v.name) return false; it.name = v.name; writeLabels().then(() => { renderLabels(); updateTitle(); flash('Renamed'); }); });
}
function deleteLabelDlg(id = labelId) {
  const it = SAVED.labels.find(x => x.id === id); if (!it) { flash('This label is not saved'); return; }
  if (!confirm(`Delete the saved label "${it.name}"? This cannot be undone.`)) return;
  SAVED.labels = SAVED.labels.filter(x => x !== it); if (labelId === id) { labelId = ''; dirty = true; }
  if (PROJECT && PROJECT.id === id) { PROJECT.id = ''; PROJECT.dirty = true; }
  writeLabels().then(() => { renderLabels(); updateTitle(); flash('Deleted ' + it.name); });
}

// ---------- account ----------
function changePasswordDlg() {
  dialog('Change password', [['old', 'Current password', '', 'password'], ['nw', 'New password', '', 'password'], ['nw2', 'Repeat new password', '', 'password']], v => {
    if (v.nw.length < 8) { alert('Passwords need at least 8 characters.'); return false; }
    if (v.nw !== v.nw2) { alert('The new passwords do not match.'); return false; }
    host.changePassword(v.old, v.nw).then(() => flash('Password changed. Other sign-ins were ended.')).catch(e => alert(e.message));
  }, 'Change');
}

// ---------- uploads: own SVG symbols and fonts, shared with everyone on the server ----------
function uploadDlg(kind) {
  if (!host.has) { flash('Uploads need the ' + BRAND.name + ' server'); return; }
  const svg = kind === 'svg';
  dialog(svg ? 'Upload an SVG symbol' : 'Upload a font', [['name', 'Name', '', 'text']], v => {
    const f = $('#upfile').files[0];
    if (!f) { alert('Choose a file.'); return false; }
    const name = v.name || f.name.replace(/\.[^.]+$/, '');
    host.upload(kind, name, f).then(u => {
      flash(`Uploaded "${u.name}"`);
      if (svg && L) { const it = selItem(); if (it && it.t === 'symbol' && it.src === 'upload' && !it.up) rowsCommit(() => { it.up = u.id; }); else render(); }
      else render();
    }).catch(e => alert(e.message));
  }, 'Upload', `<div class="prow"><label for="upfile">File</label><input id="upfile" type="file" accept="${svg ? '.svg,image/svg+xml' : '.ttf,.otf,.woff'}"></div>
    <div class="note">${svg ? 'An SVG of up to 2 MB. Its filled shapes become the symbol; the Detailed, Silhouette and Two-tone styles work as for set symbols. Use it in a symbol item with the source Uploaded SVG.' : 'A TTF, OTF or WOFF font of up to 8 MB (WOFF2 cannot be used). It appears in the Font list under Uploaded. Bold and italic are made from the regular style.'} Uploads are shared with everyone on this server. Make sure the license of the file allows this use.</div>`);
}
function manageUploads() {
  if (!host.has) { flash('Uploads need the ' + BRAND.name + ' server'); return; }
  const list = () => UPLOADS.length ? `<table class="dtab"><tr><th>Name</th><th>Kind</th><th>Size</th><th>Uploaded by</th><th></th></tr>${UPLOADS.map(u => `<tr><td>${esc(u.name)}</td><td>${u.kind === 'svg' ? 'SVG symbol' : u.kind === 'image' ? 'Card image' : 'Font'}</td><td>${Math.max(1, Math.round(u.size / 1024))} KB</td><td>${esc(u.by)}</td><td>${u.canDelete ? `<button type="button" class="lnk" data-delup="${esc(u.id)}">Delete</button>` : ''}</td></tr>`).join('')}</table>` : '<div class="note">Nothing uploaded yet. Use Library, Upload SVG symbol or Upload font, or upload a card image in Drawers.</div>';
  dialog('Uploads', [], null, 'OK', `<div id="uplist">${list()}</div><div class="btnrow" style="margin-top:8px"><button type="button" class="btn small" data-act="uploadSvg">Upload SVG symbol...</button><button type="button" class="btn small" data-act="uploadFont">Upload font...</button></div>`);
  $('#dlg').style.width = '620px';
  $('#dlgbody').onclick = e => {
    const b = e.target.closest('[data-delup]'); if (!b) return;
    const u = uploadById(b.dataset.delup); if (!u || !confirm(`Delete the upload "${u.name}"? Labels that use it will show a warning.`)) return;
    host.deleteUpload(u.id).then(() => { $('#uplist').innerHTML = list(); flash('Deleted ' + u.name); render(); }).catch(e2 => alert(e2.message));
  };
}

// ---------- batch export ----------
// Export many: what to build (the open item, a saved label or a divider shape), and a checklist with tabs for
// sets, basic lands and watermarks; picks on every tab export together
function batchBuildOpts() {
  return [['open', L.kind === 'divider' ? 'The open divider' : 'The open label']]
    .concat(SAVED.labels.filter(x => x.label && (!x.label.kind || ['label', 'divider'].includes(x.label.kind))).sort((a, b) => natCmp(a.name, b.name)).map(x => ['l:' + x.id, 'Saved label: ' + x.name]))
    .concat(DIVIDER_SHAPES.concat((SAVED.presets && SAVED.presets.dividers) || []).map(d => ['d:' + d.id, 'Divider: ' + d.name]));
}
// Create labels from sets: one project label per checked set, land or watermark, assigned to drawers in order
function createLabelsDlg() {
  if (!LIB.sets.length) { flash('The library has no sets yet'); return; }
  const list = batchChecklist(new Set());
  dialog('Create labels from sets', [['mode', 'Drawers', 'empty', 'select', [['empty', 'Fill empty drawers only'], ['replace', 'Replace all drawer labels']]]], v => {
    const keys = list.keys();
    if (!keys.length) { alert('Choose at least one set, land or watermark.'); return false; }
    createLabelsFromSets(keys, v.mode);
  }, 'Create', list.html + `<div class="note">Each item becomes a new project label built from the selected label, with that set's symbol and text, or the land's or watermark's symbol and name, named after it. The labels go into drawers along the top row first, left to right, then each row below. Labels left over when every drawer is filled are kept in the project. Undo reverts the drawer assignments; the new labels stay in the list.</div>`);
  $('#dlg').style.width = '620px'; list.wire();
}
// the Sets, Basic lands and Watermarks checklist shared by Export many and Create labels from sets
function batchChecklist(chosen) {
  const shown = filteredSets().filter(s => s.src !== 'none');
  const has = n => LIB.watermarks.includes(n);
  const lands = LANDS.filter(l => has(l.id)), wms = LIB.watermarks.filter(n => !LANDS.some(l => l.id === n)).sort(natCmp);
  const tab = ['sets', 'lands', 'wm'].includes(PREFS.batchTab) ? PREFS.batchTab : 'sets';
  const row = (key, q, html) => `<label data-q="${esc(q.toLowerCase())}"><input type="checkbox" value="${esc(key)}" ${chosen.has(key) ? 'checked' : ''}>${html}</label>`;
  const img = f => `<img class="bxicon" loading="lazy" src="/api/library/watermark/${encodeURIComponent(f)}.svg" alt="">`;
  const groups = {
    sets: shown.map(s => row('set:' + s.code, s.code + ' ' + s.name, `<b>${esc(s.code)}</b> ${esc(fixDashes(s.name))} <span class="note" style="margin:0">${esc((s.date || '').slice(0, 4))}</span>`)).join(''),
    lands: lands.map(l => row('land:' + l.id, l.name, img(l.id) + esc(l.name))).join(''),
    wm: wms.map(n => { const nm = n.replace(/^./, c => c.toUpperCase()); return row('wm:' + n, nm, img(n) + esc(nm)); }).join(''),
  };
  const empty = { sets: 'No sets match the Sets panel filter.', lands: 'The library has no basic land symbols.', wm: 'The library has no watermarks.' };
  const html = `<div class="prow"><label>Choose</label><div class="seg" id="bxtabs">${[['sets', 'Sets'], ['lands', 'Basic lands'], ['wm', 'Watermarks']].map(([k, n]) => `<button type="button" data-bxtab="${k}" class="${k === tab ? 'on' : ''}">${n} <span data-bxn="${k}"></span></button>`).join('')}</div></div>
    <div class="prow"><label for="bxq">Filter</label><input id="bxq" placeholder="Filter by name or code"></div>
    <div class="btnrow"><button type="button" class="btn small" data-bx="all">Choose all shown</button><button type="button" class="btn small" data-bx="none">Choose none</button><span class="note" id="bxcount" style="margin:0"></span></div>
    <div class="bxlist" id="bxlist">${Object.entries(groups).map(([k, h]) => `<div data-bxg="${k}" class="${k === tab ? '' : 'hidden'}">${h || `<div class="note" style="margin:4px 6px">${empty[k]}</div>`}</div>`).join('')}</div>`;
  const wire = () => {
    const cur = () => $('#bxlist [data-bxg]:not(.hidden)');
    const count = () => {
      $('#bxcount').textContent = `${$$('#bxlist input:checked').length} chosen`;
      $$('#bxtabs [data-bxn]').forEach(x => { const n = $$(`#bxlist [data-bxg="${x.dataset.bxn}"] input:checked`).length; x.textContent = n ? `(${n})` : ''; });
    };
    const filter = () => { const q = $('#bxq').value.trim().toLowerCase(); $$('#bxlist label').forEach(l => l.classList.toggle('hidden', !!q && !l.dataset.q.includes(q))); };
    count();
    $('#dlgbody').oninput = e => { if (e.target.id === 'bxq') filter(); };
    $('#dlgbody').onchange = count;
    $('#dlgbody').onclick = e => {
      const t = e.target.closest('[data-bxtab]');
      if (t) { $$('#bxtabs button').forEach(b => b.classList.toggle('on', b === t)); $$('#bxlist [data-bxg]').forEach(g => g.classList.toggle('hidden', g.dataset.bxg !== t.dataset.bxtab)); return; }
      const b = e.target.closest('[data-bx]'); if (!b) return;
      cur().querySelectorAll('label').forEach(l => { if (!l.classList.contains('hidden')) l.querySelector('input').checked = b.dataset.bx === 'all'; }); count();
    };
  };
  return { html, wire, keys: () => [...$$('#bxlist input:checked')].map(x => x.value) };
}
function batchDlg() {
  if (!LIB.sets.length) { flash('The library has no sets yet'); return; }
  const shown = filteredSets().filter(s => s.src !== 'none');
  const has = n => LIB.watermarks.includes(n);
  const lands = LANDS.filter(l => has(l.id)), wms = LIB.watermarks.filter(n => !LANDS.some(l => l.id === n)).sort(natCmp);
  const chosen = new Set(L.set ? ['set:' + L.set.code] : L.symbol.src === 'wm' && L.symbol.wm ? [(LANDS.some(l => l.id === L.symbol.wm) ? 'land:' : 'wm:') + L.symbol.wm] : []);
  const fmts = EXPORT_FORMATS.filter(([k]) => k !== 'bambu' && k !== 'png');
  const builds = batchBuildOpts(), build = builds.some(([k]) => k === PREFS.batchBuild) ? PREFS.batchBuild : 'open';
  const tab = ['sets', 'lands', 'wm'].includes(PREFS.batchTab) ? PREFS.batchTab : 'sets';
  const row = (key, q, html) => `<label data-q="${esc(q.toLowerCase())}"><input type="checkbox" value="${esc(key)}" ${chosen.has(key) ? 'checked' : ''}>${html}</label>`;
  const img = f => `<img class="bxicon" loading="lazy" src="/api/library/watermark/${encodeURIComponent(f)}.svg" alt="">`;
  const groups = {
    sets: shown.map(s => row('set:' + s.code, s.code + ' ' + s.name, `<b>${esc(s.code)}</b> ${esc(fixDashes(s.name))} <span class="note" style="margin:0">${esc((s.date || '').slice(0, 4))}</span>`)).join(''),
    lands: lands.map(l => row('land:' + l.id, l.name, img(l.id) + esc(l.name))).join(''),
    wm: wms.map(n => { const nm = n.replace(/^./, c => c.toUpperCase()); return row('wm:' + n, nm, img(n) + esc(nm)); }).join(''),
  };
  const empty = { sets: 'No sets match the Sets panel filter.', lands: 'The library has no basic land symbols.', wm: 'The library has no watermarks.' };
  dialog('Export many', [['build', 'Build', build, 'select', builds], ['mode', 'Output', PREFS.batchMode || 'standard', 'select', [['standard', 'One standard 3MF with assemblies (.3mf)'], ['project', 'One Bambu Studio project (.3mf)'], ['files', 'One file per item (.zip)']]],
    ['plates', 'Plates in the project', PREFS.batchPlates || 'packed', 'select', [['packed', 'Packed onto the printer bed'], ['plates', 'One plate per item']]],
    ['fmt', 'Format of the files', PREFS.batchFmt || 'stl', 'select', fmts], ['bed', 'Printer bed', PREFS.bed, 'select', BEDS.map(b => [b.id, b.name])]], v => {
    const keys = [...$$('#bxlist input:checked')].map(x => x.value);
    if (!keys.length) { alert('Choose at least one set, land or watermark.'); return false; }
    PREFS.batchBuild = v.build; PREFS.batchMode = v.mode; PREFS.batchPlates = v.plates; PREFS.batchFmt = v.fmt; PREFS.bed = v.bed; PREFS.batchTab = $('#bxtabs .on').dataset.bxtab; savePrefs();
    const st = $('#st-msg');
    batchExport(keys, { build: v.build, mode: v.mode, plates: v.plates, fmt: v.fmt }, (i, n, s) => { if (st) st.textContent = s ? `Building ${i + 1} of ${n}: ${s}` : ''; }).catch(e => { console.error(e); flash('Export failed: ' + e.message); });
  }, 'Export', `<div class="prow"><label>Choose</label><div class="seg" id="bxtabs">${[['sets', 'Sets'], ['lands', 'Basic lands'], ['wm', 'Watermarks']].map(([k, n]) => `<button type="button" data-bxtab="${k}" class="${k === tab ? 'on' : ''}">${n} <span data-bxn="${k}"></span></button>`).join('')}</div></div>
    <div class="prow"><label for="bxq">Filter</label><input id="bxq" placeholder="Filter by name or code"></div>
    <div class="btnrow"><button type="button" class="btn small" data-bx="all">Choose all shown</button><button type="button" class="btn small" data-bx="none">Choose none</button><span class="note" id="bxcount" style="margin:0"></span></div>
    <div class="bxlist" id="bxlist">${Object.entries(groups).map(([k, h]) => `<div data-bxg="${k}" class="${k === tab ? '' : 'hidden'}">${h || `<div class="note" style="margin:4px 6px">${empty[k]}</div>`}</div>`).join('')}</div>
    <div class="note">Each item gets a copy of what Build names, with that set's symbol and text, or the land's or watermark's symbol and name; size, layout, depth and colors stay the same. A divider shape used with an open label gets the Divider band layout with the label's colors, depth and text settings. The Sets tab shows the sets of the Sets panel filter. Standard 3MF does not include slicer profiles. Slicers may lose names or filament assignments, split assemblies or move raised parts onto the bed; check alignment, including height. Multiple beds are laid out in the model, not saved as slicer plates. Bambu projects with colors include PLA filament types.</div>`);
  $('#dlg').style.width = '620px';
  const cur = () => $('#bxlist [data-bxg]:not(.hidden)');
  const count = () => {
    $('#bxcount').textContent = `${$$('#bxlist input:checked').length} chosen`;
    $$('#bxtabs [data-bxn]').forEach(x => { const n = $$(`#bxlist [data-bxg="${x.dataset.bxn}"] input:checked`).length; x.textContent = n ? `(${n})` : ''; });
  };
  const filter = () => { const q = $('#bxq').value.trim().toLowerCase(); $$('#bxlist label').forEach(l => l.classList.toggle('hidden', !!q && !l.dataset.q.includes(q))); };
  count();
  $('#dlgbody').oninput = e => { if (e.target.id === 'bxq') filter(); };
  $('#dlgbody').onchange = count;
  $('#dlgbody').onclick = e => {
    const t = e.target.closest('[data-bxtab]');
    if (t) { $$('#bxtabs button').forEach(b => b.classList.toggle('on', b === t)); $$('#bxlist [data-bxg]').forEach(g => g.classList.toggle('hidden', g.dataset.bxg !== t.dataset.bxtab)); return; }
    const b = e.target.closest('[data-bx]'); if (!b) return;
    cur().querySelectorAll('label').forEach(l => { if (!l.classList.contains('hidden')) l.querySelector('input').checked = b.dataset.bx === 'all'; }); count();
  };
}
