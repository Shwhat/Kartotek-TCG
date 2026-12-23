// Replaces app.js start() only in the sandboxed editor build. No cookies,
// localStorage, server credentials, URL navigation or host RPC in this realm.
window.addEventListener('message', async function connect(event) {
  if (window === parent || !document.querySelector('meta[name=kartotek-handshake]') || event.source !== parent || event.data !== 'kartotek-editor' || !event.ports[0]) return;
  window.removeEventListener('message',connect);
  const port = event.ports[0];
  let verified = false;
  let currentTheme, previous, timer;
  const snapshot = () => {
    const {autosave,theme,...settings} = PREFS;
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
  // The Kartotek menus: the same File, Edit, View and Help as Vault. In the hosted app
  // Vault draws them (shell) and sends back the chosen command.
  let shell = false, commands = new Set(), published;
  function useKartotekMenus() {
    MENUS.file = () => [...(shell ? [] : [['New project','newProject'],'-']),
      ['New label','newLabel','Ctrl+N'],['New divider','newDivider','Ctrl+Shift+N'],['New drawer system','newDrawers'],'-',
      ['Open saved design...','openDlg','Ctrl+O'],['Open project or settings file...','openProjectFile'],'-',
      ['Save design','save','Ctrl+S'],['Save design as...','saveAs','Ctrl+Shift+S'],['Rename label...','renameLabel'],['Delete saved label...','deleteLabel'],'-',
      ['Save project file...','saveProject'],['Save project profile...','saveProjectProfile'],['Manage project profiles...','manageProjectProfiles'],'-',
      ['Export...','exportDlg','Ctrl+E'],['Export many...','batchDlg','Ctrl+Shift+E'],['Export current settings','exportSettings'],['Export all settings','exportAllSettings']];
    MENUS.edit = () => [['Undo','undo','Ctrl+Z',false,!undoStack.length],['Redo','redo','Ctrl+Y',false,!redoStack.length],'-',
      ['Manage presets...','managePresets'],['Reset label to defaults','resetLabel'],
      ...(shell ? [['Reset project to defaults','newProject']] : [])];
    MENUS.view = () => [
      ['2D layout','view2d','2',PREFS.view === '2d'],['3D preview','view3d','3',PREFS.view === '3d'],['Both views','viewBoth','B',PREFS.view === 'both'],
      ['Fit to view','fitView','F'],['Front of the divider (2D)','side2dFront'],['Back of the divider (2D)','side2dBack'],'-',
      ['Layout guides','toggleGuides','G',PREFS.guides],['Preview background colors...','surfaceColors'],'-',
      ['Show sets','showSets'],['Show lands and watermarks','showWatermarks'],'-',
      ...PANEL_KEYS.map(k => [PANELS[k].title + ' panel',{left:'panelLeft',right:'panelRight',bottom:'panelBottom'}[k],'',PREFS.panels[k]])];
    MENUS.help = () => [['Keyboard shortcuts','shortcuts','F1'],['Open demo labels','demo'],'-',
      ['Fonts and notices...','fontsDlg'],['Library information...','libraryInfo'],'-',['About ' + BRAND.name,'about']];
    for (const id of ['label','library','export']) $(`.menu[data-menu=${id}]`)?.remove();
    document.documentElement.classList.toggle('in-shell',shell);
  }
  function publish() {
    if (!shell) return;
    const menus = ['file','edit','view','help'].map(id => ({id,items:MENUS[id]().map(item =>
      item === '-' ? '-' : {id:item[1],label:item[0],key:item[2] || '',on:!!item[3],disabled:!!item[4]})}));
    commands = new Set(['undo','redo','workspaceSave','workspaceManage','resetDock',...menus.flatMap(menu => menu.items.map(item => item.id))]);
    const state = {menus,workspaces:workspaceEntries().map(w => ({name:w.name,on:w.name === PREFS.workspace})),undo:!!undoStack.length,redo:!!redoStack.length};
    const text = JSON.stringify(state);
    if (text === published) return;
    published = text;
    port.postMessage({interface:state});
  }
  const assets = new Map();
  // Track native ZIP inputs by the exact output Blob, including concurrent exports.
  const archives = new WeakMap();
  const nativeZip = makeZip;
  makeZip = async (files,mime) => {
    const blob = await nativeZip(files,mime);
    if (mime === 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml') archives.set(blob,files);
    return blob;
  };
  async function fingerprint(id,bytes) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return {id,byteLength:bytes.byteLength,sha256:Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')};
  }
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
    try {
      if (data.action === 'hello') {
        verified = true;
        port.postMessage({id:data.id,value:document.querySelector('meta[name=kartotek-handshake]').content});
        return;
      }
      if (!verified) return;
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
        shell = data.shell === true;
        useKartotekMenus();
        ACTIONS.libraryInfo = () => flash(data.library ? 'Uses the Vault catalog. Manage private SVGs in Projects.' : 'Local mode uses embedded fonts. No online library.');
        ACTIONS.uploadSvg = () => flash(data.library ? 'Manage private symbols in Projects.' : 'Uploads require a hosted account.');
        ACTIONS.refreshLibrary = ACTIONS.libraryInfo;
        currentTheme = theme;
        toggleTheme = () => flash('Change the theme in workspace settings.');
        await start();
        if (project) { initProject(project); render(); applyView(); }
        // The asynchronous preview supplies this same default. Capture it
        // before the baseline so the first render cannot dirty a new project.
        if (!PREFS.workView) PREFS.workView = workViewKind();
        previous = snapshot();
        publish();
        timer = setInterval(check,500);
        for (const name of ['input','change','click','keyup','pointerup'])
          document.addEventListener(name,check);

      } else if (data.action === 'command' || data.action === 'projectFile') {
        // Acknowledge first: a command can wait on a confirmation for longer than the request timeout.
        port.postMessage({id:data.id,value:'ok'});
        try {
          if (data.action === 'projectFile') openProjectText(String(data.name),String(data.text));
          else if (Number.isInteger(data.workspace)) {
            const choice = workspaceEntries()[data.workspace];
            if (choice && applyWorkspace(choice.layout)) { PREFS.workspace = choice.name; savePrefs(); flash('Workspace: ' + choice.name); }
          } else if (commands.has(data.command)) runAction(data.command);
        } catch (e) { console.error(e); flash('Could not complete this command.'); }
        check();
        return;
      } else if (data.action === 'appendStorageText') {
        if (!['label','divider'].includes(data.kind) || PROJECT.active !== data.kind ||
            typeof data.text !== 'string' || !data.text.trim() || data.text.length > 2048) throw Error();
        const item = textItem('custom',L.text.slot);
        item.lines[0].text = data.text;
        commit(() => {
          L.arr.rows.push(row(item));
          L.arr.id = 'custom';
          L.arr.name = 'Custom';
        });
        if (!L.arr.rows.some(r=>r.items.includes(item))) throw Error();
        check();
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
          inputs.set(path,await fingerprint(path,await (await fetch(path)).arrayBuffer()));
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
            inputs.set(id,await fingerprint(id,await (await fetch(url)).arrayBuffer()));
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
            entries.push(await fingerprint(entry.name,typeof entry.data==='string'?enc(entry.data):entry.data));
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
