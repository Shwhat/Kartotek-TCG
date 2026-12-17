export const tests={
  'failed reads protect every store and retry restores saving':async t=>{
    await t.open();
    for(const name of ['labels.json','arrangements.json','presets.json','prefs.json']){
      await t.page.route('**/api/data/'+name,route=>route.request().method()==='GET'?route.fulfill({status:503,body:'{}',contentType:'application/json'}):route.continue());
      const state=await t.eval(async name=>{await loadSaved();try{await host.write(name,[]);return 'write allowed';}catch(e){return e.message;}},name);
      t.ok(state.includes('blocked'),name+' protected');await t.page.unroute('**/api/data/'+name);await t.eval(()=>loadSaved());
      t.ok(await t.eval(name=>!SAVED_READ_ERRORS.has(name),name),name+' recovered');
    }
  },
  'failed label saves keep ids and lists intact without page errors':async t=>{
    await t.open();const before=await t.eval(()=>({id:labelId,list:clone(SAVED.labels)}));
    await t.page.route('**/api/data/labels.json',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:'{"error":"write failed"}'}):route.continue());
    await t.act('saveAs');await t.page.fill('#dlgbody [name=name]','Failure fixture');await t.confirm();await t.eval(()=>labelSaveQueue);
    t.eq(await t.eval(()=>({id:labelId,list:SAVED.labels})),before);t.ok(await t.eval(()=>$('#st-msg').textContent.includes('Could not save')));
  },
  'delayed label save preserves edits made while saving':async t=>{
    await t.open();await t.eval(()=>commit(()=>L.name='Before save'));
    let release,started;const gate=new Promise(r=>release=r),captured=new Promise(r=>started=r);
    await t.page.route('**/api/data/labels.json',async route=>{if(route.request().method()==='PUT'){started();await gate;}await route.continue();});
    await t.act('saveAs');await t.page.fill('#dlgbody [name=name]','Delay fixture');await t.confirm();await captured;
    await t.eval(()=>commit(()=>L.name='Edited while saving'));release();await t.eval(()=>labelSaveQueue);
    const result=await t.eval(async()=>({dirty,current:L.name,saved:(await host.read('labels.json'))[0].label.name}));
    t.eq(result,{dirty:true,current:'Edited while saving',saved:'Before save'});
  },
  'failed late project validation preserves all current state':async t=>{
    await t.open();await t.act('newProject');
    const result=await t.eval(()=>{
      const previous={project:PROJECT,doc:L,id:labelId,dirty,undo:undoStack,redo:redoStack};const saved=projectAutosave();
      saved.tabs.drawers.doc.drawers.labelWidth=100;saved.tabs.label.doc.drawerFitReference={width:76,height:100,values:{textSize:{base:6,factor:0,last:6}}};
      let rejected=false;try{openProject(saved,'');}catch(e){rejected=true;}
      return rejected&&PROJECT===previous.project&&L===previous.doc&&labelId===previous.id&&dirty===previous.dirty&&undoStack===previous.undo&&redoStack===previous.redo;
    });t.ok(result);
  },
  'drawing failure and later paper changes cannot revive or export old geometry':async t=>{
    await t.open();await t.act('newDrawers');await t.eval(()=>{PROJECT.drawings.scope='drawers';PROJECT.drawings.views=['Side'];PROJECT.drawings.schedule=false;setView('drawings');});
    await t.page.waitForFunction(()=>!drawingBusy&&drawingPages.length>0);
    const result=await t.eval(async()=>{
      const original=drawerManifold;const previousDownload=LAST_DOWNLOAD;
      try{
        L.drawers.handleDepth+=1;window.drawerManifold=()=>Promise.reject(new Error('fixture build failure'));
        pendingBuild=true;await openEngineeringDrawings();pendingBuild=false;
        PROJECT.drawings.paper='tabloid';refreshDrawingPages(false);await exportDrawingPages();
        return {pages:drawingPages.length,data:drawingData,downloaded:LAST_DOWNLOAD!==previousDownload};
      }finally{window.drawerManifold=original;pendingBuild=false;}
    });t.eq(result,{pages:0,data:null,downloaded:false});
  },
  'small curved pulls are rejected before replacing a valid model and short knobs build':async t=>{
    await t.open();await t.act('newDrawers');const before=await t.eval(()=>L.drawers.handleDepth);
    await t.prop('drawers.handleDepth',1);t.eq(await t.eval(()=>L.drawers.handleDepth),before);t.ok(await t.eval(()=>!BUILD_ERR));
    await t.eval(()=>{L.drawers.handle='knob';applyDrawerAutoEdges(L.drawers);syncDrawerDepth(L.drawers);render();});await t.built();
    await t.prop('drawers.handleDepth',1);
    t.ok(await t.eval(()=>!BUILD_ERR&&L.drawers.handleDepth===1&&L.drawers.handleFillet<1));
    await t.prop('drawers.autoEdges',false);const fillet=await t.eval(()=>L.drawers.handleFillet);await t.prop('drawers.handleFillet',5);t.eq(await t.eval(()=>L.drawers.handleFillet),fillet);
  },
  'Mountain and NEO export with valid topology while broken meshes are rejected':async t=>{
    await t.open();
    const result=await t.eval(async()=>{
      const valid = {};
      for (const id of ['neo', 'mountain']) {
        const doc = demoLabel(DEMOS.find(d=>d.id===id));
        const model = await buildLabel(doc), meshes = partMeshes(model);
        validatePrintableMeshes(meshes);
        valid[id] = !model.warnings.some(w=>w.includes('invalid mesh'));
      }
      const broken = { name: 'Open triangle', idx: new Uint32Array([0, 1, 2]) };
      try { validatePrintableMeshes([broken]); }
      catch (error) { valid.rejected = error.message.includes('invalid mesh'); }
      return valid;
    });
    t.eq(result,{neo:true,mountain:true,rejected:true});
    await t.act('newProject');
    await t.eval(()=>{
      const drawers = projectDesign('drawers').drawers;
      drawers.rows = 2;
      drawers.columns = 3;
      const label = projectDesign('label');
      applyLand(label, LANDS.find(land=>land.id==='mountain'));
      drawers.labels[5] = {labelId: activeDesignId('label')};
      switchDesign('drawers');
    });
    await t.built();
    const exported = await t.download(()=>t.eval(()=>exportDrawers('stl', 'label-6')));
    t.ok(exported.bytes.length > 84, 'Mountain label in drawer 2-3 exports');
  }
};
