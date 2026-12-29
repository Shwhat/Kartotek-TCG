function junctionDoc() {
  const doc=drawerDefaults(), d=doc.drawers;
  Object.assign(d,{columns:1,rows:1,pullOut:0,autoEdges:false,insideRadius:0,outsideRadius:0,frontEdge:'square',frontCornerRadius:0,handle:'none',labelMode:'none'});
  d.perforation.floor='solid';d.perforation.sides='solid';return doc;
}
export const tests={
  'frameless fronts fit intact openings with full thickness outer and shared walls': async t=>{
    await t.open();
    const results=await t.eval(async factory=>{
      const make=eval('('+factory+')'), results=[];
      for(const housing of ['single','modular'])for(const grid of [1,2])for(const gap of [.2,1])for(const wall of [2,5]){
        const doc=make(),d=doc.drawers;Object.assign(d,{housing,columns:grid,rows:grid,frontGap:gap,housingWall:wall});
        const model=await buildDrawerSystem(doc),dims=drawerDimensions(d),spacing=d.connectors?d.connectorClearance:0;
        for(let i=0;i<grid*grid;i++){
          const col=i%grid,row=Math.floor(i/grid);
          const x=housing==='single'?wall+col*(dims.openW+wall):wall+col*(dims.moduleW+spacing);
          const z=housing==='single'?wall+row*(dims.openH+wall):wall+row*(dims.moduleH+spacing);
          const shell=model.meshes.find(m=>m.key===(housing==='single'?'housing':`module-${i+1}`));
          const front=meshBounds(model.meshes.filter(m=>m.key===`front-${i+1}`));
          const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(shell.pos,3));geometry.setIndex(new THREE.BufferAttribute(shell.idx,1));
          const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),object=new THREE.Mesh(geometry,material);
          const sides=[.1,d.frontThickness+.1].map(y=>{
            const cast=direction=>new THREE.Raycaster(new THREE.Vector3(x+dims.openW/2,y,z+dims.openH/2),new THREE.Vector3(direction,0,0)).intersectObject(object)[0]?.point.x;
            return [cast(-1),cast(1)];
          });geometry.dispose();material.dispose();
          results.push({name:[housing,grid,gap,wall,i].join('/'),sides,x,right:x+dims.openW,front,gap,z,top:z+dims.openH,clearance:d.clearance,closed:drawerMeshIsClosed(shell)});
        }
      }return results;
    },junctionDoc.toString());
    for(const r of results){
      for(const [left,right]of r.sides){t.near(left,r.x,.001,r.name+' intact left wall');t.near(right,r.right,.001,r.name+' intact right wall');}
      t.near(r.front.x0,r.x+r.gap,.001,r.name+' left front gap');t.near(r.front.x1,r.right-r.gap,.001,r.name+' right front gap');
      t.near(r.front.z1,r.top-r.gap,.001,r.name+' top front gap');t.near(r.front.z0,r.z+r.clearance,.001,r.name+' bottom alignment');t.ok(r.closed,r.name+' closed housing');
    }
  },
  'front borders and tray bottoms align and export as one connected body across independent gaps': async t=>{
    await t.open();
    const results=await t.eval(async factory=>{
      const make=eval('('+factory+')'),results=[];
      for(const style of ['surface','framed','frameless'])for(const holder of [false,true])for(const gap of [.2,1])for(const floor of [1,3]){
        const doc=make(),d=doc.drawers;
        Object.assign(d,{recessFront:style!=='surface',recessFrame:style==='framed',housingWall:5,frontGap:gap,clearance:.35,floor,labelMode:holder?'holder':'none',frontThickness:holder?4:2});
        applyDrawerObjectSizing(d);fitDrawerFrontAttachments(d);
        const model=await buildDrawerSystem(doc),tray=meshBounds(model.meshes.filter(m=>m.key==='drawer-1')),front=meshBounds(model.meshes.filter(m=>m.key==='front-1'));
        const holders=model.meshes.filter(m=>m.key==='holder-1'),bounds=holders.length?meshBounds(holders):null;
        const fused=await drawerFuseGroup(drawerExportGroups(model).find(g=>g.key==='drawer-1'));
        const e=await drawerManifold(),solid=drawerMeshToSolid(e,fused.meshes.find(m=>m.role==='tray')),parts=solid.decompose();
        const connected=parts.filter(part=>part.volume()>1e-6).length===1;parts.forEach(part=>part.delete());solid.delete();
        // Binary STL is the printable triangle stream, including the bottom border.
        const bytes=stlBinary(fused.meshes),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let exportedBottom=Infinity;
        for(let face=0;face<view.getUint32(80,true);face++)for(let vertex=0;vertex<3;vertex++)exportedBottom=Math.min(exportedBottom,view.getFloat32(84+face*50+12+vertex*12+8,true));
        results.push({name:[style,holder,gap,floor].join('/'),trayBottom:tray.z0,frontBottom:front.z0,holderBottom:bounds?.z0,exportedBottom,connected,closed:fused.meshes.every(drawerMeshIsClosed),gap:d.frontGap,clearance:d.clearance});
      }return results;
    },junctionDoc.toString());
    for(const r of results){
      t.near(r.frontBottom,r.trayBottom,.001,r.name+' front meets tray bottom');
      if(r.holderBottom!=null)t.near(r.holderBottom,r.trayBottom,.001,r.name+' holder border meets tray bottom');
      t.near(r.exportedBottom,r.trayBottom,.001,r.name+' exported bottom');t.ok(r.connected&&r.closed,r.name+' one closed printable body');t.eq(r.clearance,.35);t.ok([.2,1].includes(r.gap));
    }
  },
  'new and reopened projects fit holders to the narrower front': async t=>{
    await t.open();await t.plainProject();
    t.ok(await t.eval(()=>!BUILD_ERR&&MODEL&&drawerHolderWidthLimit(projectDesign('drawers').drawers)>=projectDesign('drawers').drawers.labelWidth),'new project holder fits');
    await t.tab('drawers'); await t.built();
    await t.prop('drawers.labelWidth',80);
    t.eq(await t.eval(()=>L.drawers.labelWidth),80,'the holder can use space on the face beyond the old tray-based limit');
    await t.prop('drawers.labelWidth',100);
    t.eq(await t.eval(()=>L.drawers.labelWidth),80,'the actual front face still limits width');
    await t.eval(()=>{const saved=projectAutosave();saved.tabs.drawers.doc.drawers.labelWidth=100;saved.tabs.drawers.doc.drawers.labelHeight=100;applyProjectLabelDefaults(saved.tabs.label.doc);openProject(saved);});await t.built();
    t.ok(await t.eval(()=>!BUILD_ERR&&MODEL),'older wide holder reopens and builds');
    t.ok(await t.eval(()=>projectDesign('label').size.w<=projectDesign('drawers').drawers.labelWidth-2*projectDesign('drawers').drawers.labelClearX),'reopened project label matches its resized holder');
  },
  'holder dimensions rotate with the drawer and the Top loader preset fits both orientations': async t => {
    await t.open(); await t.plainProject();
    await t.tab('drawers'); await t.built();
    const dimensions = () => t.eval(() => [L.drawers.labelWidth,L.drawers.labelHeight].map(r2));
    await t.prop('drawers.labelWidth',55);
    await t.prop('drawers.labelHeight',70);
    await t.prop('drawers.orientation','horizontal');
    t.eq(await dimensions(),[70,55]);
    await t.prop('drawers.orientation','vertical');
    t.eq(await dimensions(),[55,70]);
    await t.prop('drawers.autoFit',false);
    await t.prop('drawers.holderSize','toploader');
    t.eq(await dimensions(),[76.4,100.4]);
    const labels = () => t.eval(() => {
      const label=projectDesign('label');
      return [label.size.w,label.size.h,label.size.t,label.depth.symbol.raise,label.depth.text.raise];
    });
    t.eq(await labels(),[76,100,1.6,0,0]);
    t.eq(await t.page.locator('output[data-p="drawers.labelWidth"]').count(),1);
    await t.prop('drawers.orientation','horizontal');
    t.eq(await dimensions(),[100.4,76.4]);
    t.eq(await labels(),[100,76,1.6,0,0]);
    t.ok(await t.eval(() => !BUILD_ERR && MODEL.meshes.some(mesh => mesh.role==='holder')));
    await t.tab('label'); await t.built();
    t.eq(await t.page.locator('output[data-p="size.w"], output[data-p="size.h"], output[data-p="size.t"]').count(),3);
  },
  'the Assembly Toploader preset applies the holder lock and preview together': async t => {
    await t.open(); await t.plainDrawers();
    const state = () => t.eval(() => {
      const d=L.drawers, {w,h,t}=projectDesign('label').size;
      return [d.preset,d.labelMode,d.holderSize,d.cardPreviewType,w,h,t];
    });
    const expected=['toploader','holder','toploader','toploader',76,100,1.6];
    await t.eval(() => openProperties('assembly', 'layout'));
    await t.page.click('[data-apply-toploader]'); await t.built();
    t.eq(await state(),expected);
    await t.page.selectOption('[data-drawer-preset]','custom'); await t.built();
    await t.prop('drawers.labelMode','none');
    await t.prop('drawers.cardPreviewType','card');
    await t.eval(() => openProperties('assembly', 'layout'));
    await t.page.selectOption('[data-drawer-preset]','toploader'); await t.built();
    t.eq(await state(),expected);
  }
};
