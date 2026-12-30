// ---------- views: the 2D layout (top view) and the 3D preview ----------
let MODEL = null, MESHES = [], BUILD_ERR = '';
let VIEW_MODEL = null, VIEW_MESHES = [], VIEW_DOC = null, VIEW_ERR = '';
const WORK_VIEWS = ['assembly','drawers','label','divider','wood'], DRAWER_VIEWS = ['assembly','drawers','wood'];
const workViewKind = () => WORK_VIEWS.includes(PREFS.workView) ? PREFS.workView : (L.kind==='drawers'?'assembly':L.kind);
function setWorkView(kind) {
  if(!WORK_VIEWS.includes(kind)) throw new Error('Unsupported work-area view.');
  PREFS.workView=kind; savePrefs(); V3.fitted=''; scheduleBuild(); applyWorkView();
}
function applyWorkView() {
  $('[data-drawing-capture]').classList.toggle('hidden',workViewKind()!=='assembly');
}
// The Drawers view leaves out labels and dividers; the Assembly view adds the chosen shelf.
const shelfMeshCache = new WeakMap();
function shownDrawerMeshes(meshes, model, d) {
  if (workViewKind() === 'drawers') return meshes.filter(m => !m.key.startsWith('label-') && m.role !== 'divider');
  if (!shelfMeshCache.has(model)) shelfMeshCache.set(model, drawerShelfMeshes(d));
  return meshes.concat(shelfMeshCache.get(model));
}
let buildTimer = 0, building = 0, pendingBuild = false, previewBuildController = null;
function scheduleBuild() {
  pendingBuild = true;
  if (previewBuildController) previewBuildController.abort();
  clearTimeout(buildTimer); buildTimer = setTimeout(runBuild, 40);
}
let drawerPreviewCache = null;
const labelPreviewCaches = new Map();
function previewCacheMissReason(cached, key, categories, assets) {
  if (!GEOMETRY_DIAGNOSTICS) return '';
  if (!cached) return 'empty cache';
  const changes = [];
  const visit = (oldValue, newValue, path) => {
    if (changes.length >= 8 || JSON.stringify(oldValue) === JSON.stringify(newValue)) return;
    if (oldValue && newValue && typeof oldValue === 'object' && typeof newValue === 'object' &&
        Array.isArray(oldValue) === Array.isArray(newValue)) {
      for (const field of new Set([...Object.keys(oldValue), ...Object.keys(newValue)]))
        visit(oldValue[field], newValue[field], `${path}.${field}`);
    } else changes.push(path);
  };
  const before = JSON.parse(cached.key), after = JSON.parse(key);
  categories.forEach((name, i) => visit(before[i], after[i], name));
  for (const [name, changed] of assets) if (changed) changes.push(name);
  return changes.length ? `changed: ${changes.join(', ')}` :
    cached.key !== key ? 'document serialization changed' : 'cached warning changed';
}
function reuseMatchingLabelMeshes(meshes, previous) {
  if (!previous) return meshes;
  const candidates = new Map();
  for (const mesh of previous) {
    if (!candidates.has(mesh.key)) candidates.set(mesh.key, []);
    candidates.get(mesh.key).push(mesh);
  }
  const sameBytes = (a, b) => {
    if (a === b) return true;
    if (a.byteLength !== b.byteLength) return false;
    const left = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    const right = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
    return true;
  };
  return meshes.map(mesh => {
    const matches = candidates.get(mesh.key);
    if (!matches) return mesh;
    const index = matches.findIndex(old => old.name === mesh.name && old.slot === mesh.slot &&
      sameBytes(old.pos, mesh.pos) && sameBytes(old.idx, mesh.idx));
    return index < 0 ? mesh : matches.splice(index, 1)[0];
  });
}
async function buildPreviewLabel(doc, seq, signal) {
  const shortNames = JSON.stringify(SAVED.presets?.shortNames);
  const geometryDoc = clone(doc);
  if (geometryDoc.set) delete geometryDoc.name;
  delete geometryDoc.base.slot;
  delete geometryDoc.symbol.slot;
  delete geometryDoc.symbol.slot2;
  delete geometryDoc.arr.id;
  delete geometryDoc.arr.name;
  for (const row of geometryDoc.arr.rows) for (const item of row.items) {
    if (item.t === 'grid' || (item.t === 'symbol' && !ownSym(item))) {
      delete item.slot;
      delete item.slot2;
    }
  }
  const manaSymbols = geometryDoc.arr.rows.flatMap(row => row.items.filter(item => item.t === 'mana').flatMap(item => item.syms));
  const manaSlots = [...new Set(manaSymbols.map(symbol => symbol.slot))];
  const manaGroups = manaSlots.length && manaSlots.every(slot => Number.isInteger(slot) && slot > 0)
    ? manaSymbols.map(symbol => manaSlots.indexOf(symbol.slot)) : null;
  if (manaGroups) manaSymbols.forEach(symbol => delete symbol.slot);
  const textItems = geometryDoc.arr.rows.flatMap(row => row.items.filter(item => item.t === 'text'));
  const textSlots = [...new Set(textItems.map(item => item.slot || geometryDoc.text.slot))];
  const textGroups = textSlots.length && textSlots.every(slot => Number.isInteger(slot) && slot > 0)
    ? textItems.map(item => textSlots.indexOf(item.slot || geometryDoc.text.slot)) : null;
  if (textGroups) {
    textItems.forEach(item => delete item.slot);
    delete geometryDoc.text.slot;
  } else if (textItems.every(item => item.slot)) {
    delete geometryDoc.text.slot;
  }
  const key = JSON.stringify([geometryDoc, shortNames, manaGroups, textGroups]);
  const library = LIB, uploads = UPLOADS, failures = assetLoadFailures;
  const cached = labelPreviewCaches.get(doc.kind);
  const manaWarningChanged = cached && JSON.stringify(cached.manaSlots) !== JSON.stringify(manaSlots) &&
    cached.model.warnings.some(warning => warning.includes('Mana, slot '));
  const textWarningChanged = cached && JSON.stringify(cached.textSlots) !== JSON.stringify(textSlots) &&
    cached.model.warnings.some(warning => warning.includes('Text, slot '));
  if (cached && !manaWarningChanged && !textWarningChanged && cached.key === key && cached.library === library && cached.uploads === uploads && cached.failures === failures) {
    geometryDiagnosticCache('labelPreview', true, 'matching document and assets');
    const updateMana = part => {
      const match = manaGroups && part.key.match(/^mana_s(\d+)(_b)?$/);
      if (!match) return false;
      const group = cached.manaSlots.indexOf(Number(match[1]));
      if (group < 0) throw new Error('A cached mana part does not match its filament group.');
      const slot = manaSlots[group];
      part.key = `mana_s${slot}${match[2] || ''}`;
      part.name = `Mana, slot ${slot}${match[2] ? ' (back)' : ''}`;
      if ('slot' in part) part.slot = slot;
      return true;
    };
    const updateText = part => {
      const match = textGroups && part.key.match(/^text(?:_s(\d+))?(_b)?$/);
      if (!match) return false;
      const oldSlot = match[1] ? Number(match[1]) : part.slot;
      if (oldSlot === undefined) return true;
      const group = cached.textSlots.indexOf(oldSlot);
      if (group < 0) throw new Error('A cached text part does not match its filament group.');
      const slot = textSlots[group];
      if (match[1]) {
        part.key = `text_s${slot}${match[2] || ''}`;
        part.name = `Text, slot ${slot}${match[2] ? ' (back)' : ''}`;
      }
      if ('slot' in part) part.slot = slot;
      return true;
    };
    for (const part of cached.model.parts.concat(cached.meshes)) {
      if (updateMana(part) || updateText(part)) continue;
      if (part.key === 'base') part.slot = doc.base.slot;
      else if (part.key === 'symbol' || part.key === 'symbol_b') part.slot = doc.symbol.slot;
      else if (part.key === 'symbol2' || part.key === 'symbol2_b') part.slot = doc.symbol.slot2;
      else {
        const match = part.key.match(/^(?:sym|grid)_(\d+)_(\d+)(_2)?(?:_b)?$/);
        if (match) {
          const item = doc.arr.rows[Number(match[1])].items[Number(match[2])], style = symStyle(doc, item);
          part.slot = match[3] ? style.slot2 : style.slot;
        }
      }
    }
    cached.model.engraved.forEach(updateMana);
    cached.model.engraved.forEach(updateText);
    cached.manaSlots = manaSlots;
    cached.textSlots = textSlots;
    return cached;
  }
  geometryDiagnosticCache('labelPreview', false, previewCacheMissReason(cached, key,
    ['document', 'shortNames', 'manaGroups', 'textGroups'],
    [['library', cached && cached.library !== library], ['uploads', cached && cached.uploads !== uploads],
      ['assetFailures', cached && cached.failures !== failures]]));
  const started = GEOMETRY_DIAGNOSTICS ? performance.now() : 0;
  const model = await buildLabel(doc);
  const cacheable = !signal.aborted && seq === BUILD_SEQ && library === LIB && uploads === UPLOADS &&
    failures === assetLoadFailures && shortNames === JSON.stringify(SAVED.presets?.shortNames);
  const meshes = reuseMatchingLabelMeshes(partMeshes(model, cacheable), cached?.meshes);
  geometryDiagnosticDuration('labelGenerationAndMeshing', started);
  const result = { key, library, uploads, failures, manaSlots, textSlots, model, meshes };
  if (cacheable) labelPreviewCaches.set(doc.kind, result);
  return result;
}
function drawerLabelColorGroups(label) {
  const items = (label.arr?.rows || []).flatMap(row => row.items || []);
  const text = items.filter(item => item.t === 'text');
  const mana = items.filter(item => item.t === 'mana').flatMap(item => item.syms || []);
  const groups = values => {
    const slots = [...new Set(values)];
    return slots.length && slots.every(slot => Number.isInteger(slot) && slot > 0) ? slots : null;
  };
  return { text, mana, textSlots:groups(text.map(item => item.slot || label.text?.slot)),
    manaSlots:groups(mana.map(symbol => symbol.slot)) };
}
function omitDrawerLabelAppearance(label) {
  if (!label) return null;
  if (label.base) delete label.base.slot;
  if (label.symbol) { delete label.symbol.slot; delete label.symbol.slot2; }
  if (Array.isArray(label.arr?.rows)) { delete label.arr.id; delete label.arr.name; }
  const groups = drawerLabelColorGroups(label);
  const text = groups.textSlots && groups.text.map(item => groups.textSlots.indexOf(item.slot || label.text?.slot));
  const mana = groups.manaSlots && groups.mana.map(symbol => groups.manaSlots.indexOf(symbol.slot));
  if (groups.textSlots) {
    for (const item of groups.text) delete item.slot;
    if (label.text) delete label.text.slot;
  } else if (Array.isArray(label.arr?.rows) && groups.text.every(item => item.slot) && label.text) {
    delete label.text.slot;
  }
  if (groups.manaSlots) for (const symbol of groups.mana) delete symbol.slot;
  for (const row of label.arr?.rows || []) for (const item of row.items || []) {
    if (item.t === 'grid' || (item.t === 'symbol' && !ownSym(item))) {
      delete item.slot; delete item.slot2;
    }
  }
  return { text, mana };
}
function drawerLabelAppearanceSlot(label, key) {
  key = key.replace(/_b$/, '');
  if (key === 'base') return { slot:label.base.slot };
  if (key === 'symbol') return { slot:label.symbol.slot };
  if (key === 'symbol2') return { slot:label.symbol.slot2 };
  const match = key.match(/^(?:sym|grid)_(\d+)_(\d+)(_2)?$/);
  if (!match) return null;
  const item = label.arr.rows[Number(match[1])]?.items[Number(match[2])];
  if (!item) throw new Error('A cached drawer symbol no longer has a matching layout item.');
  const style = symStyle(label, item);
  return { slot:match[3] ? style.slot2 : style.slot };
}
function drawerAppearanceGroups(d, labels, divider) {
  const labelDocs = d.labels.map(selection => {
    const saved = selection && (selection.label || labels[selection.labelId]);
    return saved ? normalizeLabel(clone(saved)) : null;
  });
  const dividerDoc = divider ? normalizeLabel(clone(divider)) : null;
  return { labelDocs, dividerDoc, labels:labelDocs.map(doc => doc && drawerLabelColorGroups(doc)),
    divider:dividerDoc && drawerLabelColorGroups(dividerDoc) };
}
function applyDrawerSlots(model, d, labels, divider, previous) {
  model.drawerSlot = d.drawerSlot;
  model.housingSlot = d.housingSlot;
  model.handleSlot = d.handleSlot;
  const current = drawerAppearanceGroups(d, labels, divider);
  for (const part of model.parts.concat(model.meshes)) {
    if (part.role === 'housing') part.slot = d.housingSlot;
    else if (part.role === 'handle') part.slot = d.handleSlot;
    else if (['tray', 'front', 'holder', 'stop-peg'].includes(part.role)) part.slot = d.drawerSlot;
    else {
      const match = part.key.match(/^(label|divider)-(\d+)-(.+)$/);
      if (match) {
        const index = Number(match[2]) - 1;
        const doc = match[1] === 'label' ? current.labelDocs[index] : current.dividerDoc;
        if (!doc) throw new Error('A cached drawer label or divider no longer has a matching design.');
        const colorPart = match[3].match(/^(text|mana)(?:_s(\d+))?(_b)?$/);
        if (colorPart) {
          const before = match[1] === 'label' ? previous.labels[index] : previous.divider;
          const after = match[1] === 'label' ? current.labels[index] : current.divider;
          const field = colorPart[1] === 'text' ? 'textSlots' : 'manaSlots';
          if (before?.[field] && after?.[field]) {
            const group = before[field].indexOf(part.slot);
            if (group < 0 || group >= after[field].length) throw new Error('A cached drawer part no longer matches its filament group.');
            const slot = after[field][group];
            part.key = `${match[1]}-${match[2]}-${colorPart[1]}${colorPart[2] ? `_s${slot}` : ''}${colorPart[3] || ''}`;
            part.name = part.name.replace(/^(Text|Mana), slot \d+/, `$1, slot ${slot}`);
            part.slot = slot;
            continue;
          }
        }
        const appearance = drawerLabelAppearanceSlot(doc, match[3]);
        if (appearance) part.slot = appearance.slot;
      }
    }
  }
  return current;
}
async function buildPreviewDrawer(doc, seq, signal) {
  const project = PROJECT, labels = projectLabelDocs(doc);
  const divider = doc.drawers.slotCount ? clone(projectDesign('divider')) : null;
  const geometryDoc = clone(doc);
  for (const field of ['drawerSlot', 'housingSlot', 'handleSlot', 'cardImage', 'sleeveColor',
    'cardOpacity', 'sleeveOpacity', 'toploaderOpacity', 'showMagnets', 'wood']) delete geometryDoc.drawers[field];
  if (!geometryDoc.drawers.magnetCount)
    for (const field of DRAWER_MAGNET_FIELDS) delete geometryDoc.drawers[field];
  const geometryLabels = clone(labels), geometryDivider = divider && clone(divider);
  const embeddedGroups = geometryDoc.drawers.labels.map(selection => selection && omitDrawerLabelAppearance(selection.label));
  const projectGroups = Object.values(geometryLabels).map(omitDrawerLabelAppearance);
  const dividerGroups = omitDrawerLabelAppearance(geometryDivider);
  const shortNames = JSON.stringify(SAVED.presets?.shortNames);
  const key = JSON.stringify([geometryDoc, geometryLabels, geometryDivider, shortNames, embeddedGroups, projectGroups, dividerGroups]);
  if (drawerPreviewCache && drawerPreviewCache.project === project && drawerPreviewCache.library === LIB &&
      drawerPreviewCache.uploads === UPLOADS && drawerPreviewCache.failures === assetLoadFailures && drawerPreviewCache.key === key) {
    geometryDiagnosticCache('drawerPreview', true, 'matching document and assets');
    validateDrawerSystem(doc.drawers);
    drawerPreviewCache.groups = applyDrawerSlots(drawerPreviewCache.model, doc.drawers, labels, divider, drawerPreviewCache.groups);
    return drawerPreviewCache.model;
  }
  geometryDiagnosticCache('drawerPreview', false, previewCacheMissReason(drawerPreviewCache, key,
    ['document', 'labels', 'divider', 'shortNames', 'embeddedGroups', 'projectGroups', 'dividerGroups'],
    [['project', drawerPreviewCache && drawerPreviewCache.project !== project],
      ['library', drawerPreviewCache && drawerPreviewCache.library !== LIB],
      ['uploads', drawerPreviewCache && drawerPreviewCache.uploads !== UPLOADS],
      ['assetFailures', drawerPreviewCache && drawerPreviewCache.failures !== assetLoadFailures]]));
  const library = LIB, uploads = UPLOADS, failures = assetLoadFailures;
  const started = GEOMETRY_DIAGNOSTICS ? performance.now() : 0;
  const model = await buildDrawerSystem(doc, labels, divider, signal);
  geometryDiagnosticDuration('drawerGeneration', started);
  if (!signal.aborted && seq === BUILD_SEQ && project === PROJECT && library === LIB && uploads === UPLOADS &&
      failures === assetLoadFailures && shortNames === JSON.stringify(SAVED.presets?.shortNames))
    drawerPreviewCache = { project, library, uploads, failures, key, model,
      groups:drawerAppearanceGroups(doc.drawers, labels, divider) };
  return model;
}
async function runBuild() {
  if (!L) return;
  clearTimeout(buildTimer);
  if (previewBuildController) previewBuildController.abort();
  const seq = ++BUILD_SEQ; building++;
  const controller = new AbortController(); previewBuildController = controller;
  renderStatus();
  try {
    rememberDesign();
    const doc = clone(L);
    const built = doc.kind === 'drawers'
      ? { model: await buildPreviewDrawer(doc, seq, controller.signal) }
      : await buildPreviewLabel(doc, seq, controller.signal);
    if (controller.signal.aborted || seq !== BUILD_SEQ) return;
    const model = built.model;
    MODEL = model; MESHES = doc.kind === 'drawers' ? drawerPreviewMeshes(model,doc.drawers,PROJECT.preview) : built.meshes; BUILD_ERR = '';
    if(!PREFS.workView) PREFS.workView=doc.kind==='drawers'?'assembly':doc.kind;
    const viewKind=workViewKind(), targetKind=DRAWER_VIEWS.includes(viewKind)?'drawers':viewKind;
    VIEW_DOC=targetKind===doc.kind?doc:clone(projectDesign(targetKind));
    try {
      const wood=viewKind==='wood', viewed=wood?{model:await buildWoodCabinet(VIEW_DOC)}:targetKind===doc.kind?{model,meshes:MESHES}:targetKind==='drawers'
        ? {model:await buildPreviewDrawer(VIEW_DOC,seq,controller.signal)}
        : await buildPreviewLabel(VIEW_DOC,seq,controller.signal);
      if(controller.signal.aborted || seq!==BUILD_SEQ) return;
      VIEW_MODEL=viewed.model;
      VIEW_MESHES=wood?VIEW_MODEL.meshes:targetKind===doc.kind?MESHES:targetKind==='drawers'?drawerPreviewMeshes(VIEW_MODEL,VIEW_DOC.drawers,PROJECT.preview):viewed.meshes;
      if(targetKind==='drawers' && !wood) VIEW_MESHES=shownDrawerMeshes(VIEW_MESHES,VIEW_MODEL,VIEW_DOC.drawers);
      VIEW_ERR='';
    } catch(e) { if(controller.signal.aborted || seq!==BUILD_SEQ) return; console.error(e); VIEW_MODEL=null; VIEW_MESHES=[]; VIEW_ERR='The selected view could not be built: '+e.message; flash(VIEW_ERR); }
  } catch (e) {
    if (controller.signal.aborted || seq !== BUILD_SEQ) return;
    console.error(e); MODEL = null; MESHES = []; VIEW_MODEL=null; VIEW_MESHES=[]; VIEW_ERR=''; BUILD_ERR = 'The design could not be built: ' + e.message;
  } finally { building--; if (previewBuildController === controller) previewBuildController = null; }
  if (seq === BUILD_SEQ) pendingBuild = false;
  const error=$('#viewerror'); error.textContent=VIEW_ERR||BUILD_ERR; error.classList.toggle('hidden',!error.textContent);
  draw2D(); draw3D(); renderStatus(); renderPartToggles(); applyWorkView();
  if (PREFS.view === 'drawings') openEngineeringDrawings();
  renderWarnings();
}
const LAYERS_OFF = new Set();
const LAYER_OPACITY = new Map(), CARD_TEXTURES = new Map();
let MAGNET_VISIBILITY = null;
const CARD_PREVIEW_LAYERS = {
  'preview-card': 'Card',
  'preview-sleeve': 'Sleeve',
  'preview-toploader': 'Toploader',
};
function partLayerGroup(key) {
  if (Object.hasOwn(CARD_PREVIEW_LAYERS,key)) return 'preview-cards';
  if (VIEW_DOC?.kind === 'divider') return key === 'divider-preview' ? null : 'divider-preview';
  return key.match(/^divider-\d+(?=-)/)?.[0] || null;
}
function layerVisible(key) {
  if (key === 'preview-shelf') return PREFS.showShelf !== false;
  if (key === 'preview-magnets' && VIEW_DOC?.kind === 'drawers') return MAGNET_VISIBILITY ?? VIEW_DOC.drawers.showMagnets;
  return !LAYERS_OFF.has(key) && !LAYERS_OFF.has(partLayerGroup(key));
}
function layerOpacity(key) {
  return (LAYER_OPACITY.get(key) ?? (key === 'preview-shelf' ? 0.35 : 1)) * (LAYER_OPACITY.get(partLayerGroup(key)) ?? 1);
}
function drawerGroupOpacity(mesh) {
  const index = drawerPartIndex(mesh.key);
  return index ? (LAYER_OPACITY.get(`drawer-parts-${index}`) ?? 1) : 1;
}
const previewLayerKey = m => m.role==='magnet-preview'?'preview-magnets':m.role==='cavity-preview'?'preview-cavities':m.role==='card-preview'?`preview-${m.cardSurface.replace('-film','')}`:m.key;
const surfaceDark = () => document.documentElement.dataset.surface === 'dark';

// ---------- 2D ----------
// The 2D layout is the top view. Items can be picked, dragged to move them, and scaled or turned with the two
// handles of the picked item. A divider can also be shown from the back.
let SEL2D = null; // { ri, ii } of the picked item
const backView = () => VIEW_DOC && VIEW_DOC.kind === 'divider' && PREFS.side2d === 'back';
function itemTransform(gi, over) {
  const o = Object.assign({ x: gi.x, y: gi.y, scale: gi.scale, rot: gi.rot }, over || {}), r = gi.rect, cx = r.cx, cy = -r.cy, s = clamp(o.scale, 5, 1000) / 100;
  return `translate(${o.x} ${-o.y}) rotate(${o.rot} ${cx} ${cy}) translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`;
}
function draw2D() {
  const svg = $('#view2d'); if (!svg) return;
  if (!VIEW_MODEL) { svg.innerHTML = ''; return; }
  if (['drawers','wood'].includes(VIEW_MODEL.kind)) {
    const b = meshBounds(VIEW_MESHES.filter(m => m.role !== 'shelf-preview' || layerVisible('preview-shelf'))), pad = 15;
    svg.setAttribute('viewBox',`${b.x0-pad} ${-b.z1-pad} ${b.x1-b.x0+pad*2} ${b.z1-b.z0+pad*2}`);
    svg.innerHTML = VIEW_MESHES.filter(m => layerVisible(previewLayerKey(m))).map(m => {
      const b = meshBounds([m]);
      return `<rect x="${b.x0}" y="${-b.z1}" width="${b.x1-b.x0}" height="${Math.max(.5,b.z1-b.z0)}" fill="${m.color||slotColor(m.slot)}" fill-opacity=".3" stroke="${m.color||slotColor(m.slot)}" stroke-width=".5" opacity="${drawerGroupOpacity(m)}"><title>${esc(m.name)}</title></rect>`;
    }).join('');
    $('#sidetabs').classList.add('hidden'); return;
  }
  const w = num(VIEW_DOC.size.w, 76), h = num(VIEW_DOC.size.h, 100), pad = Math.max(w, h) * 0.1, back = backView();
  svg.setAttribute('viewBox', `${-w / 2 - pad} ${-h / 2 - pad} ${w + pad * 2} ${h + pad * 2}`);
  const g = [];
  const parts = VIEW_MODEL.parts.filter(p => layerVisible(p.key));
  const base = parts.find(p => p.key === 'base');
  g.push(`<g ${back ? 'transform="scale(-1 1)"' : ''}>`);
  if (base) g.push(`<path class="v2base" d="${gPathD(back ? base.slabs[0].paths : base.slabs[base.slabs.length - 1].paths)}" fill="${slotColor(base.slot)}"/>`);
  if (!back) for (const e of VIEW_MODEL.engraved) g.push(`<path class="v2cut" d="${gPathD(e.paths)}"/>`);
  for (const p of parts) if (p.key !== 'base' && (back ? p.side === 'bottom' : p.side !== 'bottom')) g.push(`<path class="v2part" data-part="${p.key}" d="${gPathD(p.paths)}" fill="${slotColor(p.slot)}"/>`);
  g.push(`<path class="v2edge" d="${gPathD(VIEW_MODEL.outline)}"/></g>`);
  const R = VIEW_MODEL.guides, box = (r, c, extra = '') => r ? `<rect class="v2guide ${c}" x="${r.x0}" y="${-r.y1}" width="${Math.max(0, r.w)}" height="${Math.max(0, r.h)}" ${extra}/>` : '';
  if (PREFS.guides && !back) g.push(box(R.inner, 'in'), box(R.pattern, 'pat'));
  if (!back && VIEW_DOC.kind===L.kind) for (const gi of R.items || []) {
    const sel = SEL2D && SEL2D.ri === gi.ri && SEL2D.ii === gi.ii, r = gi.rect, hs = Math.max(w, h) * 0.022;
    g.push(`<g class="v2item${sel ? ' sel' : ''}" data-ri="${gi.ri}" data-ii="${gi.ii}" transform="${itemTransform(gi)}">`);
    if (PREFS.guides || sel) g.push(box(r, { symbol: 'sym', text: 'txt', mana: 'mana', grid: 'sym' }[gi.kind]));
    g.push(`<rect class="v2hit" x="${r.x0}" y="${-r.y1}" width="${Math.max(0.5, r.w)}" height="${Math.max(0.5, r.h)}"/>`);
    if (sel) g.push(`<rect class="v2h scale" data-h="scale" x="${r.x1 - hs / 2}" y="${-r.y0 - hs / 2}" width="${hs}" height="${hs}"/><line class="v2hl" x1="${r.cx}" y1="${-r.y1}" x2="${r.cx}" y2="${-r.y1 - hs * 2}"/><circle class="v2h rot" data-h="rot" cx="${r.cx}" cy="${-r.y1 - hs * 2}" r="${hs * 0.6}"/>`);
    g.push('</g>');
  }
  // dimensions
  const dy = h / 2 + pad * 0.55, dx = w / 2 + pad * 0.55;
  g.push(`<g class="v2dim"><line x1="${-w / 2}" y1="${dy}" x2="${w / 2}" y2="${dy}"/><text x="0" y="${dy - 1}" font-size="${pad * 0.32}">${r2(w)} mm${back ? ', back' : ''}</text>`);
  g.push(`<line x1="${dx}" y1="${-h / 2}" x2="${dx}" y2="${h / 2}"/><text x="${dx - 1}" y="0" font-size="${pad * 0.32}" transform="rotate(-90 ${dx - 1} 0)">${r2(h)} mm</text></g>`);
  svg.innerHTML = g.join('');
  const st = $('#sidetabs'); if (st) { st.classList.toggle('hidden', VIEW_DOC.kind !== 'divider'); $$('#sidetabs [data-side]').forEach(b => b.classList.toggle('on', b.dataset.side === (back ? 'back' : 'front'))); }
}
// the item picked in the 2D layout is shown in the Contents and layout section
function showPickedItem() {
  if (propertyTab() !== L.kind || PROPERTY.open[L.kind] !== 'layout' || PROPERTY.query) openProperties(L.kind, 'layout', { keepView: true });
  propsEl.querySelector(`#rows [data-ri="${SEL2D.ri}"] [data-ii="${SEL2D.ii}"]`)?.scrollIntoView({ block: 'nearest' });
}
const selItem = () => SEL2D && L.arr.rows[SEL2D.ri] ? L.arr.rows[SEL2D.ri].items[SEL2D.ii] || null : null;
function svgPoint(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: -q.y }; }
function setItemPos(ri, ii, o) {
  posCommit(() => { const it = L.arr.rows[ri].items[ii]; for (const k of ['x', 'y', 'scale', 'rot']) if (o[k] !== undefined) it[k] = k === 'scale' ? Math.round(clamp(o[k], 5, 1000)) : Math.round(o[k] * 100) / 100; });
}
$('#view2d').addEventListener('pointerdown', e => {
  const svg = $('#view2d'), gEl = e.target.closest('.v2item');
  if (!gEl || e.button !== 0) { if (SEL2D) { SEL2D = null; draw2D(); } return; }
  const ri = +gEl.dataset.ri, ii = +gEl.dataset.ii, gi = MODEL.guides.items.find(x => x.ri === ri && x.ii === ii); if (!gi) return;
  e.preventDefault(); svg.setPointerCapture(e.pointerId);
  const was = SEL2D && SEL2D.ri === ri && SEL2D.ii === ii; SEL2D = { ri, ii }; showPickedItem();
  const mode = e.target.dataset.h || 'move', p0 = svgPoint(svg, e), c = { x: gi.rect.cx + gi.x, y: gi.rect.cy + gi.y };
  const ang = p => Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI, d0 = Math.hypot(p0.x - c.x, p0.y - c.y) || 1, a0 = ang(p0);
  let cur = null;
  if (!was) draw2D();
  const grp = () => $(`#view2d .v2item[data-ri="${ri}"][data-ii="${ii}"]`);
  const mv = ev => {
    const p = svgPoint(svg, ev);
    if (mode === 'move') cur = { x: gi.x + p.x - p0.x, y: gi.y + p.y - p0.y };
    else if (mode === 'scale') cur = { scale: gi.scale * Math.hypot(p.x - c.x, p.y - c.y) / d0 };
    else { let r = gi.rot - (ang(p) - a0); if (ev.shiftKey) r = Math.round(r / 15) * 15; cur = { rot: ((r % 360) + 540) % 360 - 180 }; }
    const el = grp(); if (el) el.setAttribute('transform', itemTransform(gi, cur));
  };
  const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up); if (cur) setItemPos(ri, ii, cur); };
  svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
});
// arrow keys move the picked item by 0.1 mm (1 mm with Shift); Delete removes it; Esc lets go of it
document.addEventListener('keydown', e => {
  if (!SEL2D || !VIEW_DOC || VIEW_DOC.kind!==L.kind || $('#dlg').open || PREFS.view === '3d') return;
  const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;
  const it = selItem(); if (!it) { SEL2D = null; return; }
  const st = e.shiftKey ? 1 : 0.1, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[e.key];
  if (mv) { e.preventDefault(); e.stopImmediatePropagation(); setItemPos(SEL2D.ri, SEL2D.ii, { x: num(it.x, 0) + mv[0], y: num(it.y, 0) + mv[1] }); return; }
  if (e.key === 'Delete') { e.preventDefault(); const { ri, ii } = SEL2D; SEL2D = null; rowsCommit(() => { const r = L.arr.rows[ri]; r.items.splice(ii, 1); if (!r.items.length) L.arr.rows.splice(ri, 1); }); flash('Item removed'); return; }
  if (e.key === 'Escape') { SEL2D = null; draw2D(); }
}, true);

// ---------- 3D ----------
const V3 = { renderer: null, scene: null, camera: null, controls: null, group: null, fitted: '' };
const VIEW_CUBE_FACES = [
  ['front', 'Front', [0, -1, 0]], ['back', 'Back', [0, 1, 0]],
  ['left', 'Left', [-1, 0, 0]], ['right', 'Right', [1, 0, 0]],
  ['top', 'Top', [0, 0, 1]], ['bottom', 'Bottom', [0, 0, -1]]
];
function addViewCube(host) {
  const nav = document.createElement('div');
  nav.className = 'view-cube-nav';
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '3D orientation');
  nav.innerHTML = `<div class="view-cube-stage"><div class="view-cube">${VIEW_CUBE_FACES.map(
    ([id, name]) => `<button type="button" data-cube-view="${id}">${name}</button>`
  ).join('')}</div></div><div class="view-cube-actions">
    <button type="button" class="btn small" data-cube-view="iso" aria-label="Isometric">Iso</button>
    <button type="button" class="btn small" data-cube-view="fit" title="Fit and reset view">Fit</button>
  </div>`;
  nav.addEventListener('click', event => {
    const view = event.target.dataset.cubeView;
    if (view === 'fit') { fit3D(); return; }
    const direction = view === 'iso' ? [1, -1, 1] : VIEW_CUBE_FACES.find(([id]) => id === view)?.[2];
    if (!direction) return;
    const { camera, controls } = V3;
    const distance = camera.position.distanceTo(controls.target);
    V3.moved = true;
    camera.position.copy(new THREE.Vector3(...direction).setLength(distance).add(controls.target));
    controls.update();
    paint3D();
  });
  host.appendChild(nav);
  V3.cube = nav.querySelector('.view-cube');
}
function updateViewCube() {
  // The cube uses screen-aligned CSS axes, with its front facing world -Y.
  const camera = V3.camera;
  const columns = [[1,0,0], [0,0,-1], [0,-1,0]].flatMap(axis => {
    const local = new THREE.Vector3(...axis).transformDirection(camera.matrixWorldInverse);
    return [local.x, -local.y, local.z, 0];
  });
  V3.cube.style.transform = `matrix3d(${[...columns, 0, 0, 0, 1].join(',')})`;
}
function init3D() {
  const host = $('#view3d'); if (V3.renderer || !host) return;
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); } catch (e) { host.innerHTML = '<div class="v3msg">The 3D preview needs WebGL, which this browser does not offer. The 2D layout and the exports still work.</div>'; return; }
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  host.appendChild(r.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 5000); cam.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.75));
  const d1 = new THREE.DirectionalLight(0xffffff, 0.7); d1.position.set(-60, -80, 160); scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xffffff, 0.3); d2.position.set(90, 60, 80); scene.add(d2);
  const group = new THREE.Group(); scene.add(group);
  const controls = new THREE.OrbitControls(cam, r.domElement); controls.enableDamping = false; controls.addEventListener('change', () => paint3D());
  Object.assign(V3, { renderer: r, scene, camera: cam, controls, group });
  addViewCube(host);
  controls.addEventListener('start', () => { V3.moved = true; });
  // keep the label in view when the pane changes size, unless the view was turned or moved by hand
  new ResizeObserver(() => { size3D(); if (V3.fitted && !V3.moved) fit3D(); else paint3D(); }).observe(host);
  size3D();
}
function size3D() { const host = $('#view3d'); if (!V3.renderer || !host) return; const w = host.clientWidth || 10, h = host.clientHeight || 10; V3.renderer.setSize(w, h); V3.camera.aspect = w / h; V3.camera.updateProjectionMatrix(); }
function paint3D() {
  if (!V3.renderer) return;
  const started = GEOMETRY_DIAGNOSTICS ? performance.now() : 0;
  V3.scene.background = new THREE.Color(surfaceDark() ? PREFS.surfaceDark : PREFS.surfaceLight);
  V3.renderer.render(V3.scene, V3.camera); updateViewCube();
  if (GEOMETRY_DIAGNOSTICS) {
    const previous = GEOMETRY_DIAGNOSTICS.lastRenderAt;
    GEOMETRY_DIAGNOSTICS.frameIntervalMs = previous === null ? null : started - previous;
    GEOMETRY_DIAGNOSTICS.lastRenderAt = started;
    GEOMETRY_DIAGNOSTICS.lastRenderMs = performance.now() - started;
    GEOMETRY_DIAGNOSTICS.renders++;
  }
}
let previewGeometries = new Map(), previewIndexed = null;
if (GEOMETRY_DIAGNOSTICS) {
  window.forgeGeometryDiagnostics = {
    snapshot() {
      const printable = MODEL?.kind === 'drawers' ? MODEL.meshes : MESHES;
      const components = printable.map(mesh => ({
        key: mesh.key, role: mesh.role || 'part', triangles: mesh.idx.length / 3, vertices: mesh.pos.length / 3
      }));
      const buffers = new Set();
      for (const mesh of printable) { buffers.add(mesh.pos.buffer); buffers.add(mesh.idx.buffer); }
      let geometryBytes = 0;
      for (const geometry of new Set(previewGeometries.values())) {
        for (const attribute of Object.values(geometry.attributes)) geometryBytes += attribute.array.byteLength;
        if (geometry.index) geometryBytes += geometry.index.array.byteLength;
      }
      const renderer = V3.renderer;
      const interval = GEOMETRY_DIAGNOSTICS.frameIntervalMs;
      const active = GEOMETRY_DIAGNOSTICS.lastRenderAt !== null && performance.now() - GEOMETRY_DIAGNOSTICS.lastRenderAt <= 250;
      return {
        printable: { components, triangles: components.reduce((sum, item) => sum + item.triangles, 0),
          vertices: components.reduce((sum, item) => sum + item.vertices, 0),
          uniqueBufferBytes: [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0) },
        renderer: renderer ? {
          drawCalls: renderer.info.render.calls, trianglesSubmittedLastFrame: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
          materials: new Set(V3.group.children.map(child => child.material)).size,
          estimatedGeometryAttributeBytes: geometryBytes
        } : null,
        memory: { jsHeapBytes: performance.memory?.usedJSHeapSize ?? null, gpuBytes: null },
        render: { count: GEOMETRY_DIAGNOSTICS.renders, lastCpuMs: GEOMETRY_DIAGNOSTICS.lastRenderMs,
          recentPaintRateEstimate: active && interval > 0 && interval <= 250 ? 1000 / interval : null },
        caches: clone(GEOMETRY_DIAGNOSTICS.caches), timings: clone(GEOMETRY_DIAGNOSTICS.timings)
      };
    },
    reset() {
      Object.assign(GEOMETRY_DIAGNOSTICS, { caches: {}, timings: {}, renders: 0,
        lastRenderMs: null, lastRenderAt: null, frameIntervalMs: null });
    }
  };
}
function supportsIndexedPreview(renderer) {
  return renderer.capabilities.isWebGL2 ||
    (renderer.extensions.has('OES_standard_derivatives') && renderer.extensions.has('OES_element_index_uint'));
}
const SHARED_PREVIEW_GEOMETRIES = new WeakMap();
function sharedPreviewGeometry(mesh) {
  const source = mesh.previewSource || mesh, shared = DRAWER_PREVIEW_TEMPLATES.get(source);
  if (!shared || source.pos !== shared.pos || source.idx !== shared.idx || mesh.idx !== source.idx ||
      mesh.pos.length !== shared.template.pos.length) return null;
  const cached = SHARED_PREVIEW_GEOMETRIES.get(mesh);
  if (cached && cached.pos === mesh.pos) return cached;
  const previewOffset = mesh.previewOffset || [0,0,0];
  const offset = shared.offset.map((value, axis) => value + previewOffset[axis]);
  for (let i=0;i<mesh.pos.length;i++) {
    if (Math.abs(Math.fround(shared.template.pos[i] + Math.fround(offset[i%3])) - mesh.pos[i]) > 0.0001) return null;
  }
  const result = { template:shared.template, offset, pos:mesh.pos };
  SHARED_PREVIEW_GEOMETRIES.set(mesh, result);
  return result;
}
function draw3D() {
  init3D(); if (!V3.renderer) return;
  const indexedPreview = supportsIndexedPreview(V3.renderer);
  if (previewIndexed !== null && previewIndexed !== indexedPreview) {
    for (const geometry of new Set(previewGeometries.values())) geometry.dispose();
    previewGeometries = new Map();
  }
  previewIndexed = indexedPreview;
  const previous = new Map();
  for (const child of V3.group.children) {
    const mesh = child.userData.previewMesh;
    if (!previous.has(mesh)) previous.set(mesh, []);
    previous.get(mesh).push(child);
  }
  const geometries = new Map();
  for (const m of VIEW_MESHES) {
    const layer=previewLayerKey(m);
    if (!layerVisible(layer)) continue;
    const surface = m.cardSurface?.replace('-film','');
    const transparency = m.cardSurface === 'sleeve-film' ? 0.16 : m.cardSurface === 'toploader-film' ? 0.08/0.45 : 1;
    const groupOpacity = VIEW_DOC?.kind === 'drawers' ? drawerGroupOpacity(m) : 1;
    const opacity = groupOpacity * layerOpacity(layer) * (surface ? VIEW_DOC.drawers[surface+'Opacity']/100 * transparency : 1);
    if (surface && opacity <= 0) continue;
    const shared = sharedPreviewGeometry(m), geometryKey = shared ? shared.template : m;
    let ng = geometries.get(geometryKey) || previewGeometries.get(geometryKey);
    if (!ng) {
      const geo = new THREE.BufferGeometry();
      const source = shared ? shared.template : m;
      geo.setAttribute('position', new THREE.BufferAttribute(source.pos, 3));
      geo.setIndex(new THREE.BufferAttribute(source.idx, 1));
      if (indexedPreview) ng = geo;
      else {
        ng = geo.toNonIndexed();
        ng.computeVertexNormals();
        geo.dispose();
      }
    }
    geometries.set(geometryKey, ng);
    let texture=null;
    if(m.cardSurface==='card' && VIEW_DOC?.kind==='drawers' && VIEW_DOC.drawers.cardImage) {
      const image = DRAWER_CARD_IMAGES.find(item => item.id === VIEW_DOC.drawers.cardImage);
      if(image) {
        if(!CARD_TEXTURES.has(image.id)) {
          CARD_TEXTURES.set(image.id,null);
          new THREE.TextureLoader().load(image.url,tex=>{CARD_TEXTURES.set(image.id,tex);draw3D();},undefined,()=>{CARD_TEXTURES.delete(image.id);flash('Could not load the card preview image.');});
        }
        texture=CARD_TEXTURES.get(image.id);
        if(texture && !ng.getAttribute('uv')) {
          const b=meshBounds([m]), p=ng.getAttribute('position'), uv=[];
          const horizontal = VIEW_DOC.drawers.orientation === 'horizontal';
          for (let i=0; i<p.count; i++) {
            const u=(p.getX(i)-b.x0)/(b.x1-b.x0), v=(p.getZ(i)-b.z0)/(b.z1-b.z0);
            if (horizontal) uv.push(v,1-u);
            else uv.push(u,v);
          }
          ng.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
        }
      }
    }
    const cardColor = m.cardSurface === 'card' ? (texture?'#ffffff':'#bd9b67')
      : m.cardSurface === 'sleeve' ? VIEW_DOC.drawers.sleeveColor : m.cardSurface === 'sleeve-film' ? '#ffffff' : '#cbddeb';
    const options = { color: new THREE.Color(m.role==='magnet-preview'?'#b9c9d4':m.role==='cavity-preview'?'#ff3030':m.role==='shelf-preview'?'#d9d2c4':m.role==='card-preview'?cardColor:m.color||slotColor(m.slot)), map:texture, roughness: 0.62, metalness: m.role==='magnet-preview' ? 0.65 : 0.05, flatShading:indexedPreview, transparent:opacity<1, opacity, depthWrite:opacity>=1, polygonOffset:m.role==='handle', polygonOffsetFactor:-1, polygonOffsetUnits:-1 };
    const candidates = previous.get(m);
    const mesh = candidates?.shift();
    if (mesh) {
      const material = mesh.material;
      const needsUpdate = material.map !== options.map || material.transparent !== options.transparent ||
        material.flatShading !== options.flatShading;
      material.setValues(options);
      if (needsUpdate) material.needsUpdate = true;
      mesh.userData.key = m.key;
      mesh.geometry = ng;
      mesh.userData.previewShared = !!shared;
      mesh.position.fromArray(shared ? shared.offset : [0,0,0]);
    } else {
      const child = new THREE.Mesh(ng, new THREE.MeshStandardMaterial(options));
      child.userData.key = m.key;
      child.userData.previewMesh = m;
      child.userData.previewSource = m.previewSource || m;
      child.userData.previewOffset = m.previewOffset || [0,0,0];
      child.userData.previewShared = !!shared;
      child.position.fromArray(shared ? shared.offset : [0,0,0]);
      V3.group.add(child);
    }
  }
  for (const children of previous.values()) for (const child of children) {
    V3.group.remove(child);
    child.material.dispose();
  }
  for (const [mesh, geometry] of previewGeometries) {
    if (!geometries.has(mesh)) geometry.dispose();
  }
  previewGeometries = geometries;
  tintOpenPart();
  const key = workViewKind();
  if (V3.fitted !== key) { fit3D(); V3.fitted = key; }
  paint3D();
}
function fit3D() {
  if (!V3.camera || !VIEW_DOC || !VIEW_MESHES.length) return;
  const bounds = VIEW_DOC.kind === 'drawers' ? meshBounds(VIEW_MESHES.filter(m => m.role !== 'shelf-preview' || layerVisible('preview-shelf'))) : null;
  const w = bounds ? bounds.x1-bounds.x0 : num(VIEW_DOC.size.w,76), h = bounds ? bounds.y1-bounds.y0 : num(VIEW_DOC.size.h,100);
  const r = Math.hypot(w,h,bounds ? bounds.z1-bounds.z0 : 0)/2+2;
  const vf = V3.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * V3.camera.aspect);
  const d = r / Math.sin(Math.min(vf, hf)) * 1.05, dir = (VIEW_MODEL?.kind === 'wood' ? new THREE.Vector3(0.5, -1, 0.45) : new THREE.Vector3(0.12, -0.58, 0.8)).normalize();
  const center = bounds ? new THREE.Vector3((bounds.x0+bounds.x1)/2,(bounds.y0+bounds.y1)/2,(bounds.z0+bounds.z1)/2) : new THREE.Vector3();
  V3.moved = false; V3.camera.position.copy(dir.multiplyScalar(d).add(center)); V3.controls.target.copy(center); V3.camera.lookAt(center); V3.controls.update(); paint3D();
}
async function focusDrawerLabel(index) {
  if (pendingBuild || building) { flash('Wait for the drawer preview to finish building.'); return; }
  if (BUILD_ERR || !MODEL) { flash(BUILD_ERR || 'The drawer preview is unavailable.'); return; }
  if(workViewKind()!=='assembly') { setWorkView('assembly'); clearTimeout(buildTimer); await runBuild(); }
  if(pendingBuild) { flash('Wait for the drawer preview to finish building.'); return; }
  if(VIEW_ERR) { flash(VIEW_ERR); return; }
  const prefix=`label-${index+1}-`, labels=VIEW_MESHES.filter(m=>m.key.startsWith(prefix));
  if (!labels.length) { flash('Choose a label for this drawer and enable its label attachment first.'); return; }
  init3D();
  if (!V3.renderer) { flash('The 3D preview needs WebGL.'); return; }
  for (const m of VIEW_MESHES) if (m.key.startsWith(prefix) || [`holder-${index+1}`,`front-${index+1}`,`drawer-${index+1}`].includes(m.key)) LAYERS_OFF.delete(m.key);
  setView('3d'); size3D(); draw3D(); renderPartToggles();
  const holder=VIEW_MESHES.filter(m=>m.key===`holder-${index+1}`), b=meshBounds(holder.length?holder:labels), lb=meshBounds(labels);
  const vf=V3.camera.fov*Math.PI/360, hf=Math.atan(Math.tan(vf)*V3.camera.aspect);
  const distance=1.2*Math.max((b.x1-b.x0)/2/Math.tan(hf),(b.z1-b.z0)/2/Math.tan(vf))+Math.max(0,lb.y1-b.y0);
  const center=new THREE.Vector3((b.x0+b.x1)/2,lb.y0,(b.z0+b.z1)/2);
  V3.moved=true; V3.controls.target.copy(center); V3.camera.position.set(center.x,center.y-distance,center.z);
  V3.camera.lookAt(center); V3.controls.update(); paint3D();
}
// a PNG of the 3D view, for previews in exports
function snapshotPNG(size = 512) {
  if (!V3.renderer || !VIEW_DOC || VIEW_DOC.kind!==L.kind) return null;
  tintOpenPart(false); paint3D();
  const picture = new Promise(res => V3.renderer.domElement.toBlob(b => res(b), 'image/png'));
  paintOpenPart();
  return picture;
}
// the entries of the Model visibility list: printed parts, then preview-only items
function partToggleItems() {
  const items=new Map();
  if(!VIEW_MODEL) return items;
  const visibleKeys=new Set(VIEW_MESHES.map(m=>m.key));
  for(const p of VIEW_MODEL.parts) if(visibleKeys.has(p.key) && !items.has(p.key)) items.set(p.key, {
    name: p.role === 'holder' ? `Label Holder ${p.name.split(' ').at(-1)}`
      : p.role === 'handle' ? `Pull handle ${p.name.split(' ').at(-1)}` : p.name,
    color: p.color || slotColor(p.slot)
  });
  if(VIEW_MODEL.kind==='drawers' && VIEW_DOC.kind==='drawers') {
    if(VIEW_DOC.drawers.magnetCount) { items.set('preview-magnets',{name:'Preview magnets',color:'#b9c9d4'});items.set('preview-cavities',{name:'Magnet cavities',color:'#ff3030'}); }
    items.set('preview-cards',{name:'Preview cards',color:'#bd9b67'});
    for (const [key,name] of Object.entries(CARD_PREVIEW_LAYERS)) items.set(key,{name});
  }
  return items;
}
// the switch for the shelf around the drawers
function shelfPreviewControl() {
  if (VIEW_DOC?.kind !== 'drawers' || workViewKind() !== 'assembly') return '';
  const shelf = drawerShelf(VIEW_DOC.drawers);
  return `<details open data-tree-key="preview:shelf"><summary>Shelf</summary>${shelf ? `<div class="part-control"><label><input type="checkbox" data-layer="preview-shelf" ${layerVisible('preview-shelf') ? 'checked' : ''}>Show on shelf</label>${`<label>Opacity <input type="range" min="0" max="100" step="1" data-opacity="preview-shelf" value="${Math.round((LAYER_OPACITY.get('preview-shelf') ?? 0.35)*100)}" aria-label="Shelf opacity"></label>`}</div><div class="note">${esc(shelf.name)}. The shelf is not exported.</div>` : '<div class="note">Choose a shelf under Assembly, Size and layout, to see your drawers on it.</div>'}</details>`;
}
function previewViewControls() {
  return `<details open data-tree-key="preview:view"><summary>View</summary><div class="part-control"><label title="G"><input type="checkbox" id="preview-guides" ${PREFS.guides ? 'checked' : ''}>Layout guides in the 2D layout</label></div><div class="btnrow"><button class="btn small" type="button" data-act="surfaceColors">Background colors...</button></div></details>`;
}
function renderPartToggles() {
  const el = $('#parttoggles'); if (!el) return;
  if($('#preview-options').classList.contains('hidden')) return;
  rememberPropertyDetails($('#preview-options'));
  const active=document.activeElement, focus=active&&el.contains(active)?active.dataset.p||active.id:'';
  const items=VIEW_MODEL ? partToggleItems() : new Map();
  const opacityControl = (key, name) => `<label>Opacity <input type="range" min="0" max="100" step="1" data-opacity="${esc(key)}" value="${Math.round((LAYER_OPACITY.get(key) ?? 1)*100)}" aria-label="${esc(name)} opacity"></label>`;
  const groups = new Map(), drawers = new Map(), rows = [];
  for (const [key, part] of items) {
    if (key === 'preview-cards') {
      const children = Object.entries(CARD_PREVIEW_LAYERS).map(([layer,name]) =>
        `<div class="part-control"><label><input type="checkbox" data-layer="${layer}" ${LAYERS_OFF.has(layer) ? '' : 'checked'}>${esc(name)}</label></div>`);
      rows.push({key,name:part.name,children});
      continue;
    }
    if (Object.hasOwn(CARD_PREVIEW_LAYERS,key)) continue;
    const index = VIEW_DOC?.kind === 'drawers' ? drawerPartIndex(key) : null;
    if (index && !drawers.has(index)) {
      const drawer = { key: `drawer-parts-${index}`, name: `Drawer ${previewDrawerKey(VIEW_DOC.drawers, Number(index)-1)}`, children: [], drawer: true };
      drawers.set(index, drawer);
      rows.push(drawer);
    }
    const bucket = index ? drawers.get(index).children : rows;
    const group = partLayerGroup(key);
    const name = key === `drawer-${index}` ? 'Tray' : group && (key === 'base' || /-base$/.test(key)) ? 'Base' : part.name;
    const opacityName = name === 'Tray' ? `${part.name} tray` : part.name;
    const partRow = `<div class="part-control"><label><input type="checkbox" data-layer="${esc(key)}" ${LAYERS_OFF.has(key) || (!group && !layerVisible(key)) ? '' : 'checked'}><i style="background:${part.color}"></i>${esc(name)}</label>${opacityControl(key, opacityName)}</div>`;
    if (!group) { bucket.push(partRow); continue; }
    if (!groups.has(group)) {
      const name = group === 'divider-preview' ? 'Divider' : `Divider ${part.name.split(' ').at(-1)}`;
      groups.set(group, {key: group, name, children: []});
      bucket.push(groups.get(group));
    }
    groups.get(group).children.push(partRow);
  }
  const renderRow = row => {
    if (typeof row === 'string') return row;
    if (row.drawer) return `<div class="drawer-part-row"><details class="part-group drawer-part-group" data-pos="${esc(row.key)}" open><summary>${esc(row.name)}</summary>${row.children.map(renderRow).join('')}</details>${opacityControl(row.key, row.name)}</div>`;
    const {key} = row;
    return `<div class="part-group"><div class="part-control"><label><input type="checkbox" data-layer="${esc(key)}" ${layerVisible(key) ? 'checked' : ''}>${esc(row.name)}</label>${opacityControl(key, row.name)}</div><details data-pos="parts:${esc(key)}"><summary>${esc(row.name)} parts</summary>${row.children.join('')}</details></div>`;
  };
  const list = rows.map(renderRow).join('');
  el.innerHTML = previewViewControls() + (!VIEW_MODEL ? '' : shelfPreviewControl() + (VIEW_MODEL.kind === 'wood' ? woodPreviewControls() : previewPositionControls() + cardPreviewFields()) + '<details open data-tree-key="preview:visibility"><summary>Model visibility</summary><div class="btnrow"><button class="btn small" type="button" data-layers="show">Show all</button><button class="btn small" type="button" data-layers="hide">Hide all</button></div>' + list + '</details>');
  syncPropertyTree($('#preview-options'));
  if(focus) [...el.querySelectorAll('[data-p], [id]')].find(x=>(x.dataset.p||x.id)===focus)?.focus();
}
// show or hide entries of the Model visibility list; hiding never changes opacity
function setLayerVisible(key,on) {
  if(key==='preview-shelf') { PREFS.showShelf=on; savePrefs(); V3.fitted=''; }
  else if(key==='preview-magnets') MAGNET_VISIBILITY=on; else if(on) LAYERS_OFF.delete(key); else LAYERS_OFF.add(key);
}
function showLayers(mode,key) {
  const keys=[...partToggleItems().keys()];
  if (mode === 'hideone') setLayerVisible(key, false);
  else {
    const parent = mode === 'only' ? partLayerGroup(key) : null;
    for (const group of new Set(keys.map(partLayerGroup).filter(Boolean))) {
      setLayerVisible(group, mode === 'show' || (mode === 'only' && (group === key || group === parent)));
    }
    for (const k of keys) setLayerVisible(k, mode === 'show' || (mode === 'only' && (k === key || k === parent || partLayerGroup(k) === key)));
  }
  draw2D(); draw3D(); renderPartToggles();
}
const PREVIEW_LAYERS=['preview-shelf','preview-magnets','preview-cavities','preview-cards',...Object.keys(CARD_PREVIEW_LAYERS)];
// the setting behind a part's color: where it lives and what the menu calls it, or null for preview-only parts
function partColorTarget(key) {
  if(!VIEW_MODEL || !VIEW_DOC || PREVIEW_LAYERS.includes(key)) return null;
  const part=VIEW_MODEL.parts.find(p=>p.key===key); if(!part || part.role==='wood') return null;
  const kind=VIEW_DOC.kind;
  if(kind!=='drawers') return labelPartColorTarget(kind,null,key.replace(/_b$/,''),part.slot);
  if(part.role==='housing') return {kind:'drawers',label:'Housing color',slot:part.slot,apply:(d,s)=>{d.drawers.housingSlot=s;}};
  if(['tray','front','holder','stop-peg'].includes(part.role)) return {kind:'drawers',label:'Drawer color (all drawers)',slot:part.slot,apply:(d,s)=>{d.drawers.drawerSlot=s;}};
  if(part.role==='handle') return {kind:'drawers',label:'Handle color (all handles)',slot:part.slot,apply:(d,s)=>{d.drawers.handleSlot=s;}};
  let m=key.match(/^label-(\d+)-(.+)$/);
  if(m) { const sel=VIEW_DOC.drawers.labels[Number(m[1])-1]; if(!sel) return null;
    if(!sel.label) return Object.assign(labelPartColorTarget('label',null,m[2].replace(/_b$/,''),part.slot),{pid:sel.labelId});
    if(sel.label) return labelPartColorTarget('drawers',d=>d.drawers.labels[Number(m[1])-1].label,m[2].replace(/_b$/,''),part.slot); }
  m=key.match(/^divider-(\d+)-(.+)$/);
  if(m) return labelPartColorTarget('divider',null,m[2].replace(/_b$/,''),part.slot);
  return null;
}
// a label or divider part: base, its own symbol and fill, another symbol or grid item, text by slot, mana by slot
function labelPartColorTarget(kind,pick,key,old) {
  const doc=d=>pick?pick(d):d, items=l=>l.arr.rows.flatMap(r=>r.items);
  const describe=key==='base'?'Base color':/^(symbol|sym_|grid_)/.test(key)?'Symbol color':/^text/.test(key)?'Text color':/^mana/.test(key)?'Mana color':'Color';
  const apply=(d,s)=>{
    const l=doc(d); let m;
    if(key==='base') l.base.slot=s;
    else if(key==='symbol') l.symbol.slot=s;
    else if(key==='symbol2') l.symbol.slot2=s;
    else if((m=key.match(/^(?:sym|grid)_(\d+)_(\d+)(_2)?$/))) l.arr.rows[Number(m[1])].items[Number(m[2])][m[3]?'slot2':'slot']=s;
    else if(/^text/.test(key)) { for(const it of items(l)) if(it.t==='text'&&(it.slot||l.text.slot)===old) it.slot=s; if(l.text.slot===old) l.text.slot=s; }
    else if((m=key.match(/^mana_s(\d+)$/))) { for(const it of items(l)) if(it.t==='mana') for(const sym of it.syms) if(sym.slot===Number(m[1])) sym.slot=s; }
  };
  return {kind,label:describe,slot:old,apply};
}
// applies a color change to the design that owns the setting, with an undo step in that design
function setPartColor(key,slot) {
  const target=partColorTarget(key); if(!target) return;
  const tab=target.pid?designById(target.kind,target.pid):PROJECT&&PROJECT.tabs[target.kind];
  if(L.kind===target.kind&&(!tab||PROJECT.tabs[target.kind]===tab)) commit(()=>target.apply(L,slot));
  else { const updated=clone(designDoc(target.kind,tab)); target.apply(updated,slot); applyProjectFits([{kind:target.kind,tab,updated}]); projectChanged(); render(); scheduleAutosave(); }
  flash(`${target.label} set to slot ${slot}.`);
}
// the right-click menu for a part, from the visibility list or the 3D view; key null for empty space
function openPartMenu(key,x,y) {
  closeMenus();
  const dd=$('#dropdown'), name=key&&(partToggleItems().get(key)||{}).name, target=key&&partColorTarget(key);
  const row=(act,label)=>menuRow(label,`data-part-act="${act}"`);
  dd.innerHTML=(key?`<div class="ddhead">${esc(name||key)}</div>`+row('only','Show only')+row('show','Show all')+row('hideone','Hide'):row('show','Show all'))+
    (target?`<div class="ddsep"></div><div class="ddhead">${esc(target.label)}</div><div class="swatches">${palette().map((c,i)=>`<button type="button" class="swatch${i+1===target.slot?' on':''}" data-part-slot="${i+1}" title="Slot ${i+1}" style="background:${esc(c.color||c)}"><span>${i+1}</span></button>`).join('')}</div>`:'');
  dd.dataset.partKey=key||''; dd.classList.remove('hidden');
  dd.style.left=Math.max(4,Math.min(x,window.innerWidth-dd.offsetWidth-4))+'px'; dd.style.top=Math.max(4,Math.min(y,window.innerHeight-dd.offsetHeight-4))+'px';
}
$('#dropdown').addEventListener('click',e=>{
  const dd=$('#dropdown'), key=dd.dataset.partKey||null, act=e.target.closest('[data-part-act]'), slot=e.target.closest('[data-part-slot]');
  if(act) { closeMenus(); showLayers(act.dataset.partAct,key); }
  else if(slot) { closeMenus(); setPartColor(key,Number(slot.dataset.partSlot)); }
});
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&$('#dropdown').dataset.partKey!==undefined) closeMenus(); });
// the part under the pointer in the 3D view: the nearest visible, not fully transparent mesh
function pickPart3D(x,y) {
  if(!V3.renderer||!V3.camera) return null;
  const r=V3.renderer.domElement.getBoundingClientRect(), ray=new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1),V3.camera);
  const hit=ray.intersectObjects(V3.group.children,false).find(h=>h.object.visible&&h.object.material.opacity>0.001);
  if(!hit) return null;
  const mesh=hit.object.userData.previewSource || VIEW_MESHES.find(m=>m.key===hit.object.userData.key);
  return mesh?previewLayerKey(mesh):hit.object.userData.key;
}
// right-click a part (a click, not a right-drag that pans the camera) or a row of the visibility list
let RIGHT_DOWN=null;
$('#view3d').addEventListener('pointerdown',e=>{ if(e.button===2) RIGHT_DOWN=[e.clientX,e.clientY]; },true);
// click a part (without dragging the view) to open its settings
let LEFT_DOWN=null;
$('#view3d').addEventListener('pointerdown',e=>{ LEFT_DOWN=e.button===0&&e.target===V3.renderer?.domElement&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey?[e.clientX,e.clientY]:null; },true);
document.addEventListener('pointerup',e=>{
  const from=LEFT_DOWN; LEFT_DOWN=null;
  if(!from||e.button!==0||Math.hypot(e.clientX-from[0],e.clientY-from[1])>4) return;
  openPartSettings(pickPart3D(e.clientX,e.clientY));
},true);
document.addEventListener('pointercancel',()=>{ LEFT_DOWN=null; },true);
// the parts of the drawer system that the open section changes are tinted, on screen only
function partInSection(mesh) {
  const tab=propertyTab(), section=PROPERTY.open[tab], key=mesh.key, role=mesh.role;
  if(!section || VIEW_DOC?.kind!=='drawers' || role==='wood') return false;
  if(tab==='assembly') return section!=='printer' && (role==='housing' || (section==='stops' && role==='stop-peg'));
  if(tab==='divider') return key.startsWith('divider-');
  if(tab==='label') { const m=key.match(/^label-(\d+)-/), used=m&&VIEW_DOC.drawers.labels[Number(m[1])-1]; return !!used && used.labelId===PROJECT.tabs.label?.pid; }
  if(section==='magnets') return role==='magnet-preview';
  return ({front:['front'],handle:['handle'],holder:['holder'],walls:['tray'],pattern:['tray'],slots:['tray']}[section]||[]).includes(role);
}
function tintOpenPart(on=true) {
  if(!V3.group) return;
  for(const child of V3.group.children) child.material.emissive.setHex(on && partInSection(child.userData.previewMesh) ? 0x123f80 : 0);
}
function paintOpenPart() { tintOpenPart(); paint3D(); }
$('#view3d').addEventListener('contextmenu',e=>{
  e.preventDefault();
  if(RIGHT_DOWN&&Math.hypot(e.clientX-RIGHT_DOWN[0],e.clientY-RIGHT_DOWN[1])>4) return;
  openPartMenu(pickPart3D(e.clientX,e.clientY),e.clientX,e.clientY);
});
document.addEventListener('contextmenu',e=>{
  const row=e.target.closest('#parttoggles .part-control'); if(!row) return;
  e.preventDefault(); openPartMenu(row.querySelector('[data-layer]').dataset.layer,e.clientX,e.clientY);
});
function setView(v) {
  const was = PREFS.view; PREFS.view = v; savePrefs();
  if ((v === 'drawings') !== (was === 'drawings')) { PROPERTY.drawings = v === 'drawings'; PROPERTY.query = ''; renderProps(); }
  applyView();
}
function applyView() {
  const v = PREFS.view || '3d';
  $('#work').dataset.view = v;
  $$('#viewtabs [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  if (v === 'drawings') {
    if (pendingBuild || building) $('#drawing-status').textContent = 'Preparing model...';
    else openEngineeringDrawings();
  }
  requestAnimationFrame(() => { size3D(); paint3D(); });
}
