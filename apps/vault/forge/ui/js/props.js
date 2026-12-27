// ---------- Properties panel ----------
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
const setP = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
// arrow keys and spinner buttons: 0.1 per step for millimetres, 1 for percentages, 0.05 for line spacing
const stepFor = path => /^arr\.symPct$/.test(path) ? 1 : path === 'text.spacing' ? 0.05 : 0.1;
function propertyLimits(path) {
  const d=L.kind==='drawers'?L.drawers:PROJECT?.tabs.drawers?.doc.drawers;
  const limits={
    'size.w':'At least 5 mm','size.h':'At least 5 mm','size.t':'At least 0.2 mm',
    'text.size':'At least 0.5 mm','text.min':'At least 0.5 mm','text.spacing':'0.7 to 3',
    'arr.symPct':'5 to 100%',
    'drawers.objectWidth':'Greater than 0 mm; toploader minimum 76 mm',
    'drawers.objectHeight':'Greater than 0 mm; toploader minimum 100 mm',
    'drawers.objectClearance':'0 mm or more','drawers.aboveCardClearance':'0 mm or more',
    'drawers.height':'3 to 300 mm; additional limits depend on other settings',
    'drawers.columns':'1 to 6','drawers.rows':'1 to 6',
    'drawers.housingWall':d && d.frontOverlap && d.alignFront && d.recessFront && d.recessFrame ? `Greater than ${r2(2*(d.frameWidth+d.frontGap))} mm and at most 10 mm; minimum 0.8 mm` : '0.8 to 10 mm',
    'drawers.wall':'Greater than 0 and at most 10 mm','drawers.floor':'Greater than 0 and at most 10 mm',
    'drawers.clearance':'Greater than 0 and at most 5 mm',
    'drawers.stopRetainedDepth':'At least 15 mm; must leave usable travel',
    'drawers.guideProjection':'Greater than 0 mm; must clear the divider and card space',
    'drawers.guideGap':'0 mm or more',
    'drawers.guideSetback':'0 mm or more behind the seated front',
    'drawers.guideLeadIn':'Greater than 0 mm; must fit behind the front',
    'drawers.stopHoleDiameter':'3.8 to 8 mm; diameter or square width across flats',
    'drawers.stopPegFit':'-0.3 to 0.3 mm; added to the hole size to set the peg width',
    'drawers.drawerRearWall':'Greater than 0 and at most 30 mm',
    'drawers.housingRearWall':'Greater than 0 and at most 30 mm',
    'drawers.frontGap':d?`0 mm or more and less than ${r2(d.frontThickness)} mm`:'',
    'drawers.frameWidth':'At least 0.4 mm; frame width plus front edge gap must be less than half the housing wall',
    'drawers.frontExtraWidth':'0 to 300 mm','drawers.frontExtraHeight':'0 to 300 mm',
    'drawers.outsideRadius':'0 to wall thickness; must leave at least 0.4 mm at rim',
    'drawers.insideRadius':'0 to wall thickness; must leave at least 0.4 mm at rim',
    'drawers.slotCount':'0 or more; limited by drawer depth and slot width',
    'drawers.slotWidth':d && d.slotCount ? 'At least 0.5 mm; must fit within drawer depth' : 'Greater than 0 mm',
    'drawers.slotDepth':d && d.slotCount ? 'Greater than inside corner size; must leave 0.4 mm of wall' : 'Greater than 0 mm',
    'drawers.slotHeight':d && d.slotCount ? 'Greater than corner sizes; must leave 0.5 mm above the floor' : 'Greater than 0 mm',
    'drawers.dividerExposedHeight':'0 to 300 mm',
    'drawers.frontEdgeSize':d ? `0, or 0.2 to ${r2(drawerEdgeLimits(d).edge)} mm` : '0, or at least 0.2 mm',
    'drawers.frontCornerRadius':d ? `0 to ${r2(drawerEdgeLimits(d).corner)} mm` : '0 mm or more',
    'drawers.handleFillet':d?`0 to ${r2(drawerHandleFilletLimit(d))} mm for this projection`:'0 to 5 mm',
    'drawers.dividerBottomOffset':d ? `${r2(drawerDividerOffsetLimits(d)[0])} (drawer clearance) to ${r2(drawerDividerOffsetLimits(d)[1])} mm (bottom of the grooves)` : 'From the drawer clearance to the bottom of the grooves',
    'drawers.handleX':'Must fit across the front','drawers.handleZ':'Must fit on the front',
    'drawers.handleCurve':'0 to 0.5','drawers.handleGrip':'0 for automatic, otherwise at least 0.5 mm; maximum depends on the handle',
    'drawers.holderLipWidth':d && d.labelMode==='holder' ? `0 for automatic, otherwise 0.2 to ${r2(Math.min(d.labelWidth,d.labelHeight)/4)} mm` : '0 for automatic, otherwise at least 0.2 mm',
    'drawers.labelWidth':d && d.labelMode==='holder' ? `Up to ${drawerHolderWidthLimit(d)} mm on the front face` : '',
    'drawers.holderLipThickness':'0.2 to 5 mm','drawers.holderBackThickness':'0.2 to 5 mm',
    'drawers.holderSlotGap':'At least 0.7 mm',
    'drawers.magnetCount':'0 or more whole pairs; limited by drawer width',
    'drawers.magnetTolerance':'0 mm or more','drawers.magnetSkin':'At least 0.2 mm',
    'drawers.connectorClearance':'0 to 2 mm','drawers.printer.margin':'0 or more and less than half the build width or depth',
    'drawers.perforation.border':'At least 1 mm'
  };
  if(limits[path]) return limits[path];
  if(path.startsWith('drawers.perforation.')) return 'At least 2 mm; pattern must fit the drawer';
  if(path.startsWith('drawers.labelClear')) return '0 mm or more; must fit the holder';
  if(path.startsWith('drawers.slotPositions.')) return 'Must fit within the drawer and leave material between slots';
  if (['drawers.cardOpacity','drawers.sleeveOpacity','drawers.toploaderOpacity'].includes(path)) return '0 to 100%';
  if(path.startsWith('drawers.')) return 'Greater than 0; additional limits may depend on other settings';
  return '0 or more; additional limits may depend on other settings';
}
function drivenProperty(path) {
  const drawer=PROJECT && PROJECT.tabs.drawers && PROJECT.tabs.drawers.doc.drawers;
  if (!projectDrawerFits(drawer,L.kind) || PROJECT.active!==L.kind) return false;
  if (L.kind==='label') {
    if (drawerToploaderLocked(drawer) && ['size.t','depth.symbol.raise','depth.text.raise'].includes(path)) return true;
    const thickness=L.drawerFitReference && L.drawerFitReference.values && L.drawerFitReference.values.thickness;
    return ['size.w','size.h','size.preset'].includes(path) ||
      !!(thickness && thickness.factor<1-1e-8 && ['size.t','size.edgeR','depth.symbol.sink','depth.text.sink'].includes(path));
  }
  if(L.kind!=='divider') return false;
  const ref=L.drawerFitReference, thickness=ref && ref.values && ref.values.thickness;
  const depthDriven=thickness && thickness.factor<1-1e-8 && ['size.t','size.edgeR','depth.symbol.raise','depth.symbol.sink','depth.text.raise','depth.text.sink'].includes(path);
  return !!depthDriven || ['size.w','size.h','div.shape'].includes(path) || (drawer.slotCount>0 && ['div.tabH','div.tabInset'].includes(path));
}
function pIn(label, path, type = 'num', extra = '', doc = L) {
  const v = getP(doc, path);
  if (type === 'bool') return `<div class="prow" title="On or off"><label>${label}</label><input type="checkbox" data-p="${path}" data-t="bool" ${v ? 'checked' : ''} ${extra}></div>`;
  const numeric=type==='num'||type==='int', driven=drivenProperty(path)||extra.includes('readonly');
  const hint=numeric ? propertyLimits(path)+(driven?'; read-only while driven':'') : '';
  if(driven) return `<div class="prow" title="${esc(hint)}"><label>${label}</label><output data-p="${path}" class="read-only-value">${esc(v)} <small>Read-only</small></output></div>`;
  return `<div class="prow" ${hint?`title="${esc(hint)}"`:''}><label>${label}</label><input ${numeric ? `type="number" step="${type === 'int' ? 1 : stepFor(path)}" title="${esc(hint)}"` : ''} data-p="${path}" data-t="${type}" value="${esc(v)}" ${drivenProperty(path) ? 'readonly' : ''} ${extra}></div>`;
}
function pSel(label, path, opts, type = 'str', after = '', doc = L) {
  const v = String(getP(doc, path));
  const hint='Choices: '+opts.map(([,name])=>name).join(', ')+(drivenProperty(path)?'; read-only while driven':'');
  if(drivenProperty(path)) {
    const option=opts.find(([value])=>String(value)===v);
    return `<div class="prow" title="${esc(hint)}"><label>${label}</label><output data-p="${path}" class="read-only-value">${esc(option?option[1]:v)} <small>Read-only</small></output></div>`;
  }
  return `<div class="prow" title="${esc(hint)}"><label>${label}</label><div class="pair"><select data-p="${path}" data-t="${type}" title="${esc(hint)}" ${drivenProperty(path) ? 'disabled' : ''}>${opts.map(([ov, ol, disabled]) => `<option value="${esc(ov)}" ${String(ov) === v ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(ol)}</option>`).join('')}</select>${after}</div></div>`;
}
const slotSel = (label, path) => pSel(label, path, slotOpts(), 'int', `<span class="sw" style="background:${slotColor(getP(L, path))}"></span>`);
const PROPERTY_OPEN = new Map();
// Expansion is interface state and never changes a design or workspace view.
const PROPERTY_DETAIL_OPEN = new Map(), PROPERTY_SCOPE_OPEN = new Map();
function rememberPropertyDetails(el) {
  for(const detail of el.querySelectorAll('details[data-tree-key]')) {
    if (detail.matches('.design-group') && !detail.querySelector(':scope > div') && !PROPERTY_DETAIL_OPEN.has(detail.dataset.treeKey)) continue;
    PROPERTY_DETAIL_OPEN.set(detail.dataset.treeKey,detail.open);
  }
}
function syncPropertyTree(el) {
  if(!el) return;
  for(const detail of el.querySelectorAll('details')) {
    const summary=detail.querySelector(':scope > summary'); if(!summary) continue;
    const parent=detail.parentElement.closest('details');
    const name=detail.dataset.designKind||detail.dataset.group||detail.dataset.pos||summary.childNodes[0].textContent.trim();
    const scope=parent?parent.dataset.treeScope:name;
    const key=parent?parent.dataset.treeKey+'/'+name:name;
    const initialized=detail.dataset.treeKey===key;
    detail.dataset.treeScope=scope; detail.dataset.treeKey=key;
    if(!initialized && PROPERTY_DETAIL_OPEN.has(key)) detail.open=PROPERTY_DETAIL_OPEN.get(key);
    else if(!initialized && PROPERTY_SCOPE_OPEN.has(scope)) detail.open=PROPERTY_SCOPE_OPEN.get(scope);
    else if(!initialized && PROPERTY_SCOPE_OPEN.has('*')) detail.open=PROPERTY_SCOPE_OPEN.get('*');
    if(!parent && !summary.querySelector('[data-tree-action]')) {
      const controls=document.createElement('span');controls.className='tree-section-actions';
      controls.innerHTML=propertyTreeButtons(name);summary.appendChild(controls);
    }
  }
}
function propertyTreeButtons(name='') {
  return ['expand','collapse'].map(action=>`<button class="btn small" type="button" data-tree-action="${action}" title="${action==='expand'?'Expand':'Collapse'} all${name?' in '+esc(name):' settings'}" aria-label="${action==='expand'?'Expand':'Collapse'} all${name?' in '+esc(name):' settings'}">${name?(action==='expand'?'+':'-'):(action==='expand'?'Expand all':'Collapse all')}</button>`).join('');
}
function setPropertyTreeOpen(button) {
  const el=$('#props'), root=button.closest('details'), open=button.dataset.treeAction==='expand';
  const scope=root?root.dataset.treeScope:'*';
  if(!root) {PROPERTY_SCOPE_OPEN.clear();PROPERTY_DETAIL_OPEN.clear();}
  else for(const key of PROPERTY_DETAIL_OPEN.keys()) if(key===root.dataset.treeKey||key.startsWith(root.dataset.treeKey+'/')) PROPERTY_DETAIL_OPEN.delete(key);
  PROPERTY_SCOPE_OPEN.set(scope,open);
  for(const detail of root?[root,...root.querySelectorAll('details')]:el.querySelectorAll('details')) detail.open=open;
  rememberPropertyTree(el);
}
function rememberPropertyTree(el) {
  rememberPropertyDetails(el);
  for(const d of el.querySelectorAll('details.property-group')) PROPERTY_OPEN.set(d.dataset.group,d.open);
  for (const d of el.querySelectorAll('details.design-group')) {
    if (d.querySelector(':scope > div')) PROPERTY_OPEN.set('section:'+d.dataset.designKind,d.open);
  }
}
function propertyTree(el) {
  for(const group of [...el.querySelectorAll(':scope > .pgrp')]) {
    const heading=group.querySelector(':scope > h4'); if(!heading) continue;
    const key=L.kind+':'+heading.childNodes[0].textContent.trim(), details=document.createElement('details'), summary=document.createElement('summary');
    details.className='pgrp property-group'; details.dataset.group=key;
    details.open=PROPERTY_OPEN.has(key)?PROPERTY_OPEN.get(key):true;
    summary.innerHTML=heading.innerHTML; heading.remove(); details.append(summary,...group.childNodes); group.replaceWith(details);
  }
  const contents={assembly:document.createElement('div'),drawers:document.createElement('div'),label:document.createElement('div'),divider:document.createElement('div')};
  for(const child of [...el.childNodes]) {
    let target=L.kind;
    if(L.kind==='drawers' && child.dataset && ['drawers:Layout','drawers:Anti-tip guides','drawers:Housing construction','drawers:Drawer stops','drawers:Housing screw joints','drawers:Housing dowels','drawers:Printer and splitting'].includes(child.dataset.group)) target='assembly';
    contents[target].appendChild(child);
  }
  for(const [kind,name] of [['assembly','Assembly'],['drawers','Drawers'],['label','Labels'],['divider','Dividers']]) {
    const section=document.createElement('details'), summary=document.createElement('summary');
    section.className='pgrp design-group'; section.dataset.designKind=kind;
    const belongs=kind==='assembly'?L.kind==='drawers':L.kind===kind;
    section.open=PROPERTY_OPEN.has('section:'+kind)?PROPERTY_OPEN.get('section:'+kind):belongs;
    summary.textContent=name; section.appendChild(summary);
    if(belongs && PROJECT && LISTED_KINDS.includes(kind)) section.appendChild(designListBlock(kind));
    if (kind === 'divider' && PROJECT && (belongs || PROJECT.tabs.drawers)) {
      const slots = drawerSlotProps(projectDesign('drawers'));
      const shape = contents.divider.querySelector('[data-group="divider:Divider"]');
      if (shape) shape.insertAdjacentHTML('afterend', slots);
      else section.insertAdjacentHTML('beforeend', slots);
    }
    if(belongs) section.appendChild(contents[kind]);
    el.appendChild(section);
  }
  renderDrawingProperties(el);
  const visibility=document.createElement('details'); visibility.className='pgrp property-group visibility-group'; visibility.dataset.group='Model visibility';
  visibility.open=PROPERTY_OPEN.get(visibility.dataset.group)||false;
  visibility.innerHTML='<summary>Model visibility and opacity</summary><div id="parttoggles"></div>';
  el.appendChild(visibility); renderPartToggles();
  const controls=document.createElement('div');controls.className='btnrow tree-actions';controls.innerHTML=propertyTreeButtons();el.prepend(controls);
  syncPropertyTree(el);
  for(const input of el.querySelectorAll('#rows input[type=number]')) {
    const key=input.dataset.if;
    input.title=input.dataset.rf==='h'?'Auto or 1 to 100%':key==='scale'?'5 to 1000%':key==='cols'?'Auto or a positive whole number':key==='size'?'Greater than 0 mm':'Any finite number';
  }
}
// the project's labels or dividers, with the actions on them, at the top of the Labels and Dividers groups
function designListBlock(kind) {
  const block=document.createElement('div'), active=PROJECT.tabs[kind], label=kind==='label';
  block.className='designlist'; block.dataset.listKind=kind;
  block.innerHTML=`<div class="dlist">${designList(kind).map(t=>`<div class="drow${t===active?' on':''}" data-design-pick="${esc(t.pid)}"><span>${esc(t.name)}</span>${label?`<span class="n">${labelUses(t.pid)||''}</span>`:''}</div>`).join('')}</div>
    <div class="btnrow"><button class="btn small" type="button" data-design-act="add">Add</button><button class="btn small" type="button" data-design-act="duplicate">Duplicate</button><button class="btn small" type="button" data-design-act="rename">Rename...</button><button class="btn small" type="button" data-design-act="delete">Delete</button></div>
    <div class="btnrow"><button class="btn small" type="button" data-design-act="saved">Add saved ${label?'labels':'dividers'}...</button>${label?'<button class="btn small" type="button" data-design-act="sets">Create from sets...</button>':''}</div>
    <div class="note">${label?'Drawers choose from these labels in Drawers, Label holder; the number shows how many drawers use each one.':'The assembly shows the selected divider in each drawer.'}</div>`;
  return block;
}
function fontOpts() {
  const cats = [...new Set(LIB.fonts.map(f => f.cat))];
  return cats.map(c => `<optgroup label="${esc(c)}">${LIB.fonts.filter(f => f.cat === c).map(f => `<option value="${f.id}" ${f.id === L.text.font ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup>`).join('');
}
function renderProps() {
  const el = $('#props'); if (!el || !L) return;
  rememberPropertyTree(el);
  if (L.kind === 'drawers') {
    const ae=document.activeElement,focus=ae&&el.contains(ae)?{p:ae.dataset.p,s:ae.selectionStart,e:ae.selectionEnd}:null;
    el.innerHTML=drawerProps();propertyTree(el);renderWarnings();
    const f=focus&&focus.p?el.querySelector(`[data-p="${focus.p}"]`):null;
    if(f){f.focus();try{if(focus.s!=null)f.setSelectionRange(focus.s,focus.e);}catch(e){}}
    return;
  }
  const ae = document.activeElement, focus = ae && el.contains(ae) ? { p: ae.dataset.p, ln: ae.dataset.ln, lf: ae.dataset.lf, s: ae.selectionStart, e: ae.selectionEnd } : null;
  const st = L.set, sy = L.symbol, tx = L.text, isDiv = L.kind === 'divider', dp = L.depth;
  const subtitle = st ? `${st.code}, ${st.date || ''}, ${typeName(st.type)}` : sy.src === 'wm' && sy.wm ? `Watermark: ${sy.wm}` : 'Pick a set in the Sets panel';
  const sizeV = sizeById(L.size.preset) ? L.size.preset : 'custom';
  const arrList = arrOpts(); if (!arrangementById(L.arr.id)) arrList.push([L.arr.id, L.arr.name || 'Custom']);
  const rarities = st && st.src === 'vectors' && sy.src === 'set' ? st.rarities : [];
  const symSrc = sy.src === 'wm' ? `Watermark: ${sy.wm || 'none'}` : !st ? 'No set chosen' : st.src === 'vectors' ? `mtg-vectors, folder ${st.folder}` : st.src === 'scryfall' ? 'Scryfall icon (no mtg-vectors symbol yet)' : 'No symbol for this set';
  el.innerHTML = `<div class="ident">${esc(labelTitle(L))}</div><div class="sub">${esc(subtitle)}</div><div id="propwarn"></div>
  ${isDiv ? dividerProps() : `<div class="pgrp"><h4>Label</h4>${pIn('Name', 'name', 'str', `placeholder="${esc(st ? fixDashes(st.name) : 'Label name')}"`)}
    ${pSel('Size', 'size.preset', sizeOpts())}${pIn('Width (mm)', 'size.w')}${pIn('Height (mm)', 'size.h')}${pIn('Base (mm)', 'size.t')}${pIn('Corners (mm)', 'size.r')}${pSel('Top edge', 'size.edge', EDGE_OPTS)}${(L.size.edge || 'none') !== 'none' ? pIn('Edge size (mm)', 'size.edgeR') : ''}
    <div class="btnrow"><button class="btn small" data-act="sizeDlg">Scale...</button><button class="btn small" data-act="fitDrawer">Size to drawer holder</button><button class="btn small" data-act="saveSize">Save size...</button></div></div>`}
  <div class="pgrp"><h4>Layout <button class="lnk" data-act="saveArrangement">Save...</button></h4>${pSel('Preset', 'arr.id', arrList)}
    ${pIn('Margin (mm)', 'arr.margin')}${pIn('Gap (mm)', 'arr.gap')}${pIn('Symbol size (%)', 'arr.symPct')}
    ${rowsHTML()}
    <div class="btnrow"><button class="btn small" data-act="setDefaultArr">Make default</button><button class="btn small" data-act="manageArrangements">Manage...</button></div></div>
  <div class="pgrp"><h4>Symbol</h4><div class="prow"><label>Source</label><span class="note" style="margin:0">${esc(symSrc)}</span></div>
    ${rarities.length ? pSel('Rarity', 'symbol.rarity', rarities.map(r => [r, rarityName(r)])) : ''}
    ${pSel('Style', 'symbol.style', SYMBOL_STYLES)}
    ${slotSel(sy.style === 'twotone' ? 'Outline color' : 'Color', 'symbol.slot')}${sy.style === 'twotone' ? slotSel('Fill color', 'symbol.slot2') : ''}</div>
  <div class="pgrp"><h4>Text</h4>
    <div class="prow"><label>Font</label><select data-p="text.font" data-t="str">${fontOpts()}</select></div>
    ${pIn('Bold', 'text.bold', 'bool')}${pIn('Italic', 'text.italic', 'bool')}${pIn('All capitals', 'text.upper', 'bool')}
    ${pIn('Size (mm)', 'text.size')}${pIn('Minimum (mm)', 'text.min')}${pIn('Line spacing', 'text.spacing')}
    ${pSel('Alignment', 'text.align', [['center', 'Center'], ['left', 'Left'], ['right', 'Right']])}${slotSel('New text color', 'text.slot')}</div>
  <div class="pgrp"><h4>${isDiv ? 'Depth (front)' : 'Depth'} <button class="lnk" data-act="saveDepth">Save...</button></h4>${pSel('Profile', 'depth.id', depthOpts())}
    ${pIn('Same depth for symbol and text', 'depth.sync', 'bool')}
    ${dp.sync ? `${pIn('Above (mm)', 'depth.symbol.raise')}${pIn('Sunk (mm)', 'depth.symbol.sink')}${pIn('Engrave', 'depth.symbol.engrave', 'bool')}`
      : `${pIn('Symbol above (mm)', 'depth.symbol.raise')}${pIn('Symbol sunk (mm)', 'depth.symbol.sink')}${pIn('Engrave symbol', 'depth.symbol.engrave', 'bool')}
    ${pIn('Text above (mm)', 'depth.text.raise')}${pIn('Text sunk (mm)', 'depth.text.sink')}${pIn('Engrave text', 'depth.text.engrave', 'bool')}`}</div>
  ${isDiv ? `<div class="pgrp"><h4>Back face</h4>${pSel('Back', 'div.back.mode', [['off', 'Off (front only)'], ['flush', 'Flush inlay'], ['engrave', 'Engraved']])}
    ${L.div.back.mode !== 'off' ? pIn('Sunk (mm)', 'div.back.sink') : ''}<div class="note">The back carries the same symbol and text, mirrored so they read from behind. It lies on the print bed, so it can be flush or engraved but not raised.</div></div>` : ''}
  <div class="pgrp"><h4>Colors <button class="lnk" data-act="paletteDlg">Filament colors...</button></h4>${slotSel('Base', 'base.slot')}
    <div class="note">Numbers are filament slots in the slicer.</div></div>`;
  propertyTree(el); renderWarnings();
  if (focus) {
    const q = focus.p ? `[data-p="${focus.p}"]` : focus.ln !== undefined ? `[data-ln="${focus.ln}"][data-lf="${focus.lf}"]` : '';
    const f = q && el.querySelector(q); if (f) { f.focus(); try { if (focus.s != null) f.setSelectionRange(focus.s, focus.e); } catch (e) {} }
  }
}
function dividerShapeOpts() { return DIVIDER_SHAPES.concat(SAVED.presets.dividers || []).map(d => [d.id, d.name + ((SAVED.presets.dividers || []).includes(d) ? ' (saved)' : '')]).concat([['custom', 'Custom']]); }
function dividerProps() {
  const st = L.set, pt = L.div.pattern || {}, solid = !pt.kind || pt.kind === 'solid', info = (MODEL && MODEL.info && MODEL.info.pattern) || null;
  return `<div class="pgrp"><h4>Divider <button class="lnk" data-act="saveDivider">Save shape...</button></h4>${pIn('Name', 'name', 'str', `placeholder="${esc(st ? fixDashes(st.name) : 'Divider name')}"`)}
    ${pSel('Shape', 'div.shape', dividerShapeOpts())}${pIn('Width (mm)', 'size.w')}${pIn('Height (mm)', 'size.h')}${pIn('Thickness (mm)', 'size.t')}${pIn('Corners (mm)', 'size.r')}${pSel('Top edge', 'size.edge', EDGE_OPTS)}${(L.size.edge || 'none') !== 'none' ? pIn('Edge size (mm)', 'size.edgeR') : ''}
    <div class="btnrow"><button class="btn small" data-act="fitDrawer">Size to drawer interior</button></div>
    ${pIn('Top band (mm)', 'div.band')}${pIn('Tab height (mm)', 'div.tabH')}${pIn('Tab inset (mm)', 'div.tabInset')}</div>
  <div class="pgrp"><h4>Pattern</h4>${pSel('Pattern', 'div.pattern.kind', PATTERN_OPTS)}
    ${solid ? '' : `${pIn('Hole width (mm)', 'div.pattern.w')}${pIn('Hole height (mm)', 'div.pattern.h')}${pIn('Columns every (mm)', 'div.pattern.cx')}${pIn('Rows every (mm)', 'div.pattern.cy')}${pIn('Stagger rows', 'div.pattern.stagger', 'bool')}${pIn('Border (mm)', 'div.pattern.border')}
    <div class="note">${info ? `${info.holes} holes. ` : ''}Holes cut off by the border are kept when at least a quarter remains.</div>`}</div>`;
}
function renderWarnings() {
  const w = $('#propwarn'); if (!w) return;
  const list = (MODEL ? MODEL.warnings : []).concat(BUILD_ERR ? [BUILD_ERR] : []);
  w.innerHTML = list.map(m => `<div class="warnbox">${esc(m)}</div>`).join('');
  const assembly=$('#drawerassembly');
  if(assembly)assembly.textContent=MODEL&&MODEL.info&&MODEL.info.assembly?MODEL.info.assembly:'';
}
function matchDepth() {
  const m = DEPTH_PROFILES.concat(SAVED.presets.depths || []).find(q => (L.kind === 'divider' || q.t === L.size.t) && JSON.stringify(q.symbol) === JSON.stringify(L.depth.symbol) && JSON.stringify(q.text) === JSON.stringify(L.depth.text));
  L.depth.id = m ? m.id : 'custom';
}
function matchSize() { if (L.kind === 'divider') return; const m = SIZE_PRESETS.concat(SAVED.presets.sizes || []).find(q => q.w === L.size.w && q.h === L.size.h && q.t === L.size.t); L.size.preset = m ? m.id : 'custom'; }
const EDGE_OPTS = [['none', 'Square'], ['round', 'Rounded'], ['chamfer', 'Chamfered']];
const propsEl = $('#props');
propsEl.addEventListener('toggle', e => {
  if(e.target.matches('details[data-tree-key]') && propsEl.contains(e.target)) PROPERTY_DETAIL_OPEN.set(e.target.dataset.treeKey,e.target.open);
},true);
propsEl.addEventListener('click', e => {
  if (e.target.closest('[data-stop-coupon]')) {
    exportDrawerStopCoupon().catch(error => { console.error(error); flash(error.message); });
    return;
  }
  if (e.target.closest('[data-apply-toploader]')) {
    $('[data-drawer-preset]').dispatchEvent(new Event('change', {bubbles:true}));
    return;
  }
  const tree=e.target.closest('[data-tree-action]');
  if(tree) {e.preventDefault();e.stopPropagation();setPropertyTreeOpen(tree);return;}
  const pick=e.target.closest('[data-design-pick]'), act=e.target.closest('[data-design-act]');
  if(pick||act) {
    const kind=e.target.closest('[data-list-kind]').dataset.listKind;
    if(pick) { selectDesign(kind,pick.dataset.designPick); return; }
    ({add:()=>newProjectDesign(kind),duplicate:()=>duplicateProjectDesign(kind),rename:()=>renameProjectDesign(kind),delete:()=>deleteProjectDesign(kind),saved:()=>addSavedDesigns(kind),sets:()=>createLabelsDlg()})[act.dataset.designAct]();
    return;
  }
  const layers=e.target.closest('[data-layers]'); if(layers) { showLayers(layers.dataset.layers); return; }
  const summary=e.target.closest('details.design-group > summary');
  if(!summary) return;
  const kind=summary.parentElement.dataset.designKind==='assembly'?'drawers':summary.parentElement.dataset.designKind;
  if(PROJECT && PROJECT.active!==kind) { e.preventDefault(); summary.parentElement.open=true; switchDesign(kind); }
});
propsEl.addEventListener('change', e => {
  const t = e.target, p = t.dataset.p;
  if (t.closest('#drawing-properties, #preview-positions')) return;
  if(t.dataset.layer) {
    const key=t.dataset.layer;
    setLayerVisible(key, t.checked);
    draw2D();draw3D();return;
  }
  if (t.dataset.opacity) {
    LAYER_OPACITY.set(t.dataset.opacity, Number(t.value) / 100);
    PREFS.partOpacity = Object.fromEntries(LAYER_OPACITY);
    savePrefs();
    if (t.dataset.opacity.startsWith('drawer-parts-')) draw2D();
    draw3D();
    return;
  }
  if (L.kind === 'drawers' || p?.startsWith('drawers.')) {
    const previous = L.kind === 'drawers' ? L.drawers : projectDesign('drawers').drawers;
    const candidate = clone(previous);
    if (t.hasAttribute('data-drawer-preset')) {
      const preset = DRAWER_PRESETS.find(x => x[0] === t.value);
      if (preset) {
        candidate.preset = preset[0];
        if (preset[0] === 'toploader') {
          candidate.labelMode = 'holder';
          candidate.holderSize = 'toploader';
          candidate.cardPreviewType = 'toploader';
        } else if (preset[0] === 'sleeved') {
          if (candidate.holderSize === 'toploader') candidate.holderSize = 'custom';
          if (previous.preset === 'toploader' && candidate.cardPreviewType === 'toploader') candidate.cardPreviewType = 'auto';
        }
        if (preset[0] !== 'custom') {
          [candidate.objectWidth,candidate.objectHeight] = preset.slice(2);
          candidate.objectSizing = true;
        }
      }
    } else if (t.hasAttribute('data-drawer-label')) {
      const index = Number(t.dataset.drawerLabel);
      candidate.labels[index] = t.value === '__copy' ? clone(previous.labels[index]) : t.value ? { labelId: t.value } : null;
    } else if (p) {
      const type = t.dataset.t;
      const value = type === 'bool' ? t.checked : type === 'num' || type === 'int' ? Number(t.value) : t.value;
      if ((type === 'num' || type === 'int') && (!t.value.trim() || !Number.isFinite(value) || (type === 'int' && !Number.isInteger(value)))) {
        flash(type === 'int' ? 'Enter a whole number.' : 'Enter a finite number.'); renderProps(); return;
      }
      if (p === 'drawers.frontPosition') {
        if (!['surface','frameless'].includes(value)) return;
        setDrawerFrontStyle(candidate,value);
      }
      else setP(candidate,p.replace(/^drawers\./,''),value);
      if(p==='drawers.frontExtraWidth') {candidate.frontOverlap=false;candidate.alignFront=false;}
      if (p === 'drawers.aboveCardClearance') { candidate.objectSizing=true; candidate.clearanceSizing=true; }
      if (p === 'drawers.dividerExposedHeight') candidate.dividerEdgeFit=true;
      if (p === 'drawers.orientation' && value !== previous.orientation && candidate.holderSize === 'custom') {
        [candidate.labelWidth,candidate.labelHeight] = [previous.labelHeight,previous.labelWidth];
      }
      if (['drawers.objectWidth','drawers.objectHeight','drawers.objectClearance','drawers.orientation','drawers.autoWallHeight'].includes(p)) candidate.objectSizing=true;
      if (p === 'drawers.housingRearWall') candidate.housingRearWallBase=value;
      if (p === 'drawers.magnetCount' && previous.magnetCount && !candidate.magnetCount &&
          !candidate.jointEnabled && !candidate.dowelEnabled) candidate.housingRearWallBase=previous.housingRearWall;
      if (p === 'drawers.holderThicknessLinked' && value) candidate.holderBackThickness = candidate.holderLipThickness;
      if (p === 'drawers.holderLipThickness' && candidate.holderThicknessLinked) candidate.holderBackThickness = value;
      if (p === 'drawers.frontThickness') candidate.holderSlotGap = value-candidate.holderBackThickness-candidate.holderLipThickness;
      if (['drawers.holderThicknessLinked','drawers.holderLipThickness','drawers.holderBackThickness','drawers.holderSlotGap'].includes(p))
        candidate.frontThickness = candidate.holderBackThickness+candidate.holderSlotGap+candidate.holderLipThickness;
      if (p === 'drawers.slotMode' && value === 'individual') candidate.slotPositions = drawerSlotPositions(previous);
      if (p === 'drawers.slotCount' && candidate.slotMode === 'individual' && value >= 0 && value <= (candidate.depth+0.5)/(candidate.slotWidth+0.5)) {
        candidate.slotPositions = candidate.slotPositions.slice(0,value);
        while (candidate.slotPositions.length < value) candidate.slotPositions.push(candidate.slotPositions.length ? candidate.slotPositions[candidate.slotPositions.length-1]+candidate.slotSpacing : candidate.slotStart);
      }
      if (p === 'drawers.perforation.floor' || p === 'drawers.perforation.sides') {
        const def = PATTERNS[value];
        if (def && def.w) Object.assign(candidate.perforation, { w:def.w, h:def.h, cx:def.cx, cy:def.cy, stagger:def.stagger });
      }
      if(['drawers.objectWidth','drawers.objectHeight'].includes(p))candidate.preset='custom';
    }
    let fits=[], offsetClamped=false;
    try {
      const sizeRearWalls=()=>{
        if (candidate.magnetCount) {
          const minimum=candidate.magnetThickness+2*candidate.magnetTolerance+2*candidate.magnetSkin;
          candidate.drawerRearWall=minimum;
          candidate.housingRearWall=Math.max(minimum,drawerHardwareRearMinimum(candidate));
        } else if (candidate.jointEnabled || candidate.dowelEnabled) {
          candidate.housingRearWall=Math.max(candidate.housingRearWallBase,drawerHardwareRearMinimum(candidate));
        }
      };
      sizeRearWalls();
      applyDrawerObjectSizing(candidate);
      if (t.hasAttribute('data-drawer-preset') && candidate.preset !== 'custom') {
        const dims = drawerDimensions(candidate);
        if (candidate.handleWidth <= dims.drawerW) candidate.handleX = clamp(candidate.handleX, -(dims.drawerW-candidate.handleWidth)/2, (dims.drawerW-candidate.handleWidth)/2);
        if (candidate.handleHeight <= dims.drawerH) candidate.handleZ = clamp(candidate.handleZ, -(dims.drawerH-candidate.handleHeight)/2, (dims.drawerH-candidate.handleHeight)/2);
        if (candidate.labelMode === 'holder' && !drawerToploaderLocked(candidate)) candidate.labelHeight = Math.min(candidate.labelHeight, dims.drawerH-2*candidate.wall);
      }
      if (candidate.labelMode === 'holder' && candidate.holderSize === 'toploader') fitToploaderHolder(candidate);
      applyDrawerAutoEdges(candidate);
      if (p !== 'drawers.dividerBottomOffset') offsetClamped=clampDrawerDividerOffset(candidate);
      if (t.hasAttribute('data-drawer-preset') ||
          (candidate.handle === 'purchased' && ['drawers.handle','drawers.labelMode','drawers.knobHoleDiameter','drawers.knobSinkDiameter','drawers.knobSinkDepth','drawers.floor'].includes(p)) ||
          ['drawers.objectWidth','drawers.objectHeight','drawers.orientation','drawers.autoWallHeight','drawers.height','drawers.wall','drawers.housingWall','drawers.columns','drawers.rows','drawers.frontOverlap','drawers.alignFront','drawers.frontGap','drawers.frontPosition','drawers.frameWidth'].includes(p)) {
        fitDrawerFrontAttachments(candidate);
        applyDrawerAutoEdges(candidate);
      }
      sizeRearWalls();
      syncDrawerDepth(candidate); validateDrawerSystem(candidate);
      fits=fitProjectDocuments(candidate,previous);
    }
    catch (err) { flash(err.message); renderProps(); return; }
    const adjusted=['labelWidth','labelHeight','handleX','handleZ'].filter(key=>p!==`drawers.${key}`&&candidate[key]!==previous[key]);
    candidate.labels = Array.from({length: candidate.columns*candidate.rows}, (_, i) => candidate.labels[i] || null);
    updateDrawerDesign(doc => { doc.drawers = candidate; }, fits);
    if(adjusted.length) flash('Adjusted holder or handle settings to fit the resized drawer.');
    else if(offsetClamped && candidate.slotCount) flash(`Divider bottom offset changed to ${r2(candidate.dividerBottomOffset)} mm to stay within its limits.`);
    return;
  }
  if (rowsChange(t)) return;
  if (p) {
    let v = t.dataset.t === 'bool' ? t.checked : t.value;
    if (t.dataset.t === 'num') { v = Math.round(parseFloat(v) * 1e4) / 1e4; if (!Number.isFinite(v) || v < 0) { flash('Enter a number of 0 or more'); renderProps(); return; } }
    if (t.dataset.t === 'int') v = parseInt(v, 10) || 1;
    commit(() => {
      if (p === 'size.preset') { const s = sizeById(v); if (s) applySize(s); else L.size.preset = 'custom'; matchDepth(); return; }
      if (p === 'arr.id') { const a = arrangementById(v); if (a) applyArrangement(a); return; }
      if (p === 'depth.id') { const d = depthById(v); if (d) applyDepth(d); else L.depth.id = 'custom'; matchSize(); return; }
      if (p === 'div.shape') { const d = dividerShapeById(v); if (d) applyDividerShape(L, d); else L.div.shape = 'custom'; return; }
      if (p === 'div.pattern.kind') { const def = PATTERNS[v] || {}; L.div.pattern = Object.assign({ kind: v, border: L.div.pattern.border || 2 }, def.w ? { w: def.w, h: def.h, cx: def.cx, cy: def.cy, stagger: def.stagger } : {}); L.div.shape = 'custom'; return; }
      if (p === 'depth.sync') { L.depth.sync = v; if (v) L.depth.text = clone(L.depth.symbol); matchDepth(); return; }
      if (p === 'size.w' || p === 'size.h') v = Math.max(5, v);
      if (p === 'size.t') v = Math.max(0.2, v);
      if (p === 'text.size' || p === 'text.min') v = Math.max(0.5, v);
      if (p === 'text.spacing') v = clamp(v, 0.7, 3);
      if (p === 'arr.symPct') v = clamp(v, 5, 100);
      setP(L, p, v);
      if (L.depth.sync && /^depth\.(symbol|text)\./.test(p)) { const k = p.split('.')[2]; L.depth.symbol[k] = v; L.depth.text[k] = v; }
      if (L.kind === 'divider' && (p.startsWith('div.') || p.startsWith('size.')) && !p.startsWith('div.back') && !p.startsWith('size.edge')) { L.div.shape = 'custom'; L.size.preset = 'custom'; }
      if (p.startsWith('size.') && p !== 'size.r' && !p.startsWith('size.edge')) { matchSize(); matchDepth(); }
      if (p.startsWith('depth.')) matchDepth();
      if (p === 'symbol.style' && v === 'twotone' && L.symbol.slot2 === L.symbol.slot) L.symbol.slot2 = nearestSlot(RARITY_COLORS[L.symbol.rarity] || '#c12e1f', L.symbol.slot);
    });
    return;
  }
});
propsEl.addEventListener('click', e => {
  const focus = e.target.closest('[data-drawer-focus]');
  if (focus && L.kind === 'drawers') { focusDrawerLabel(Number(focus.dataset.drawerFocus)); return; }
  rowsClick(e.target);
});
propsEl.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
