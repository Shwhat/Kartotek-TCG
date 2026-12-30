// ---------- startup, panels and the status bar (this file is loaded last) ----------
// Vault draws the panels around these parts and says where each one goes (see bridge.js). Without that, on a phone
// and on the bare test page, the parts keep the places the page gives them.
const PARTS = { work: '#center', sets: '#setspanel', properties: '#props', saved: '#labelspanel', preview: '#preview-options' };
function arrange(parts) {
  document.documentElement.classList.toggle('placed', !!parts);
  for (const [name, selector] of Object.entries(PARTS)) {
    const box = parts && parts[name], el = $(selector);
    el.classList.toggle('away', !!parts && !box);
    // later parts are in windows that lie over earlier ones
    el.style.zIndex = box ? 1 + Object.keys(parts).indexOf(name) : '';
    for (const side of ['left', 'top', 'width', 'height']) el.style[side] = box ? box[side] + 'px' : '';
  }
  const shown = parts ? !!parts.preview : previewOpen;
  if (previewOptionsEl.classList.contains('hidden') === shown) markPreviewOptions(shown);
  if (whenShown && !$(PARTS[whenShown.name]).classList.contains('away')) { whenShown.then(); whenShown = null; }
  requestAnimationFrame(() => { size3D(); paint3D(); });
}
// Vault opens or closes the panel instead when it draws them, a moment later
let whenShown = null;
let showPanel = (name, then = () => {}) => {
  if (name === 'preview') { previewOpen = true; markPreviewOptions(true); }
  $(PARTS[name]).scrollIntoView({ block: 'nearest' }); then();
};
let closePanel = name => { if (name === 'preview') { previewOpen = false; markPreviewOptions(false); } };
$('#st-warn').addEventListener('click', () => ACTIONS.showWarnings());

function renderStatus() {
  if (!L) return;
  if (L.kind === 'drawers') {
    const d=L.drawers, dims=drawerDimensions(d);
    $('#st-size').textContent=`Interior ${r2(d.width)} x ${r2(d.depth)} x ${r2(d.height)} mm; outside ${r2(dims.housingW)} x ${r2(dims.housingD)} x ${r2(dims.outsideH)} mm`;
  } else {
    $('#st-size').textContent = `${r2(num(L.size.w))} x ${r2(num(L.size.h))} mm, ${L.kind==='label' ? r2(num(L.size.t)) : MODEL ? r2(MODEL.height) : r2(num(L.size.t))} mm tall`;
  }
  const wood = VIEW_MODEL?.kind === 'wood' ? VIEW_MODEL.built.dims : null;
  if (wood) $('#st-size').textContent = `Wood cabinet, ${wood.drawers} drawers, ${r2(wood.width)} x ${r2(wood.height)} x ${r2(wood.D)} mm${wood.cubes > 1 ? ' in each cube' : ''}`;
  const st = wood ? meshStats(VIEW_MESHES) : MESHES.length ? meshStats(MESHES) : null;
  $('#st-parts').textContent = building ? 'Building...' : st ? `${wood ? VIEW_MODEL.built.boards.length : MESHES.length} parts, ${st.tris.toLocaleString()} triangles` : '';
  const n = (wood ? VIEW_MODEL.warnings.length : MODEL ? MODEL.warnings.length : 0) + (BUILD_ERR ? 1 : 0);
  $('#st-warn').textContent = n ? `${n} warning${n > 1 ? 's' : ''}` : '';
  $('#st-lib').textContent = LIB.ready ? `${LIB.sets.length} sets` : '';
  const viewed=VIEW_DOC||L, t = (VIEW_MODEL && VIEW_MODEL.info) || {};
  $('#whname').textContent = labelTitle(viewed);
  $('#whsub').textContent = wood ? 'Wood cabinet' : viewed.kind === 'drawers' ? 'Configurable card storage' :
    [viewed.set ? `${viewed.set.code}, ${viewed.set.date || ''}` : '', viewed.arr.name, t.text ? `text ${t.text.size} mm` : '', t.symbol ? `symbol ${t.symbol.w} x ${t.symbol.h} mm` : '', t.mana ? `${t.mana} mana` : ''].filter(Boolean).join('  |  ');
  renderWarnings();
}

async function start() {
  await loadSaved();
  applyTheme();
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
  if(SAVED_READ_ERRORS.size) flash('Some saved data could not be loaded. Saving affected data is blocked. Reload to retry.');
  window.TL_READY = true;
}
window.addEventListener('beforeunload', e => { if (dirty && labelId) { PREFS.autosave = { label: L, id: labelId, dirty, project: projectAutosave() }; } });
start();
