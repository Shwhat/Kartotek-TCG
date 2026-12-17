import { inflateRawSync } from 'node:zlib';

function readZip(bytes) {
  const entries = new Map(), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset=0;offset+30<=bytes.length;) {
    if(view.getUint32(offset,true)!==0x04034b50)break;
    const method=view.getUint16(offset+8,true),compressed=view.getUint32(offset+18,true);
    const nameLength=view.getUint16(offset+26,true),extraLength=view.getUint16(offset+28,true);
    const start=offset+30+nameLength+extraLength,name=new TextDecoder().decode(bytes.subarray(offset+30,offset+30+nameLength));
    const data=bytes.subarray(start,start+compressed);
    entries.set(name,method===8?inflateRawSync(data):Buffer.from(data));
    offset=start+compressed;
  }
  return entries;
}

async function loadSavedFront(t, style, extra = {}) {
  await t.eval(({style, extra}) => {
    const snapshot = projectAutosave();
    const d = snapshot.tabs.drawers.doc.drawers;
    setDrawerFrontStyle(d, style);
    Object.assign(d, {antiTipGuides: false}, extra);
    syncDrawerDepth(d);
    openProject(snapshot, '');
  }, {style, extra});
  await t.built();
}

async function selectDrawerHandle(t, style) {
  if (!['bar','knob','recessed'].includes(style)) return t.prop('drawers.handle',style);
  await t.eval(style => {
    const saved = projectAutosave();
    const d = saved.tabs.drawers.doc.drawers;
    d.handle = style;
    applyDrawerAutoEdges(d);
    syncDrawerDepth(d);
    openProject(saved,'');
  }, style);
  await t.built();
}

export const tests = {
  'housing walls are independent of tray walls and overlap': async t => {
    await t.open();
    const results=await t.eval(()=>{
      const d=drawerDefaults().drawers, out=[];
      for(const frontOverlap of [false,true]) for(const housing of ['single','modular']) {
        Object.assign(d,{frontOverlap,housing,columns:2,rows:2});
        const before=drawerDimensions(d);
        d.wall+=1; const trayChange=drawerDimensions(d);
        d.housingWall+=1; const housingChange=drawerDimensions(d);
        out.push({housing,wall:before.housingWall,trayWall:trayChange.housingWall,unchangedTray:housingChange.trayW===trayChange.trayW,
          calculated: housing==='single' ? [before.openW*2+3*before.housingWall,before.openH*2+3*before.housingWall] : [2*before.moduleW+(d.connectors?d.connectorClearance:0),2*before.moduleH+(d.connectors?d.connectorClearance:0)],
          actual:[before.housingW,before.housingH]});
        d.wall-=1;d.housingWall-=1;
      }
      return out;
    });
    for(const r of results) {t.eq(r.wall,3);t.eq(r.trayWall,3);t.ok(r.unchangedTray);r.actual.forEach((value,i)=>t.near(value,r.calculated[i],.001));}
    await t.act('newProject');
    const wall=await t.eval(()=>drawerDimensions(projectDesign('drawers').drawers).housingWall);
    await t.page.click('[data-design-kind="drawers"] > summary');await t.built();
    await loadSavedFront(t, 'custom');
    t.eq(await t.eval(()=>drawerDimensions(projectDesign('drawers').drawers).housingWall),wall);
  },
  'independent housing walls keep fronts centered and meshes closed': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const out=[];
      for(const grid of [1,2]) for(const housing of ['single','modular']) for(const magnets of [0,1]) for(const position of ['surface','framed','frameless']) {
        const doc=drawerDefaults();const d=doc.drawers;
        Object.assign(d,{columns:grid,rows:grid,housing,housingWall:3,objectSizing:false,autoEdges:false,outsideRadius:0,insideRadius:0,frontEdge:'square',frontCornerRadius:0,handle:'none',labelMode:'none',magnetCount:magnets,
          recessFront:position!=='surface',recessFrame:position==='framed',frameWidth:1,frontGap:.2});
        d.perforation.floor='solid';d.perforation.sides='solid';syncDrawerDepth(d);
        const model=await buildDrawerSystem(doc),dims=drawerDimensions(d);
        const fronts=model.meshes.filter(mesh=>mesh.key.startsWith('front-')).map(mesh=>meshBounds([mesh]));
        const trays=model.meshes.filter(mesh=>mesh.role==='tray').map(mesh=>meshBounds([mesh]));
        const first=fronts[0],inset=d.recessFront&&d.recessFrame?d.frameWidth:0;
        out.push({name:[grid,housing,magnets,position].join('/'),closed:model.meshes.filter(mesh=>['housing','front'].includes(mesh.role)).every(drawerMeshIsClosed),
          fronts:fronts.every((b,i)=>Math.abs((b.x0+b.x1-trays[i].x0-trays[i].x1)/2)<.001&&Math.abs(b.x1-b.x0-first.x1+first.x0)<.001&&Math.abs(b.z1-b.z0-first.z1+first.z0)<.001),
          expectedWidth:position==='frameless'?dims.openW-2*d.frontGap:dims.openW+2*(housing==='modular'||grid===1?d.housingWall:d.housingWall/2)-2*(d.frontGap+inset),width:first.x1-first.x0});
      }
      return out;
    });
    for(const r of results) {t.ok(r.closed,r.name+' closed meshes');t.ok(r.fronts,r.name+' identical centered fronts');t.near(r.width,r.expectedWidth,.001,r.name+' front reaches housing edges or shared wall centers');}
  },
  'housing wall UI validates, saves, reopens and supports undo': async t => {
    await t.open();await t.act('newDrawers');
    await t.prop('drawers.housingWall',4.6);await t.act('undo');t.eq(await t.eval(()=>L.drawers.housingWall),3);
    await t.act('redo');t.eq(await t.eval(()=>L.drawers.housingWall),4.6);
    await loadSavedFront(t, 'framed');await t.prop('drawers.housingWall',2.4);
    t.eq(await t.eval(()=>L.drawers.housingWall),4.6,'frame and gap require material within half the wall');
    await t.prop('drawers.housingWall',.4);t.eq(await t.eval(()=>L.drawers.housingWall),4.6);
    await t.menu('file','saveProject');await t.page.selectOption('#dlg [name=location]','server');await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(item=>item.label.kind==='project'));
    await t.eval(()=>{const item=SAVED.labels.find(item=>item.label.kind==='project');openProject(item.label,item.id);});await t.built();
    t.eq(await t.eval(()=>L.drawers.housingWall),4.6);
    t.eq(await t.eval(()=>{const doc=drawerDefaults();delete doc.drawers.housingWall;return normalizeDrawerSystem(doc).drawers.housingWall;}),3);
  },
  'automatic project sizing follows drawer settings and undo': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.slotCount',1); await t.prop('drawers.autoFit',true);
    await t.prop('drawers.labelClearX',0.4); await t.prop('drawers.objectWidth',90);
    const r=await t.eval(()=>({label:projectDesign('label').size,divider:projectDesign('divider').size,holderWidth:L.drawers.labelWidth}));
    t.near(r.label.w,r.holderWidth-0.8,0.011,'horizontal clearance is applied to actual project label');
    t.near(r.divider.w,92.4,0.011,'divider uses interior width, grooves and clearance');
    const textSize=await t.eval(()=>projectDesign('label').text.size);
    await t.prop('drawers.labelWidth',45); await t.prop('drawers.labelWidth',r.holderWidth);
    t.eq(await t.eval(()=>projectDesign('label').text.size),textSize,'changing holder width back does not cumulatively shrink label content');
    await t.act('undo');
    await t.act('undo'); await t.act('undo');
    t.near(await t.eval(()=>projectDesign('divider').size.w),78.4,0.011,'undo resizes project divider');
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    t.ok(await t.page.locator('output[data-p="size.w"]').count()===1,'automatic label width is displayed as read-only text');
    t.near(await t.eval(()=>L.size.w),r.label.w,0.011,'automatic sizing continues on the label tab');
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    await t.prop('depth.symbol.raise',1);
    t.ok(await t.eval(()=>L.size.t+Math.max(L.depth.symbol.raise,L.depth.text.raise)<=projectDesign('drawers').drawers.slotWidth-2*projectDesign('drawers').drawers.clearance+0.001),'raised divider details fit the slot depth');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.autoFit',false);
    t.ok(await t.eval(()=>!projectDesign('label').drawerFitReference),'disabling automatic fitting clears its scaling reference');
    await t.act('undo');
    t.ok(await t.eval(()=>L.drawers.autoFit&&!!projectDesign('label').drawerFitReference),'undo restores automatic fitting');
  },
  'no-label mode permits divider auto-fit and label editing': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.page.locator('[data-p="drawers.labelMode"] option[value="integrated"]').count(),0,'integrated labels are not offered');
    await t.prop('drawers.labelMode','none'); await t.prop('drawers.autoFit',true); await t.prop('drawers.slotCount',1);
    t.ok(await t.eval(()=>L.drawers.autoFit),'divider auto-fit stays enabled without a holder');
    await t.page.click('[data-design-kind="label"] > summary'); await t.built(); await t.prop('size.w',80);
    t.eq(await t.eval(()=>L.size.w),80,'labels can still be edited without a holder');
  },
  'divider auto-fit restores thickness when the slot widens': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const original=await t.eval(()=>projectDesign('divider').size.t);
    await t.prop('drawers.slotCount',1); await t.prop('drawers.autoFit',true);
    await t.prop('drawers.slotWidth',1.7);
    const narrow=await t.eval(()=>projectDesign('divider').size.t);
    t.ok(narrow<original,'narrow slot reduces divider thickness');
    await t.prop('drawers.slotWidth',5);
    t.near(await t.eval(()=>projectDesign('divider').size.t),original,0.011,'wider slot restores the source thickness');
  },
  'label auto-fit restores base depth when the holder deepens': async t => {
    await t.open(); await t.act('newProject');
    const r=await t.eval(()=>{
      const doc=clone(projectDesign('label')), d=clone(projectDesign('drawers').drawers);
      const original={thickness:doc.size.t,sink:doc.depth.symbol.sink,raise:doc.depth.symbol.raise};
      d.frontThickness=3.8; fitDocumentToDrawer(doc,d,true);
      const narrow={thickness:doc.size.t,sink:doc.depth.symbol.sink,raise:doc.depth.symbol.raise};
      d.frontThickness=4.3; fitDocumentToDrawer(doc,d,true);
      return {original,narrow,restored:{thickness:doc.size.t,sink:doc.depth.symbol.sink,raise:doc.depth.symbol.raise}};
    });
    t.ok(r.narrow.thickness<r.original.thickness && r.narrow.sink<r.original.sink,'a shallow holder reduces base and sink depths');
    t.near(r.narrow.raise,r.original.raise,0.0001,'raised details do not scale');
    t.near(r.restored.thickness,r.original.thickness,0.0001,'deeper holder restores base thickness');
    t.near(r.restored.sink,r.original.sink,0.0001,'deeper holder restores sink depth');
  },
  'project divider appears in the slot nearest quarter depth and prints separately': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.ok(await t.eval(()=>MODEL.meshes.some(m=>m.role==='divider')),'new projects preview their fitted divider');
    await t.prop('drawers.slotCount',3); await t.prop('drawers.autoFit',true);
    const r=await t.eval(()=>{
      const groups=MODEL.meshes.filter(m=>m.role==='divider'), drawer=MODEL.meshes.find(m=>m.role==='tray'), b=meshBounds(groups.filter(m=>m.assemblyKey==='divider-1')), tray=meshBounds([drawer]);
      const positions=drawerSlotPositions(L.drawers), nearest=positions.reduce((a,p)=>Math.abs(p-L.drawers.depth/4)<Math.abs(a-L.drawers.depth/4)?p:a);
      return {groups:[...new Set(groups.map(m=>m.assemblyKey))],y:(b.y0+b.y1)/2,expected:tray.y0+nearest,flat:meshBounds(groups.map(drawerPrintMesh))};
    });
    t.eq(r.groups,['divider-1']);
    t.near(r.y,r.expected,0.01,'divider is centered in the nearest slot to quarter depth');
    t.ok(r.flat.z1-r.flat.z0<4,'divider is rotated flat for printing');
    await t.prop('drawers.slotCount',0);
    t.eq(await t.eval(()=>MODEL.meshes.filter(m=>m.role==='divider').length),0);
  },
  'preview opens only drawer 1-1 without changing exported parts': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.rows',2);
    const r=await t.eval(()=>{
      const d=L.drawers, tray=i=>MODEL.meshes.find(m=>m.key===`drawer-${i}`), shown=i=>MESHES.find(m=>m.key===`drawer-${i}`);
      return Array.from({length:4},(_,i)=>meshBounds([shown(i+1)]).y0-meshBounds([tray(i+1)]).y0);
    });
    const d=await t.eval(()=>L.drawers);
    for(let i=0;i<4;i++) t.near(r[i],d.pullOut-(i===0?(d.depth+d.drawerRearWall)/2:0),0.001,'preview-only drawer offset');
    t.ok(await t.eval(()=>MODEL.meshes.every(m=>m.role!=='card-preview'&&m.role!=='cavity-preview')),'preview aids are excluded from print exports');
  },
  'preview controls independently change opacity and cavity visibility': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.magnetCount',1);
    await t.prop('drawers.rows',2);
    await t.page.locator('details.property-group', {hasText:'Model visibility and opacity'}).locator(':scope > summary').click();
    await t.page.uncheck('#parttoggles input[data-layer="preview-cavities"]');
    t.ok(await t.eval(()=>!V3.group.children.some(m=>m.userData.key.startsWith('cavity-preview-'))),'cavities can be hidden');
    t.ok(await t.eval(()=>V3.group.children.some(m=>m.userData.key.startsWith('magnet-preview-'))),'magnets remain visible');
    const housingGeometry = () => t.eval(() => V3.group.children.find(m=>m.userData.key==='housing').geometry.uuid);
    const initialGeometry = await housingGeometry();
    await t.page.locator('#parttoggles [data-opacity="housing"]').fill('40');
    await t.page.locator('#parttoggles [data-opacity="housing"]').dispatchEvent('change');
    t.near(await t.eval(()=>V3.group.children.find(m=>m.userData.key==='housing').material.opacity),0.4,0.001,'housing opacity');
    t.eq(await housingGeometry(), initialGeometry, 'opacity changes reuse the housing geometry');
    const drawer = t.page.locator('#parttoggles [data-pos="drawer-parts-1"]');
    await drawer.locator('> summary').click();
    const meshOpacities = () => t.eval(()=>V3.group.children.map(m=>({
      key:m.userData.key, index:drawerPartIndex(m.userData.key), opacity:m.material.opacity
    })));
    const before = await meshOpacities();
    const opacity = t.page.getByRole('slider',{name:'Drawer 1-1 opacity',exact:true});
    await opacity.fill('50');
    t.eq(await drawer.getAttribute('open'),null);
    t.ok(before.some(m=>m.index==='1' && m.key.startsWith('card-preview-')) && before.some(m=>m.index==='2'));
    t.eq(await meshOpacities(),before.map(m=>({...m,opacity:m.index==='1'?m.opacity/2:m.opacity})));
    await opacity.fill('100');
    t.eq(await meshOpacities(),before);
    await drawer.locator('> summary').click();
    t.ok(await drawer.getByRole('slider',{name:'Drawer 1-1 tray opacity',exact:true}).isVisible());
  },
  'preview presets show nested card layers and the Alpha back is preview only': async t => {
    await t.open(); await t.act('newDrawers');
    const picker = '#props [data-p="drawers.cardImage"]';
    t.eq(await t.page.locator(picker+' option').allTextContents(), ['WUBRG','Alpha','Sol Ring','Generic']);
    t.eq(await t.page.locator('#props [data-p="drawers.cardWidth"]').count(),0);
    await t.prop('drawers.cardImage','__builtin_alpha');
    await t.prop('drawers.sleeveColor','#a23b72');
    await t.page.waitForFunction(()=>!!CARD_TEXTURES.get('__builtin_alpha'));
    await t.built();
    const measure = () => t.eval(() => {
      const parts=VIEW_MESHES.filter(m=>m.key==='card-preview-1'), all=meshBounds(parts);
      const dimensions = name => {
        const matching=parts.filter(m=>m.cardSurface===name || m.cardSurface===name+'-film');
        if (!matching.length) return null;
        const b=meshBounds(matching);
        return [b.z1-b.z0,b.x1-b.x0,b.y1-b.y0].map(r2);
      };
      const card = V3.group.children.find(m=>m.userData.previewSource?.cardSurface==='card');
      const sleeve = V3.group.children.find(m=>m.userData.previewSource?.cardSurface==='sleeve');
      const divider = VIEW_MESHES.filter(m=>m.assemblyKey==='divider-1');
      return {loader:dimensions('toploader'), sleeve:dimensions('sleeve'), card:dimensions('card'),
        color:sleeve?.material.color.getHexString(), alpha:!!card&&card.material.map===CARD_TEXTURES.get('__builtin_alpha'),
        printed:MODEL.meshes.some(m=>m.role==='card-preview'), gap:divider.length?meshBounds(divider).y0-all.y1:null};
    });
    let preview = await measure();
    t.eq([preview.loader,preview.sleeve,preview.card],[[100,76,1.6],[91,66,0.9],[88,63,0.6]]);
    t.ok(preview.alpha && preview.color==='a23b72' && !preview.printed);
    await t.eval(()=>{$('#props details.visibility-group').open=true;});
    await t.page.locator('#parttoggles [data-pos="parts:preview-cards"] summary').click();
    const renderedLayers = () => t.eval(() => [...new Set(V3.group.children
      .map(mesh=>mesh.userData.previewSource?.cardSurface).filter(Boolean)
      .map(surface=>surface.replace('-film','')))].sort());
    const allLayers = ['card','sleeve','toploader'];
    for (const layer of allLayers) {
      const toggle = t.page.locator(`#parttoggles [data-layer="preview-${layer}"]`);
      await toggle.uncheck();
      t.eq(await renderedLayers(),allLayers.filter(name=>name!==layer));
      await toggle.check();
      t.eq(await renderedLayers(),allLayers);
    }
    const previewCards = t.page.locator('#parttoggles [data-layer="preview-cards"]');
    await previewCards.uncheck();
    t.eq(await renderedLayers(),[]);
    await previewCards.check();
    t.eq(await renderedLayers(),allLayers);
    for (const [layer, opacity] of [['card',80], ['sleeve',55], ['toploader',25]]) {
      await t.prop(`drawers.${layer}Opacity`,opacity);
    }
    t.eq(await t.eval(() => ['card','sleeve','toploader'].map(layer =>
      V3.group.children.find(m=>m.userData.previewSource?.cardSurface===layer).material.opacity
    )), [0.8,0.55,0.25]);
    await t.prop('drawers.cardImage','file:fdc-2-sol-ring.png');
    await t.page.waitForFunction(()=>!!CARD_TEXTURES.get('file:fdc-2-sol-ring.png'));
    t.ok(await t.eval(()=>V3.group.children.find(m=>m.userData.previewSource?.cardSurface==='card').material.map===CARD_TEXTURES.get('file:fdc-2-sol-ring.png')));
    await t.prop('drawers.orientation','horizontal');
    const cornerUV = await t.eval(() => {
      const card=V3.group.children.find(m=>m.userData.previewSource?.cardSurface==='card');
      const {position,uv}=card.geometry.attributes, b=meshBounds([card.userData.previewSource]);
      const corner=Array.from({length:position.count},(_,i)=>i).find(i=>Math.abs(position.getX(i)-b.x0)<1e-4 && Math.abs(position.getZ(i)-b.z0)<1e-4);
      return [uv.getX(corner),uv.getY(corner)];
    });
    t.eq(cornerUV,[0,1],'the image rotates 90 degrees to the left in horizontal drawers');
    await t.prop('drawers.orientation','vertical');
    await t.prop('drawers.slotCount',1); await t.prop('drawers.slotMode','individual'); await t.prop('drawers.slotPositions.0',55);
    t.near((await measure()).gap,0.4,0.001);
    await t.page.selectOption('[data-drawer-preset]','sleeved'); await t.built();
    preview = await measure();
    t.eq([preview.loader,preview.sleeve,preview.card],[null,[91,66,0.9],[88,63,0.6]],'the sleeve preset shows a sleeved card');
    const faces = await t.eval(() => {
      const parts=VIEW_MESHES.filter(m=>m.key==='card-preview-1'), bounds=meshBounds(parts);
      const films=parts.filter(m=>m.cardSurface==='sleeve-film');
      const solidBack=parts.some(m=>m.cardSurface==='sleeve' && meshBounds([m]).y1>=bounds.y1-0.001 &&
        meshBounds([m]).x1-meshBounds([m]).x0>60);
      return [films.length,meshBounds(films).y0===bounds.y0,solidBack];
    });
    t.eq(faces,[1,true,true],'the sleeve has one clear front and a solid back');
    await t.prop('drawers.cardPreviewType','card');
    t.eq((await measure()).card,[88,63,0.6]);
    await t.prop('drawers.cardImage','');
    t.ok(!(await measure()).alpha,'the Generic card has no card-back image');
  },
  'new projects and shared profiles restore all three designs': async t => {
    await t.open(); await t.prop('size.w',88); await t.act('saveProjectProfile');
    await t.page.fill('#dlg input[name="name"]','Test profile'); await t.confirm();
    await t.page.waitForFunction(()=>!!(SAVED.presets.projectProfiles||[]).length);
    await t.prop('size.w',100); await t.act('newProject');
    t.eq(await t.eval(()=>L.size.w),88);
    t.eq(await t.eval(()=>Object.keys(PROJECT.tabs).sort()),['divider','drawers','label']);
    t.ok(await t.eval(()=>PROJECT.tabs.drawers.doc.drawers.labels[0].labelId===PROJECT.tabs.label.pid),'the drawer uses the project label');
    t.eq(await t.eval(()=>SAVED.presets.defaultProjectProfile),'Test profile');
  },
  'settings exports include complete project designs': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.page.locator('#props [data-act="exportSettings"], #props [data-act="exportAllSettings"]').count(),0);
    const current=await t.download(()=>t.menu('export','exportSettings'));
    const data=JSON.parse(current.bytes);
    t.eq([data.kind,data.document.kind,data.projectDependencies.label.kind,data.projectDependencies.divider.kind],['drawers','drawers','label','divider']);
    t.ok(data.filaments.length>0,'filament settings are included');
    const all=await t.download(()=>t.menu('export','exportAllSettings'));
    t.eq([...readZip(all.bytes).keys()],['ManaWorks Forge-label-settings.json','ManaWorks Forge-divider-settings.json','ManaWorks Forge-drawers-settings.json']);
  },
  'drawer updates preserve the 3D camera': async t => {
    await t.open(); await t.act('newDrawers');
    const before=await t.eval(()=>{
      V3.camera.position.set(145,-500,310); V3.controls.target.set(40,70,30); V3.controls.update();
      return [...V3.camera.position.toArray(),...V3.controls.target.toArray()];
    });
    await t.prop('drawers.objectWidth',90);
    t.eq(await t.eval(()=>[...V3.camera.position.toArray(),...V3.controls.target.toArray()]),before,'updating geometry leaves the camera and target unchanged');
  },
  'housing and overall depth drivers keep the closed assembly aligned': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.housingDepth',280);
    t.near(await t.eval(()=>drawerDimensions(L.drawers).housingD),280,0.001,'housing is the depth driver');
    await t.prop('drawers.depthDriver','assembly'); await t.prop('drawers.assemblyDepth',300);
    await t.prop('drawers.handleDepth',20);
    await t.eval(()=>{L.drawers.pullOut=0;scheduleBuild();}); await t.built();
    const r=await t.eval(()=>{
      const d=L.drawers, b=meshBounds(MODEL.meshes.filter(m=>['housing','tray','front','holder','handle'].includes(m.role)));
      return {housing:drawerDimensions(d).housingD,shownHousing:d.housingDepth,actual:b.y1-b.y0,shown:d.assemblyDepth,interior:d.depth};
    });
    t.near(r.actual,300,0.01,'closed printed assembly has the chosen overall depth');
    t.near(r.shown,300,0.001,'overall driver stays fixed when handle projection changes');
    t.near(r.housing,r.shownHousing,0.001,'housing depth is derived');
    t.ok(r.interior>5,'drawer interior depth is calculated');
  },
  'closed depth matches geometry for every handle and housing': async t => {
    await t.open(); await t.act('newDrawers');
    const cases=await t.eval(async()=>{
      const results=[];
      for(const housing of ['single','modular']) for(const handle of DRAWER_HANDLES.map(h=>h[0])) for(const recessed of [true,false]) {
        const doc=clone(L), d=doc.drawers;
        Object.assign(d,{housing,handle,recessFront:recessed,pullOut:0});
        if (handle === 'purchased') d.labelMode = 'none';
        syncDrawerDepth(d);
        const model=await buildDrawerSystem(doc,PROJECT.tabs.label.doc);
        const printed=model.meshes.filter(m=>['housing','tray','front','holder','handle','connector'].includes(m.role));
        const all=meshBounds(printed), house=meshBounds(printed.filter(m=>m.role==='housing'));
        results.push({housing,handle,recessed,actual:all.y1-all.y0,expected:d.assemblyDepth,house:house.y1-house.y0,houseExpected:d.housingDepth});
      }
      return results;
    });
    for(const c of cases) {
      t.near(c.actual,c.expected,0.01,`${c.housing} ${c.handle} assembly depth`);
      t.near(c.house,c.houseExpected,0.01,`${c.housing} housing depth`);
    }
  },
  'slot positions can exceed twenty or be adjusted individually': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.slotCount',25);
    t.eq(await t.eval(()=>drawerSlotPositions(L.drawers).length),25);
    await t.prop('drawers.slotMode','individual');
    const positions=await t.eval(()=>drawerSlotPositions(L.drawers));
    await t.prop('drawers.slotPositions.1',positions[1]+1);
    t.near(await t.eval(()=>drawerSlotPositions(L.drawers)[1]),positions[1]+1,0.001);
    t.ok(await t.eval(()=>drawerMeshIsClosed(MODEL.meshes.find(m=>m.role==='tray'))),'individual slots remain a closed mesh');
  },
  'enclosed magnets are preview-only and retain closed cavities': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.magnetCount',2);
    const r=await t.eval(()=>{
      const tray=MODEL.meshes.find(m=>m.key==='drawer-1'), housing=MODEL.meshes.find(m=>m.key==='housing');
      return {tray:drawerMeshIsClosed(tray),housing:drawerMeshIsClosed(housing),
        preview:MESHES.filter(m=>m.role==='magnet-preview').length,exported:MODEL.meshes.some(m=>m.role==='magnet-preview'),note:MODEL.info.assembly};
    });
    t.ok(r.tray&&r.housing&&!r.exported&&r.preview===8,'each drawer and housing contains closed pockets, with preview-only magnets');
    t.ok(r.note.includes('drawer magnets before the roof')&&r.note.includes('housing magnets before the roof'),'the pause heights are reported');
    await t.page.locator('details.property-group', {hasText:'Model visibility and opacity'}).locator(':scope > summary').click();
    const before=await t.eval(()=>JSON.stringify(L));
    await t.page.uncheck('#parttoggles input[data-layer="preview-magnets"]');
    t.ok(await t.eval(()=>!V3.group.children.some(m=>m.userData.key.startsWith('magnet-preview-'))),'magnets are hidden');
    t.eq(await t.eval(()=>JSON.stringify(L)),before,'magnet visibility does not change the document');
  },
  'magnet cavity shells subtract the expected volume from the rear wall': async t => {
    await t.open(); await t.act('newDrawers');
    const result=await t.eval(()=>{
      const d=clone(L.drawers), dims=drawerDimensions(d);
      const volume=m=>{let v=0;const p=m.pos,I=m.idx;for(let i=0;i<I.length;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3;v+=(p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]))/6;}return v;};
      const plain=drawerDetailedTray('a','a',1,dims.trayW,dims.trayD,dims.trayH,d.wall,d.floor,d.perforation,d);
      const emptyHousing=drawerHousing('h','h',0,0,dims.housingW,dims.housingD,dims.housingH,dims.housingWall,d.columns,d.rows,d);
      d.magnetCount=2;
      const pockets=drawerDetailedTray('b','b',1,dims.trayW,dims.trayD,dims.trayH,d.wall,d.floor,d.perforation,d);
      const housing=drawerHousing('h','h',0,0,dims.housingW,dims.housingD,dims.housingH,dims.housingWall,d.columns,d.rows,d);
      return {difference:volume(plain)-volume(pockets),housingDifference:volume(emptyHousing)-volume(housing),expected:2*(d.magnetDiameter+2*d.magnetTolerance)**2*(d.magnetThickness+2*d.magnetTolerance),closed:drawerMeshIsClosed(pockets)&&drawerMeshIsClosed(housing),drawers:d.columns*d.rows};
    });
    t.ok(result.closed,'cavity mesh remains closed'); t.near(result.difference,result.expected,0.05,'inward-wound voids subtract their volume');
    t.near(result.housingDifference,result.expected*result.drawers,0.1,'housing cavities subtract their volume');
  },
  'magnet rear walls are driven by magnet dimensions': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.drawerRearWall',5); await t.prop('drawers.housingRearWall',7);
    await t.prop('drawers.magnetCount',1); await t.prop('drawers.magnetThickness',5);
    const r=await t.eval(()=>{
      const d=L.drawers, dims=drawerDimensions(d), tray=MODEL.meshes.find(m=>m.role==='tray'), housing=MODEL.meshes.find(m=>m.role==='housing');
      return {rear:d.drawerRearWall,housingRear:d.housingRearWall,required:d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin,depth:dims.trayD,interior:d.depth,side:d.wall,closed:drawerMeshIsClosed(tray)&&drawerMeshIsClosed(housing)};
    });
    t.near(r.rear,r.required,0.001,'drawer rear wall follows magnets'); t.near(r.housingRear,r.required,0.001,'housing rear wall follows magnets');
    t.eq(await t.page.locator('output[data-p="drawers.drawerRearWall"], output[data-p="drawers.housingRearWall"]').count(),2,'magnet-driven walls are displayed as read-only text');
    t.near(r.depth-r.side-r.rear,r.interior,0.001,'rear thickness preserves interior depth');
    t.ok(r.closed,'both magnet-bearing parts remain closed');
    await t.prop('drawers.magnetCount',0);
    t.ok(await t.page.locator('[data-p="drawers.drawerRearWall"]').isEditable() && await t.page.locator('[data-p="drawers.housingRearWall"]').isEditable(),'rear walls are editable without magnets');
  },
  'drawer export offers system and individual print parts and view formats': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.slotCount',1); await t.prop('drawers.autoFit',true);
    await t.act('exportDlg');
    t.ok(await t.page.locator('#dlg select[name="scope"] option[value="divider-1"]').count(),'divider can be exported individually');
    await t.page.selectOption('#dlg select[name="fmt"]','stl');
    await t.page.selectOption('#dlg select[name="scope"]','separate'); await t.confirm();
    await t.page.waitForFunction(()=>LAST_DOWNLOAD && LAST_DOWNLOAD.name.endsWith('(separate parts).zip'));
    const bytes=await t.eval(async()=>Array.from(new Uint8Array(await LAST_DOWNLOAD.blob.arrayBuffer())));
    const names=[...readZip(Buffer.from(bytes)).keys()];
    t.ok(names.some(x=>x.includes('Divider 1-1.stl')) && names.some(x=>x.includes('Housing.stl')),'separate STL files include the divider and housing');
    await t.eval(async()=>{PREFS.view='2d';draw2D();await exportDrawers('svg','all');});
    t.ok(await t.eval(async()=>(await LAST_DOWNLOAD.blob.text()).includes('<polygon')),'SVG uses the active 2D view');
    await t.eval(async()=>{await exportDrawers('dxf','all');});
    t.ok(await t.eval(async()=>(await LAST_DOWNLOAD.blob.text()).includes('POLYLINE')),'DXF contains current-view outlines');
    await t.eval(async()=>{await exportDrawers('png','all');});
    t.ok(await t.eval(()=>LAST_DOWNLOAD.blob.type==='image/png'&&LAST_DOWNLOAD.blob.size>100),'current 2D view exports as PNG');
  },
  'drawer presets change the physical interior of every tray': async t => {
    await t.open();
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.page.locator('[data-drawer-preset] option').allTextContents(),['Standard sleeved card','Toploader','Custom']);
    for (const [preset, expected] of [['sleeved',[67.7,220,60.45]],['toploader',[76.7,220,65]]]) {
      await t.page.selectOption('[data-drawer-preset]',preset); await t.built();
      const cavities = await t.eval(() => MODEL.meshes.filter(m=>m.role==='tray').map(m=>{
        const b=meshBounds([m]), p=m.pos, floor=b.z0+L.drawers.floor, floorPoints=[];
        for(let i=0;i<p.length;i+=3) if(Math.abs(p[i+2]-floor)<0.0001) floorPoints.push([p[i],p[i+1]]);
        return [Math.max(...floorPoints.map(p=>p[0]))-Math.min(...floorPoints.map(p=>p[0])),
          Math.max(...floorPoints.map(p=>p[1]))-Math.min(...floorPoints.map(p=>p[1])),b.z1-floor];
      }));
      t.eq(cavities.length,2);
      for (const cavity of cavities) cavity.forEach((v,i)=>t.near(v,expected[i],0.001,`${preset} interior axis ${i}`));
    }
    await t.page.selectOption('[data-drawer-preset]','custom'); await t.built();
    t.eq(await t.eval(()=>[L.drawers.width,L.drawers.depth,L.drawers.height]),[76.7,220,65],'custom preserves the current measurements');
    t.eq(await t.eval(() => {
      const saved=clone(L);
      saved.drawers.preset='catalog';
      saved.drawers.width=80;
      const {preset,width}=normalizeDrawerSystem(saved).drawers;
      return [preset,width];
    }), ['custom',80],'saved Card catalog dimensions are retained as Custom');
    await t.page.selectOption('[data-drawer-preset]', 'toploader'); await t.built();
    await t.page.selectOption('[data-drawer-preset]', 'sleeved'); await t.built();
    t.eq(await t.eval(() => [L.drawers.preset, L.drawers.holderSize, drawerCardPreview(L.drawers), BUILD_ERR]),
      ['sleeved', 'custom', 'sleeve', '']);
    await t.prop('drawers.orientation', 'horizontal');
    const dimensions = await t.eval(() => [L.drawers.width, L.drawers.height]);
    t.near(dimensions[0], 93.7, 0.001, 'horizontal sleeve width with clearance');
    t.near(dimensions[1], 43.55, 0.001, 'horizontal sleeve wall height');
  },
  'card orientation and custom size drive the interior and front height': async t => {
    await t.open(); await t.act('newDrawers');
    let d=await t.eval(()=>({width:L.drawers.width,height:L.drawers.height,front:meshBounds([MODEL.meshes.find(m=>m.name==='Front plate 1-1')])}));
    t.near(d.width,76.7,0.001,'toploader width with clearance'); t.near(d.height,65,0.001,'65% wall height');
    t.ok(d.front.z1-d.front.z0>=105,'front clears toploader height');
    await t.prop('drawers.orientation','horizontal');
    d=await t.eval(()=>({width:L.drawers.width,height:L.drawers.height,front:meshBounds([MODEL.meshes.find(m=>m.name==='Front plate 1-1')])}));
    t.near(d.width,100.7,0.001,'horizontal width'); t.near(d.height,49.4,0.001,'horizontal wall height');
    t.ok(d.front.z1-d.front.z0>=81,'front clears horizontal object height');
    await t.prop('drawers.orientation','vertical'); await t.eval(()=>{L.drawers.alignFront=false;renderProps();scheduleBuild();}); await t.built();
    d=await t.eval(()=>meshBounds([MODEL.meshes.find(m=>m.name==='Front plate 1-1')]));
    t.ok(d.z1-d.z0>=105,'unaligned front clears object height');
    await loadSavedFront(t, 'custom');
    d=await t.eval(()=>meshBounds([MODEL.meshes.find(m=>m.name==='Front plate 1-1')]));
    t.ok(d.z1-d.z0>=105,'independent front clears object height');
    await t.prop('drawers.objectHeight',120);
    t.near(await t.eval(()=>L.drawers.height),78,0.001,'larger custom object raises the wall');
    await t.prop('drawers.autoWallHeight',false); await t.prop('drawers.height',82);
    t.near(await t.eval(()=>L.drawers.height),82,0.001,'manual wall-height override');
  },
  'example-sized drawer has a full front and an open curved pull': async t => {
    await t.open(); await t.act('newDrawers');
    const result = await t.eval(() => {
      const tray = MODEL.meshes.find(m => m.role === 'tray'), front = MODEL.meshes.find(m => m.role === 'front'), handle = MODEL.meshes.find(m => m.name.startsWith('Curved pull handle'));
      const b = meshBounds([tray]), f = meshBounds([front]), h = meshBounds([handle]);
      const holder = meshBounds(MODEL.meshes.filter(m=>m.role==='holder'&&m.key==='holder-1'));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(handle.pos, 3));
      geometry.setIndex(new THREE.BufferAttribute(handle.idx, 1));
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const ray = new THREE.Raycaster(new THREE.Vector3((h.x0+h.x1)/2, holder.y0-5, h.z1+1), new THREE.Vector3(0,0,-1));
      const empty = ray.intersectObject(mesh).length === 0;
      const edges = new Map(), ix = handle.idx;
      for (let i=0;i<ix.length;i+=3) for (const [a,b] of [[ix[i],ix[i+1]],[ix[i+1],ix[i+2]],[ix[i+2],ix[i]]]) {
        const key=a<b?`${a}:${b}`:`${b}:${a}`; edges.set(key,(edges.get(key)||0)+(a<b?1:-1));
      }
      const oriented = [...edges.values()].every(value=>value===0);
      geometry.dispose(); mesh.material.dispose();
      return { interior: MODEL.info.interior, body: [b.x1-b.x0,b.y1-b.y0,b.z1-b.z0], front: [f.x1-f.x0,f.z1-f.z0], depth: b.y1-holder.y0, handle: [h.x1-h.x0,holder.y0-h.y0,h.z1-h.z0], empty, oriented, fillet: L.drawers.handleFillet };
    });
    t.eq(result.interior,[76.7,220,65]);
    result.body.forEach((v,i)=>t.near(v,[83.7,223.5,67][i],0.01,'tray exterior'));
    result.front.forEach((v,i)=>t.near(v,[84,106.8][i],0.01,'front exterior'));
    t.near(result.depth,227.5,0.01,'drawer depth excluding pull');
    t.near(result.fillet,2,0.001,'the automatic fillet is half the grip, at most 2 mm');
    result.handle.forEach((v,i)=>t.near(v,[63+2*result.fillet,15.9,6+result.fillet][i],0.15,'pull dimensions with the fillet at the front'));
    t.ok(result.empty,'the curved pull has an open grip');
    t.ok(result.oriented,'the pull has consistent mesh winding');
  },
  'curved pull shape and grip width change a closed handle and survive project saving': async t => {
    await t.open(); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.autoEdges',false); await t.prop('drawers.handleFillet',0);
    const before=await t.eval(()=>Array.from(MODEL.meshes.find(m=>m.key==='handle-1').pos));
    await t.prop('drawers.handleCurve',0.5); await t.prop('drawers.handleGrip',4);
    const r=await t.eval(async()=>{
      const m=MODEL.meshes.find(m=>m.key==='handle-1'), edges=new Map();
      for(let i=0;i<m.idx.length;i+=3)for(const [a,b] of [[m.idx[i],m.idx[i+1]],[m.idx[i+1],m.idx[i+2]],[m.idx[i+2],m.idx[i]]]){
        const k=a<b?`${a}:${b}`:`${b}:${a}`,v=edges.get(k)||[0,0];v[0]++;v[1]+=a<b?1:-1;edges.set(k,v);
      }
      const b=meshBounds([m]);
      return {positions:Array.from(m.pos),size:[b.x1-b.x0,b.z1-b.z0],closed:[...edges.values()].every(([n,w])=>n===2&&w===0)};
    });
    t.ok(r.closed,'the customized grip is closed and consistently wound');
    t.ok(r.positions.some((v,i)=>Math.abs(v-before[i])>0.1),'the adjustable shape changes the mesh');
    t.near(r.size[0],63,0.02,'custom handle width'); t.near(r.size[1],6,0.02,'custom handle height');
    await t.prop('drawers.handleCurve',1); t.eq(await t.eval(()=>L.drawers.handleCurve),0.5,'invalid curvature is rejected');
    t.ok((await t.eval(()=>$('#st-msg').textContent)).includes('between 0 and 0.5'),'invalid curvature is explained');
    await t.prop('drawers.handleGrip',10); t.eq(await t.eval(()=>L.drawers.handleGrip),4,'a grip that folds around the curve is rejected');
    t.ok((await t.eval(()=>$('#st-msg').textContent)).includes('too wide for this curve'),'unsafe grip explains how to fix it');
    await t.prop('drawers.handleGrip',30); t.eq(await t.eval(()=>L.drawers.handleGrip),4,'oversized grip is rejected');
    await t.act('saveProject'); await t.page.selectOption('#dlg select[name="location"]','server'); await t.page.fill('#dlg input[name="name"]','Custom handle'); await t.confirm();
    await t.page.waitForFunction(() => SAVED.labels.some(x => x.name === 'Custom handle'));
    await t.prop('drawers.handleCurve',0);
    await t.act('openDlg');
    const id=await t.eval(()=>SAVED.labels.find(x=>x.name==='Custom handle').id);
    await t.page.selectOption('#dlg select[name="id"]',id); await t.confirm();
    t.eq(await t.eval(()=>[L.drawers.handleCurve,L.drawers.handleGrip]),[0.5,4],'project restores customized handle');
  },
  'adjustable holder lips retain insertion clearance and limit label depth': async t => {
    await t.open(); await t.prop('size.t',4);
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.holderLipWidth',3); await t.prop('drawers.holderLipThickness',1.4);
    const r=await t.eval(()=>{
      const lip=meshBounds(MODEL.meshes.filter(m=>m.name==='Label holder left lip 1-1'));
      const label=MODEL.meshes.filter(m=>m.key==='label-1-base'), b=meshBounds(label);
      const holder=MODEL.meshes.filter(m=>m.key==='holder-1');
      const overlap=(a,b)=>{a=meshBounds([a]);b=meshBounds([b]);return ['x','y','z'].every(k=>Math.min(a[k+'1'],b[k+'1'])-Math.max(a[k+'0'],b[k+'0'])>0.001);};
      return {width:lip.x1-lip.x0,thickness:lip.y1-lip.y0,depth:b.y1-b.y0,clear:label.every(m=>holder.every(h=>!overlap(m,h))),warning:MODEL.warnings,back:L.drawers.holderBackThickness,gap:L.drawers.holderSlotGap,front:L.drawers.frontThickness};
    });
    t.near(r.width,3.2,0.001,'lip includes the 0.2 mm attachment overlap');
    t.near(r.thickness,1.4,0.001,'lip thickness');
    t.near(r.back,1.4,0.001,'linked back matches the front lip'); t.near(r.front,5.2,0.001,'face grows while preserving the slot gap');
    t.ok(r.depth<=r.gap-0.2+0.001&&r.clear,'base fits without intersecting the holder');
    t.ok(!r.warning.some(w=>w.includes('including raised symbols')),'raised symbols do not produce a holder-depth warning');
    await t.prop('drawers.holderThicknessLinked',false); await t.prop('drawers.holderBackThickness',1);
    await t.prop('drawers.holderSlotGap',3);
    t.near(await t.eval(()=>L.drawers.frontThickness),5.4,0.001,'independent back and gap drive face thickness');
    const gap=await t.eval(()=>{
      const back=meshBounds([MODEL.meshes.find(m=>m.name==='Front plate 1-1')]);
      const lip=meshBounds([MODEL.meshes.find(m=>m.name==='Label holder left lip 1-1')]);
      return back.y0-lip.y1;
    });
    t.near(gap,3,0.001,'geometry preserves the requested gap between front and back');
    await t.prop('drawers.holderLipWidth',20); t.eq(await t.eval(()=>L.drawers.holderLipWidth),3,'lip wider than the holder permits is rejected');
    await t.prop('drawers.holderLipThickness',6); t.eq(await t.eval(()=>L.drawers.holderLipThickness),1.4,'invalid lip thickness is rejected');
    await t.act('saveProject'); await t.page.selectOption('#dlg select[name="location"]','server'); await t.page.fill('#dlg input[name="name"]','Custom holder'); await t.confirm();
    await t.page.waitForFunction(() => SAVED.labels.some(x => x.name === 'Custom holder'));
    await t.prop('drawers.holderLipWidth',1);
    await t.act('openDlg'); const id=await t.eval(()=>SAVED.labels.find(x=>x.name==='Custom holder').id);
    await t.page.selectOption('#dlg select[name="id"]',id); await t.confirm();
    t.eq(await t.eval(()=>[L.drawers.holderLipWidth,L.drawers.holderLipThickness]),[3,1.4],'project restores customized holder');
  },
  'front and top-loading holder are attached to the drawer, not the label': async t => {
    await t.open(); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const r=await t.eval(async()=>{
      const tray=MODEL.meshes.find(m=>m.key==='drawer-1'), front=MODEL.meshes.find(m=>m.key==='front-1');
      const holder=MODEL.meshes.filter(m=>m.key==='holder-1'),joins=MODEL.meshes.filter(m=>m.name==='Front attachment 1-1'),label=MODEL.meshes.filter(m=>m.key.startsWith('label-1-'));
      const left=meshBounds([holder.find(m=>m.name.startsWith('Label holder left wall'))]),right=meshBounds([holder.find(m=>m.name.startsWith('Label holder right wall'))]),stop=meshBounds([holder.find(m=>m.name.startsWith('Label holder lower stop'))]);
      const overlap=(a,b)=>{a=meshBounds([a]);b=meshBounds([b]);return ['x','y','z'].every(k=>Math.min(a[k+'1'],b[k+'1'])-Math.max(a[k+'0'],b[k+'0'])>0.001);};
      const fused=await drawerFuseGroup(drawerExportGroups(MODEL).find(g=>g.key==='drawer-1'));
      const ray=new THREE.Raycaster(new THREE.Vector3((left.x1+right.x0)/2,(left.y0+left.y1)/2,left.z1+1),new THREE.Vector3(0,0,-1));
      const hits=holder.flatMap(m=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(m.pos,3));g.setIndex(new THREE.BufferAttribute(m.idx,1));const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),object=new THREE.Mesh(g,material);const intersections=ray.intersectObject(object);g.dispose();material.dispose();return intersections;});
      return {width:right.x0-left.x1,height:left.z1-stop.z1,attached:fused.meshes.filter(m=>m.role==='tray').length===1,openTop:hits.length>0&&Math.min(...hits.map(h=>h.distance))>left.z1-stop.z1,
        grouped:[tray,front,...holder,...joins].every(m=>m.assemblyKey==='drawer-1'),
        separate:label.length>0&&label.every(m=>m.assemblyKey==='label-1'&&![front,...holder,...joins].some(part=>overlap(m,part))),
        labelTop:meshBounds(label).z1,slotTop:left.z1};
    });
    t.near(r.width,65,0.01,'STEP-inspired holder opening width');
    t.near(r.height,85,0.01,'holder opening height');
    t.ok(r.attached&&r.grouped&&r.openTop,'front and holder overlap, export with the drawer, and allow top insertion');
    t.ok(r.separate&&r.labelTop<=r.slotTop+0.001,'the insert remains separate and fits the open-top slot');
  },
  'front overlaps each housing opening on three sides without colliding when closed': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.frontPosition','surface'); await t.prop('drawers.rows',2); await t.prop('drawers.holderSlotGap',3.4);
    await t.eval(()=>{L.drawers.pullOut=0.1;scheduleBuild();}); await t.built();
    for (const construction of ['single','modular']) {
      await t.prop('drawers.housing',construction);
      const r=await t.eval(()=>{
        const d=L.drawers,dim=drawerDimensions(d), wall=dim.housingWall, gap=d.connectors?d.connectorClearance:0, out=[];
        for(let i=0;i<d.columns*d.rows;i++){
          const row=Math.floor(i/d.columns),col=i%d.columns;
          const x=d.housing==='single'?wall+col*(dim.openW+wall):col*(dim.moduleW+gap)+wall;
          const z=d.housing==='single'?wall+row*(dim.openH+wall):row*(dim.moduleH+gap)+wall;
          const f=meshBounds([MODEL.meshes.find(m=>m.name===`Front plate ${row+1}-${col+1}`)]);
          out.push({row,col,x,z,f});
        }
        return {out,dim,gap,clearance:d.clearance,edge:d.frontGap,wall:dim.housingWall};
      });
      for(const {row,col,x,z,f} of r.out){
        t.ok(f.x0<x && f.x1>x+r.dim.openW && f.z1>z+r.dim.openH,'front overlaps the opening on three sides');
        t.near(f.z0-z,r.clearance,0.001,'bottom remains within the opening');
        t.ok(f.y1<0,'the overlapping face remains in front of the housing when closed');
        if(construction==='modular') {
          t.near(f.x0,col*(r.dim.moduleW+r.gap)+r.edge,0.001,'module left edge gap');
          t.near(f.x1,(col+1)*r.dim.moduleW+col*r.gap-r.edge,0.001,'module right edge gap');
          t.near(f.z1,(row+1)*r.dim.moduleH+row*r.gap-r.edge,0.001,'module top edge gap');
        } else {
          t.near((f.x0+f.x1)/2,x+r.dim.openW/2,0.001,'front is centered on its opening');
          if(col===0) t.near(f.x0,r.wall/2+r.edge,0.001,'outer fronts reach the middle of the housing wall width');
          if(row===1) t.near(f.z1,r.dim.housingH-r.edge,0.001,'housing top edge gap');
          if(col===0) t.near(r.out.find(q=>q.row===row&&q.col===1).f.x0-f.x1,2*r.edge,0.001,'gap between fronts');
          if(row===0) t.ok(r.out.find(q=>q.row===1&&q.col===col).f.z0-f.z1>=2*r.edge-0.001,'gap between rows');
        }
      }
    }
  },
  'recessed fronts sit flush inside closed one-piece housing frames': async t => {
    await t.open(); await t.act('newDrawers'); await loadSavedFront(t, 'framed'); await t.prop('drawers.rows',2);
    await t.eval(()=>{L.drawers.pullOut=0;scheduleBuild();}); await t.built();
    for (const construction of ['single','modular']) {
      await t.prop('drawers.housing',construction);
      const r=await t.eval(construction=>{
        const d=L.drawers,dim=drawerDimensions(d),gap=d.connectors?d.connectorClearance:0,results=[];
        const housing=MODEL.meshes.filter(m=>m.role==='housing');
        for(let i=0;i<d.columns*d.rows;i++){
          const row=Math.floor(i/d.columns),col=i%d.columns;
          const m=construction==='single'?housing[0]:housing[i];
          const ox=construction==='single'?0:col*(dim.moduleW+gap),oz=construction==='single'?0:row*(dim.moduleH+gap);
          const fb=drawerFrontBounds(construction==='single'?dim.housingW:dim.moduleW,construction==='single'?dim.housingH:dim.moduleH,dim.housingWall,construction==='single'?d.columns:1,construction==='single'?d.rows:1,construction==='single'?col:0,construction==='single'?row:0,d);
          const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(m.pos,3));geom.setIndex(new THREE.BufferAttribute(m.idx,1));
          const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),object=new THREE.Mesh(geom,material);
          const ray=(x,z)=>new THREE.Raycaster(new THREE.Vector3(x,-1,z),new THREE.Vector3(0,1,0)).intersectObject(object)[0].point.y;
          const z=oz+(fb.z0+fb.z1)/2;
          const front=meshBounds(MODEL.meshes.filter(q=>q.key===`holder-${i+1}`));
          results.push({lip:ray(ox+fb.x0-d.frontGap-d.frameWidth/2,z),back:ray(ox+fb.x0+0.1,z),frontY:front.y0});
          geom.dispose();material.dispose();
        }
        return {closed:housing.every(drawerMeshIsClosed),count:housing.length,results,thickness:d.frontThickness};
      },construction);
      t.ok(r.closed,'recessed housings remain watertight');
      t.eq(r.count,construction==='single'?1:4,'housing remains one piece per housing');
      for(const q of r.results){t.near(q.lip,0,0.001,'frame at front plane');t.near(q.back,r.thickness,0.001,'recess ends at tray opening');t.near(q.frontY,0,0.001,'holder face is flush with frame');}
    }
    const old=await t.eval(()=>{const doc=drawerDefaults();delete doc.drawers.recessFront;return normalizeDrawerSystem(doc).drawers.recessFront;});
    t.eq(old,false,'older projects retain their unrecessed fronts');
  },
  'rounded and chamfered tray edges and top-opening slots form closed printable geometry': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.slotCount',3);
    let roundedVertices=0;
    for(const style of ['round','chamfer']) {
      await t.prop('drawers.outsideCorner',style); await t.prop('drawers.insideCorner',style);
      const r=await t.eval(()=>{
        const m=MODEL.meshes.find(x=>x.key==='drawer-1'),d=L.drawers,b=meshBounds([m]),edges=new Map();
        for(let i=0;i<m.idx.length;i+=3)for(const [a,b] of [[m.idx[i],m.idx[i+1]],[m.idx[i+1],m.idx[i+2]],[m.idx[i+2],m.idx[i]]]){
          const k=a<b?`${a}:${b}`:`${b}:${a}`,v=edges.get(k)||[0,0];v[0]++;v[1]+=a<b?1:-1;edges.set(k,v);
        }
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(m.pos,3));g.setIndex(new THREE.BufferAttribute(m.idx,1));
        const object=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
        const ray=(y,z)=>new THREE.Raycaster(new THREE.Vector3(b.x0+d.wall+0.01,y,z),new THREE.Vector3(-1,0,0)).intersectObject(object)[0];
        const positions=drawerSlotPositions(d);
        const samples=positions.map(y=>ray(b.y0+y,b.z1-d.slotHeight/2).point.x);
        const normal=ray(b.y0+positions[0]+d.slotWidth+2,b.z1-d.slotHeight/2).point.x;
        g.dispose();object.material.dispose();
        return {closed:[...edges.values()].every(([n,w])=>n===2&&w===0),samples,normal,expected:b.x0+d.wall-d.slotDepth,wall:b.x0+d.wall,vertices:m.pos.length};
      });
      t.ok(r.closed,`${style} tray is watertight and consistently oriented`);
      r.samples.forEach(v=>t.near(v,r.expected,0.002,'slot cut depth'));
      t.near(r.normal,r.wall,0.002,'wall remains between slots');
      if(style==='round') roundedVertices=r.vertices; else t.ok(r.vertices<roundedVertices,'chamfered corners have a distinct profile');
    }
    await t.prop('drawers.perforation.sides','hex');
    t.ok(await t.eval(()=>drawerMeshIsClosed(MODEL.meshes.find(m=>m.key==='drawer-1'))&&MODEL.warnings.some(w=>w.includes('side perforations were omitted'))),'side holes crossing slots are omitted with a warning and the tray remains closed');
    await t.prop('drawers.slotDepth',4); t.eq(await t.eval(()=>L.drawers.slotDepth),1.5,'slots cannot cut through the outer wall');
    await t.prop('drawers.slotMode','individual');
    const before=await t.eval(()=>drawerSlotPositions(L.drawers));
    await t.prop('drawers.slotPositions.1',before[0]+1);
    t.eq(await t.eval(()=>drawerSlotPositions(L.drawers)),before,'overlapping slots are rejected');
  },
  'aligned front keeps the front vertical corners square without a projecting bridge lip': async t => {
    await t.open(); await t.act('newDrawers');
    const r=await t.eval(()=>{
      const tray=MODEL.meshes.find(m=>m.key==='drawer-1'), b=meshBounds([tray]), bridge=MODEL.meshes.find(m=>m.name==='Front attachment 1-1');
      const hasCorner=Array.from({length:tray.pos.length/3},(_,i)=>i*3).some(i=>Math.abs(tray.pos[i]-b.x0)<0.001&&Math.abs(tray.pos[i+1]-b.y0)<0.001&&Math.abs(tray.pos[i+2]-(b.z1-L.drawers.outsideRadius))<0.001);
      return {hasCorner,bridge,b,r:L.drawers.outsideRadius};
    });
    t.ok(r.hasCorner,'the front-adjacent vertical edge remains square below the rim');
    t.ok(!r.bridge,'no redundant bridge lip projects behind the front');
  },
  'mixed edge styles and slot boundary settings produce closed trays or a clear validation error': async t => {
    await t.open();
    const results=await t.eval(()=>{
      const cases=[
        {outsideRadius:0,insideRadius:1,outsideCorner:'round',insideCorner:'chamfer'},
        {outsideRadius:1,insideRadius:0,outsideCorner:'chamfer',insideCorner:'round'},
        {outsideRadius:1,insideRadius:1,outsideCorner:'round',insideCorner:'chamfer'},
        {outsideRadius:1,insideRadius:1,slotStart:2.3},
        {outsideRadius:1,insideRadius:1,slotStart:217.7}
      ];
      return cases.map(settings=>{
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{slotCount:1,...settings});
        try {
          validateDrawerSystem(d);
          const dim=drawerDimensions(d);
          const mesh=drawerDetailedTray('test','test',1,dim.trayW,dim.trayD,dim.trayH,d.wall,d.floor,d.perforation,d);
          return {closed:drawerMeshIsClosed(mesh)};
        } catch(e) { return {error:e.message}; }
      });
    });
    for(const result of results.slice(0,3)) t.ok(result.closed,`mixed edge styles must be closed: ${JSON.stringify(result)}`);
    for(const result of results.slice(3)) t.ok(result.closed || (result.error && result.error.includes('slot')),`slot boundary must be closed or rejected: ${JSON.stringify(result)}`);
  },
  'older saved drawers retain their original dimensions and handle': async t => {
    await t.open();
    const result=await t.eval(()=>{
      const old=drawerDefaults(); Object.assign(old.drawers,{preset:'sleeved',width:68,depth:93,height:18,wall:2,floor:2,handle:'bar',handleWidth:26,handleHeight:6,handleDepth:4,handleZ:-4,labelWidth:42,labelHeight:8});
      delete old.drawers.frontExtraWidth; delete old.drawers.frontExtraHeight; delete old.drawers.frontThickness;
      delete old.drawers.frontOverlap; delete old.drawers.insideRadius; delete old.drawers.outsideRadius;
      delete old.drawers.perforation; delete old.drawers.drawerRearWall; delete old.drawers.housingRearWall;
      delete old.drawers.handleCurve; delete old.drawers.handleGrip; delete old.drawers.holderLipWidth; delete old.drawers.holderLipThickness;
      const restored=normalizeDrawerSystem(old), dims=drawerDimensions(restored.drawers);
      const thin=clone(restored.drawers); thin.wall=0.3; validateDrawerSystem(thin);
      return [restored.drawers.handle,dims.drawerW,dims.drawerD,dims.drawerH,restored.drawers.perforation.floor,restored.drawers.perforation.sides,restored.drawers.labelWidth,restored.drawers.labelHeight,restored.drawers.handleCurve,restored.drawers.handleGrip,restored.drawers.holderLipWidth,restored.drawers.holderLipThickness,restored.drawers.frontOverlap,restored.drawers.insideRadius,restored.drawers.outsideRadius];
    });
    t.eq(result,['bar',72,97,20,'solid','solid',42,8,0,0,0,0.8,false,0,0]);
  },
  'label fit accounts for insert depth as well as width and height': async t => {
    await t.open();
    const r=await t.eval(async()=>{
      const doc=drawerDefaults(),label=clone(L);
      Object.assign(label.size,{w:40,h:50,t:4});
      doc.drawers.labels=[{label,labelId:'',labelName:'Thick insert'},null];
      doc.drawers.labelFit='original';
      let error='';try{await buildDrawerSystem(doc);}catch(e){error=e.message;}
      doc.drawers.labelFit='fit';
      const model=await buildDrawerSystem(doc),b=meshBounds(model.meshes.filter(m=>m.key==='label-1-base'));
      return {error,depth:b.y1-b.y0,warnings:model.warnings};
    });
    t.ok(/does not fit.*insert depth/.test(r.error),'original-size inserts that are too thick are rejected');
    t.ok(r.error.includes('40 x 50 x 4 mm'),'fit error reports base thickness rather than raised details');
    t.ok(r.depth<=2.501,'scale-to-fit reduces the base depth');
    t.ok(!r.warnings.some(w=>w.includes('including raised symbols')),'raised details do not produce a holder-depth warning');
  },
  'label holder fitting excludes raised symbols and text from dimensions': async t => {
    await t.open(); await t.pickSet('NEO');
    const r=await t.eval(async()=>{
      const doc=drawerDefaults(),d=doc.drawers,label=clone(L);
      Object.assign(label.size,{w:64.8,h:84.9,t:1.5});
      label.depth.sync=false; label.depth.symbol.raise=3; label.depth.text.raise=0;
      const fitted=clone(label); fitDocumentToDrawer(fitted,d);
      d.labels=[{label,labelId:'',labelName:'Raised symbol'},null]; d.labelFit='original';
      const original=await buildDrawerSystem(doc);
      d.labelFit='fit'; const model=await buildDrawerSystem(doc);
      const base=meshBounds([model.meshes.find(m=>m.key==='label-1-base')]);
      const symbol=meshBounds([model.meshes.find(m=>m.key==='label-1-symbol')]);
      const thick=clone(label); thick.size.t=4; thick.depth.text.raise=3; thick.depth.sync=true;
      const fittedThick=clone(thick); fitDocumentToDrawer(fittedThick,d);
      d.labels[0].label=thick; const scaled=await buildDrawerSystem(doc);
      const scaledBase=meshBounds([scaled.meshes.find(m=>m.key==='label-1-base')]);
      const scaledSymbol=meshBounds([scaled.meshes.find(m=>m.key==='label-1-symbol')]);
      d.autoFit=true; d.labels[0]={labelId:'p1'};
      const project=await buildDrawerSystem(doc,{p1:fittedThick});
      const textOnly=clone(label); textOnly.depth.symbol.raise=0; textOnly.depth.text.raise=3;
      const fittedText=clone(textOnly); fitDocumentToDrawer(fittedText,d);
      d.autoFit=false; d.labels[0]={label:textOnly,labelId:'',labelName:'Raised text'};
      const textModel=await buildDrawerSystem(doc);
      return {fitBase:fitted.size.t,fitSymbol:fitted.depth.symbol.raise,originalWarning:original.warnings,warning:model.warnings,
        baseDepth:base.y1-base.y0,symbolRaise:base.y0-symbol.y0,thickBase:fittedThick.size.t,thickText:fittedThick.depth.text.raise,
        thickSymbol:fittedThick.depth.symbol.raise,thickSync:fittedThick.depth.sync,scaledSymbolRaise:scaledBase.y0-scaledSymbol.y0,scaledWarnings:scaled.warnings,projectWarnings:project.warnings,
        textBase:fittedText.size.t,textRaise:fittedText.depth.text.raise,textWarnings:textModel.warnings};
    });
    t.near(r.fitBase,1.5,0.001,'project fitting keeps base thickness when only the symbol exceeds the slot');
    t.near(r.fitSymbol,3,0.001,'project fitting retains symbol height');
    t.near(r.baseDepth,1.5,0.01,'drawer scaling ignores raised symbol depth');
    t.near(r.symbolRaise,3,0.01,'drawer scaling retains the raised symbol');
    t.ok(!r.warning.some(w=>w.includes('holder depth'))&&!r.originalWarning.some(w=>w.includes('holder depth')),'neither fit mode warns about raised details');
    t.ok(r.thickBase<4&&r.thickText===3&&r.thickSync,'base fits while raised text and linked depths remain unchanged');
    t.near(r.thickSymbol,3,0.001,'project depth fitting does not shrink the symbol');
    t.near(r.scaledSymbolRaise,3,0.01,'drawer depth fitting does not shrink the symbol');
    t.ok(!r.scaledWarnings.some(w=>w.includes('holder depth')),'depth-scaled labels do not warn about raised details');
    t.ok(!r.projectWarnings.some(w=>w.includes('holder depth')),'automatically fitted project labels do not warn about raised details');
    t.eq([r.textBase,r.textRaise],[1.5,3],'raised text does not affect project base fitting');
    t.ok(!r.textWarnings.some(w=>w.includes('holder depth')),'raised text alone does not trigger a depth warning');
  },
  'floor and side patterns cut watertight holes independently': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.perforation.sides','hex');
    const r=await t.eval(()=>{
      const m=MODEL.meshes.find(m=>m.role==='tray'),b=meshBounds([m]),d=L.drawers;
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(m.pos,3));geometry.setIndex(new THREE.BufferAttribute(m.idx,1));
      const object=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
      const hits=(origin,direction,far)=>{const ray=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction),0,far);return ray.intersectObject(object).length;};
      const midX=(b.x0+b.x1)/2,midY=(b.y0+b.y1)/2,midZ=b.z0+d.floor+d.height/2;
      const result={floor:hits([midX,midY,b.z0-1],[0,0,1],d.floor+2),side:hits([b.x0-1,midY,midZ],[1,0,0],d.wall+2),border:hits([b.x0+0.5,b.y0+0.5,b.z0-1],[0,0,1],d.floor+2)};
      const edges=new Map();
      for(let i=0;i<m.idx.length;i+=3)for(const [a,b] of [[m.idx[i],m.idx[i+1]],[m.idx[i+1],m.idx[i+2]],[m.idx[i+2],m.idx[i]]]){
        const k=a<b?`${a}:${b}`:`${b}:${a}`,v=edges.get(k)||[0,0];v[0]++;v[1]+=a<b?1:-1;edges.set(k,v);
      }
      result.closed=[...edges.values()].every(([n,w])=>n===2&&w===0);
      geometry.dispose();object.material.dispose();return result;
    });
    t.eq([r.floor,r.side],[0,0],'both patterns make through-holes');
    t.ok(r.border>0&&r.closed,'the border remains solid and the perforated tray is watertight and oriented');
    await t.prop('drawers.perforation.floor','solid');
    t.eq(await t.eval(()=>[L.drawers.perforation.floor,L.drawers.perforation.sides]),['solid','hex']);
  },
  'all divider patterns make closed side perforations': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.perforation.floor','solid');
    for (const kind of ['hex','circle','square','diamond','slot']) {
      await t.prop('drawers.perforation.sides',kind);
      const r=await t.eval(()=>{
        const m=MODEL.meshes.find(m=>m.role==='tray'),b=meshBounds([m]),d=L.drawers,edges=new Map();
        for(let i=0;i<m.idx.length;i+=3)for(const [a,b] of [[m.idx[i],m.idx[i+1]],[m.idx[i+1],m.idx[i+2]],[m.idx[i+2],m.idx[i]]]){
          const k=a<b?`${a}:${b}`:`${b}:${a}`,v=edges.get(k)||[0,0];v[0]++;v[1]+=a<b?1:-1;edges.set(k,v);
        }
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(m.pos,3));geometry.setIndex(new THREE.BufferAttribute(m.idx,1));
        const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
        const ray=new THREE.Raycaster(new THREE.Vector3(b.x0-1,(b.y0+b.y1-d.wall)/2,b.z0+d.floor+d.height/2-1),new THREE.Vector3(1,0,0),0,d.wall+2);
        const holes=ray.intersectObject(mesh).length===0;geometry.dispose();mesh.material.dispose();
        return {closed:[...edges.values()].every(([n,w])=>n===2&&w===0),holes};
      });
      t.ok(r.closed&&r.holes,`${kind} cuts an oriented, watertight side hole: ${JSON.stringify(r)}`);
    }
  },
  'project tabs save and restore their independent designs': async t => {
    await t.open();
    await t.prop('size.w',80);
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.objectWidth',85);
    await t.prop('drawers.dividerHeightMode','manual');
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    await t.page.click('#props [data-act="fitDrawer"]'); await t.built();
    t.eq(await t.eval(()=>[L.size.w,L.size.h]),[85,74.65]);
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    t.eq(await t.eval(()=>L.size.w),80,'switching tabs preserves the label');
    await t.page.click('#props [data-act="fitDrawer"]'); await t.built();
    t.eq(await t.eval(()=>[L.size.w,L.size.h]),[64.79,84.89],'label sizes to configured holder with insertion clearance');
    await t.act('saveProject'); await t.page.selectOption('#dlg select[name="location"]','server'); await t.page.fill('#dlg input[name="name"]','Test project'); await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(x=>x.name==='Test project'&&x.label.kind==='project'));
    await t.prop('size.w',50);
    await t.act('openDlg');
    const id=await t.eval(()=>SAVED.labels.find(x=>x.name==='Test project').id);
    await t.page.selectOption('#dlg select[name="id"]',id); await t.confirm();
    t.eq(await t.eval(()=>[L.kind,L.size.w,L.size.h]),['label',64.79,84.89]);
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.eval(()=>[L.drawers.width,L.drawers.dividerHeightMode,L.drawers.labels[0].labelId===PROJECT.tabs.label.pid]),[85.7,'manual',true]);
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    t.eq(await t.eval(()=>[L.size.w,L.size.h]),[85,74.65]);
    await t.page.waitForTimeout(2200); await t.open();
    t.eq(await t.eval(()=>[L.kind,L.size.w,PROJECT.tabs.drawers.doc.drawers.width]),['divider',85,85.7],'autosave restores all tabs');
  },
  'project labels scale into a fixed holder and update when the label changes': async t => {
    await t.open();
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const sizes=()=>t.eval(()=>{
      const left=meshBounds(MODEL.meshes.filter(m=>/Label holder left wall 1-1/.test(m.name)));
      const right=meshBounds(MODEL.meshes.filter(m=>/Label holder right wall 1-1/.test(m.name)));
      const stop=meshBounds(MODEL.meshes.filter(m=>/Label holder lower stop 1-1/.test(m.name)));
      const label=meshBounds(MODEL.meshes.filter(m=>m.key.startsWith('label-1-')));
      return {holder:[right.x0-left.x1,left.z1-stop.z1],label:[label.x1-label.x0,label.z1-label.z0]};
    });
    const before=await sizes();
    t.near(before.holder[0],65,0.001); t.near(before.holder[1],85,0.001);
    t.ok(before.label[0]<=65.001&&before.label[1]<=85.001,'label fits the fixed holder');
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    await t.prop('size.w',40); await t.prop('size.h',8);
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const after=await sizes();
    t.near(after.holder[0],65,0.001); t.near(after.holder[1],85,0.001);
    t.ok(after.label[1]<before.label[1]-20,'drawer uses the updated project label');
  },
  'each drawer views its assigned label in its own slot': async t => {
    await t.open(); await t.act('saveAs'); await t.page.fill('#dlg input[name="name"]','Saved insert'); await t.confirm();
    await t.prop('size.w',40);
    await t.page.click('#props [data-design-act="saved"]'); await t.page.check('#dlg input[type=checkbox]'); await t.confirm();
    const id=await t.eval(()=>designList('label').find(x=>x.name==='Saved insert').pid);
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.page.selectOption('[data-drawer-label="1"]',id); await t.built();
    await t.eval(()=>{for(const m of MESHES)if(m.key.startsWith('label-2-'))LAYERS_OFF.add(m.key);draw3D();});
    await t.page.click('[data-drawer-focus="1"]');
    const r=await t.eval(()=>{
      const labels=MESHES.filter(m=>m.key.startsWith('label-2-')), bounds=meshBounds(labels), target=V3.controls.target;
      let visible=false;
      for(const x of [0.3,0.5,0.7])for(const z of [0.3,0.5,0.7]){
        const ray=new THREE.Raycaster(new THREE.Vector3(bounds.x0+(bounds.x1-bounds.x0)*x,V3.camera.position.y,bounds.z0+(bounds.z1-bounds.z0)*z),new THREE.Vector3(0,1,0));
        const hit=ray.intersectObjects(V3.group.children)[0];
        if(hit&&hit.object.userData.key.startsWith('label-2-'))visible=true;
      }
      return {selected:L.drawers.labels.map(x=>x&&x.labelId),view:PREFS.view,visible,
        targetX:target.x,slot:meshBounds(MESHES.filter(m=>m.key==='holder-2')),
        orientation:[V3.camera.position.x-target.x,V3.camera.position.y<target.y,V3.camera.position.z-target.z],
        separate:labels.every(m=>m.assemblyKey==='label-2'),first:PROJECT.lists.label[0].pid,widths:PROJECT.lists.label.map(t=>t.doc.size.w)};
    });
    t.eq(r.selected,[r.first,id]); t.eq(r.view,'3d');
    t.ok(r.visible&&r.separate,'the chosen insert is visible in front of its slot and remains a separate export object');
    t.near(r.targetX,(r.slot.x0+r.slot.x1)/2,0.001,'view targets the second drawer');
    t.near(r.orientation[0],0,0.001); t.ok(r.orientation[1]); t.near(r.orientation[2],0,0.001);
    t.ok(r.widths[0]!==r.widths[1],'the copied saved label is a separate project label');
    t.eq(await t.eval(()=>[...document.querySelectorAll('[data-drawer-label="1"] option')].map(o=>o.textContent)),['None','Label 1','Saved insert'],'drawers choose only project labels');
    await t.page.click('[data-drawer-focus="1"]');
    await t.page.selectOption('[data-drawer-label="1"]',''); await t.built();
    await t.page.click('[data-drawer-focus="1"]');
    t.ok((await t.eval(()=>$('#st-msg').textContent)).includes('Choose a label'),'empty slots give actionable guidance');
  },
  'saving a standalone drawer captures its project label': async t => {
    await t.open(); await t.prop('size.w',52);
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.act('saveAs'); await t.page.fill('#dlg input[name="name"]','Standalone drawer'); await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(x=>x.name==='Standalone drawer'));
    const stored=await t.eval(()=>SAVED.labels.find(x=>x.name==='Standalone drawer').label.drawers.labels[0]);
    t.eq([stored.labelId,stored.label.size.w],['',52],'standalone copy does not depend on another project');
  },
  'an unsupported project leaves the current design intact': async t => {
    await t.open(); await t.prop('size.w',81);
    const result=await t.eval(()=>{
      const current=PROJECT;
      const opened=openLabel({kind:'project',schema:99,active:'label',tabs:{}},'bad');
      return {opened,unchanged:PROJECT===current,width:L.size.w,message:$('#st-msg').textContent};
    });
    t.eq([result.opened,result.unchanged,result.width],[false,true,81]);
    t.ok(result.message.includes('Could not open project'),'the failure is shown to the user');
  },
  'new drawer system builds printable trays and reports the interior and outside dimensions': async t => {
    await t.open();
    await t.act('newDrawers');
    const r = await t.eval(() => ({
      kind: MODEL.kind,
      schema: L.schema,
      trays: MODEL.meshes.filter(m => /^Drawer /.test(m.name)).length,
      interior: MODEL.info.interior,
      outside: MODEL.info.outside,
      closed: MODEL.meshes.every(m => {
        const edges = new Map(), p = m.pos, ix = m.idx;
        for (let i = 0; i < ix.length; i += 3) for (const [a,b] of [[ix[i],ix[i+1]],[ix[i+1],ix[i+2]],[ix[i+2],ix[i]]]) {
          const k = a < b ? `${a}:${b}` : `${b}:${a}`; edges.set(k,(edges.get(k)||0)+1);
        }
        return p.length > 0 && [...edges.values()].every(n=>n===2);
      }),
    }));
    t.eq([r.kind,r.schema,r.trays,r.interior],[ 'drawers',1,2,[76.7,220,65] ]);
    t.ok(r.outside[0] > r.interior[0] && r.closed, 'all component meshes are closed');
  },
  'single housing has repeated openings and omits modular connectors when selected': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.housing','single');
    await t.prop('drawers.columns',3);
    await t.prop('drawers.rows',2);
    const r = await t.eval(() => {
      const d=L.drawers,m=MODEL.meshes.find(m=>m.role==='housing'),dim=drawerDimensions(d);
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(m.pos,3));geometry.setIndex(new THREE.BufferAttribute(m.idx,1));
      const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})),ow=dim.openW,oh=dim.openH,wall=dim.housingWall;
      let openings=true;
      for(let c=0;c<d.columns;c++)for(let row=0;row<d.rows;row++){
        const x=wall+c*(ow+wall)+ow/2,z=wall+row*(oh+wall)+oh/2;
        const ray=new THREE.Raycaster(new THREE.Vector3(x,-1,z),new THREE.Vector3(0,1,0),0,dim.housingD+2);
        const hits=ray.intersectObject(mesh);openings=openings&&hits.length>=2&&hits.every(hit=>hit.point.y>=dim.housingD-d.housingRearWall-0.001);
      }
      const edges=new Map();
      for(let i=0;i<m.idx.length;i+=3)for(const [a,b] of [[m.idx[i],m.idx[i+1]],[m.idx[i+1],m.idx[i+2]],[m.idx[i+2],m.idx[i]]]){
        const k=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(k,(edges.get(k)||0)+(a<b?1:-1));
      }
      geometry.dispose();mesh.material.dispose();
      return {drawers:MODEL.meshes.filter(m=>/^Drawer /.test(m.name)).length,modules:MODEL.meshes.filter(m=>/^Module /.test(m.name)).length,
        connectors:MODEL.meshes.filter(m=>/connector/i.test(m.name)).length,housing:MODEL.info.outside,interior:[d.width,d.height],
        labels:d.labels.length,shells:MODEL.meshes.filter(m=>m.role==='housing').length,closed:drawerMeshIsClosed(m),oriented:[...edges.values()].every(v=>v===0),openings};
    });
    t.eq([r.drawers,r.modules,r.connectors,r.labels],[6,0,0,6]);
    t.ok(r.housing[0] > 3*r.interior[0] && r.housing[2] > 2*r.interior[1] && r.shells===1 && r.closed && r.oriented && r.openings, 'one closed housing includes the openings and shared walls');
  },
  'handle choices rebuild matching features': async t => {
    await t.open();
    await t.act('newDrawers');
    t.eq(await t.page.locator('[data-p="drawers.handle"] option:enabled').allTextContents(),
      ['Curved pull','Square pull','Angled pull','Purchased knob','No handle']);
    for (const [style,label] of [['loop','Curved pull handle'],['square','Square pull handle'],['angled','Angled pull handle'],['bar','Bar handle'],['knob','Knob'],['recessed','Recessed grip frame'],['none','']]) {
      await selectDrawerHandle(t,style);
      const count = await t.eval(s => MODEL.meshes.filter(m => s && m.name.includes(s)).length,label);
      t.eq(count,style==='none'?0:style==='recessed'?6:2,`${style} handle count`);
    }
  },
  'all handle styles flatten at the front bottom and remain closed': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.handleAlignBottom',false);
    for(const style of ['loop','square','angled','bar','knob','recessed']){
      await selectDrawerHandle(t,style); await t.prop('drawers.handleZ',await t.eval(()=>-drawerDimensions(L.drawers).drawerH/2));
      const r=await t.eval(()=>{
        const tray=meshBounds([MODEL.meshes.find(m=>m.key==='drawer-1')]);
        const handles=MODEL.meshes.filter(m=>m.key==='handle-1');
        const closed=handles.every(m=>{const e=new Map();for(let i=0;i<m.idx.length;i+=3)for(const [a,b] of [[m.idx[i],m.idx[i+1]],[m.idx[i+1],m.idx[i+2]],[m.idx[i+2],m.idx[i]]]){
          const k=a<b?`${a}:${b}`:`${b}:${a}`,v=e.get(k)||[0,0];v[0]++;v[1]+=a<b?1:-1;e.set(k,v);}return [...e.values()].every(([n,w])=>n===2&&w===0);});
        return {bottom:meshBounds(handles).z0,front:meshBounds(MODEL.meshes.filter(m=>m.key==='front-1')).z0,closed};
      });
      t.near(r.bottom,r.front,0.001,`${style} is flat with the front bottom`);
      t.ok(r.closed,`${style} has closed, oriented geometry after trimming`);
      await t.prop('drawers.handleZ',-45);
    }
  },
  'drawer actions size project label and divider for their actual slots': async t => {
    const built=async step=>{try { await t.built(); } catch(e) { throw new Error(`${step}: ${await t.eval(()=>BUILD_ERR)}; ${e.message}`); }};
    await t.open(); await t.prop('size.t',4); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.slotCount',2);
    await t.prop('drawers.dividerHeightMode','manual');
    await t.page.click('[data-act="fitProjectLabel"]'); await built('fit label');
    t.eq(await t.eval(()=>L.kind),'label');
    t.eq(await t.eval(()=>[L.size.w,L.size.h]),[64.79,84.89]);
    t.ok(await t.eval(()=>L.size.t<=2.49),'base depth is reduced to fit');
    await t.page.click('[data-design-kind="drawers"] > summary'); await built('return after label fit');
    try { await t.prop('drawers.labelFit','original'); } catch(e) { throw new Error(`original label fit: ${await t.eval(()=>BUILD_ERR)}; ${e.message}`); }
    await t.page.click('[data-act="fitProjectDivider"]'); await built('fit divider');
    t.eq(await t.eval(()=>[L.kind,L.size.w,L.size.h,L.size.t]),['divider',79,74.65,1.9]);
    t.ok(await t.eval(()=>{
      const d=projectDesign('drawers').drawers, bottom=d.height-d.slotHeight-d.clearance-L.size.h/2;
      return dividerOutline(L).flat().every(p=>p.Y/GU>=bottom-0.001 || Math.abs(p.X/GU)<=d.width/2-d.clearance+0.001);
    }),'the divider below the grooves fits between the inner side walls');
    await t.act('undo'); t.ok(await t.eval(()=>L.size.w!==79),'divider fitting can be undone');
    await t.act('redo'); t.eq(await t.eval(()=>L.size.w),79,'divider fitting can be redone');
    await t.page.click('[data-design-kind="drawers"] > summary'); await built('return after divider fit');
    t.ok(await t.eval(()=>!BUILD_ERR),'the fitted project label builds at its original size');
    await t.prop('drawers.labelMode','none');
    await t.page.click('[data-act="fitProjectLabel"]');
    t.ok(await t.eval(()=>L.kind==='drawers' && $('#st-msg').textContent.includes('removable label holder')),'label fitting explains when a holder is unavailable');
  },
  'invalid dimensions are rejected and oversized warning mode identifies parts': async t => {
    await t.open();
    await t.act('newDrawers');
    const changed = await t.eval(() => {
      const before=L.drawers.width;
      const c=clone(L.drawers);c.width=0;
      try { validateDrawerSystem(c); return false; } catch (e) { return before===76.7&&/width/.test(e.message); }
    });
    t.ok(changed,'non-positive interior width is rejected');
    await t.prop('drawers.perforation.border',100);
    t.ok(await t.eval(()=>MODEL.warnings.some(w=>w.includes('No floor perforations fit'))),'a pattern that cannot fit is reported');
    await t.prop('drawers.printer.height',5);
    t.ok(await t.eval(() => MODEL.info.oversized.length>0),'oversized components are reported');
  },
  'housing build-volume checks use the back-down orientation': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.printer.height',150);
    t.ok(await t.eval(()=>MODEL.info.oversized.some(s=>s.startsWith('Housing '))), 'the housing depth is checked against build height');
    await t.prop('drawers.printer.height',340);
    t.ok(await t.eval(()=>!MODEL.info.oversized.some(s=>s.startsWith('Housing '))), 'the housing fits when the printer is tall enough');
  },
  'drawer documents save, reopen, autosave, undo and redo without changing dimensions': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.objectWidth',85);
    await t.act('undo');
    t.eq(await t.eval(()=>L.drawers.width),76.7,'undo restores interior width');
    await t.act('redo');
    t.eq(await t.eval(()=>L.drawers.width),85.7,'redo reapplies interior width');
    await t.prop('drawers.perforation.sides','square');
    await t.prop('drawers.slotCount',2);
    await t.prop('drawers.outsideCorner','chamfer');
    await t.act('saveAs');
    await t.page.fill('#dlg input[name="name"]','Test drawer system');
    await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(x=>x.name==='Test drawer system'));
    await t.act('newLabel');
    await t.act('openDlg');
    const id=await t.eval(()=>SAVED.labels.find(x=>x.name==='Test drawer system').id);
    await t.page.selectOption('#dlg select[name="id"]',id);
    await t.confirm();
    t.eq(await t.eval(()=>[L.kind,L.schema,L.drawers.width]),['drawers',1,85.7],'saved drawer schema opens');
    t.eq(await t.eval(()=>L.drawers.perforation.sides),'square','saved perforation settings reopen');
    t.eq(await t.eval(()=>[L.drawers.slotCount,L.drawers.outsideCorner]),[2,'chamfer'],'saved slot and edge settings reopen');
    await t.page.waitForTimeout(1700);
    t.eq(await t.eval(()=>PREFS.autosave.label.kind),'drawers','autosave stores the drawer document');
  },
  'original-size saved labels that exceed the front are rejected': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.page.selectOption('#props [data-p="drawers.labelFit"]','original');
    await t.page.waitForFunction(()=>/does not fit/.test(BUILD_ERR));
    t.ok(await t.eval(()=>MODEL===null),'invalid front geometry is not previewed as valid');
  },
  'automatic split mode refuses an oversized part when no safe split is available': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.perforation.floor','solid');
    await t.prop('drawers.printer.height',5);
    await t.eval(() => { L.drawers.printer.mode='split'; scheduleBuild(); });
    await t.page.waitForFunction(()=>!pendingBuild && building===0);
    const err=await t.eval(() => BUILD_ERR);
    t.ok(/could not be split into closed pieces|cut through its usable tray opening|attached features that cannot be safely split/i.test(err), `split mode refuses unsafe cuts: ${err}`);
  },
  'automatic splitting refuses perforated trays rather than filling holes': async t => {
    await t.open(); await t.act('newDrawers');
    await t.eval(()=>{L.drawers.housing='modular';L.drawers.printer.width=75;L.drawers.printer.mode='split';scheduleBuild();});
    await t.page.waitForFunction(()=>BUILD_ERR&&/perforated and cannot be safely split/.test(BUILD_ERR));
    t.ok(await t.eval(()=>MODEL===null),'unsafe perforated cuts do not produce an exportable model');
  },
  'automatic splitting refuses to detach the front and holder': async t => {
    await t.open(); await t.act('newDrawers');
    await t.eval(()=>{L.drawers.housing='modular';L.drawers.perforation.floor='solid';L.drawers.printer.width=75;L.drawers.printer.mode='split';scheduleBuild();});
    await t.page.waitForFunction(()=>BUILD_ERR&&/attached features that cannot be safely split/.test(BUILD_ERR));
    t.ok(await t.eval(()=>MODEL===null),'splitting does not detach the drawer features');
  },
  'automatic split mode creates closed, in-volume tray and housing pieces': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.eval(() => { Object.assign(L.drawers, { housing:'modular',width:68, depth:93, height:18, wall:2, drawerRearWall:2,housingRearWall:2,objectSizing:false,frontOverlap:false,frontExtraWidth:0, frontExtraHeight:0, outsideRadius:0,insideRadius:0,handle:'none', labelMode:'none', labelWidth:42, labelHeight:8 }); L.drawers.housingDepth=drawerDepthMetrics(L.drawers).housing; L.drawers.perforation.floor='solid'; scheduleBuild(); });
    await t.built();
    await t.prop('drawers.printer.width',70);
    await t.prop('drawers.printer.mode','split');
    const r=await t.eval(()=>({
      count:MODEL.meshes.filter(m=>/\(split \d+ of \d+\)$/.test(m.name)).length,
      assembled:!!MODEL.info.assembly,
      oversized:MODEL.info.oversized,
      closed:MODEL.meshes.every(m=>{
        const edges=new Map(),ix=m.idx;
        for(let i=0;i<ix.length;i+=3)for(const [a,b] of [[ix[i],ix[i+1]],[ix[i+1],ix[i+2]],[ix[i+2],ix[i]]]){
          const k=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(k,(edges.get(k)||0)+1);
        }
        return [...edges.values()].every(n=>n===2);
      }),
      fits:MODEL.meshes.every(m=>{const b=meshBounds([drawerPrintMesh(m)]),p=L.drawers.printer;return b.x1-b.x0<=p.width-2*p.margin+1e-5&&b.y1-b.y0<=p.depth-2*p.margin+1e-5&&b.z1-b.z0<=p.height+1e-5;}),
    }));
    t.ok(r.count>0&&r.assembled&&r.closed&&r.fits,'split pieces are closed, fit all printer axes, and include assembly guidance');
    t.eq(r.oversized,[]);
  },
  'drawer export contains named assemblies, filament assignments and plate placements': async t => {
    await t.open();
    await t.act('newDrawers');
    const expected=await t.eval(()=>{const b=meshBounds([MODEL.meshes.find(m=>m.role==='housing')]);return [b.x1-b.x0,b.z1-b.z0,b.y1-b.y0];});
    const file=await t.download(()=>t.page.evaluate(()=>exportDrawers('bambu')));
    t.ok(file.name.endsWith('.3mf'),'drawer export has a 3MF filename');
    const entries=readZip(file.bytes),model=entries.get('3D/3dmodel.model')?.toString()||'',settings=entries.get('Metadata/model_settings.config')?.toString()||'';
    t.ok(model.includes('<item objectid=')&&settings.includes('<plate>'),'3MF contains plate instances and settings');
    t.ok(settings.includes('Drawer assembly 1-1')&&settings.includes('value="Housing"'),'3MF names drawer and housing assemblies');
    t.ok(settings.includes('Drawer assembly 1-1 body')&&settings.includes('Curved pull handle 1-1'),'3MF includes the fused body and pull');
    t.ok(settings.includes('Removable label 1-1')&&settings.includes('key="extruder" value="1"'),'3MF preserves removable labels and filament slots');
    t.ok(settings.includes('transform="1 0 0 0 1 0 0 0 1'),'3MF includes placement transforms');
    const objects=[...settings.matchAll(/<object id="\d+">([\s\S]*?)<\/object>/g)].map(m=>m[1]);
    const drawer=objects.find(o=>o.includes('value="Drawer assembly 1-1"')),label=objects.find(o=>o.includes('value="Removable label 1-1"'));
    t.ok(drawer&&drawer.includes('value="Drawer assembly 1-1 body"')&&drawer.includes('value="Curved pull handle 1-1"')&&(drawer.match(/<part /g)||[]).length===2,'the drawer exports one fused body and one separately colorable handle');
    t.ok(label&&!label.includes('Label holder'),'the removable label is a separate export object');
    const id=settings.match(/<part id="(\d+)" subtype="normal_part">\s*<metadata key="name" value="Housing"/)?.[1];
    t.ok(id,'housing is exported as one named mesh');
    const objectModel=entries.get('3D/Objects/object_1.model').toString();
    const mesh=objectModel.match(new RegExp(`<object id="${id}"[^>]*>([\\s\\S]*?)</object>`))?.[1]||'';
    const vertices=[...mesh.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\s*\/>/g)].map(m=>m.slice(1).map(Number));
    t.ok(vertices.length>0,'housing vertices are present');
    const mins=[0,1,2].map(i=>Math.min(...vertices.map(v=>v[i]))),maxs=[0,1,2].map(i=>Math.max(...vertices.map(v=>v[i])));
    maxs.forEach((v,i)=>t.near(v-mins[i],expected[i],0.01,'exported housing print orientation'));
    for (const x of [mins[0],maxs[0]]) for (const y of [mins[1],maxs[1]])
      t.ok(vertices.some(v=>Math.abs(v[0]-x)<0.001&&Math.abs(v[1]-y)<0.001&&Math.abs(v[2]-mins[2])<0.001),'closed-back corners are on the build plate');
  },
  'every drawer front is identical and centered on its tray in every layout and front position': async t => {
    await t.open(); await t.act('newDrawers'); await t.eval(()=>{L.drawers.pullOut=0;scheduleBuild();}); await t.built();
    for(const [columns,rows] of [[2,1],[3,1],[2,2]]) for(const position of ['surface','framed','frameless']) {
      await t.prop('drawers.columns',columns); await t.prop('drawers.rows',rows);
      if (position==='framed') await loadSavedFront(t, position);
      else await t.prop('drawers.frontPosition',position);
      const r=await t.eval(()=>{
        const d=L.drawers, out=[];
        for(let i=0;i<d.columns*d.rows;i++){
          const tray=meshBounds([MODEL.meshes.find(m=>m.key===`drawer-${i+1}`&&m.role==='tray')]);
          const front=meshBounds([MODEL.meshes.find(m=>m.key===`front-${i+1}`)]);
          const body=meshBounds(drawerExportGroups(MODEL).find(g=>g.key===`drawer-${i+1}`).meshes);
          out.push({w:front.x1-front.x0,h:front.z1-front.z0,dx:(front.x0+front.x1)/2-(tray.x0+tray.x1)/2,dz:front.z0-tray.z0,
            body:[body.x0-tray.x0,body.x1-tray.x0,body.z0-tray.z0,body.z1-tray.z0,body.y0-tray.y0,body.y1-tray.y0]});
        }
        return {out,closed:MODEL.meshes.filter(m=>m.role==='housing').every(drawerMeshIsClosed)};
      });
      const first=r.out[0], label=`${columns} x ${rows} ${position}`;
      for(const q of r.out){
        t.near(q.dx,0,0.001,`${label}: front centered on its tray`);
        t.near(q.w,first.w,0.001,`${label}: same front width`); t.near(q.h,first.h,0.001,`${label}: same front height`);
        t.near(q.dz,first.dz,0.001,`${label}: same front height position`);
        q.body.forEach((v,k)=>t.near(v,first.body[k],0.001,`${label}: identical drawer body`));
      }
      t.ok(r.closed,`${label}: housing stays closed`);
    }
  },
  'frameless fronts fit inside full housing walls and keep the housing below': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.columns',1); await t.eval(()=>{L.drawers.pullOut=0;scheduleBuild();}); await t.built();
    const state=async position=>{ if (position==='framed') await loadSavedFront(t, position); else await t.prop('drawers.frontPosition',position); return t.eval(()=>{
      const housing=MODEL.meshes.find(m=>m.role==='housing'), front=meshBounds([MODEL.meshes.find(m=>m.key==='front-1')]);
      const p=housing.pos; let below=false;
      for(let i=0;i<p.length;i+=3) if(Math.abs(p[i+1])<1e-4&&p[i+2]<front.z0-0.01&&p[i+2]>0.01) below=true;
      return {front,housing:meshBounds([housing]),below,closed:drawerMeshIsClosed(housing),frame:L.drawers.frameWidth,wall:L.drawers.housingWall,
        options:[...document.querySelectorAll('#props [data-p="drawers.frontPosition"] option')].map(o=>o.textContent),
        frameField:!!document.querySelector('#props [data-p="drawers.frameWidth"]')};
    }); };
    const framed=await state('framed'), frameless=await state('frameless');
    t.eq(framed.options,['Saved front style','Surface','Recessed']);
    t.eq(frameless.options,['Surface','Recessed']);
    t.ok(!framed.frameField&&!frameless.frameField,'retired frame options are hidden');
    t.near(frameless.front.x1-frameless.front.x0,framed.front.x1-framed.front.x0-2*(framed.wall-framed.frame),0.001,'frameless front fits inside the full side walls');
    t.near(frameless.front.z1-frameless.front.z0,framed.front.z1-framed.front.z0-(framed.wall-framed.frame),0.001,'frameless front fits beneath the full top wall');
    t.near(frameless.front.z0,framed.front.z0,0.001,'front bottom is unchanged');
    t.near(frameless.front.y0,framed.front.y0,0.001,'front face position is unchanged');
    for(const k of ['x0','x1','y0','y1','z0','z1']) t.near(frameless.housing[k],framed.housing[k],0.001,`housing ${k} is unchanged`);
    t.ok(framed.below&&frameless.below,'the housing below the front stays at the housing face');
    t.ok(framed.closed&&frameless.closed,'housings stay closed');
    t.eq(await t.eval(()=>drawerDefaults().drawers.recessFrame),false,'new drawers default to recessed without a frame');
    await t.act('newProject');
    t.eq(await t.eval(()=>{const d=projectDesign('drawers').drawers;return [d.recessFront,d.recessFrame];}),[true,false],'new projects default to recessed without a frame');
  },
  'divider bottom offset raises only the divider bottom, up to the groove bottoms': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const state=()=>t.eval(()=>{
      const d=L.drawers, tray=meshBounds([MODEL.meshes.find(m=>m.key==='drawer-1'&&m.role==='tray')]);
      const parts=MODEL.meshes.filter(m=>m.role==='divider'&&m.key.startsWith('divider-1-')), b=meshBounds(parts);
      return {bottom:b.z0-tray.z0-d.floor,top:b.z1-tray.z0,tab:projectDesign('divider').div.tabH,offset:d.dividerBottomOffset,clearance:d.clearance,
        grooveBottom:d.height-d.slotHeight,closed:parts.every(drawerMeshIsClosed),field:!!document.querySelector('#props [data-p="drawers.dividerBottomOffset"]'),
        hint:document.querySelector('#props [data-p="drawers.dividerBottomOffset"]')?.title||''};
    });
    const base=await state();
    t.near(base.offset,base.clearance,0.001,'the default offset is the drawer clearance');
    t.near(base.bottom,base.clearance,0.01,'the divider starts at the clearance above the floor');
    t.ok(base.field&&base.hint.includes('bottom of the grooves'),'the field shows its limits');
    t.ok(base.closed,'divider parts are closed');
    await t.prop('drawers.dividerBottomOffset',base.clearance+5);
    const raised=await state();
    t.near(raised.bottom,base.bottom+5,0.01,'the bottom rises by the offset');
    t.near(raised.tab,base.tab-5,0.011,'the narrow tab gets shorter by the same amount');
    t.near(raised.top,base.top,0.01,'the top edge does not move');
    t.ok(raised.closed,'raised divider parts are closed');
    await t.prop('drawers.dividerBottomOffset',base.grooveBottom);
    const top=await state();
    t.near(top.tab,0,0.011,'at the maximum the tab height is 0');
    t.near(top.bottom,base.grooveBottom,0.01,'at the maximum the bottom is level with the groove bottoms');
    t.near(top.top,base.top,0.01,'the top edge still does not move');
    t.ok(top.closed,'divider parts at the maximum are closed');
    await t.prop('drawers.dividerBottomOffset',base.grooveBottom+1);
    t.near((await state()).offset,base.grooveBottom,0.001,'values past the groove bottoms are refused');
    await t.prop('drawers.dividerBottomOffset',0);
    t.near((await state()).offset,base.grooveBottom,0.001,'values below the clearance are refused');
    await t.prop('drawers.slotHeight',35);
    const clamped=await state();
    t.near(clamped.offset,clamped.grooveBottom,0.001,'a taller groove clamps the offset to the new groove bottom');
    await t.prop('drawers.slotCount',0);
    t.ok(!(await state()).field,'the field is hidden without divider slots');
  },
  'front edges and top corners shape the face and back and keep the fused body closed': async t => {
    await t.open(); await t.act('newDrawers'); await t.eval(()=>{L.drawers.pullOut=0;scheduleBuild();}); await t.built();
    await t.prop('drawers.autoEdges',false);
    const square=await t.eval(()=>meshBounds(MODEL.meshes.filter(m=>m.key==='front-1'||m.key==='holder-1')));
    const measure=()=>t.eval(async()=>{
      const d=L.drawers, s=d.frontEdge==='square'?0:d.frontEdgeSize, front=MODEL.meshes.find(m=>m.key==='front-1');
      const pieces=MODEL.meshes.filter(m=>m.key==='front-1'||m.key==='holder-1'), b=meshBounds(pieces), yf=b.y0, yb=meshBounds([front]).y1;
      const at=y=>{const out=[];for(const m of pieces)for(let i=0;i<m.pos.length;i+=3)if(Math.abs(m.pos[i+1]-y)<1e-3)out.push([m.pos[i],m.pos[i+2]]);return out;};
      const face=at(yf), back=at(yb).filter(([x,z])=>true);
      const fused=await drawerFuseGroup(drawerExportGroups(MODEL).find(g=>g.key==='drawer-1')), body=fused.meshes.find(m=>m.role==='tray');
      const tray=meshBounds([MODEL.meshes.find(m=>m.key==='drawer-1')]);
      const housing=MODEL.meshes.find(m=>m.role==='housing'), hb=meshBounds([housing]);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(housing.pos,3));
      geometry.setIndex(new THREE.BufferAttribute(housing.idx,1));
      const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      const housingObject=new THREE.Mesh(geometry,material), dims=drawerDimensions(d);
      const ray=new THREE.Raycaster(new THREE.Vector3(hb.x0+0.01,(hb.y0+hb.y1)/2,hb.z1+1),new THREE.Vector3(0,0,-1));
      const housingEdgeDrop=hb.z1-ray.intersectObject(housingObject)[0].point.z;
      const openingDepth=z=>new THREE.Raycaster(new THREE.Vector3(hb.x0+d.housingWall+0.01,hb.y0-1,z),new THREE.Vector3(0,1,0)).intersectObject(housingObject)[0].point.y-hb.y0;
      const upperCorner=openingDepth(hb.z0+d.housingWall+dims.openH-0.01);
      const lowerCorner=openingDepth(hb.z0+d.housingWall+0.01);
      geometry.dispose(); material.dispose();
      return {s,b,face:{x0:Math.min(...face.map(p=>p[0])),x1:Math.max(...face.map(p=>p[0])),z0:Math.min(...face.map(p=>p[1])),z1:Math.max(...face.map(p=>p[1]))},
        backX0:Math.min(...back.map(p=>p[0])),backX1:Math.max(...back.map(p=>p[0])),tray,corner:face.some(([x,z])=>Math.hypot(x-(b.x0+s),z-(b.z1-s))<0.1),
        closed:pieces.every(drawerMeshIsClosed)&&drawerMeshIsClosed(body),housingClosed:drawerMeshIsClosed(housing),housingEdgeDrop,upperCorner,lowerCorner,
        limit:drawerEdgeLimits(d)};
    });
    for(const style of ['round','chamfer']) {
      await t.prop('drawers.frontEdge',style); await t.prop('drawers.frontEdgeSize',0.3); await t.prop('drawers.frontCornerRadius',2);
      const r=await measure();
      t.near(r.s,0.3,0.001,`${style} edge size is set`);
      for(const k of ['x0','x1','y0','z0','z1']) t.near(r.b[k],square[k],0.001,`${style}: the front keeps its outer size (${k})`);
      t.near(r.face.x0,r.b.x0+0.3,0.002,`${style}: the face is inset on the left`); t.near(r.face.x1,r.b.x1-0.3,0.002,`${style}: the face is inset on the right`);
      t.near(r.face.z1,r.b.z1-0.3,0.002,`${style}: the face is inset at the top`); t.near(r.face.z0,r.b.z0,0.002,`${style}: the bottom edge stays square`);
      t.near(r.backX0,r.tray.x0,0.002,`${style}: the rear left edge meets the tray`);
      t.near(r.backX1,r.tray.x1,0.002,`${style}: the rear right edge meets the tray`);
      t.ok(!r.corner,`${style}: the top corners are rounded`);
      t.ok(r.closed,`${style}: front, holder and fused drawer body are closed`);
      t.ok(r.housingClosed&&r.housingEdgeDrop>0.1,`${style}: housing has a closed, blended outside edge`);
      t.near(r.upperCorner,0,0.002,`${style}: the upper corner is blended`);
      t.ok(r.lowerCorner>1,`${style}: the lower corner stays open to the rear wall`);
    }
    const limit=(await measure()).limit.edge;
    await t.prop('drawers.frontEdgeSize',limit+0.5);
    t.near(await t.eval(()=>L.drawers.frontEdgeSize),0.3,0.001,'sizes over the limit are refused');
    await t.prop('drawers.housingWall',5); await loadSavedFront(t, 'framed', {frameWidth:1.5});
    t.ok((await measure()).housingClosed,'the framed housing with rounded recess corners is closed');
  },
  'handle fillets blend every handle style into the front without going below it': async t => {
    await t.open(); await t.act('newDrawers'); await t.eval(()=>{L.drawers.pullOut=0;scheduleBuild();}); await t.built();
    for(const style of ['loop','square','angled','bar','knob','recessed']) {
      await selectDrawerHandle(t,style);
      const info=()=>t.eval(()=>{const hs=MODEL.meshes.filter(m=>m.key==='handle-1'), f=meshBounds([MODEL.meshes.find(m=>m.key==='front-1')]), b=meshBounds(hs);
        return {w:b.x1-b.x0,z0:b.z0,y1:b.y1,frontZ0:f.z0,face:f.y0,closed:hs.every(drawerMeshIsClosed),fillet:L.drawers.handleFillet,parts:MODEL.parts.filter(p=>p.key==='handle-1').length};});
      const withFillet=await info();
      await t.prop('drawers.autoEdges',false); await t.prop('drawers.handleFillet',0);
      const plain=await info();
      await t.prop('drawers.autoEdges',true);
      t.ok(withFillet.fillet>0,`${style}: an automatic fillet is set`);
      t.ok(withFillet.w>plain.w+withFillet.fillet*0.5,`${style}: the fillet flares the handle at the front`);
      t.ok(withFillet.closed,`${style}: the handle with its fillet is closed`);
      t.ok(withFillet.z0>=withFillet.frontZ0-1e-3,`${style}: the fillet does not go below the front`);
      t.ok(withFillet.y1<=withFillet.face+0.051,`${style}: the fillet does not reach into the front`);
      t.eq(withFillet.parts,plain.parts,`${style}: the handle stays a separate part`);
    }
  },
  'automatic edge sizes follow the drawer and stay within their limits': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const sizes=()=>t.eval(()=>{const d=L.drawers;return {auto:d.autoEdges,outside:d.outsideRadius,inside:d.insideRadius,edge:d.frontEdgeSize,corner:d.frontCornerRadius,fillet:d.handleFillet,
      readonly:['outsideRadius','insideRadius','handleFillet'].every(k=>document.querySelector(`#props output[data-p="drawers.${k}"]`)),
      closed:MODEL.meshes.filter(m=>['tray','front','holder','handle'].includes(m.role)).every(drawerMeshIsClosed)};});
    let r=await sizes();
    t.ok(r.auto&&r.readonly,'automatic sizes are on by default and read-only');
    t.near(r.outside,0.77,0.001,'tray edges are 25% of the 3.1 mm wall'); t.near(r.inside,0.77,0.001,'inside edge matches');
    t.near(r.fillet,2,0.001,'the fillet is half the grip, at most 2 mm');
    t.eq([r.edge,r.corner],[0,0],'square fronts have no edge size or corner radius');
    await t.prop('drawers.frontEdge','round');
    r=await sizes();
    t.near(r.edge,0.6,0.001,'front edges are 25% of the front thickness, reduced to keep 0.4 mm of the label lip');
    t.near(r.corner,0.6,0.001,'the corner radius follows the front edge size');
    t.ok(r.closed,'the drawer parts are closed');
    for(const wall of [2,6]) { await t.prop('drawers.wall',wall); r=await sizes(); t.near(r.outside,Math.min(0.25*wall,(wall-0.4)/2,1.19),0.011,`tray edges follow a ${wall} mm wall`); t.ok(r.closed,`parts are closed with a ${wall} mm wall`); }
    await t.prop('drawers.autoEdges',false);
    const off=await sizes();
    t.ok(!off.readonly,'turning automatic sizes off makes them editable');
    t.eq([off.outside,off.edge,off.fillet],[r.outside,r.edge,r.fillet],'the last automatic sizes are kept');
  },
  'model visibility shows or hides everything and parts open a right-click menu': async t => {
    await t.open(); await t.act('newDrawers'); await t.prop('drawers.magnetCount',1); await t.built();
    await t.eval(()=>{ for(const g of document.querySelectorAll('#props details.visibility-group')) g.open=true; });
    const boxes=()=>t.eval(()=>[...document.querySelectorAll('#parttoggles [data-layer]')].map(x=>[x.dataset.layer,x.checked]));
    await t.page.click('#parttoggles [data-layers="hide"]');
    let b=await boxes();
    t.ok(b.length>5&&b.every(([,on])=>!on),'Hide all clears every entry, magnets and cavities included');
    t.ok(b.some(([k])=>k==='preview-magnets')&&b.some(([k])=>k==='preview-cavities')&&b.some(([k])=>k==='preview-cards'),'preview entries are listed');
    t.eq(await t.eval(()=>V3.group.children.length),0,'the 3D view is empty');
    await t.page.click('#parttoggles [data-layers="show"]');
    t.ok((await boxes()).every(([,on])=>on),'Show all checks every entry');
    // right-click a row: Show only
    await t.page.click('#parttoggles .part-control:has([data-layer="housing"])',{button:'right'});
    t.ok(await t.eval(()=>!$('#dropdown').classList.contains('hidden')&&$('#dropdown').textContent.includes('Show only')),'the row menu opens');
    t.ok(await t.eval(()=>$('#dropdown').textContent.includes('Housing color')),'the housing has a color choice');
    await t.page.click('#dropdown [data-part-act="only"]');
    b=await boxes();
    t.eq(b.filter(([,on])=>on).map(([k])=>k),['housing'],'Show only leaves just the housing');
    // preview-only entries have no color
    await t.page.click('#parttoggles .part-control:has([data-layer="preview-cards"])',{button:'right'});
    t.ok(await t.eval(()=>!$('#dropdown [data-part-slot]')),'preview cards have no color choice');
    await t.page.keyboard.press('Escape');
    t.ok(await t.eval(()=>$('#dropdown').classList.contains('hidden')),'Escape closes the menu');
    // color through the 3D view: the housing is the only visible part, so the middle of the view picks it
    const box=await t.page.locator('#view3d canvas').boundingBox();
    await t.page.mouse.click(box.x+box.width/2,box.y+box.height/2,{button:'right'});
    t.ok(await t.eval(()=>$('#dropdown').dataset.partKey==='housing'),'right-clicking the housing in the 3D view opens its menu');
    const before=await t.eval(()=>L.drawers.housingSlot), next=before===3?4:3;
    await t.page.click(`#dropdown [data-part-slot="${next}"]`); await t.built();
    t.eq(await t.eval(()=>[L.drawers.housingSlot,MODEL.meshes.find(m=>m.role==='housing').slot]),[next,next],'the housing color changes in settings and parts');
    await t.act('undo'); await t.built();
    t.eq(await t.eval(()=>L.drawers.housingSlot),before,'undo restores the color');
    // a handle color is its own setting
    await t.eval(()=>{showLayers('show');});
    await t.eval(()=>openPartMenu('handle-1',200,200));
    t.ok(await t.eval(()=>$('#dropdown').textContent.includes('Handle color (all handles)')),'handles name their shared color');
    await t.page.click('#dropdown [data-part-slot="5"]'); await t.built();
    t.ok(await t.eval(()=>L.drawers.handleSlot===5&&MODEL.meshes.filter(m=>m.role==='handle').every(m=>m.slot===5)),'every handle uses the new slot');
    // a label symbol changes only that label element
    await t.eval(()=>{const k=MODEL.parts.find(p=>/^label-1-symbol$/.test(p.key)).key; openPartMenu(k,200,200);});
    t.ok(await t.eval(()=>$('#dropdown').textContent.includes('Symbol color')),'label symbols offer their color');
    const label=await t.eval(()=>{const l=projectDesign('label');return [l.symbol.slot,l.base.slot];});
    await t.page.click('#dropdown [data-part-slot="6"]'); await t.built();
    t.eq(await t.eval(()=>{const l=projectDesign('label');return [l.symbol.slot,l.base.slot];}),[6,label[1]],'only the symbol color of that label changes');
    // empty space offers only Show all
    await t.eval(()=>openPartMenu(null,100,100));
    t.ok(await t.eval(()=>$('#dropdown [data-part-act="show"]')&&!$('#dropdown [data-part-act="only"]')),'empty space offers Show all');
  },
  'colors of the project label and divider change from the assembly': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const keys=await t.eval(()=>({label:MODEL.parts.find(p=>/^label-1-base$/.test(p.key)).key,divider:MODEL.parts.find(p=>/^divider-1-base$/.test(p.key)).key}));
    await t.eval(k=>openPartMenu(k,200,200),keys.label);
    await t.page.click('#dropdown [data-part-slot="7"]'); await t.built();
    t.eq(await t.eval(()=>projectDesign('label').base.slot),7,'the project label base changes');
    await t.eval(k=>openPartMenu(k,200,200),keys.divider);
    await t.page.click('#dropdown [data-part-slot="4"]'); await t.built();
    t.eq(await t.eval(()=>projectDesign('divider').base.slot),4,'the project divider changes');
    t.ok(await t.eval(()=>MODEL.meshes.find(m=>/^label-1-base$/.test(m.key)).slot===7),'the assembly shows the new label color');
  },
  'a project holds several labels that drawers choose and that stay editable': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built(); await t.prop('drawers.columns',3); await t.built();
    const labels=()=>t.eval(()=>designList('label').map(x=>({pid:x.pid,name:x.name,set:(designDoc('label',x).set||{}).code||null})));
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    await t.page.click('#props [data-design-act="add"]'); await t.built();
    await t.pickSet('NEO'); await t.built();
    await t.page.click('#props [data-design-act="duplicate"]'); await t.built();
    await t.pickSet('LTR'); await t.built();
    let list=await labels();
    t.eq(list.map(x=>x.name),['Label 1','Label 2','Label 2 copy'],'labels are added and duplicated');
    t.eq(list[1].set,'NEO'); t.eq(list[2].set,'LTR');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.page.selectOption('[data-drawer-label="1"]',list[1].pid); await t.built();
    await t.page.selectOption('[data-drawer-label="2"]',list[2].pid); await t.built();
    const bases=()=>t.eval(()=>[1,2,3].map(i=>{const m=MODEL.meshes.filter(m=>m.key.startsWith(`label-${i}-`));return m.length?meshBounds(m):null;}));
    const before=await bases();
    t.ok(before.every(Boolean),'every drawer shows its label');
    // editing one label updates only the drawers that use it
    await t.eval(pid=>selectDesign('label',pid),list[1].pid); await t.built();
    await t.prop('text.size',3); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.eval(()=>L.drawers.labels.map(x=>x&&x.labelId)),[list[0].pid,list[1].pid,list[2].pid]);
    t.ok(await t.eval(()=>MODEL.meshes.some(m=>m.key.startsWith('label-2-'))),'the edited label is still in its drawer');
    // automatic fitting sizes every project label
    await t.prop('drawers.labelWidth',70); await t.built();
    t.ok(await t.eval(()=>designList('label').every(x=>Math.abs(designDoc('label',x).size.w-(70-2*L.drawers.labelClearX))<0.02)),'automatic fitting resizes every label');
    // deleting a used label leaves its drawer without a label
    await t.eval(pid=>selectDesign('label',pid),list[2].pid); await t.built();
    await t.page.click('#props [data-design-act="delete"]'); await t.built();
    list=await labels();
    t.eq(list.map(x=>x.name),['Label 1','Label 2'],'the label is deleted');
    t.eq(await t.eval(()=>projectDesign('drawers').drawers.labels[2]),null,'its drawer has no label');
    // save and reopen keep labels, names and assignments
    await t.act('saveProject'); await t.page.fill('#dlg input[name="name"]','Many labels'); await t.page.selectOption('#dlg select[name="location"]','server'); await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(x=>x.name==='Many labels'));
    await t.eval(()=>{const it=SAVED.labels.find(x=>x.name==='Many labels');openLabel(it.label,it.id);}); await t.built();
    t.eq((await labels()).map(x=>[x.name,x.set]),[['Label 1',list[0].set],['Label 2','NEO']],'labels come back with their names and sets');
    t.eq(await t.eval(()=>projectDesign('drawers').drawers.labels.map(x=>x&&designById('label',x.labelId).name)),['Label 1','Label 2',null],'assignments come back');
  },
  'labels can be created from sets and fill the drawers top row first': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built(); await t.prop('drawers.columns',2); await t.prop('drawers.rows',2); await t.built();
    await t.eval(()=>{L.drawers.labels=[null,null,null,null];}); await t.eval(()=>{commit(()=>{});}); await t.built();
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    await t.page.click('#props [data-design-act="sets"]');
    const codes=await t.eval(()=>[...document.querySelectorAll('#bxlist [data-bxg="sets"] input')].slice(0,5).map(x=>x.value));
    for(const c of codes) await t.page.check(`#bxlist input[value="${c}"]`);
    await t.confirm();
    const r=await t.eval(()=>({names:designList('label').map(x=>x.name),sets:designList('label').map(x=>(designDoc('label',x).set||{}).code||null),
      drawers:projectDesign('drawers').drawers.labels.map(x=>x&&designById('label',x.labelId).name),msg:$('#st-msg').textContent}));
    t.eq(r.names.length,6,'five labels are added to the first one');
    t.eq(r.sets.slice(1),codes.map(c=>c.slice(4)),'each label has its set');
    t.eq(r.drawers,[r.names[3],r.names[4],r.names[1],r.names[2]],'the top row is filled first, left to right');
    t.ok(r.msg.includes('1 not assigned'),'the extra label is reported');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.act('undo'); await t.built();
    t.eq(await t.eval(()=>L.drawers.labels),[null,null,null,null],'undo reverts the assignments');
  },
  'a project holds several dividers and the assembly shows the selected one': async t => {
    await t.open(); await t.act('newProject');
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    await t.page.click('#props [data-design-act="duplicate"]'); await t.built();
    await t.prop('text.size',4);
    const r=await t.eval(()=>({names:designList('divider').map(x=>x.name),active:PROJECT.tabs.divider.name,sizes:designList('divider').map(x=>designDoc('divider',x).text.size)}));
    t.eq(r.names,['Divider 1','Divider 1 copy']); t.eq(r.active,'Divider 1 copy');
    t.ok(r.sizes[0]!==r.sizes[1],'the dividers are edited separately');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.ok(await t.eval(()=>MODEL.meshes.some(m=>m.role==='divider')),'the assembly shows the selected divider');
  },
  'a thicker rear wall keeps the inside rim blend without a ledge': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.slotCount',3);
    t.eq(await t.page.inputValue('[data-p="drawers.insideRim"]'),'round');
    for(const style of ['round','chamfer']) {
      await t.prop('drawers.insideRim',style); await t.prop('drawers.drawerRearWall',5); await t.built();
      const r=await t.eval(()=>{
        const d=L.drawers, m=MODEL.meshes.find(x=>x.role==='tray'), b=meshBounds([m]), p=m.pos, rim=Math.max(d.insideRadius,d.outsideRadius);
        const side=b.x0+d.wall, rear=b.y1-d.drawerRearWall, levels=new Map();
        for(let i=0;i<p.length;i+=3){
          const x=p[i],y=p[i+1],z=Math.round(p[i+2]*1e3)/1e3;
          if(z<=b.z1-rim+1e-4) continue;
          if(!levels.has(z)) levels.set(z,{side:Infinity,rear:-Infinity});
          const l=levels.get(z);
          if(x>=side-d.insideRadius-0.01&&x<=side+0.01) l.side=Math.min(l.side,x);
          if(x>=side-d.insideRadius-0.01&&x<=side+d.insideRadius+0.01&&y>=rear-0.01&&y<=b.y1-d.outsideRadius-0.05) l.rear=Math.max(l.rear,y);
        }
        const complete=[...levels].filter(([,l])=>Number.isFinite(l.side)&&Number.isFinite(l.rear));
        const mismatch=Math.max(0,...complete.map(([,l])=>Math.abs((l.rear-rear)-(side-l.side))));
        const chamferError=Math.max(0,...complete.map(([z,l])=>Math.abs((side-l.side)-Math.max(0,z-(b.z1-d.insideRadius)))));
        return {mismatch,chamferError,levels:complete.length,closed:drawerMeshIsClosed(m),rear:d.drawerRearWall,wall:d.wall};
      });
      t.ok(r.rear>r.wall,'the rear wall is thicker than the side walls');
      t.ok(r.levels>=8,'the blend has its steps');
      t.near(r.mismatch,0,0.001,`${style} rear rim blend matches the side walls`);
      if(style==='chamfer') t.near(r.chamferError,0,0.001,'the chamfer slopes at 45 degrees');
      else t.ok(r.chamferError>0.01,'the default rim follows a curve');
      t.ok(r.closed,`${style} tray stays closed`);
      t.eq(await t.eval(()=>[L.drawers.insideCorner,normalizeDrawerSystem(L).drawers.insideRim]),['round',style]);
    }
  },
  'new project exports the entire assembly with separate, flat label parts': async t => {
    await t.open(); await t.act('newProject');
    await t.eval(()=>{applyLand(projectDesign('label'),LANDS[0]);});
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    const r=await t.eval(async()=>{
      try { await runBuild(); const groups=drawerExportGroups(MODEL), label=groups.find(g=>g.key==='label-1');
        const fused=await drawerFuseGroup(label);
        const flat=meshBounds(fused.meshes.map(drawerPrintMesh));
        return {roles:fused.meshes.map(m=>m.role),parts:fused.meshes.length,height:flat.z1-flat.z0,thickness:projectDesign('label').size.t};
      } catch(e) { return {error:e.message}; }
    });
    t.ok(!r.error,`label group exports without fusing: ${r.error||''}`);
    t.ok(r.parts>1&&r.roles.every(x=>x==='label'),'label base, symbol and text stay separate label parts');
    t.ok(r.height<r.thickness+1.5,'the label is laid flat for printing');
    const file=await t.download(()=>t.page.evaluate(()=>exportDrawers()));
    t.ok(file.name.endsWith('.3mf'),'the entire assembly exports');
  },
  'drawer export fuses the tray, front and holder into one closed solid': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.slotCount',1); await t.prop('drawers.magnetCount',2);
    const r=await t.eval(async()=>{
      const source=drawerExportGroups(MODEL).find(g=>g.key==='drawer-1'), group=await drawerFuseGroup(source);
      const mesh=group.meshes.find(m=>m.role==='tray'), engine=await drawerManifold();
      const solid=new engine.Manifold(new engine.Mesh({numProp:3,vertProperties:mesh.pos,triVerts:mesh.idx}));
      const pieces=solid.decompose(), result={status:solid.status(),pieces:pieces.filter(p=>p.volume()>0).length,cavities:pieces.filter(p=>p.volume()<0).length,closed:drawerMeshIsClosed(mesh),parts:group.meshes.map(m=>m.role)};
      pieces.forEach(p=>p.delete()); solid.delete(); return result;
    });
    t.eq(r.status,'NoError'); t.eq(r.pieces,1); t.eq(r.cavities,2); t.ok(r.closed,'fused body and magnet cavities are watertight');
    t.eq(r.parts,['tray','handle'],'handle stays a separate component');
  },
  'quick drawer export reports solid-engine failures': async t => {
    await t.open(); await t.act('newDrawers');
    const message=await t.eval(async()=>{
      const original=window.drawerManifold;
      try {
        window.drawerManifold=()=>Promise.reject(new Error('Solid engine unavailable'));
        await ACTIONS.exportDrawers();
        return $('#st-msg').textContent;
      } finally { window.drawerManifold=original; }
    });
    t.ok(message.includes('Export failed: Solid engine unavailable'),'failure is shown to the user');
  },
  'front replaces the tray wall without changing usable interior depth': async t => {
    await t.open(); await t.act('newDrawers');
    const r=await t.eval(async()=>{
      const group=await drawerFuseGroup(drawerExportGroups(MODEL).find(g=>g.key==='drawer-1'));
      const body=group.meshes[0], face=meshBounds([MODEL.meshes.find(m=>m.role==='front')]);
      const tray=meshBounds([MODEL.meshes.find(m=>m.key==='drawer-1')]);
      const ray=new THREE.Ray(new THREE.Vector3((tray.x0+tray.x1)/2,face.y1+0.001,tray.z0+L.drawers.floor+5),new THREE.Vector3(0,1,0)), hits=[];
      const point=i=>new THREE.Vector3(body.pos[i*3],body.pos[i*3+1],body.pos[i*3+2]);
      for(let i=0;i<body.idx.length;i+=3) {
        const hit=ray.intersectTriangle(point(body.idx[i]),point(body.idx[i+1]),point(body.idx[i+2]),false,new THREE.Vector3());
        if(hit) hits.push(hit.y);
      }
      return {front:face.y1,trayFront:tray.y0,rear:Math.min(...hits),depth:L.drawers.depth};
    });
    t.near(r.trayFront,r.front,0.001,'tray starts at the back of the front face');
    t.near(r.rear-r.front,r.depth,0.001,'actual front-to-rear usable depth');
  },
};
