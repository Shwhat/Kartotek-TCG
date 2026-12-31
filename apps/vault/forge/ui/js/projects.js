// Project tabs retain independent documents and undo histories. A project holds lists of labels and dividers
// (PROJECT.lists); PROJECT.tabs.label and PROJECT.tabs.divider are the active entries of those lists, and every
// entry has a stable id (pid) and a name. Drawers choose labels by pid.
let PROJECT = null;
const DESIGN_KINDS = ['label', 'divider', 'drawers'], LISTED_KINDS = ['label', 'divider'];
const DESIGN_PREFIX = { label: 'l_', divider: 'v_' };
function projectChanged() { if (PROJECT) { PROJECT.dirty = true; PROJECT.revision++; } }
function rememberDesign() {
  if (!PROJECT || !L) return;
  const values = { doc: L, id: labelId, dirty, undo: undoStack, redo: redoStack }, tab = PROJECT.tabs[PROJECT.active];
  if (tab) Object.assign(tab, values); else PROJECT.tabs[PROJECT.active] = values;
  if (LISTED_KINDS.includes(PROJECT.active)) designList(PROJECT.active);
}
const designName = (kind, n) => `${kind === 'label' ? 'Label' : 'Divider'} ${n}`;
// the labels or dividers of the project, with the active one always included
function designList(kind) {
  if (!PROJECT.lists) PROJECT.lists = { label: [], divider: [] };
  const list = PROJECT.lists[kind], tab = PROJECT.tabs[kind];
  if (tab && !list.includes(tab)) {
    if (!tab.pid) tab.pid = DESIGN_PREFIX[kind] + uid();
    if (!tab.name) { let n = list.length + 1; while (list.some(t => t.name === designName(kind, n))) n++; tab.name = designName(kind, n); }
    list.push(tab);
  }
  return list;
}
// the current document of a list entry (the open design is L)
function designDoc(kind, tab) { return PROJECT.active === kind && PROJECT.tabs[kind] === tab ? L : tab.doc; }
function activeDesignId(kind) { projectDesign(kind); designList(kind); return PROJECT.tabs[kind].pid; }
function designById(kind, pid) { return designList(kind).find(t => t.pid === pid) || null; }
// copies of the project labels that drawers use, by pid
function projectLabelDocs(doc) {
  const out = {}; if (!PROJECT || !doc || doc.kind !== 'drawers') return out;
  for (const sel of doc.drawers.labels) if (sel && sel.labelId && !sel.label && !out[sel.labelId]) {
    const tab = designById('label', sel.labelId); if (tab) out[sel.labelId] = clone(designDoc('label', tab));
  }
  return out;
}
function makeProjectDesign(kind) {
  if (kind === 'label') return newLabel();
  if (kind === 'divider') return newDivider();
  const label = PROJECT && PROJECT.tabs.label;
  const doc = newDrawerSystem();
  if (label) doc.drawers.labels[0] = { labelId: activeDesignId('label') };
  return doc;
}
// the coordinated starting settings of new projects, also used for designs added or reset later
const projectSlot = n => palette().length >= n ? n : nearestSlot(STARTING_PALETTE[n - 1].color);
// a layout made the default in the project wins over the starting layout
function applyStartingLayout(doc, id, settings) {
  if (doc.kind === 'label' && PREFS.defaultArr !== PREFS_DEFAULT.defaultArr && arrangementById(PREFS.defaultArr)) return;
  doc.arr = arrFrom(ARRANGEMENTS.find(x => x.id === id));
  Object.assign(doc.arr, settings, { id: 'custom', name: 'Custom' });
  if (doc.kind === 'label') doc.arr.rows = [row(symItem()), row(textItem('name'))];
}
function applyStartingColors(doc) {
  doc.base.slot = projectSlot(1); doc.symbol.slot = projectSlot(7); doc.symbol.slot2 = projectSlot(3); doc.text.slot = projectSlot(2);
  for (const item of textItems(doc)) item.slot = projectSlot(2);
}
function applyProjectLabelDefaults(label) {
  Object.assign(label.size,{preset:'custom',w:76,h:100,t:1.6,r:0.99,edge:'round',edgeR:0.0024});
  applyStartingLayout(label,'stack',{margin:6.43,gap:2.75});
  label.depth={id:'custom',sync:true,symbol:{raise:0,sink:0.4,engrave:false},text:{raise:0,sink:0.4,engrave:false}};
  Object.assign(label.text,{font:'comic-neue',bold:true,italic:false,upper:false,size:6.43,min:2.75,spacing:1.15,align:'center'});
  applyStartingColors(label);
  return label;
}
function applyProjectDividerDefaults(divider) {
  Object.assign(divider.size,{preset:'custom',w:80,h:87,t:2,r:0.55,edge:'none',edgeR:0.4});
  applyStartingLayout(divider,'divband',{margin:1.5,gap:2});
  divider.depth={id:'custom',sync:true,symbol:{raise:0,sink:0.2407,engrave:false},text:{raise:0,sink:0.2407,engrave:false}};
  Object.assign(divider.text,{font:'comic-neue',bold:true,italic:false,upper:false,size:7,min:3,spacing:1.15,align:'center'});
  Object.assign(divider.div,{shape:'custom',band:14.51,tabH:15,tabInset:2,pattern:{kind:'slot',border:2,w:3,h:16,cx:5.5,cy:18,stagger:false},back:{mode:'flush',sink:0.5}});
  applyStartingColors(divider);
  return divider;
}
function applyProjectDrawerDefaults(doc) {
  const d=doc.drawers;
  Object.assign(d,{columns:1,rows:1,housing:'modular',wall:4,housingWall:3,housingRearWallBase:5,aboveCardClearance:10,
    drawerSlot:projectSlot(2),housingSlot:projectSlot(10),handleSlot:projectSlot(1),
    frontThickness:7,frontGap:0.4,recessFront:true,recessFrame:false,frameWidth:0.49,frontEdge:'round',
    perforation:{floor:'solid',sides:'solid',w:3,h:16,cx:5.5,cy:18,stagger:false,border:2},
    slotCount:10,slotWidth:2.7,slotDepth:2,slotHeight:30,dividerExposedHeight:44,dividerBottomOffset:20,
    magnetCount:2,magnetDiameter:8,cardPreviewType:'toploader',toploaderOpacity:100,
    handle:'angled',handleWidth:63,handleHeight:6,handleDepth:15.9,handleZ:-48.5,handleEdgeBlend:1.5,
    holderSize:'toploader',labelWidth:76.4,labelHeight:101,autoFit:true,labelClearX:0.2,labelClearY:0.5,labelClearDepth:0.5,
    holderLipWidth:3,holderLipThickness:2,holderBackThickness:2,holderSlotGap:3,holderThicknessLinked:true,
    stopEnabled:true,stopRetainedDepth:16,stopHoleDiameter:6.35,stopPegSquare:true,stopPegFlange:false,
    jointEnabled:true,jointPilotDiameter:5.2,jointPocketLength:25,jointOffsetX:21,jointOffsetZ:22,
    dowelEnabled:true,dowelDiameter:2,
    printer:{width:350,depth:350,height:350,margin:5,mode:'warn'},
    connectors:false,depthDriver:'housing',housingDepth:100,labels:d.labels.slice(0,1)});
  d.drawerRearWall=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
  applyDrawerObjectSizing(d); fitDrawerFrontAttachments(d); applyDrawerAutoEdges(d);
  // the hardware minimum follows the front edge size
  d.housingRearWall=Math.max(d.drawerRearWall,drawerHardwareRearMinimum(d));
  // without rounding remainders, so that the depth fields show 100 and later edits keep the depth
  placeDrawerMagnets(d);
  syncDrawerDepth(d); d.depth=r2(d.depth); d.housingDepth=r2(d.housingDepth); d.assemblyDepth=r2(d.assemblyDepth);
  validateDrawerSystem(d);
  return doc;
}
// colors and part opacity that were already chosen in the project stay
function applyStartingPreferences() {
  if (!PREFS.palette) PREFS.palette = clone(STARTING_PALETTE);
  if (!PREFS.partOpacity) {
    PREFS.partOpacity = clone(STARTING_OPACITY);
    for (const [key, value] of Object.entries(STARTING_OPACITY)) LAYER_OPACITY.set(key, value);
  }
}
function applyNewProjectDefaults() {
  applyStartingPreferences();
  const label=projectDesign('label'), divider=projectDesign('divider'), drawers=projectDesign('drawers'), d=drawers.drawers;
  applyProjectLabelDefaults(label); applyProjectDividerDefaults(divider);
  d.labels=[{labelId:activeDesignId('label')}];
  applyProjectDrawerDefaults(drawers);
  fitDocumentToDrawer(label,d,true); fitDocumentToDrawer(divider,d,true);
}
// the designs of a project that has never been saved
function startProject() {
  L=newLabel(); labelId=''; dirty=false; undoStack=[]; redoStack=[];
  initProject();
  for (const kind of DESIGN_KINDS) projectDesign(kind);
  applyNewProjectDefaults();
}
// a label set has no drawers; what asks for them gets a plain drawer system that is not kept
let noDrawers = null;
function projectDesign(kind) {
  if (LABEL_SET && kind === 'drawers') return noDrawers ||= newDrawerSystem();
  if (!PROJECT.tabs[kind]) { PROJECT.tabs[kind] = { doc: makeProjectDesign(kind), id: '', dirty: false, undo: [], redo: [] }; if (LISTED_KINDS.includes(kind)) designList(kind); }
  return PROJECT.tabs[kind].doc;
}
function initProject(saved = null) {
  const previous={project:PROJECT,doc:L,id:labelId,dirty,undo:undoStack,redo:redoStack};
  try { initializeProject(saved); }
  catch(error) {
    PROJECT=previous.project;L=previous.doc;labelId=previous.id;dirty=previous.dirty;undoStack=previous.undo;redoStack=previous.redo;
    throw error;
  }
}
function initializeProject(saved = null) {
  const project = { active: L.kind, tabs: {}, id: '', fileSaved: false, dirty: false, revision: 0, preview: normalizePreviewSettings(saved && saved.preview), drawings: normalizeDrawingSettings(saved && saved.drawings) };
  if (saved) {
    if (saved.schema !== 1 || !DESIGN_KINDS.includes(saved.active) || !saved.tabs) throw new Error('Unsupported or invalid project.');
    project.id = saved.id || '';
    project.fileSaved = !!saved.fileSaved;
    project.dirty = !!saved.dirty;
    for (const kind of DESIGN_KINDS) {
      const tab = saved.tabs[kind];
      if (!tab) continue;
      const doc = normalizeLabel(clone(tab.doc));
      if (doc.kind !== kind) throw new Error(`The ${kind} project tab has the wrong document type.`);
      project.tabs[kind] = { doc, id: tab.id || '', dirty: !!tab.dirty, undo: [], redo: [], pid: tab.pid, name: tab.name };
    }
    project.lists = { label: [], divider: [] };
    for (const kind of LISTED_KINDS) for (const item of (saved.lists && saved.lists[kind]) || []) {
      const active = project.tabs[kind] && project.tabs[kind].pid && project.tabs[kind].pid === item.pid;
      if (active) { project.lists[kind].push(project.tabs[kind]); continue; }
      const doc = normalizeLabel(clone(item.doc)); if (doc.kind !== kind) throw new Error(`A project ${kind} has the wrong document type.`);
      project.lists[kind].push({ doc, id: item.id || '', dirty: !!item.dirty, undo: [], redo: [], pid: item.pid, name: item.name });
    }
    if (!project.tabs[saved.active]) throw new Error('The active project tab is missing.');
    project.active = saved.active;
    const tab = project.tabs[project.active];
    L = tab.doc; labelId = tab.id; dirty = tab.dirty; undoStack = []; redoStack = [];
  }
  PROJECT = project;
  for (const kind of LISTED_KINDS) if (PROJECT.tabs[kind]) designList(kind);
  const previous=saved?.tabs?.drawers?.doc?.drawers, drawer=PROJECT.tabs.drawers?.doc.drawers;
  if (drawer) snapSavedPreviewSlots(PROJECT.preview, drawer);
  if (previous && (drawerToploaderLocked(drawer) || (drawer?.autoFit && (previous.labelWidth!==drawer.labelWidth || previous.labelHeight!==drawer.labelHeight)))) {
    for(const {tab,updated} of fitProjectDocuments(drawer)) {tab.doc=updated;tab.dirty=true;}
    L=PROJECT.tabs[PROJECT.active].doc;dirty=PROJECT.tabs[PROJECT.active].dirty;PROJECT.dirty=true;
  }
  if (!saved) rememberDesign();
}
function projectAutosave() {
  if (!PROJECT) return null;
  rememberDesign();
  const tabs = {};
  for (const kind of DESIGN_KINDS) {
    const tab = PROJECT.tabs[kind];
    if (tab) tabs[kind] = { doc: clone(tab.doc), id: tab.id, dirty: tab.dirty, pid: tab.pid, name: tab.name };
  }
  const lists = {};
  for (const kind of LISTED_KINDS) if (PROJECT.tabs[kind]) lists[kind] = designList(kind).map(t => ({ pid: t.pid, name: t.name, doc: clone(t.doc), id: t.id, dirty: t.dirty }));
  return { schema: 1, active: PROJECT.active, id: PROJECT.id, fileSaved: PROJECT.fileSaved, dirty: PROJECT.dirty, drawings: clone(PROJECT.drawings), preview: clone(PROJECT.preview), tabs, lists };
}
function standaloneDesign() {
  const doc = clone(L);
  if (doc.kind === 'drawers') {
    doc.drawers.labels = doc.drawers.labels.map(item => {
      const tab = item && item.labelId && !item.label && designById('label', item.labelId);
      return tab ? { label: clone(designDoc('label', tab)), labelId: '', labelName: tab.name + ' (saved copy)' } : item;
    });
  }
  return doc;
}
function switchDesign(kind) {
  if (!PROJECT || !DESIGN_KINDS.includes(kind)) return;
  if (PROJECT.active === kind) return;
  rememberDesign();
  projectDesign(kind);
  PROJECT.active = kind;
  const tab = PROJECT.tabs[kind];
  L = tab.doc; labelId = tab.id; dirty = tab.dirty; undoStack = tab.undo; redoStack = tab.redo;
  render(); scheduleAutosave();
}
function saveProject() {
  rememberDesign();
  for (const kind of DESIGN_KINDS) projectDesign(kind);
  const existing = SAVED.labels.find(x => x.id === PROJECT.id && x.label && x.label.kind === 'project');
  const persist = async name => {
    const currentProject = PROJECT, revision = PROJECT.revision;
    const snapshot = projectAutosave();
    const project = { kind: 'project', schema: 1, active: snapshot.active, drawings: snapshot.drawings, preview: snapshot.preview, tabs: snapshot.tabs, lists: snapshot.lists };
    const item = { id: existing ? existing.id : 'p_' + uid(), name, updated: new Date().toISOString(), label: project };
    const saved = existing ? SAVED.labels.map(x => x.id === item.id ? item : x) : SAVED.labels.concat([item]);
    try {
      await host.write('labels.json', saved);
      SAVED.labels = saved;
      if (PROJECT === currentProject) { PROJECT.id = item.id; PROJECT.fileSaved=false; PROJECT.dirty = PROJECT.revision !== revision; }
      renderLabels(); scheduleAutosave(); flash('Project saved as ' + name);
    } catch (e) { console.error(e); flash('Could not save project: ' + e.message); }
  };
  const saveFile = async (name, location) => {
    const currentProject=PROJECT, revision=PROJECT.revision, snapshot=projectAutosave();
    const project={format:'TopLabel project',version:APP_VERSION,project:{kind:'project',schema:1,active:snapshot.active,drawings:snapshot.drawings,preview:snapshot.preview,tabs:snapshot.tabs,lists:snapshot.lists}};
    const filename = safeFile(name) + '.toplabel.json';
    const contents = JSON.stringify(project, null, 2);
    try {
      let savedName = filename;
      if (location === 'download') download(filename, contents, 'application/json');
      else {
        const handle = await window.showSaveFilePicker({suggestedName:filename,types:[{description:BRAND.name + ' project',accept:{'application/json':['.json']}}]});
        const writable = await handle.createWritable();
        await writable.write(contents);
        await writable.close();
        savedName = handle.name;
      }
      if(PROJECT===currentProject) { PROJECT.id=''; PROJECT.fileSaved=true; PROJECT.dirty=PROJECT.revision!==revision; }
      scheduleAutosave(); flash(location === 'download' ? 'Project download started for ' + savedName : 'Project saved to ' + savedName);
    } catch(e) {
      if(e.name==='AbortError') { flash('Project save cancelled.'); return; }
      console.error(e); flash('Could not save project: '+e.message);
    }
  };
  // browsers refuse the save picker inside a sandboxed frame
  const pickerAvailable = window === parent && window.isSecureContext && typeof window.showSaveFilePicker === 'function';
  const locations = [
    ...(pickerAvailable ? [['computer', 'Choose a file on this computer']] : []),
    ['download', 'Download project file'],
    ['project', 'Saved designs in this project']
  ];
  dialog('Save project', [['name', 'Project name', existing ? existing.name : 'Card storage project', 'text'],
    ['location','Save location',locations[0][0],'select',locations]], v => {
    if (!v.name) { alert('Enter a project name.'); return false; }
    if (v.location === 'project') persist(v.name); else saveFile(v.name, v.location);
  }, 'Save', '<div class="note">Saves the label, divider and drawer designs together. Your browser controls where downloads are saved.</div>');
}
function openProjectFile() {
  const input=document.createElement('input'); input.type='file'; input.accept='.json,application/json';
  input.onchange=async()=>{
    const file=input.files[0]; if(file) openProjectText(file.name,await file.text());
  };
  input.click();
}
function openProjectText(name,text) {
  if(!confirmDiscard()) return;
  try {
    const data=JSON.parse(text);
    if (data.format === 'TopLabel settings') { openProjectSettings(data); return; }
    if(data.format!=='TopLabel project' || !data.project || data.project.kind!=='project') throw new Error('Choose a ' + BRAND.name + ' project or settings JSON file.');
    openProject(data.project,''); PROJECT.fileSaved=true; scheduleAutosave(); flash('Opened project ' + name);
  } catch(e) { console.error(e); flash('Could not open project: ' + e.message); }
}
function openProject(doc, id) {
  initProject({ schema: doc.schema, active: doc.active, tabs: doc.tabs, lists: doc.lists, drawings: doc.drawings, preview: doc.preview, id, dirty: false });
  PREFS.workView=PROJECT.active==='drawers'?'assembly':PROJECT.active; savePrefs();
  V3.fitted = ''; render(); scheduleAutosave();
}
function newProject(profile = null) {
  if (!confirmDiscard()) return;
  if (profile) {
    try { initProject(clone(profile.project)); }
    catch(e) { flash('Could not open project template: ' + e.message); return; }
    PROJECT.id=''; PROJECT.fileSaved=false; PROJECT.dirty=false;
    for (const kind of DESIGN_KINDS) {
      const tab=PROJECT.tabs[kind]; if(tab) { tab.id=''; tab.dirty=false; }
    }
    for (const kind of LISTED_KINDS) for (const tab of (PROJECT.lists && PROJECT.lists[kind]) || []) { tab.id=''; tab.dirty=false; }
    labelId=''; dirty=false;
  } else {
    startProject();
  }
  PREFS.workView='assembly'; savePrefs();
  V3.fitted=''; render(); scheduleAutosave(); flash('New project');
}
function saveProjectProfile() {
  rememberDesign(); for(const kind of DESIGN_KINDS) projectDesign(kind);
  dialog('Save as project template', [['name','Template name','','text'],['default','Use for new projects',true,'check']], v=>{
    if(!v.name) { alert('Enter a template name.'); return false; }
    const snapshot=projectAutosave();
    snapshot.id=''; snapshot.fileSaved=false; snapshot.dirty=false;
    for(const tab of Object.values(snapshot.tabs)) { tab.id=''; tab.dirty=false; }
    for(const list of Object.values(snapshot.lists||{})) for(const tab of list) { tab.id=''; tab.dirty=false; }
    const profiles=(SAVED.presets.projectProfiles||[]).filter(p=>p.name!==v.name);
    profiles.push({name:v.name,project:snapshot});
    const presets=Object.assign({},SAVED.presets,{projectProfiles:profiles,defaultProjectProfile:v.default?v.name:SAVED.presets.defaultProjectProfile});
    host.write('presets.json',presets).then(()=>{SAVED.presets=presets;flash('Project template saved.');}).catch(e=>flash('Could not save project template: '+e.message));
  },'Save','<div class="note">Templates are kept in this project and include all three designs.</div>');
}
function manageProjectProfiles() {
  const profiles=SAVED.presets.projectProfiles||[];
  if(!profiles.length) { flash('Save a project template first.'); return; }
  dialog('Project templates', [['profile','Template',profiles[0].name,'select',profiles.map(p=>[p.name,p.name])],
    ['action','Action','new','select',[['new','Start a new project from this template'],['default','Make this the default'],['delete','Delete this template']]]], v=>{
    const profile=profiles.find(p=>p.name===v.profile); if(!profile) { flash('Project template not found.'); return; }
    if(v.action==='new') { newProject(profile); return; }
    const presets=Object.assign({},SAVED.presets);
    if(v.action==='default') presets.defaultProjectProfile=profile.name;
    else { presets.projectProfiles=profiles.filter(p=>p!==profile); if(presets.defaultProjectProfile===profile.name) presets.defaultProjectProfile=''; }
    host.write('presets.json',presets).then(()=>{SAVED.presets=presets;flash('Project templates updated.');}).catch(e=>flash('Could not update project templates: '+e.message));
  },'Apply');
}
async function exportProjectSettings(kind) {
  rememberDesign();
  const kinds=kind==='all'?DESIGN_KINDS:[kind];
  const files=kinds.map(k=>{
    const data = {
      format: 'TopLabel settings', version: APP_VERSION, kind: k, document: projectDesign(k),
      filaments: palette(), partOpacity: Object.fromEntries(LAYER_OPACITY),
      export: { bed: PREFS.bed, colors3mf: PREFS.colors3mf, namePattern: PREFS.namePattern }
    };
    if (k === 'drawers') data.projectDependencies = {
      label: projectDesign('label'), divider: projectDesign('divider'),
      labelId: activeDesignId('label'), dividerId: activeDesignId('divider'),
      labels: designList('label').map(({ pid, name, doc }) => ({ pid, name, doc })),
      dividers: designList('divider').map(({ pid, name, doc }) => ({ pid, name, doc }))
    };
    return {name:`${BRAND.name}-${k}-settings.json`,data:JSON.stringify(data,null,2)};
  });
  if(kind==='all') download(BRAND.name + '-settings.zip',await makeZip(files));
  else download(files[0].name,files[0].data,'application/json');
  flash(kind==='all'?'Exported settings for all three designs.':`Exported ${kind} settings.`);
}
function openProjectSettings(data) {
  const { kind, document: doc, projectDependencies: dependencies, filaments, partOpacity } = data;
  if (!DESIGN_KINDS.includes(kind) || doc?.kind !== kind) throw new Error('The settings file has an invalid design.');
  if (filaments !== undefined && (!Array.isArray(filaments) || !filaments.length ||
      filaments.some(slot => typeof slot?.name !== 'string' || !/^#[0-9a-f]{6}$/i.test(slot.color)))) {
    throw new Error('The settings file has an invalid filament palette.');
  }
  const opacity = Object.entries(partOpacity || {});
  if (opacity.some(([, value]) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error('The settings file has an invalid part opacity.');
  }
  const project = { schema: 1, active: kind, tabs: { [kind]: { doc } }, lists: {} };
  if (kind === 'drawers') {
    validateDrawerSystem(normalizeDrawerSystem(doc).drawers);
    for (const dependent of LISTED_KINDS) {
      const active = dependencies?.[dependent];
      const list = dependencies?.[dependent + 's'] || [];
      project.lists[dependent] = list;
      if (!active) continue;
      const tab = list.find(item => item.pid === dependencies[dependent + 'Id']) ||
        list.find(item => JSON.stringify(item.doc) === JSON.stringify(active));
      project.tabs[dependent] = tab || { doc: active };
    }
  }
  openProject(project, '');
  if (filaments) PREFS.palette = filaments;
  if (partOpacity !== undefined) {
    LAYER_OPACITY.clear();
    for (const [key, value] of opacity) LAYER_OPACITY.set(key, value);
    PREFS.partOpacity = Object.fromEntries(LAYER_OPACITY);
  }
  projectChanged();
  render();
  scheduleAutosave();
  flash('Imported ' + kind + ' settings.');
}
function fitDocumentToDrawer(doc, d, automatic = false) {
  const kind=doc.kind;
  if(!automatic) delete doc.drawerFitReference;
  const ref=automatic?(doc.drawerFitReference || (doc.drawerFitReference={width:doc.size.w,height:doc.size.h,values:{}})):null;
  if(ref && (!(ref.width>0) || !(ref.height>0) || !ref.values || typeof ref.values!=='object')) throw new Error('The saved automatic sizing reference is invalid.');
  const scaleValue=(key,value,factor)=>{
    if(!ref) return r2(value*factor);
    const prev=ref.values[key];
    if(prev && (!Number.isFinite(prev.base)||!Number.isFinite(prev.factor)||prev.factor<=0)) throw new Error('The saved automatic sizing reference is invalid.');
    const base=prev && value===prev.last ? prev.base : value/(prev?prev.factor:1);
    const result=r2(base*factor); ref.values[key]={base,last:result,factor}; return result;
  };
  const fixedValue=(key,value,result,factor)=>{
    if(ref) { scaleValue(key,value,factor); ref.values[key].last=result; }
    return result;
  };
  const baseValue=(key,value)=>{
    const prev=ref && ref.values[key];
    return prev ? (value===prev.last ? prev.base : value/prev.factor) : value;
  };
  if (kind === 'label') {
    if(d.labelMode!=='holder') throw new Error('Choose a removable label holder in the Drawers settings first.');
    const front=d.frontOverlap||d.frontExtraWidth>0||d.frontExtraHeight>0;
    const locked = drawerToploaderLocked(d) ? drawerToploaderLabelSize(d) : null;
    const w = locked?.w ?? Math.floor((d.labelWidth-2*d.labelClearX-0.001)*100)/100;
    const h = locked?.h ?? Math.floor((d.labelHeight-2*d.labelClearY-0.001)*100)/100;
    const slotDepth=front?d.frontThickness-d.holderBackThickness-d.holderLipThickness-0.2:2.5;
    const depth=baseValue('thickness',doc.size.t);
    const zs=locked ? locked.t/depth : Math.min(1,(slotDepth-d.labelClearDepth-0.01)/depth);
    if(w<5||h<5||zs<=0||depth*zs<0.2) throw new Error('The holder is too small or shallow for this label. Increase its size or front thickness.');
    const scale = ref ? Math.min(w/ref.width,h/ref.height) : Math.min(w / doc.size.w, h / doc.size.h);
    doc.size.w = w; doc.size.h = h; doc.size.preset = 'custom';
    doc.size.r = scaleValue('radius',doc.size.r,scale); doc.arr.margin = scaleValue('margin',doc.arr.margin,scale);
    doc.arr.gap = scaleValue('gap',doc.arr.gap,scale); doc.text.size = scaleValue('textSize',doc.text.size,scale);
    doc.text.min = scaleValue('textMin',doc.text.min,scale);
    const fitDepth=(key,value)=>fixedValue(key,value,Math.floor((baseValue(key,value)*zs+1e-8)*10000)/10000,zs);
    doc.size.t=locked ? fixedValue('thickness',doc.size.t,locked.t,zs) : fitDepth('thickness',doc.size.t);
    doc.size.edgeR=fitDepth('edgeRadius',doc.size.edgeR);
    doc.depth.symbol.sink=fitDepth('symbolSink',doc.depth.symbol.sink);
    doc.depth.text.sink=fitDepth('textSink',doc.depth.text.sink);
    for (const part of ['symbol','text']) {
      const key = part+'Raise';
      if (locked) {
        const depth = doc.depth[part];
        if (!depth.engrave && baseValue(key,depth.raise)>0 && depth.sink === 0) {
          depth.sink = fixedValue(part+'Sink',depth.sink,0.2,zs);
        }
        depth.raise = fixedValue(key,depth.raise,0,1);
      }
      else if (ref?.values[key]) doc.depth[part].raise = scaleValue(key,doc.depth[part].raise,1);
    }
    if(locked || zs<1-1e-8) {
      if(doc.depth.symbol.raise!==doc.depth.text.raise || doc.depth.symbol.sink!==doc.depth.text.sink || doc.depth.symbol.engrave!==doc.depth.text.engrave) doc.depth.sync=false;
      doc.depth.id='custom';
    }
  } else {
    const w = d.width + (d.slotCount?2*d.slotDepth:0) - 2 * d.clearance, h = drawerDividerHeight(d);
    const originalThickness=baseValue('thickness',doc.size.t);
    const originalSymbolRaise=baseValue('symbolRaise',doc.depth.symbol.raise);
    const originalTextRaise=baseValue('textRaise',doc.depth.text.raise);
    const depth=originalThickness+Math.max(0,originalSymbolRaise,originalTextRaise);
    const depthScale=d.slotCount?Math.min(1,(d.slotWidth-2*d.clearance)/depth):1;
    const thickness=originalThickness*depthScale;
    if (w < 5 || h < 5 || thickness<0.2 || thickness > d.depth - 2 * d.clearance || (d.slotCount && d.slotHeight-d.clearance<1.01)) {
      throw new Error('The drawer interior is too small for this divider and clearance.');
    }
    const sx = w / (ref?ref.width:doc.size.w), sy = h / (ref?ref.height:doc.size.h);
    doc.size.w = Math.floor((w + 1e-8) * 100) / 100; doc.size.h = Math.floor((h + 1e-8) * 100) / 100; doc.size.preset = 'custom'; doc.div.shape = 'custom';
    doc.size.t = fixedValue('thickness',doc.size.t,Math.floor((thickness + 1e-8) * 100) / 100,depthScale);
    const fitDepth=(key,value)=>fixedValue(key,value,Math.floor((baseValue(key,value)*depthScale+1e-8)*10000)/10000,depthScale);
    doc.size.edgeR=fitDepth('edgeRadius',doc.size.edgeR);
    for(const part of ['symbol','text']) {
      doc.depth[part].raise=fitDepth(part+'Raise',doc.depth[part].raise);
      doc.depth[part].sink=fitDepth(part+'Sink',doc.depth[part].sink);
    }
    if(depthScale<1) {
      doc.depth.id='custom';
    }
    doc.size.r = scaleValue('radius',doc.size.r,Math.min(sx,sy)); doc.div.band = scaleValue('band',doc.div.band,sy);
    doc.div.tabH = d.slotCount ? fixedValue('tabH',doc.div.tabH,Math.max(0,Math.ceil((d.height-d.slotHeight-drawerDividerOffset(d))*100)/100),sy) : scaleValue('tabH',doc.div.tabH,sy);
    doc.div.tabInset = d.slotCount ? fixedValue('tabInset',doc.div.tabInset,d.slotDepth,sx) : scaleValue('tabInset',doc.div.tabInset,sx);
  }
}
function fitDesignToDrawer(kind) {
  rememberDesign();
  const d=projectDesign('drawers').drawers, doc=clone(L);
  try { validateDrawerSystem(d); fitDocumentToDrawer(doc,d); } catch(e) { flash(e.message); return; }
  commit(()=>{L=doc;});
  flash(kind==='label'?'Label sized to the configured drawer holder.':'Divider sized to the drawer interior with clearance on each side.');
}
function projectDrawerFits(d, kind) {
  return !!d && (kind === 'label'
    ? d.labelMode === 'holder' && (d.autoFit || drawerToploaderLocked(d))
    : kind === 'divider' && d.autoFit);
}
// Refit designs driven by the drawer and release old sizing references when that sizing turns off.
function fitProjectDocuments(d, previous) {
  const changes = [];
  for (const kind of LISTED_KINDS) {
    const fits = projectDrawerFits(d,kind);
    if (fits) projectDesign(kind);
    else if (!projectDrawerFits(previous,kind)) continue;
    for (const tab of designList(kind)) {
      const doc = designDoc(kind,tab), updated = clone(doc);
      if (fits) fitDocumentToDrawer(updated,d,true);
      else delete updated.drawerFitReference;
      if (JSON.stringify(doc)!==JSON.stringify(updated)) changes.push({kind,tab,updated});
    }
  }
  return changes;
}
// replaces documents of designs that are not open, with an undo step in each design's own history
function applyProjectFits(changes) {
  for(const {kind,tab:target,updated} of changes) {
    const tab=target||PROJECT.tabs[kind];
    tab.undo.push(JSON.stringify(tab.doc)); if(tab.undo.length>150)tab.undo.shift();
    tab.redo=[]; tab.doc=updated; tab.dirty=true;
  }
}

// ---------- project label and divider lists ----------
// opens a label or divider of the project for editing
function selectDesign(kind, pid) {
  rememberDesign();
  const tab = designById(kind, pid); if (!tab) return;
  PROJECT.tabs[kind] = tab;
  if (PROJECT.active === kind) { L = tab.doc; labelId = tab.id; dirty = tab.dirty; undoStack = tab.undo; redoStack = tab.redo; render(); scheduleAutosave(); }
  else switchDesign(kind);
}
function addDesign(kind, doc, name) {
  rememberDesign(); const list = designList(kind);
  let n = list.length + 1; while (!name && list.some(t => t.name === designName(kind, n))) n++;
  const tab = { doc: normalizeLabel(doc), id: '', dirty: true, undo: [], redo: [], pid: DESIGN_PREFIX[kind] + uid(), name: name || designName(kind, n) };
  const d = projectDesign('drawers').drawers;
  if (!LABEL_SET && projectDrawerFits(d,kind)) try { fitDocumentToDrawer(tab.doc, d, true); } catch (e) { flash(e.message); }
  list.push(tab); projectChanged(); return tab;
}
// how many drawers use a project label
const labelUses = pid => projectDesign('drawers').drawers.labels.filter(x => x && x.labelId === pid && !x.label).length;
// changes the drawer design, as an undo step in it whether or not it is open
function updateDrawerDesign(fn, fits = []) {
  if (L.kind === 'drawers') { commit(() => { fn(L); applyProjectFits(fits); }); return; }
  rememberDesign();
  const updated = clone(projectDesign('drawers'));
  fn(updated);
  applyProjectFits([{kind:'drawers',updated}, ...fits]);
  const active = PROJECT.tabs[PROJECT.active];
  L = active.doc; dirty = active.dirty; undoStack = active.undo; redoStack = active.redo;
  projectChanged(); render(); scheduleAutosave();
}
function newProjectDesign(kind) {
  const doc = kind === 'label' ? newLabel() : newDivider();
  if (kind === 'label') applyProjectLabelDefaults(doc); else applyProjectDividerDefaults(doc);
  const tab = addDesign(kind, doc); selectDesign(kind, tab.pid); flash(`Added ${tab.name}.`);
}
function duplicateProjectDesign(kind) {
  rememberDesign(); const from = PROJECT.tabs[kind];
  const tab = addDesign(kind, clone(designDoc(kind, from)), from.name + ' copy'); selectDesign(kind, tab.pid); flash(`Added ${tab.name}.`);
}
function renameProjectDesign(kind) {
  const tab = PROJECT.tabs[kind];
  dialog(kind === 'label' ? 'Rename label' : 'Rename divider', [['name', 'Name', tab.name, 'text']], v => {
    if (!v.name) { alert('Enter a name.'); return false; }
    tab.name = v.name; projectChanged(); render(); scheduleAutosave(); flash('Renamed to ' + v.name + '.');
  }, 'Rename');
}
function deleteProjectDesign(kind) {
  const list = designList(kind), tab = PROJECT.tabs[kind];
  if (list.length < 2 && LABEL_SET) {
    const other = LISTED_KINDS.find(k => k !== kind && PROJECT.tabs[k]);
    if (!other) { flash('A label set keeps at least one label while it is open.'); return; }
    if (!confirm(`Delete "${tab.name}"?`)) return;
    selectDesign(other, designList(other)[0].pid); PREFS.workView = other;
    PROJECT.lists[kind] = []; delete PROJECT.tabs[kind];
    projectChanged(); render(); scheduleAutosave(); flash(`Deleted ${tab.name}.`); return;
  }
  if (list.length < 2) { flash(kind === 'label' ? 'A project keeps at least one label.' : 'A project keeps at least one divider.'); return; }
  const uses = kind === 'label' ? labelUses(tab.pid) : 0;
  if (!confirm(`Delete "${tab.name}"?` + (uses ? ` ${uses === 1 ? 'One drawer uses' : uses + ' drawers use'} it and will have no label.` : ''))) return;
  rememberDesign();
  list.splice(list.indexOf(tab), 1);
  PROJECT.tabs[kind] = list[0];
  if (PROJECT.active === kind) { const next = list[0]; L = next.doc; labelId = next.id; dirty = next.dirty; undoStack = next.undo; redoStack = next.redo; }
  if (uses) updateDrawerDesign(doc => { doc.drawers.labels = doc.drawers.labels.map(x => x && x.labelId === tab.pid && !x.label ? null : x); });
  projectChanged(); render(); scheduleAutosave(); flash(`Deleted ${tab.name}.`);
}
// copies saved labels or dividers from the library into the project
function addSavedDesigns(kind) {
  const saved = SAVED.labels.filter(x => x.label && (kind === 'label' ? !x.label.kind || x.label.kind === 'label' : x.label.kind === 'divider')).sort((a, b) => natCmp(a.name, b.name));
  if (!saved.length) { flash(kind === 'label' ? 'There are no saved labels.' : 'There are no saved dividers.'); return; }
  dialog(kind === 'label' ? 'Add saved labels' : 'Add saved dividers', saved.map((x, i) => ['s' + i, x.name, false, 'check']), v => {
    const chosen = saved.filter((x, i) => v['s' + i]);
    if (!chosen.length) { alert('Choose at least one.'); return false; }
    let last = null; for (const x of chosen) last = addDesign(kind, clone(x.label), x.name);
    selectDesign(kind, last.pid); flash(`Added ${chosen.length} ${kind === 'label' ? 'label' : 'divider'}${chosen.length === 1 ? '' : 's'} to the project.`);
  }, 'Add', '<div class="note">Each one is copied into the project; later changes to the copy or to the saved one do not affect the other.</div>');
}
// the order drawers are filled in: the top row first, left to right
function drawerFillOrder(d) {
  const out = []; for (let r = d.rows - 1; r >= 0; r--) for (let c = 0; c < d.columns; c++) out.push(r * d.columns + c); return out;
}
// one label or divider per item, in place of the one a new project starts with; with append they join the designs that are there
function createLabelsFromText(kind, items, append = false) {
  const started = activeDesignId(kind), made = [];
  for (const item of items) {
    const doc = kind === 'label' ? newLabel() : newDivider();
    if (kind === 'label') applyProjectLabelDefaults(doc); else applyProjectDividerDefaults(doc);
    const text = textItem('custom', doc.text.slot);
    text.lines = item.lines.filter(x => x.trim()).map(x => ({ src: 'custom', text: x }));
    doc.name = item.name; doc.arr.rows = [row(text)]; doc.arr.id = 'custom'; doc.arr.name = 'Custom';
    made.push(addDesign(kind, doc, item.name));
  }
  selectDesign(kind, made[0].pid);
  const list = designList(kind), at = list.findIndex(t => t.pid === started);
  if (at >= 0 && !append) list.splice(at, 1);
  if (kind === 'label' && !LABEL_SET) updateDrawerDesign(doc => {
    const d = doc.drawers, queue = made.slice();
    for (const i of drawerFillOrder(d)) d.labels[i] = queue.length ? { labelId: queue.shift().pid } : null;
  });
  // Batch export then starts with these
  PREFS.batchBuild = 'p:' + kind; savePrefs();
  projectChanged(); render(); scheduleAutosave();
}
// one project label per chosen set, land or watermark, built from the active label and assigned to drawers in order
function createLabelsFromSets(keys, mode) {
  rememberDesign();
  const template = clone(designDoc('label', PROJECT.tabs.label)), made = [];
  for (const key of keys) {
    const item = batchItem(template, key); if (!item) continue;
    const name = item.l.set && item.l.set.name ? item.l.set.name : item.label;
    made.push(addDesign('label', item.l, name));
  }
  if (!made.length) { flash('None of the chosen items could be built.'); return; }
  if (LABEL_SET) { selectDesign('label', made[0].pid); setWorkView('label'); render(); flash(`Created ${made.length} label${made.length === 1 ? '' : 's'}.`); return; }
  let assigned = 0;
  updateDrawerDesign(doc => {
    const d = doc.drawers, queue = made.slice();
    for (const i of drawerFillOrder(d)) { if (!queue.length) break; if (mode === 'empty' && d.labels[i]) continue; d.labels[i] = { labelId: queue.shift().pid }; assigned++; }
  });
  const left = made.length - assigned;
  flash(`Created ${made.length} label${made.length === 1 ? '' : 's'}` + (left ? `; ${left} not assigned to a drawer.` : ' and assigned them to drawers.'));
}
