// ---------- Properties panel ----------
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
const setP = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
// arrow keys and spinner buttons: 0.1 per step for millimetres, 1 for percentages, 0.05 for line spacing
const stepFor = path => /^arr\.symPct$/.test(path) ? 1 : path === 'text.spacing' ? 0.05 : 0.1;
function propertyLimits(path) {
  const d=L.kind==='drawers'?L.drawers:PROJECT?.tabs.drawers?.doc.drawers;
  const wood=path.startsWith('drawers.wood.') && WOOD_LIMITS[path.split('.')[2]];
  if(wood) return `${wood[1]} to ${wood[2]}`;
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
// "Width (mm)" is shown as Width with mm beside the number; "Grip width (mm, 0 = auto)" keeps its hint in the name
function labelUnit(label) {
  const m = /^(.*?) \((mm|%)(?:, ([^)]*))?\)$/.exec(label);
  return m ? { name: m[1] + (m[3] ? ` (${m[3]})` : ''), unit: m[2] } : { name: label, unit: '' };
}
const readOnlyRow = (label, value, attrs = '', hint = '') => {
  const { name, unit } = labelUnit(label);
  return `<div class="prow" ${hint ? `title="${esc(hint)}"` : ''}><label>${name}</label><output ${attrs} class="read-only-value">${esc(value)}${unit && Number.isFinite(Number(value)) ? ' ' + unit : ''}</output></div>`;
};
function pIn(label, path, type = 'num', extra = '', doc = L) {
  const v = getP(doc, path);
  if (type === 'bool') return `<div class="prow" title="On or off"><label>${label}</label><input type="checkbox" aria-label="${esc(label)}" data-p="${path}" data-t="bool" ${v ? 'checked' : ''} ${extra}></div>`;
  const numeric=type==='num'||type==='int', driven=drivenProperty(path)||extra.includes('readonly');
  const hint=numeric ? propertyLimits(path)+(driven?'; set automatically':'') : '';
  if(driven) return readOnlyRow(label, v, `data-p="${path}"`, hint);
  const { name, unit } = labelUnit(label);
  const input = `<input ${numeric ? `type="number" step="${type === 'int' ? 1 : stepFor(path)}" title="${esc(hint)}"` : ''} aria-label="${esc(name)}" data-p="${path}" data-t="${type}" value="${esc(v)}" ${extra}>`;
  return `<div class="prow" ${hint?`title="${esc(hint)}"`:''}><label>${name}</label>${unit ? `<div class="unit" data-unit="${unit}">${input}</div>` : input}</div>`;
}
function pSel(label, path, opts, type = 'str', after = '', doc = L) {
  const v = String(getP(doc, path));
  const hint='Choices: '+opts.map(([,name])=>name).join(', ')+(drivenProperty(path)?'; set automatically':'');
  if(drivenProperty(path)) {
    const option=opts.find(([value])=>String(value)===v);
    return readOnlyRow(label, option?option[1]:v, `data-p="${path}"`, hint);
  }
  return `<div class="prow" title="${esc(hint)}"><label>${label}</label><div class="pair"><select data-p="${path}" data-t="${type}" title="${esc(hint)}" aria-label="${esc(label)}">${opts.map(([ov, ol, disabled]) => `<option value="${esc(ov)}" ${String(ov) === v ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(ol)}</option>`).join('')}</select>${after}</div></div>`;
}
const slotSel = (label, path) => pSel(label, path, slotOpts(), 'int', `<span class="sw" style="background:${slotColor(getP(L, path))}"></span>`);
// The panel has a tab for each thing being designed. A tab lists its sections with their current values, and one
// section is open at a time. Every section of the tab is in the page, so a redraw keeps the field in use.
const PROPERTY_TABS = [['assembly','Housing'],['drawers','Drawers'],['label','Labels'],['divider','Dividers'],['wood','Wood cabinet'],['drawings','Drawings']];
const propertyTabs = () => LABEL_SET ? PROPERTY_TABS.filter(([key]) => LISTED_KINDS.includes(key) && PROJECT.tabs[key]) : PROPERTY_TABS;
// Which tab and section are open is interface state and never changes a design.
const PROPERTY = { drawerTab:'drawers', drawings:null, open:{}, query:'' };
// until a tab or view is chosen, the Drawings view opens with its own tab
const propertyTab = () => (PROPERTY.drawings ?? PREFS.view==='drawings') ? 'drawings' : L.kind === 'drawers' ? PROPERTY.drawerTab : L.kind;
const tabKind = tab => tab === 'assembly' || tab === 'wood' ? 'drawers' : tab;
// opened and closed groups inside a section, and in Preview options, stay that way when they are redrawn
const PROPERTY_DETAIL_OPEN = new Map();
function rememberPropertyDetails(el) {
  for(const detail of el.querySelectorAll('details[data-tree-key]')) PROPERTY_DETAIL_OPEN.set(detail.dataset.treeKey,detail.open);
}
function syncPropertyTree(el) {
  if(!el) return;
  for(const detail of el.querySelectorAll('details')) {
    const summary=detail.querySelector(':scope > summary'); if(!summary) continue;
    const parent=detail.parentElement.closest('details, [data-section]');
    const name=detail.dataset.pos||summary.childNodes[0].textContent.trim();
    const key=(parent?(parent.dataset.section||parent.dataset.treeKey)+'/':'')+name;
    if(detail.dataset.treeKey===key) continue;
    detail.dataset.treeKey=key;
    if(PROPERTY_DETAIL_OPEN.has(key)) detail.open=PROPERTY_DETAIL_OPEN.get(key);
  }
}
const propertySections = tab => tab === 'assembly' ? housingSections() : tab === 'drawers' ? drawerSections() : tab === 'divider' ? dividerSections() : tab === 'wood' ? woodSections() : labelSections();
// the sections of a tab whose design is not the open one, for the search
function sectionsOf(tab) {
  const open = L;
  try { L = projectDesign(tabKind(tab)); return propertySections(tab); } finally { L = open; }
}
// { key, name, sum, body, more, action }: more holds the settings that are rarely changed
function sectionHTML(s, open) {
  return `<section class="psection" data-section="${s.key}" ${open ? '' : 'hidden'}><h3 tabindex="-1">${esc(s.name)}${s.action || ''}</h3>${s.body}${s.more ? `<details data-pos="fine"><summary>Fine tuning</summary>${s.more}</details>` : ''}</section>`;
}
// values that follow from other settings, and the notes, go below the settings that can be changed
function tidySection(section) {
  const outputs=[...section.querySelectorAll('.prow')].filter(row=>row.querySelector('output'));
  if(outputs.length) {
    const box=document.createElement('div'); box.className='calculated';
    box.innerHTML='<h4>Set automatically</h4>'; box.append(...outputs); section.appendChild(box);
  }
  const notes=[...section.querySelectorAll('.note')].filter(note=>!note.closest('#rows, .prow, [data-keep]'));
  if(notes.length) {
    const box=document.createElement('details'); box.className='section-notes'; box.dataset.pos='notes';
    box.innerHTML='<summary>Notes</summary>'; box.append(...notes); section.appendChild(box);
  }
  const fine=section.querySelector(':scope > [data-pos="fine"]');
  if(fine && !fine.querySelector('input, select, button')) fine.remove();
}
function propertyResults() {
  const words=PROPERTY.query.trim().toLowerCase().split(/\s+/), found=[];
  for(const [tab,tabName] of propertyTabs()) {
    if(tab==='drawings') continue;
    for(const s of sectionsOf(tab)) {
      const box=document.createElement('template'); box.innerHTML=s.body+(s.more||'');
      const names=[...box.content.querySelectorAll('.prow')].filter(row=>row.querySelector('[data-p], [data-drawer-preset], [data-drawer-label]'))
        .map(row=>[row.querySelector('label').textContent.trim(),row.querySelector('[data-p]')?.dataset.p||'']);
      const hits=names.filter(([name])=>words.every(w=>`${name} ${s.name} ${tabName}`.toLowerCase().includes(w)));
      if(!hits.length && words.every(w=>`${s.name} ${tabName}`.toLowerCase().includes(w))) hits.push([s.name,'']);
      for(const [name,path] of hits) found.push({tab,section:s.key,path,name,where:`${tabName}, ${s.name}`});
    }
  }
  if(!found.length) return '<p class="note">No setting matches. Settings of a feature that is off appear after you turn it on.</p>';
  return `<p class="note">${found.length} setting${found.length===1?'':'s'}</p>`+found.map(f=>`<button type="button" class="srow2" data-open-tab="${f.tab}" data-open-section="${f.section}" data-open-path="${esc(f.path)}"><b>${esc(f.name)}</b><span>${esc(f.where)}</span></button>`).join('');
}
// The tabs and the search field stay in view while the panel scrolls, unless they would fill most of a low panel.
const headSize=new ResizeObserver(fitPropertyHead);
function fitPropertyHead() {
  const head=propsEl.querySelector('.phead'); if(!head) return;
  const pinned=head.offsetHeight<propsEl.clientHeight*0.4;
  head.classList.toggle('loose',!pinned);
  propsEl.style.scrollPaddingTop=(pinned?head.offsetHeight+4:4)+'px';
}
function propertyPanel(el) {
  propertyPanelHTML(el);
  headSize.disconnect(); headSize.observe(el); headSize.observe(el.querySelector('.phead'));
  fitPropertyHead();
}
function propertyPanelHTML(el) {
  const tab=propertyTab(), query=PROPERTY.query.trim();
  const head=`<div class="phead"><div class="ptabs" role="group" aria-label="What to edit">${propertyTabs().map(([key,name])=>`<button type="button" data-property-tab="${key}" aria-pressed="${key===tab}">${name}</button>`).join('')}</div>
    <input class="search" id="prop-search" type="search" placeholder="Find a setting" aria-label="Find a setting" value="${esc(PROPERTY.query)}"></div><div id="propwarn"></div>`;
  if(tab==='drawings') { el.innerHTML=head+`<div id="prop-results" ${query?'':'hidden'}>${query?propertyResults():''}</div><div id="prop-body" ${query?'hidden':''}></div>`; renderDrawingProperties(); return; }
  const sections=propertySections(tab);
  let open=PROPERTY.open[tab]; if(!sections.some(s=>s.key===open)) open=PROPERTY.open[tab]='';
  const name=PROPERTY_TABS.find(([key])=>key===tab)[1].toLowerCase();
  el.innerHTML=head+`<div id="prop-results" ${query?'':'hidden'}>${query?propertyResults():''}</div><div id="prop-body" ${query?'hidden':''}>
    <div class="plist" ${open?'hidden':''}>${PROJECT && LISTED_KINDS.includes(tab) ? designListHTML(tab) : ''}${sections.map(s=>`<button type="button" class="srow2" data-open-section="${s.key}"><b>${esc(s.name)}</b><span>${esc(s.sum)}</span></button>`).join('')}</div>
    <button type="button" class="pback" data-property-back ${open?'':'hidden'}>All ${name} settings</button>
    ${sections.map(s=>sectionHTML(s,s.key===open)).join('')}</div>`;
  for(const section of el.querySelectorAll('[data-section]')) tidySection(section);
  syncPropertyTree(el);
  for(const input of el.querySelectorAll('#rows input[type=number]')) {
    const key=input.dataset.if;
    input.title=input.dataset.rf==='h'?'Auto or 1 to 100%':key==='scale'?'5 to 1000%':key==='cols'?'Auto or a positive whole number':key==='size'?'Greater than 0 mm':'Any number';
  }
}
// Opens a tab, and in it a section ('' for the list) and the field of a setting. The preview follows the tab unless keepView.
function openProperties(tab, section = '', { path = '', keepView = false } = {}) {
  const kind=tabKind(tab), changed=tab!=='drawings' && L.kind!==kind;
  PROPERTY.query=''; PROPERTY.drawings=tab==='drawings';
  if(tab!=='drawings') {
    PROPERTY.open[tab]=section;
    if(kind==='drawers') PROPERTY.drawerTab=tab;
    if(!keepView && PREFS.view!=='drawings') {
      const view=workViewKind(), shown=tab==='wood'?view==='wood':kind==='drawers'?['assembly','drawers'].includes(view):view===kind;
      if(!shown) setWorkView(tab==='wood'?'wood':kind==='drawers'?'assembly':kind);
    }
  }
  if(changed) switchDesign(kind); else renderProps();
  propsEl.scrollTop=0;
  paintOpenPart();
  const field=path && propsEl.querySelector(`[data-p="${path}"]`);
  if(!field) return;
  const fine=field.closest('details'); if(fine) fine.open=true;
  field.scrollIntoView({block:'center'}); field.focus();
}
// the tab and section with the settings behind a part of the preview
function partSettings(key) {
  if(!VIEW_MODEL || !VIEW_DOC) return null;
  const inLabel=k=>/^base/.test(k)?'size':/^symbol/.test(k)?'symbol':/^text/.test(k)?'text':'layout';
  if(VIEW_DOC.kind!=='drawers') return {tab:VIEW_DOC.kind,section:inLabel(key)};
  if(key.startsWith('wood-')) return {tab:'wood',section:/rod|knob|clip/.test(key)?'rod':/front|holder|pull/.test(key)?'front':/drawer|small|cards/.test(key)?'drawers':'layout'};
  if(['preview-magnets','preview-cavities'].includes(key)) return {tab:'drawers',section:'magnets'};
  if(PREVIEW_LAYERS.includes(key)) return {tab:'drawers',section:'fit'};
  let m=key.match(/^label-(\d+)-(.+)$/);
  if(m) { const used=VIEW_DOC.drawers.labels[Number(m[1])-1]; return used && !used.label ? {tab:'label',section:inLabel(m[2]),pid:used.labelId} : {tab:'drawers',section:'holder'}; }
  m=key.match(/^divider-(?:\d+-)?(.+)$/); if(m) return {tab:'divider',section:inLabel(m[1])};
  const role=(VIEW_MODEL.parts.find(p=>p.key===key)||{}).role;
  return {housing:{tab:'assembly',section:'layout'},'stop-peg':{tab:'assembly',section:'stops'},tray:{tab:'drawers',section:'walls'},front:{tab:'drawers',section:'front'},holder:{tab:'drawers',section:'holder'},handle:{tab:'drawers',section:'handle'}}[role]||null;
}
function openPartSettings(key) {
  const target=key && partSettings(key); if(!target) return;
  showPanel('properties',()=>{
    if(target.pid && designById(target.tab,target.pid)) selectDesign(target.tab,target.pid);
    openProperties(target.tab,target.section,{keepView:true});
  });
}
// the project's labels or dividers, with the actions on them, at the top of the Labels and Dividers groups
function designListHTML(kind) {
  const active=PROJECT.tabs[kind], label=kind==='label';
  return `<div class="designlist" data-list-kind="${kind}"><div class="dlist">${designList(kind).map(t=>`<button type="button" class="drow${t===active?' on':''}" data-design-pick="${esc(t.pid)}" aria-pressed="${t===active}"><span>${esc(t.name)}</span>${label&&labelUses(t.pid)?`<span class="n">in ${labelUses(t.pid)} drawer${labelUses(t.pid)===1?'':'s'}</span>`:''}</button>`).join('')}</div>
    <div class="btnrow"><button class="btn small" type="button" data-design-act="add">Add</button><button class="btn small" type="button" data-design-act="duplicate">Duplicate</button><button class="btn small" type="button" data-design-act="rename">Rename...</button><button class="btn small" type="button" data-design-act="delete">Delete</button></div>
    <div class="btnrow">${LABEL_SET?'':`<button class="btn small" type="button" data-design-act="saved">Add saved ${label?'labels':'dividers'}...</button>`}${label?'<button class="btn small" type="button" data-design-act="sets">Create from sets...</button>':''}</div></div>`;
}
function fontOpts() {
  const cats = [...new Set(LIB.fonts.map(f => f.cat))];
  return cats.map(c => `<optgroup label="${esc(c)}">${LIB.fonts.filter(f => f.cat === c).map(f => `<option value="${f.id}" ${f.id === L.text.font ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup>`).join('');
}
function renderProps() {
  const el = $('#props'); if (!el || !L) return;
  rememberPropertyDetails(el);
  const ae = document.activeElement, focus = ae && el.contains(ae) ? { id: ae.id, p: ae.dataset.p, ln: ae.dataset.ln, lf: ae.dataset.lf, s: ae.selectionStart, e: ae.selectionEnd } : null;
  propertyPanel(el); renderWarnings();
  if (focus) {
    const q = focus.p ? `[data-p="${focus.p}"]` : focus.id ? '#' + CSS.escape(focus.id) : focus.ln !== undefined ? `[data-ln="${focus.ln}"][data-lf="${focus.lf}"]` : '';
    const f = q && el.querySelector(q); if (f) { f.focus(); try { if (focus.s != null) f.setSelectionRange(focus.s, focus.e); } catch (e) {} }
  }
}
const mm = v => `${r2(num(v))} mm`;
const optName = (opts, v) => (opts.find(o => String(o[0]) === String(v)) || ['', ''])[1];
const headAction = (act, text) => `<button class="lnk" data-act="${act}">${text}</button>`;
const edgeFields = () => `${pSel('Top edge', 'size.edge', EDGE_OPTS)}${(L.size.edge || 'none') !== 'none' ? pIn('Edge size (mm)', 'size.edgeR') : ''}`;
function layoutSection() {
  const list = arrOpts(); if (!arrangementById(L.arr.id)) list.push([L.arr.id, L.arr.name || 'Custom']);
  return { key: 'layout', name: 'Contents and layout', sum: optName(list, L.arr.id) || 'Custom', action: headAction('saveArrangement', 'Save...'),
    body: `${pSel('Preset', 'arr.id', list)}${pIn('Margin (mm)', 'arr.margin')}${pIn('Gap (mm)', 'arr.gap')}${pIn('Symbol size (%)', 'arr.symPct')}${rowsHTML()}
      <div class="btnrow"><button class="btn small" data-act="setDefaultArr">Make default</button><button class="btn small" data-act="manageArrangements">Manage...</button></div>` };
}
function symbolSection() {
  const st = L.set, sy = L.symbol, rarities = st && st.src === 'vectors' && sy.src === 'set' ? st.rarities : [];
  const source = sy.src === 'wm' ? `Watermark: ${sy.wm || 'none'}` : !st ? 'No set chosen' : st.src === 'vectors' ? `mtg-vectors, folder ${st.folder}` : st.src === 'scryfall' ? 'Scryfall icon (no mtg-vectors symbol yet)' : 'No symbol for this set';
  return { key: 'symbol', name: 'Symbol', sum: `${optName(SYMBOL_STYLES, sy.style)}, ${st && sy.src !== 'wm' ? st.code : source}`,
    body: `${rarities.length ? pSel('Rarity', 'symbol.rarity', rarities.map(r => [r, rarityName(r)])) : ''}${pSel('Style', 'symbol.style', SYMBOL_STYLES)}
      ${slotSel(sy.style === 'twotone' ? 'Outline color' : 'Color', 'symbol.slot')}${sy.style === 'twotone' ? slotSel('Fill color', 'symbol.slot2') : ''}${readOnlyRow('Source', source)}` };
}
function textSection() {
  const font = LIB.fonts.find(f => f.id === L.text.font);
  return { key: 'text', name: 'Text', sum: `${font ? font.name : L.text.font.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join(' ')}, ${mm(L.text.size)}`,
    body: `<div class="prow"><label>Font</label><select data-p="text.font" data-t="str" aria-label="Font">${fontOpts()}</select></div>${pIn('Size (mm)', 'text.size')}${pIn('Bold', 'text.bold', 'bool')}${pIn('Italic', 'text.italic', 'bool')}${pIn('All capitals', 'text.upper', 'bool')}
      ${pSel('Alignment', 'text.align', [['center', 'Center'], ['left', 'Left'], ['right', 'Right']])}${slotSel('New text color', 'text.slot')}`,
    more: `${pIn('Minimum (mm)', 'text.min')}${pIn('Line spacing', 'text.spacing')}` };
}
function depthSection(name) {
  const dp = L.depth, opts = depthOpts();
  return { key: 'depth', name, sum: optName(opts, dp.id) || 'Custom', action: headAction('saveDepth', 'Save...'),
    body: `${pSel('Profile', 'depth.id', opts)}${pIn('Same depth for symbol and text', 'depth.sync', 'bool')}
    ${dp.sync ? `${pIn('Raised (mm)', 'depth.symbol.raise')}${pIn('Sunk (mm)', 'depth.symbol.sink')}${pIn('Engrave', 'depth.symbol.engrave', 'bool')}`
      : `${pIn('Symbol raised (mm)', 'depth.symbol.raise')}${pIn('Symbol sunk (mm)', 'depth.symbol.sink')}${pIn('Engrave symbol', 'depth.symbol.engrave', 'bool')}
    ${pIn('Text raised (mm)', 'depth.text.raise')}${pIn('Text sunk (mm)', 'depth.text.sink')}${pIn('Engrave text', 'depth.text.engrave', 'bool')}`}` };
}
const colorsSection = () => ({ key: 'colors', name: 'Colors', sum: `Base ${optName(slotOpts(), L.base.slot)}`, action: headAction('paletteDlg', 'Filament colors...'),
  body: `${slotSel('Base', 'base.slot')}<div class="note">Numbers are filament slots in the slicer.</div>` });
const nameField = word => pIn('Name', 'name', 'str', `placeholder="${esc(L.set ? fixDashes(L.set.name) : word + ' name')}"`);
function labelSections() {
  return [{ key: 'size', name: 'Name and size', sum: `${mm(L.size.w).replace(' mm', '')} x ${mm(L.size.h)}, ${mm(L.size.t)} thick`, action: headAction('saveSize', 'Save size...'),
    body: `${nameField('Label')}${pSel('Size', 'size.preset', sizeOpts())}${pIn('Width (mm)', 'size.w')}${pIn('Height (mm)', 'size.h')}${pIn('Base (mm)', 'size.t')}
      <div class="btnrow"><button class="btn small" data-act="sizeDlg">Scale...</button>${LABEL_SET?'':'<button class="btn small" data-act="fitDrawer">Size to drawer holder</button>'}</div>`,
    more: `${pIn('Corners (mm)', 'size.r')}${edgeFields()}` },
  layoutSection(), symbolSection(), textSection(), depthSection('Depth'), colorsSection()];
}
function dividerShapeOpts() { return DIVIDER_SHAPES.concat(SAVED.presets.dividers || []).map(d => [d.id, d.name + ((SAVED.presets.dividers || []).includes(d) ? ' (saved)' : '')]).concat([['custom', 'Custom']]); }
function dividerSections() {
  const pt = L.div.pattern || {}, solid = !pt.kind || pt.kind === 'solid', info = (MODEL && MODEL.info && MODEL.info.pattern) || null, backs = [['off', 'Off (front only)'], ['flush', 'Flush inlay'], ['engrave', 'Engraved']];
  return [{ key: 'size', name: 'Shape and size', sum: `${optName(dividerShapeOpts(), L.div.shape) || 'Custom'}, ${mm(L.size.t)} thick`, action: headAction('saveDivider', 'Save shape...'),
    body: `${nameField('Divider')}${pSel('Shape', 'div.shape', dividerShapeOpts())}${pIn('Width (mm)', 'size.w')}${pIn('Height (mm)', 'size.h')}${pIn('Thickness (mm)', 'size.t')}${pIn('Tab height (mm)', 'div.tabH')}${pIn('Tab inset (mm)', 'div.tabInset')}
      <div class="btnrow"><button class="btn small" data-act="fitDrawer">Size to drawer interior</button></div>`,
    more: `${pIn('Top band (mm)', 'div.band')}${pIn('Corners (mm)', 'size.r')}${edgeFields()}` },
  { key: 'pattern', name: 'Cut-out pattern', sum: optName(PATTERN_OPTS, pt.kind || 'solid'), body: pSel('Pattern', 'div.pattern.kind', PATTERN_OPTS) + (solid ? '' : `${pIn('Hole width (mm)', 'div.pattern.w')}${pIn('Hole height (mm)', 'div.pattern.h')}${pIn('Border (mm)', 'div.pattern.border')}
    <div class="note">${info ? `${info.holes} holes. ` : ''}Holes cut off by the border are kept when at least a quarter remains.</div>`),
    more: solid ? '' : `${pIn('Column spacing (mm)', 'div.pattern.cx')}${pIn('Row spacing (mm)', 'div.pattern.cy')}${pIn('Stagger rows', 'div.pattern.stagger', 'bool')}` },
  layoutSection(), symbolSection(), textSection(), depthSection('Depth (front)'),
  { key: 'back', name: 'Back face', sum: optName(backs, L.div.back.mode), body: `${pSel('Back', 'div.back.mode', backs)}${L.div.back.mode !== 'off' ? pIn('Sunk (mm)', 'div.back.sink') : ''}
    <div class="note">The back carries the same symbol and text, mirrored so they read from behind. It lies on the print bed, so it can be flush or engraved but not raised.</div>` },
  colorsSection()];
}
function renderWarnings() {
  const w = $('#propwarn'); if (!w) return;
  const list = (VIEW_MODEL?.kind === 'wood' ? VIEW_MODEL.warnings : MODEL ? MODEL.warnings : []).concat(BUILD_ERR ? [BUILD_ERR] : []);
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
const previewOptionsEl = $('#preview-options');
for (const el of [propsEl, previewOptionsEl]) el.addEventListener('toggle', e => {
  if(e.target.matches('details[data-tree-key]') && el.contains(e.target)) PROPERTY_DETAIL_OPEN.set(e.target.dataset.treeKey,e.target.open);
},true);
propsEl.addEventListener('input', e => {
  if (e.target.id !== 'prop-search') return;
  PROPERTY.query = e.target.value;
  const on = !!PROPERTY.query.trim();
  $('#prop-results').innerHTML = on ? propertyResults() : '';
  $('#prop-results').hidden = !on; $('#prop-body').hidden = on;
});
propsEl.addEventListener('click', e => {
  if (e.target.closest('[data-stop-coupon]')) {
    exportDrawerStopCoupon().catch(error => { console.error(error); flash(error.message); });
    return;
  }
  if (e.target.closest('[data-apply-toploader]')) {
    $('[data-drawer-preset]').dispatchEvent(new Event('change', {bubbles:true}));
    return;
  }
  const tab=e.target.closest('[data-property-tab]');
  if(tab) { openProperties(tab.dataset.propertyTab); $(`[data-property-tab="${tab.dataset.propertyTab}"]`).focus(); return; }
  if(e.target.closest('[data-property-back]')) {
    const from=PROPERTY.open[propertyTab()]; openProperties(propertyTab(),'',{keepView:true});
    const row=propsEl.querySelector(`.plist [data-open-section="${from}"]`); if(row) { row.focus({preventScroll:true}); row.scrollIntoView({block:'nearest'}); }
    return;
  }
  const section=e.target.closest('[data-open-section]');
  if(section) {
    const {openTab,openSection,openPath}=section.dataset;
    openProperties(openTab||propertyTab(),openSection,{path:openPath,keepView:!openTab});
    if(!openPath) propsEl.querySelector(`[data-section="${openSection}"] h3`)?.focus({preventScroll:true});
    return;
  }
  const pick=e.target.closest('[data-design-pick]'), act=e.target.closest('[data-design-act]');
  if(pick||act) {
    const kind=e.target.closest('[data-list-kind]').dataset.listKind;
    if(pick) { selectDesign(kind,pick.dataset.designPick); return; }
    ({add:()=>newProjectDesign(kind),duplicate:()=>duplicateProjectDesign(kind),rename:()=>renameProjectDesign(kind),delete:()=>deleteProjectDesign(kind),saved:()=>addSavedDesigns(kind),sets:()=>createLabelsDlg()})[act.dataset.designAct]();
  }
});
previewOptionsEl.addEventListener('click', e => {
  const layers=e.target.closest('[data-layers]'); if(layers) showLayers(layers.dataset.layers);
});
previewOptionsEl.addEventListener('change', e => { if (e.target.id === 'preview-guides') ACTIONS.toggleGuides(); });
// whether the panel is open while the page places the panels itself (see arrange in app.js)
let previewOpen = false;
const showPreviewOptions = open => open ? showPanel('preview') : closePanel('preview');
function markPreviewOptions(open) {
  previewOptionsEl.classList.toggle('hidden', !open);
  $('#preview-options-button').setAttribute('aria-expanded', String(open)); $('#preview-options-button').classList.toggle('on', open);
  if (open) renderPartToggles();
}
$('#preview-options-button').addEventListener('click', () => showPreviewOptions(previewOptionsEl.classList.contains('hidden')));
$('#preview-options-close').addEventListener('click', () => { showPreviewOptions(false); $('#preview-options-button').focus(); });
function propertyChange(e) {
  const t = e.target, p = t.dataset.p;
  if (t.id === 'prop-search' || t.closest('#drawing-properties, #preview-positions')) return;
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
  if (p === 'drawers.cardImage' && t.value === 'choose') { renderPartToggles(); host.chooseCard?.(); return; }
  if (p?.startsWith('drawers.wood.')) { changeWoodSetting(t); return; }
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
        flash(type === 'int' ? 'Enter a whole number.' : 'Enter a number.'); renderProps(); return;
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
    let fits=[], offsetClamped=false, lowered=[];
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
      if (p === 'drawers.wall') candidate.shelfWall = 0;
      if (p === 'drawers.guideProjection') candidate.shelfGuide = 0;
      const fillShelf = p === 'drawers.shelf' || p === 'drawers.shelfHandles' || /^drawers\.shelf(Width|Height|Depth)$/.test(p) || (t.hasAttribute('data-drawer-preset') && candidate.shelf !== 'none');
      sizeRearWalls();
      applyDrawerObjectSizing(candidate);
      lowered = fitDrawersToShelf(candidate, fillShelf);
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
      sizeRearWalls(); placeDrawerMagnets(candidate);
      if (drawerShelf(candidate)) fitDrawersToShelf(candidate);
      syncDrawerDepth(candidate); validateDrawerSystem(candidate);
      fits=fitProjectDocuments(candidate,previous);
    }
    catch (err) { flash(err.message); renderProps(); return; }
    const adjusted=['labelWidth','labelHeight','handleX','handleZ'].filter(key=>p!==`drawers.${key}`&&candidate[key]!==previous[key]);
    candidate.labels = Array.from({length: candidate.columns*candidate.rows}, (_, i) => candidate.labels[i] || null);
    if (p === 'drawers.shelf') V3.fitted = ''; // show the whole shelf
    updateDrawerDesign(doc => { doc.drawers = candidate; }, fits);
    if(lowered.length) flash(`This shelf has room for ${candidate.columns} across and ${candidate.rows} high.`);
    else if(adjusted.length) flash('Adjusted holder or handle settings to fit the resized drawer.');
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
}
for (const el of [propsEl, previewOptionsEl]) el.addEventListener('change', propertyChange);
propsEl.addEventListener('click', e => {
  const focus = e.target.closest('[data-drawer-focus]');
  if (focus && L.kind === 'drawers') { focusDrawerLabel(Number(focus.dataset.drawerFocus)); return; }
  rowsClick(e.target);
});
propsEl.addEventListener('keydown', e => { if (e.target.id === 'prop-search') { if (e.key === 'Escape' && PROPERTY.query) { e.stopPropagation(); PROPERTY.query = ''; renderProps(); } else if (e.key === 'Enter') propsEl.querySelector('#prop-results [data-open-section]')?.click(); return; } if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
