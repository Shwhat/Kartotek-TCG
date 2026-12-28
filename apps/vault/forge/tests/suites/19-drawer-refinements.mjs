import { inflateRawSync } from 'node:zlib';

function modelXml(bytes) {
  const b=Buffer.from(bytes);
  for(let i=0;i+30<=b.length && b.readUInt32LE(i)===0x04034b50;) {
    const method=b.readUInt16LE(i+8), size=b.readUInt32LE(i+18), nameLength=b.readUInt16LE(i+26), extraLength=b.readUInt16LE(i+28);
    const name=b.subarray(i+30,i+30+nameLength).toString(), start=i+30+nameLength+extraLength, data=b.subarray(start,start+size);
    if(name==='3D/3dmodel.model') return (method===8?inflateRawSync(data):data).toString();
    i=start+size;
  }
  throw new Error('3MF model XML missing');
}

export const tests = {
  'fixed project designs and fitted divider geometry': async t => {
    await t.open();
    const prefs=await t.eval(()=>JSON.stringify({palette:PREFS.palette,bed:PREFS.bed,colors3mf:PREFS.colors3mf,namePattern:PREFS.namePattern}));
    await t.plainProject(); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const r=await t.eval(()=>{
      const d=L.drawers, label=projectDesign('label'), divider=projectDesign('divider');
      const tray=meshBounds([MODEL.meshes.find(m=>m.role==='tray')]);
      const plate=meshBounds(MODEL.meshes.filter(m=>m.role==='divider'));
      const ceiling = tray.z0 - d.clearance + drawerDimensions(d).openH;
      return {d,label,divider,tray,plate,ceiling};
    });
    t.eq([r.d.columns,r.d.rows,r.d.housing,r.d.slotCount,r.d.magnetCount,r.d.connectors],[1,1,'single',27,2,false]);
    t.near(r.d.housingDepth,295,0.001,'saved housing depth');
    t.eq([r.d.perforation.floor,r.d.holderSlotGap],['square',2.3]);
    t.near(r.d.labelWidth,77,.001,'holder draws its width from the front face');t.near(r.d.labelHeight,99,.001,'holder fits above handle');
    t.eq([r.label.set,r.d.cardImage],[null,'__builtin_wubrg']);
    t.eq(await t.eval(()=>JSON.stringify({palette:PREFS.palette,bed:PREFS.bed,colors3mf:PREFS.colors3mf,namePattern:PREFS.namePattern})),prefs,'shared preferences are unchanged');
    t.eq([r.label.base.slot,r.label.text.font,r.divider.div.pattern.kind],[5,'comic-neue','slot']);
    t.near(r.d.height,65,0.001,'default automatic wall height');
    t.near(r.plate.z0,r.tray.z0+r.d.floor+r.d.clearance,0.01,'divider bottom stays inside');
    t.near(r.ceiling-r.plate.z1,3,0.011,'divider clears the inside ceiling');
    t.ok(await t.page.locator('#props [data-p="drawers.slotSpacing"]').count()===0,'automatic spacing is read-only');
    t.ok((await t.page.locator('#props').textContent()).includes('Equal gap (mm)'),'calculated gap is displayed');
    t.ok((await t.page.locator('#props').textContent()).includes('Spacing between centers (mm)'),'calculated spacing is displayed');
    t.ok(!await t.eval(()=>MODEL.warnings.some(w=>w.includes('may not fit the slot'))),'fitted divider does not report a false fit warning');
  },
  'equal slot gaps follow depth and preserve explicit positions': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.slotCount',3); await t.prop('drawers.housingDepth',250);
    const r=await t.eval(()=>{const d=L.drawers,p=drawerSlotPositions(d);return {p,depth:d.depth,width:d.slotWidth};});
    const gaps=[r.p[0]-r.width/2,r.p[1]-r.p[0]-r.width,r.p[2]-r.p[1]-r.width,r.depth-r.p[2]-r.width/2];
    for(const gap of gaps) t.near(gap,gaps[0],0.0001,'equal end and intermediate gaps');
    await t.prop('drawers.slotMode','individual');
    t.eq(await t.eval(()=>drawerSlotPositions(L.drawers)),r.p,'switching preserves calculated positions');
    await t.prop('drawers.slotPositions.1',r.p[1]+1);
    t.near(await t.eval(()=>drawerSlotPositions(L.drawers)[1]),r.p[1]+1,0.001,'individual positions remain editable');
  },
  'divider front faces the open drawer front': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const r=await t.eval(async()=>{
      const source=partMeshes(await buildLabel(normalizeLabel(clone(projectDesign('divider')))));
      const sb=meshBounds(source), placed=MODEL.meshes.filter(m=>m.role==='divider'), pb=meshBounds(placed);
      const original=source.find(m=>m.key==='base'), result=placed.find(m=>m.key==='divider-1-base');
      const printed=drawerPrintMesh(result), printedBounds=meshBounds(placed.map(drawerPrintMesh));
      return {front:pb.y0-(pb.y0+pb.y1)/2,expected:-(sb.z1-sb.z0)/2,
        sample:result.pos[1]-(pb.y0+pb.y1)/2,sourceSample:-(original.pos[2]-(sb.z0+sb.z1)/2),
        printSample:printed.pos[2]-(printedBounds.z0+printedBounds.z1)/2,
        closed:drawerMeshIsClosed(result)};
    });
    t.near(r.front,r.expected,0.001,'front depth points toward the open drawer');
    t.near(r.sample,r.sourceSample,0.001,'front and back map to the correct drawer side');
    t.near(r.printSample,-r.sourceSample,0.001,'print orientation preserves the divider front');
    t.ok(r.closed,'rotated divider remains a closed oriented mesh');
  },
  'clearance, exposed divider, bottom handle and lip thickness stay independent': async t => {
    await t.open(); await t.plainProject(); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const prop=async (key,value)=>{ try { await t.prop(key,value); } catch(e) { throw new Error(`${key}: ${await t.eval(()=>BUILD_ERR)}; ${e.message}`); } };
    await prop('drawers.slotCount',3);
    t.near(await t.eval(()=>{
      const d=L.drawers, divider=meshBounds(MODEL.meshes.filter(m=>m.role==='divider'));
      return drawerDimensions(d).housingWall+drawerDimensions(d).openH-divider.z1;
    }),3,0.011,'automatic height clears the inside ceiling');
    await prop('drawers.dividerHeightMode','manual'); await prop('drawers.dividerExposedHeight',14);
    await prop('drawers.aboveCardClearance',8);
    const measure=()=>t.eval(()=>{
      const d=L.drawers, dims=drawerDimensions(d), front=meshBounds([MODEL.meshes.find(m=>m.role==='front')]);
      const holder=meshBounds(MODEL.meshes.filter(m=>m.role==='holder')), handle=meshBounds(MODEL.meshes.filter(m=>m.role==='handle'));
      const tray=meshBounds([MODEL.meshes.find(m=>m.role==='tray')]), divider=meshBounds(MODEL.meshes.filter(m=>m.role==='divider'));
      const housing=MODEL.meshes.find(m=>m.role==='housing');
      return {d,front,holder,handle,tray,divider,housing:meshBounds([housing]),clearance:dims.openH-d.clearance-d.floor-(d.orientation==='horizontal'?Math.max(76,d.objectWidth):Math.max(100,d.objectHeight)),
        recess:Array.from(housing.pos).some((v,i)=>i%3===1&&Math.abs(v-d.frontThickness)<0.001)};
    });
    let a=await measure();
    t.near(a.clearance,8,0.001,'clearance from card top to housing interior');
    t.near(a.divider.z1-a.tray.z1,14,0.01,'exposed height follows control');
    t.near(a.handle.z0,a.front.z0,0.01,'handle bottom aligns with face');
    await prop('drawers.holderLipThickness',3);
    let b=await measure();
    t.near(b.front.x1-b.front.x0,a.front.x1-a.front.x0,0.01,'front width is unchanged');
    t.near(b.front.z1-b.front.z0,a.front.z1-a.front.z0,0.01,'front height is unchanged');
    t.near(b.holder.x1-b.holder.x0,a.holder.x1-a.holder.x0,0.01,'holder width is unchanged');
    t.near(b.holder.z1-b.holder.z0,a.holder.z1-a.holder.z0,0.01,'holder height is unchanged');
    for(const part of ['tray','housing']) for(const axis of ['x','z'])
      t.near(b[part][axis+'1']-b[part][axis+'0'],a[part][axis+'1']-a[part][axis+'0'],0.01,`${part} ${axis} size is unchanged`);
    t.near(b.housing.y1-b.housing.y0,a.housing.y1-a.housing.y0,0.01,'housing depth driver stays fixed');
    t.near(b.d.frontThickness,8.3,0.001,'linked lips grow front depth');
    t.ok(!b.recess,'frameless walls have no front-depth cutout');
    await prop('drawers.orientation','horizontal');
    b=await measure();
    t.near(b.d.height,49.4,0.001,'horizontal wall height uses 65%');
    t.near(b.clearance,8,0.001,'above-card clearance follows orientation');
    t.near(b.handle.z0,b.front.z0,0.01,'handle remains aligned after resize');
    await prop('drawers.labelMode','none'); await prop('drawers.handleAlignBottom',false); await prop('drawers.handleZ',0);
    b=await measure(); t.ok(b.handle.z0>b.front.z0+1,'manual vertical placement is available');
    const error=await t.eval(()=>{
      const d=clone(L.drawers); d.autoWallHeight=false; d.height=200;
      try { applyDrawerObjectSizing(d); return ''; } catch(e) { return e.message; }
    });
    t.ok(error.includes('Reduce the wall height'),'impossible above-card clearance is rejected explicitly');
  },
  'legacy drawer documents preserve saved settings': async t => {
    await t.open();
    const r=await t.eval(()=>{
      const old=drawerDefaults(), d=old.drawers;
      Object.assign(d,{slotCount:2,slotMode:'even',slotStart:20,slotSpacing:30,handleZ:-10});
      for(const k of ['wallHeightRatio','aboveCardClearance','clearanceSizing','dividerExposedHeight','dividerEdgeFit','handleAlignBottom','housingWall']) delete d[k];
      const restored=normalizeDrawerSystem(old).drawers;
      return {positions:drawerSlotPositions(restored),mode:restored.slotMode,ratio:restored.wallHeightRatio,align:restored.handleAlignBottom,exposed:restored.dividerExposedHeight};
    });
    t.eq(r,{positions:[20,50],mode:'individual',ratio:0.75,align:false,exposed:0});
  },
  'new project respects a smaller existing filament palette': async t => {
    await t.open(); await t.eval(()=>{PREFS.palette=[{name:'Only',color:'#123456'}];});
    await t.act('newProject');
    const r=await t.eval(()=>{
      const label=projectDesign('label'), divider=projectDesign('divider');
      return {palette:PREFS.palette,slots:[label.base.slot,label.symbol.slot,label.symbol.slot2,label.text.slot,...textItems(label).map(i=>i.slot),
        divider.base.slot,divider.symbol.slot,divider.symbol.slot2,divider.text.slot,...textItems(divider).map(i=>i.slot)]};
    });
    t.eq(r.palette,[{name:'Only',color:'#123456'}]);
    t.ok(r.slots.every(s=>s===1),'all new project filament slots exist in the unchanged palette');
  },
  'new project drawer remains a fused export after changing lip thickness': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.holderLipThickness',3);
    const r=await t.eval(async()=>{
      const source=drawerExportGroups(MODEL).find(g=>g.key==='drawer-1'), group=await drawerFuseGroup(source);
      const mesh=group.meshes.find(m=>m.role==='tray'), engine=await drawerManifold();
      const solid=new engine.Manifold(new engine.Mesh({numProp:3,vertProperties:mesh.pos,triVerts:mesh.idx}));
      const pieces=solid.decompose(), result={status:solid.status(),bodies:pieces.filter(p=>p.volume()>0).length,cavities:pieces.filter(p=>p.volume()<0).length,closed:drawerMeshIsClosed(mesh)};
      pieces.forEach(p=>p.delete()); solid.delete(); return result;
    });
    t.eq(r,{status:'NoError',bodies:1,cavities:2,closed:true});
  },
  'built-in card image and component colors are available to new projects': async t => {
    await t.open(); await t.plainProject(); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.page.waitForFunction(()=>!!CARD_TEXTURES.get('__builtin_wubrg'));
    t.ok((await t.page.request.get(t.url+'/card-back.png')).ok(),'bundled image is served');
    t.ok(await t.eval(()=>!!V3.group.children.find(m=>m.userData.key.startsWith('card-preview-')).material.map),'built-in image is shown');
    t.eq(await t.eval(()=>[MODEL.meshes.find(m=>m.role==='tray').slot,MODEL.meshes.find(m=>m.role==='housing').slot]),[1,8]);
    await t.prop('drawers.drawerSlot',3); await t.prop('drawers.housingSlot',4);
    t.eq(await t.eval(()=>[MODEL.meshes.find(m=>m.role==='tray').slot,MODEL.meshes.find(m=>m.role==='housing').slot]),[3,4]);
    const bytes=await t.eval(async()=>{const blob=await standard3MF(MODEL.meshes.filter(m=>['tray','housing'].includes(m.role)),{bed:PREFS.bed,name:'colors'});return Array.from(new Uint8Array(await blob.arrayBuffer()));});
    const xml=modelXml(bytes);
    t.ok(xml.includes('displaycolor="#C12E1FFF"') && xml.includes('displaycolor="#0078BFFF"'),'selected drawer and housing colors appear in 3MF');
  },
  'settings display limits and driven controls become editable': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.ok((await t.page.locator('[data-p="drawers.holderLipThickness"]').getAttribute('title')).includes('0.2 to 5'),'lip limits are shown');
    await t.prop('drawers.autoWallHeight',false);
    t.ok((await t.page.locator('[data-p="drawers.height"]').getAttribute('title')).includes('3 to 300'),'interior height limits are shown');
    t.ok((await t.page.locator('output[data-p="drawers.holderBackThickness"]').textContent()).includes('Read-only'),'linked back is labeled read-only without an input');
    await t.prop('drawers.holderThicknessLinked',false);
    t.ok(await t.page.locator('[data-p="drawers.holderBackThickness"]').isEditable(),'unlinked back is editable');
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    t.ok((await t.page.locator('output[data-p="size.w"]').textContent()).includes('Read-only'),'auto-fitted divider width is labeled read-only');
    await t.act('sizeDlg');
    t.eq(await t.page.locator('#dlg input[type="hidden"][name="w"], #dlg input[type="hidden"][name="scale"]').count(),2,'driven sizing has no visible inputs in the size dialog');
    t.ok((await t.page.locator('#dlg output').first().textContent()).includes('Read-only'),'dialog labels driven values read-only');
    await t.key('Escape');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built(); await t.prop('drawers.autoFit',false);
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    t.ok(await t.page.locator('[data-p="size.w"]').isEditable(),'manual divider width is editable');
  },
  'work-area views stay independent of settings navigation': async t => {
    await t.open(); await t.act('newProject');
    await t.page.click('[data-workview="label"]'); await t.built();
    const camera=await t.eval(()=>{V3.camera.position.x+=10;V3.controls.update();V3.moved=true;return V3.camera.position.toArray();});
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.eval(()=>[L.kind,workViewKind(),VIEW_DOC.kind]),['drawers','label','label'],'editing drawers does not leave the selected label view');
    t.eq(await t.eval(()=>V3.camera.position.toArray()),camera,'settings navigation does not reset the view camera');
    await t.page.click('[data-workview="drawers"]'); await t.built();
    const r=await t.eval(()=>({view:workViewKind(),roles:VIEW_MESHES.map(m=>m.role),keys:VIEW_MESHES.map(m=>m.key)}));
    t.eq(r.view,'drawers');
    t.ok(r.roles.includes('tray')&&r.roles.includes('housing'),'drawer view includes bodies and housing');
    t.ok(!r.roles.includes('divider')&&!r.keys.some(k=>k.startsWith('label-')),'drawer view excludes labels and dividers');
    t.ok(r.roles.includes('card-preview'),'drawer view shows the preview card');
    const cards=()=>t.eval(()=>V3.group.children.filter(m=>m.userData.previewMesh.role==='card-preview').length);
    const toggle=t.page.locator('#parttoggles [data-layer="preview-cards"]');
    t.ok(await cards()>0,'the card is drawn');
    await toggle.evaluate(el=>el.click()); t.eq(await cards(),0,'model visibility hides the card');
    await toggle.evaluate(el=>el.click()); t.ok(await cards()>0,'model visibility shows the card again');
    t.eq(await t.page.locator('.visibility-group').count(),1,'model visibility has one shared section');
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    t.eq(await t.eval(async()=>await exportLabel('png')),null,'PNG export does not capture an unrelated preview');
    t.ok((await t.page.locator('#st-msg').textContent()).includes('matching work-area view'),'PNG mismatch is explained');
  },
  'projects can be saved to a chosen file and reopened': async t => {
    await t.open(); await t.plainProject();
    await t.prop('arr.margin',7);
    await t.eval(()=>{window.showSaveFilePicker=async()=>({name:'storage.toplabel.json',createWritable:async()=>({write:async data=>{window.savedProjectFile=data;},close:async()=>{}})});});
    await t.act('saveProject'); await t.page.fill('#dlg input[name="name"]','Storage'); await t.confirm();
    await t.page.waitForFunction(()=>!!window.savedProjectFile);
    const saved=await t.eval(()=>window.savedProjectFile);
    t.eq(JSON.parse(saved).format,'TopLabel project');
    t.ok(await t.eval(()=>{const old=window.confirm;window.confirm=()=>false;const clean=confirmDiscard();window.confirm=old;return clean;}),'a saved project does not prompt to discard changes');
    await t.plainDrawers();
    const chooser=t.page.waitForEvent('filechooser');
    await t.eval(()=>openProjectFile());
    await (await chooser).setFiles({name:'storage.toplabel.json',mimeType:'application/json',buffer:Buffer.from(saved)});
    await t.page.waitForFunction(()=>L.kind==='label' && PROJECT.tabs.drawers.doc.drawers.slotCount===27);
    t.ok(await t.eval(()=>!!PROJECT.tabs.divider),'all designs are restored');
  },
};
