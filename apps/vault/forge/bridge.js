// Connects the sandboxed editor to Vault in place of app.js start(). No cookies,
// localStorage, server credentials, URL navigation or host RPC in this realm.
window.addEventListener('message', async function connect(event) {
  if (window === parent || !document.querySelector('meta[name=kartotek-handshake]') || event.source !== parent || event.data !== 'kartotek-editor' || !event.ports[0]) return;
  window.removeEventListener('message',connect);
  const port = event.ports[0];
  let verified = false;
  let currentTheme, previous, timer;
  const snapshot = () => {
    const {autosave,theme,...settings} = PREFS;
    if (LABEL_SET) {
      // which label is open, and how it is shown, is no change to the set
      const {workView,view,side2d,...kept} = settings, project = projectAutosave();
      const tabs = Object.fromEntries(Object.entries(project.lists).map(([kind,list]) => [kind,list[0]]));
      return JSON.stringify({...project,active:Object.keys(tabs)[0],tabs,library:{...SAVED,settings:kept}});
    }
    return JSON.stringify({...projectAutosave(),library:{...SAVED,settings}});
  };
  const check = () => {
    publish();
    const value = snapshot();
    if (value !== previous) {
      previous = value;
      port.postMessage({changed:true});
    }
  };
  // A sandboxed frame blocks form submission, dialogs included, so the buttons close the dialog themselves.
  // Enter in a text field clicks the same button.
  $('#dlgform').addEventListener('click',e=>{
    const button = e.target.closest('button');
    if (!button || button.type !== 'submit') return;
    e.preventDefault();
    if ($('#dlgform').reportValidity()) $('#dlg').close(button.value);
  });
  const scrollToPanel = showPanel;
  showPanel = (name,then) => {
    if (!document.documentElement.classList.contains('placed')) return scrollToPanel(name,then);
    port.postMessage({panel:name});
    if (then) {
      if ($(PARTS[name]).classList.contains('away')) whenShown = {name,then};
      else then();
    }
  };
  const hidePanel = closePanel;
  closePanel = name => {
    if (document.documentElement.classList.contains('placed')) port.postMessage({panel:name,close:true});
    else hidePanel(name);
  };
  // The window or list that is open in the editor. Vault shows it over the page.
  const over = () => {
    const modal = $('#dlg').open;
    if (!modal && $('#dropdown').classList.contains('hidden')) return null;
    const {left,top,width,height} = $(modal ? '#dlg' : '#dropdown').getBoundingClientRect();
    return {left,top,width,height,modal};
  };
  ACTIONS.shortcuts = () => port.postMessage({shortcuts:true});
  // Vault draws the menus and sends back the chosen command.
  let commands = new Set(), published;
  function publish() {
    const menus = Object.keys(MENUS).map(id => ({id,items:MENUS[id]().map(item =>
      item === '-' ? '-' : {id:item[1],label:item[0],key:item[2] || '',on:!!item[3],disabled:!!item[4]})}));
    commands = new Set(['undo','redo','showWarnings',...menus.flatMap(menu => menu.items.map(item => item.id))]);
    const state = {menus,over:over(),undo:!!undoStack.length,redo:!!redoStack.length,
      warnings:$('#st-warn').textContent.slice(0,200),
      status:['size','parts','lib','msg'].map(id=>$('#st-'+id).textContent.slice(0,200)).filter(Boolean)};
    const text = JSON.stringify(state);
    if (text === published) return;
    published = text;
    port.postMessage({interface:state});
  }
  // The page shows its card search, and gets the pictures of cards; the editor cannot reach the server.
  const cards = new Map();
  host.chooseCard = () => port.postMessage({chooseCard:true});
  host.cardPicture = id => new Promise((resolve,reject) => { cards.set(id,{resolve,reject}); port.postMessage({card:id}); });
  // A label set is saved by the page.
  host.saveSet = () => port.postMessage({save:true});
  const assets = new Map();
  // Track native ZIP inputs by the exact output Blob, including concurrent exports.
  const archives = new WeakMap();
  const nativeZip = makeZip;
  makeZip = async (files,mime) => {
    const blob = await nativeZip(files,mime);
    if (mime === 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml') archives.set(blob,files);
    return blob;
  };
  port.onmessage = async ({data}) => {
    if (data.asset) {
      const pending = assets.get(data.asset);
      if (pending) {
        assets.delete(data.asset);
        if (data.error) pending.reject(new Error('Asset unavailable'));
        else pending.resolve(data.svg);
      }
      return;
    }
    if (data.card) {
      const pending = cards.get(data.card);
      cards.delete(data.card);
      if (data.picture) pending?.resolve(data.picture);
      else pending?.reject(new Error('Picture unavailable'));
      return;
    }
    if (data.mouse) { if (verified) receiveMouse(data.mouse); return; }
    try {
      if (data.action === 'hello') {
        verified = true;
        port.postMessage({id:data.id,value:document.querySelector('meta[name=kartotek-handshake]').content});
        return;
      }
      if (!verified) return;
      if (data.action === 'arrange') { arrange(data.parts); return; }
      if (data.action === 'closeList') { closeMenus(); return; }
      if (data.action === 'init') {
        const {project,theme} = data;
        const library = project?.library;
        const records = {
          'prefs.json': {...library?.settings,theme},
          'labels.json':library?.labels,
          'presets.json':library?.presets,
          'arrangements.json':library?.arrangements
        };
        host.read = async name => clone(records[name] ?? null);
        host.write = async (name,value) => { records[name] = clone(value); };
        // Only inert cached catalog data crosses the port. No arbitrary URL
        // or filesystem requests are delegated to the authenticated parent.
        const icons = new Map();
        host.library = async () => {
          LIB.ready = true;
          LIB.sets = (data.library?.sets || []).map(({svg,...entry})=>{
            if (svg) icons.set(entry.code.toLowerCase(),'data:image/svg+xml;base64,'+svg);
            return {...entry,icon:entry.code,src:svg?'scryfall':'none'};
          });
          SETS_BY_CODE = new Map(LIB.sets.map(s=>[s.code,s]));
          UPLOADS = (data.library?.uploads || []).map(({id,name})=>({id,name,kind:'svg',file:id}));
        };
        setIconURL = s => icons.get(String(s.code).toLowerCase()) || '';
        const source = symbolURL, text = fetchText;
        symbolURL = (l,it) => {
          const url = source(l,it);
          const icon = /^\/api\/library\/icon\/([a-z0-9_-]+)\.svg$/i.exec(url);
          return icon ? icons.get(icon[1].toLowerCase()) || '' : url;
        };
        fetchText = url => {
          if (!url.startsWith('/api/uploads/')) return text(url);
          const id = url.slice('/api/uploads/'.length);
          if (!uploadById(id)) return Promise.reject(new Error('Missing private asset'));
          if (!FILE_CACHE.has(url)) FILE_CACHE.set(url,new Promise((resolve,reject)=>{
            assets.set(id,{resolve,reject});
            port.postMessage({asset:id});
          }).catch(e=>{ FILE_CACHE.delete(url); assetLoadFailures++; throw e; }));
          return FILE_CACHE.get(url);
        };
        currentTheme = theme;
        await start();
        if (data.labelSet) {
          LABEL_SET = true;
          $('#open-drawings').classList.add('hidden');
          if (project) initProject(project);
          else {
            L = data.start === 'divider' ? newDivider() : newLabel(); labelId = ''; undoStack = []; redoStack = [];
            initProject();
            applyStartingPreferences();
            if (L.kind === 'divider') applyProjectDividerDefaults(L); else applyProjectLabelDefaults(L);
          }
          PREFS.workView = L.kind;
          if (PREFS.view === 'drawings') PREFS.view = '3d';
        }
        else if (project) initProject(project);
        else startProject();
        render(); applyView();
        // The asynchronous preview supplies this same default. Capture it
        // before the baseline so the first render cannot dirty a new project.
        if (!PREFS.workView) PREFS.workView = workViewKind();
        openMouse(message => port.postMessage({mouse:message}));
        previous = snapshot();
        publish();
        timer = setInterval(check,500);
        for (const name of ['input','change','click','keyup','pointerup'])
          document.addEventListener(name,check);
        for (const id of ['#dlg','#dropdown']) {
          new MutationObserver(publish).observe($(id),{attributes:true,attributeFilter:['open','class']});
          new ResizeObserver(publish).observe($(id));
        }
      } else if (data.action === 'command' || data.action === 'projectFile') {
        // Acknowledge first: a command can wait on a confirmation for longer than the request timeout.
        port.postMessage({id:data.id,value:'ok'});
        try {
          if (data.action === 'projectFile') openProjectText(String(data.name),String(data.text));
          else if (commands.has(data.command)) runAction(data.command);
        } catch (e) { console.error(e); flash('Could not complete this command.'); }
        check();
        return;
      } else if (data.action === 'appendStorageText') {
        if (!['label','divider'].includes(data.kind) ||
            typeof data.text !== 'string' || !data.text.trim() || data.text.length > 2048) throw Error();
        // Show the design that gets the text, or the new row is added out of sight.
        switchDesign(data.kind);
        if (workViewKind() !== data.kind) setWorkView(data.kind);
        const item = textItem('custom',L.text.slot);
        item.lines[0].text = data.text;
        commit(() => {
          L.arr.rows.push(row(item));
          L.arr.id = 'custom';
          L.arr.name = 'Custom';
        });
        if (!L.arr.rows.some(r=>r.items.includes(item))) throw Error();
        check();
      } else if (data.action === 'previewCard') {
        setPreviewCard(String(data.cardId),String(data.name));
        check();
      } else if (data.action === 'addLabels') {
        const text = value => typeof value === 'string' && value.length <= 512;
        if (!['label','divider'].includes(data.kind) || !Array.isArray(data.items) || !data.items.length || data.items.length > 60 ||
            !data.items.every(item => item && text(item.name) && item.name.trim() && Array.isArray(item.lines) && item.lines.length <= 4 && item.lines.every(text))) throw Error();
        createLabelsFromText(data.kind,data.items,!!data.append);
        if (workViewKind() !== data.kind) setWorkView(data.kind);
        check();
      } else if (data.action === 'labelPicture') {
        port.postMessage({id:data.id,value:await labelPicture(data.doc)});
        return;
      } else if (data.action === 'exportLabels') {
        const items = data.items.map(({name,count,doc}) => ({l:Object.assign(normalizeLabel(clone(doc)),{name}),label:name,count}));
        PREFS.bed = data.bed;
        PREFS.palette = data.palette;
        const failures = assetLoadFailures;
        const file = await batchExport([],{items,mode:data.mode,plates:data.plates,fmt:'stl'});
        if (!file || failures !== assetLoadFailures) throw Error();
        port.postMessage({id:data.id,value:{name:file.name,blob:new Blob([file.blob])}});
        return;
      } else if (data.action === 'storageExport') {
        if (!['label','divider'].includes(PROJECT.active) || !['stl','3mf'].includes(data.format)) throw Error();
        const original = snapshot();
        if (original !== data.baseline) throw Error();
        const design = clone(L);
        const uploads = new Set();
        const inputs = new Map();
        const items = design.arr.rows.flatMap(r=>r.items);
        if (typeof embeddedFonts !== 'undefined' && items.some(i=>i.t==='text' && resolveLines(design,i.lines).length)) {
          const font = fontInfo(design.text.font);
          const key = fontKey(font,design.text.bold,design.text.italic);
          const path = '/fonts/'+font.id+'/'+font.files[key];
          if (!Object.hasOwn(embeddedFonts,path)) throw Error();
          inputs.set(path,{id:path,bytes:new Uint8Array(await (await fetch(path)).arrayBuffer())});
        }
        for (const item of items) {
          const sets = item.t==='grid' ? item.codes : item.t==='symbol' && item.src==='set' ? [item.set] :
            item.t==='symbol' && ownSym(item) && design.symbol.src==='set' && design.set ? [design.set.code] : [];
          for (const code of sets.filter(Boolean)) {
            const id = 'catalog/'+code;
            if (inputs.has(id)) continue;
            const set = SETS_BY_CODE.get(code);
            const url = set && setIconURL(set);
            if (!url) throw Error();
            inputs.set(id,{id,bytes:new Uint8Array(await (await fetch(url)).arrayBuffer())});
          }
        }
        for (const item of items) {
          if (item.t !== 'symbol') continue;
          const symbol = ownSym(item) ? design.symbol : item;
          if (symbol.src !== 'upload') continue;
          if (!uploadById(symbol.up)) throw Error();
          uploads.add(symbol.up);
        }
        const failures = assetLoadFailures;
        const options = {bed:PREFS.bed,format:data.format,design:PROJECT.active};
        const model = await buildLabel(design);
        if (failures !== assetLoadFailures) throw Error();
        const meshes = partMeshes(model);
        if (!meshes.length || original !== snapshot()) throw Error();
        const file = await exportFile(design,model,meshes,data.format,null);
        if (original !== snapshot()) throw Error();
        const entries = [];
        if (data.format==='3mf') {
          const files = archives.get(file.blob);
          const expected = new Set(['[Content_Types].xml','_rels/.rels','3D/3dmodel.model']);
          for (const entry of files) {
            if (!expected.delete(entry.name)) throw Error();
            entries.push({id:entry.name,bytes:new Uint8Array(typeof entry.data==='string'?enc(entry.data):entry.data)});
          }
          if (expected.size) throw Error();
        }
        const parts = meshes.map((mesh,index)=>({id:'part-'+index,slot:mesh.slot,name:mesh.name,
          bounds:meshBounds([mesh]),triangles:mesh.idx.length/3,color:slotColor(mesh.slot)}));
        port.postMessage({id:data.id,value:{blob:new Blob([file.blob]),parts,entries,inputs:[...inputs.values()],uploads:[...uploads],options,engine:APP_VERSION}});
        return;
      } else if (data.action === 'theme') {
        check();
        currentTheme = data.theme;
        PREFS.theme = currentTheme;
        applyTheme();
      } else if (data.action === 'dispose') {
        clearInterval(timer);
        clearTimeout(autosaveTimer);
        clearTimeout(prefsTimer);
        port.close();
        return;
      }
      previous = snapshot();
      port.postMessage({id:data.id,value:previous});
    } catch {
      port.postMessage({id:data.id,error:true});
    }
  };
});
