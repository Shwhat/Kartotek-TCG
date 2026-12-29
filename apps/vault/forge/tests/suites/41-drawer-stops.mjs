export const tests = {
  'retention settings are opt-in, undoable and survive project save and reopen': async t => {
    await t.open(); await t.plainDrawers();
    t.eq(await t.eval(() => L.drawers.stopEnabled),false);
    await t.prop('drawers.antiTipGuides',false);
    await t.prop('drawers.stopEnabled',true);
    t.eq(await t.eval(() => [L.drawers.stopEnabled,L.drawers.antiTipGuides,MODEL.meshes.filter(m=>m.role==='stop-peg').length]),[true,false,4]);
    t.ok(await t.eval(()=>MODEL.warnings.some(w=>w.includes('no anti-tip guides'))));
    for (const [field,value] of [['guideProjection',2.2],['guideGap',0.5],['guideSetback',4],['guideLeadIn',2.5]])
      await t.prop('drawers.'+field,value);
    await t.act('undo');
    t.eq(await t.eval(()=>L.drawers.guideLeadIn),3);
    await t.act('redo');
    await t.prop('drawers.stopRetainedDepth',20);
    await t.prop('drawers.stopHoleDiameter',4.1);
    await t.act('undo');
    t.eq(await t.eval(() => L.drawers.stopHoleDiameter),4);
    await t.act('redo');
    await t.menu('export', 'saveProject');
    await t.page.selectOption('#dlg [name=location]','project'); await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(item=>item.label.kind==='project'));
    await t.eval(()=>{
      const saved=SAVED.labels.find(item=>item.label.kind==='project');
      openProject(saved.label,saved.id);
    });
    await t.built();
    t.eq(await t.eval(()=>[L.drawers.stopEnabled,L.drawers.antiTipGuides,L.drawers.stopRetainedDepth,L.drawers.stopHoleDiameter,drawerGuideDimensions(L.drawers)]),
      [true,false,20,4.1,{projection:2.2,gap:0.5,setback:4,leadIn:2.5}]);
    t.eq(await t.eval(()=>{
      const old=drawerDefaults();
      delete old.drawers.stopEnabled; delete old.drawers.stopRetainedDepth; delete old.drawers.stopHoleDiameter;
      const d=normalizeDrawerSystem(old).drawers;
      for (const key of ['guideProjection','guideGap','guideSetback','guideLeadIn']) delete old.drawers[key];
      const disabled=normalizeDrawerSystem(old).drawers;
      old.drawers.stopEnabled=true;
      const enabled=normalizeDrawerSystem(old).drawers;
      return [d.stopEnabled,drawerGuideDimensions(disabled),drawerGuideDimensions(enabled)];
    }),[false,{projection:2,gap:0.4,setback:5,leadIn:3},{projection:3,gap:0.3,setback:1,leadIn:2}]);
    const file=await t.download(()=>t.eval(()=>exportDrawers('stl','stop-peg-1-1')));
    t.ok(file.bytes.length>84,'individual peg has a printable export');
    await t.prop('drawers.stopEnabled',false);
    t.eq(await t.eval(()=>MODEL.meshes.filter(m=>m.role==='stop-peg').length),0);
  },
  'actual paired stop contact retains 15 mm in single and modular multi-row housings': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const engine=await drawerManifold(), out=[];
      for (const housing of ['single','modular']) for (const style of ['frameless','surface','framed']) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{stopEnabled:true,columns:2,rows:2,housing,pullOut:0,handle:'none',labelMode:'none',
          autoEdges:false,outsideRadius:0.5,insideRadius:0.5,frontEdge:'square',frontCornerRadius:0,magnetCount:1,
          guideProjection:3,guideGap:0.3,guideSetback:1,guideLeadIn:2});
        setDrawerFrontStyle(d,style);
        d.drawerRearWall=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
        d.housingRearWall=d.drawerRearWall;
        d.perforation.floor=style==='surface'?'solid':'hex'; syncDrawerDepth(d);
        const dims=drawerDimensions(d),s=drawerStopLayout(d,dims),model=await buildDrawerSystem(doc);
        const pegs=model.meshes.filter(m=>m.role==='stop-peg');
        const housings=model.meshes.filter(m=>m.role==='housing');
        const solids=housings.map(m=>drawerMeshToSolid(engine,m));
        const volumes=[];
        try {
          for (const peg of pegs) {
            const body=drawerMeshToSolid(engine,peg);
            try {
              const cases=[];
              for (const x of [-d.clearance,0,d.clearance]) for(const opening of [0,s.maxOpening/2,s.maxOpening,s.maxOpening+0.5]) {
                const moved=body.translate([x,-opening,0]);
                let volume=0;
                try {
                  for(const solid of solids) {
                    const hit=solid.intersect(moved);
                    try { volume+=hit.volume(); } finally { hit.delete(); }
                  }
                } finally { moved.delete(); }
                cases.push({opening,volume});
              }
              volumes.push(cases);
            } finally { body.delete(); }
          }
        } finally { solids.forEach(s=>s.delete()); }
        const peg=model.meshes.find(m=>m.key==='stop-peg-1-1'), tray=model.meshes.find(m=>m.key==='drawer-1');
        const tb=meshBounds([tray]), pb=meshBounds([peg]);
        const h=housings[0],geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
        geo.setAttribute('position',new THREE.BufferAttribute(h.pos,3));geo.setIndex(new THREE.BufferAttribute(h.idx,1));
        const surface=new THREE.Mesh(geo,mat),ox=d.housingWall+d.clearance;
        const z=d.housingWall+d.clearance+dims.trayH,y=s.seating+3.1;
        const guideGap=new THREE.Raycaster(new THREE.Vector3(d.housingWall+2.5,y,z),new THREE.Vector3(0,0,1))
          .intersectObject(surface)[0].point.z-z;
        const bottom=new THREE.Raycaster(new THREE.Vector3(ox+8,20,d.housingWall+0.1),new THREE.Vector3(0,0,-1))
          .intersectObject(surface)[0].point.z;
        geo.dispose();mat.dispose();
        const print=meshBounds([drawerPrintMesh(peg)]), hb=meshBounds(housings);
        out.push({name:housing+'/'+style,volumes,travel:s.maxOpening,retained:s.closedRear-s.maxOpening,
          count:pegs.length,groups:drawerExportGroups(model).filter(g=>g.meshes.some(m=>m.role==='stop-peg')).length,
          closed:model.meshes.every(drawerMeshIsClosed),guideGap,skin:bottom,projection:tb.z0-pb.z0,
          printHeight:print.z1-print.z0,headDown:print.z0===-pb.z1,headAboveFloor:pb.z1-(tb.z0+d.floor),
          outside:[hb.x1-hb.x0,hb.y1-hb.y0,hb.z1-hb.z0],expected:[dims.housingW,dims.housingD,dims.housingH]});
      }
      return out;
    });
    for (const r of results) {
      t.eq([r.count,r.groups],[8,8],r.name+' separate peg objects');
      t.ok(r.closed,r.name+' closed meshes');
      t.near(r.retained,15,1e-5,r.name+' retention');
      t.near(r.projection,2,1e-4,r.name+' peg projection');
      t.near(r.guideGap,0.3,1e-4,r.name+' revised guide gap');
      t.near(r.skin,1,1e-4,r.name+' track floor skin');
      t.near(r.printHeight,4,1e-4);t.ok(r.headDown);
      t.near(r.headAboveFloor,0,1e-4,r.name+' head flush with inside floor');
      r.outside.forEach((v,i)=>t.near(v,r.expected[i],1e-3,r.name+' unchanged housing size'));
      for (const cases of r.volumes) for(const c of cases) {
        if(c.opening<=r.travel) t.ok(c.volume<0.0001,r.name+' collision-free travel: '+c.volume);
        else t.ok(c.volume>0.01,r.name+' peg contacts forward stop');
      }
    }
  },
  'pads preserve perforations outside their region and carry measurable through bores': async t => {
    await t.open();
    const result=await t.eval(async()=>{
      const doc=drawerDefaults(),d=doc.drawers;
      Object.assign(d,{stopEnabled:true,columns:1,pullOut:0,handle:'none',labelMode:'none',stopHoleDiameter:4.1});
      const dims=drawerDimensions(d),s=drawerStopLayout(d,dims);
      const original=drawerDetailedHoles(dims.trayW,dims.trayD,dims.trayH,d.wall,d.floor,d.perforation,{...d,stopEnabled:false}).floor;
      const remaining=drawerDetailedHoles(dims.trayW,dims.trayD,dims.trayH,d.wall,d.floor,d.perforation,d).floor;
      const model=await buildDrawerSystem(doc),tray=model.meshes.find(m=>m.role==='tray'),tb=meshBounds([tray]);
      const geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      geo.setAttribute('position',new THREE.BufferAttribute(tray.pos,3));geo.setIndex(new THREE.BufferAttribute(tray.idx,1));
      const surface=new THREE.Mesh(geo,mat),x=tb.x0+8,y=s.closedRear-8;
      const radius=new THREE.Raycaster(new THREE.Vector3(x,y,tb.z0+0.35),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance;
      const bore=new THREE.Raycaster(new THREE.Vector3(x,y,tb.z0-1),new THREE.Vector3(0,0,1)).intersectObject(surface);
      const floorTop=new THREE.Raycaster(new THREE.Vector3(x+4.5,y,tb.z0+10),new THREE.Vector3(0,0,-1)).intersectObject(surface)[0].point.z-tb.z0;
      const pocketTop=new THREE.Raycaster(new THREE.Vector3(x+3,y,tb.z0+10),new THREE.Vector3(0,0,-1)).intersectObject(surface)[0].point.z-tb.z0;
      const notchTop=new THREE.Raycaster(new THREE.Vector3(x,y-4.5,tb.z0+10),new THREE.Vector3(0,0,-1)).intersectObject(surface)[0].point.z-tb.z0;
      geo.dispose();mat.dispose();
      return {radius,through:bore.length===0,floorTop,pocketTop,notchTop,original:original.length,remaining:remaining.length};
    });
    t.near(result.radius,2.05,0.003);
    t.near(result.floorTop,2,0.001);
    t.near(result.pocketTop,1,0.001);
    t.near(result.notchTop,1,0.001);
    t.ok(result.through);
    t.ok(result.remaining>0 && result.remaining<result.original,'only local perforations are suppressed');
  },
  'flush peg heads follow the selected floor thickness and remain removable': async t => {
    await t.open();await t.act('newDrawers');await t.prop('drawers.stopEnabled',true);
    for (const floor of [2,3.5]) {
      if (floor!==2) await t.prop('drawers.floor',floor);
      const actual=await t.eval(()=>{
        const tray=MODEL.meshes.find(m=>m.role==='tray'),peg=MODEL.meshes.find(m=>m.role==='stop-peg');
        const tb=meshBounds([tray]),pb=meshBounds([peg]);
        return {head:pb.z1-tb.z0,projection:tb.z0-pb.z0,height:pb.z1-pb.z0,closed:drawerMeshIsClosed(tray)};
      });
      t.near(actual.head,floor,0.001,'head flush with inside floor');
      t.near(actual.projection,2,0.001,'projection remains 2 mm');
      t.near(actual.height,floor+2,0.001,'peg adapts to floor');
      t.ok(actual.closed,'recessed tray remains closed');
    }
  },
  '80 mm divider clears independent guides without changing its 2 mm slots': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const out=[];
      for (const [stopHoleDiameter,stopPegSquare] of [[4,false],[8,true]]) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{width:76.7,depth:135.85,height:65,wall:4,floor:2,clearance:0.35,
          drawerRearWall:3.4,housingRearWall:3.4,frontThickness:7,frontExtraHeight:46.5,
          outsideRadius:1,insideRadius:1,slotDepth:2,slotCount:10,slotWidth:2.7,slotHeight:30,
          columns:1,rows:1,stopRetainedDepth:20,stopEnabled:true,stopHoleDiameter,stopPegSquare,
          guideProjection:2,handle:'none',labelMode:'none'});
        const divider=newDivider();Object.assign(divider.size,{w:80,h:87,t:2,r:0.55});
        Object.assign(divider.div,{tabH:15,tabInset:2});
        const model=await buildDrawerSystem(doc,{},divider),engine=await drawerManifold(),resources=[];
        const housing=drawerMeshToSolid(engine,model.meshes.find(m=>m.role==='housing'));resources.push(housing);
        const volumes=model.meshes.filter(m=>m.role==='divider').map(mesh=>{
          const solid=drawerMeshToSolid(engine,mesh);resources.push(solid);
          const hit=housing.intersect(solid);resources.push(hit);return hit.volume();
        });
        resources.reverse().forEach(s=>s.delete());
        out.push({warnings:model.warnings,slotDepth:d.slotDepth,width:divider.size.w,
          stops:model.meshes.filter(m=>m.role==='stop-peg').length,volumes});
      }
      return out;
    });
    for (const result of results) {
      t.eq([result.width,result.slotDepth,result.stops],[80,2,2]);
      t.ok(!result.warnings.some(w=>w.includes('clearance beside the divider')),'guide does not conflict');
      t.ok(result.volumes.length>0 && result.volumes.every(v=>v<0.0001),'divider and housing are disjoint');
    }
  },
  'actual guide solids restrain rear lift before peg tips can clear the tracks': async t => {
    await t.open();
    const result=await t.eval(async()=>{
      const doc=drawerDefaults(),d=doc.drawers;
      Object.assign(d,{stopEnabled:true,columns:1,pullOut:0,handle:'none',labelMode:'none',
        guideProjection:3,guideGap:0.3,guideSetback:1,guideLeadIn:2});
      const dims=drawerDimensions(d),s=drawerStopLayout(d,dims),model=await buildDrawerSystem(doc);
      const engine=await drawerManifold(),M=engine.Manifold,resources=[],keep=x=>{resources.push(x);return x;};
      try {
        const housing=keep(drawerMeshToSolid(engine,model.meshes.find(m=>m.role==='housing')));
        const z=d.housingWall+d.clearance,top=z+dims.trayH;
        const window=keep(keep(M.cube([3.2,d.stopRetainedDepth-s.seating-3, dims.openH-dims.trayH]))
          .translate([d.housingWall+0.1,s.seating+3,top]));
        const guide=keep(housing.intersect(window));
        const tray=keep(drawerMeshToSolid(engine,model.meshes.find(m=>m.role==='tray')));
        const opened=keep(tray.translate([0,-s.maxOpening,-z]));
        const volumes=[];
        for(const lateral of [-d.clearance,0,d.clearance]) {
          const tilted=keep(keep(keep(opened.translate([lateral,0,0])).rotate([3,0,0])).translate([0,0,z]));
          volumes.push(keep(guide.intersect(tilted)).volume());
        }
        const peg=model.meshes.find(m=>m.key==='stop-peg-1-1'),angle=3*Math.PI/180;
        let highestTip=-Infinity;
        for(let i=0;i<peg.pos.length;i+=3) if(peg.pos[i+2]<z-1.99) {
          const y=peg.pos[i+1]-s.maxOpening,h=peg.pos[i+2]-z;
          highestTip=Math.max(highestTip,z+y*Math.sin(angle)+h*Math.cos(angle));
        }
        return {volumes,engagement:d.housingWall-highestTip};
      } finally {resources.reverse().forEach(x=>x.delete());}
    });
    t.ok(result.volumes.every(v=>v>0.001),'the guide already blocks a 3 degree rear-up tilt across lateral play');
    t.ok(result.engagement>1,'the tips still engage the tracks by over 1 mm at that blocked tilt');
  },
  'guide controls change the generated projection, gap and lead-in placement': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const out=[];
      for (const patch of [
        {guideProjection:2,guideGap:0.4,guideSetback:5,guideLeadIn:3},
        {guideProjection:2.5,guideGap:0.6,guideSetback:7,guideLeadIn:4}
      ]) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,patch,{columns:1,pullOut:0,handle:'none',labelMode:'none'});
        const dims=drawerDimensions(d),model=await buildDrawerSystem(doc),housing=model.meshes.find(m=>m.role==='housing');
        const geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
        geo.setAttribute('position',new THREE.BufferAttribute(housing.pos,3));geo.setIndex(new THREE.BufferAttribute(housing.idx,1));
        const surface=new THREE.Mesh(geo,mat),s=drawerStopLayout(d,dims),top=d.housingWall+d.clearance+dims.trayH;
        const y=s.seating+d.guideSetback+d.guideLeadIn+1,z=top+d.guideGap+0.1;
        const horizontal=new THREE.Raycaster(new THREE.Vector3(d.housingWall+dims.openW/2,y,z),new THREE.Vector3(-1,0,0)).intersectObject(surface)[0];
        const vertical=new THREE.Raycaster(new THREE.Vector3(d.housingWall+d.guideProjection-0.1,y,top),new THREE.Vector3(0,0,1)).intersectObject(surface)[0];
        const entry=new THREE.Raycaster(new THREE.Vector3(d.housingWall+d.guideProjection/2,s.seating,z),new THREE.Vector3(0,1,0)).intersectObject(surface)[0];
        out.push({projection:horizontal.point.x-d.housingWall,gap:vertical.distance,
          entry:entry.point.y-s.seating,expectedEntry:d.guideSetback+d.guideLeadIn/2});
        geo.dispose();mat.dispose();
      }
      return out;
    });
    for (let i=0;i<results.length;i++) {
      t.near(results[i].projection,[2,2.5][i],0.001);
      t.near(results[i].gap,[0.4,0.6][i],0.001);
      t.near(results[i].entry,results[i].expectedEntry,0.001);
    }
  },
  'invalid guide dimensions are rejected independently of their switch': async t => {
    await t.open();
    const results=await t.eval(()=>[false,true].flatMap(antiTipGuides=>
      [{guideProjection:0},{guideGap:-0.1},{guideSetback:-0.1},{guideLeadIn:0},{guideGap:Infinity}].map(patch=>{
        const d=Object.assign(drawerDefaults().drawers,{antiTipGuides},patch);
        try { validateDrawerSystem(d); return false; } catch(e) { return e.message.includes('Anti-tip guide'); }
      })));
    t.ok(results.every(Boolean),'invalid dimensions are refused with guides on or off');
  },
  'invalid retention configurations are refused without requiring guides': async t => {
    await t.open();
    const errors=await t.eval(async()=>{
      const out=[];
      for(const patch of [{housingWall:2.9},{floor:1.9},{stopRetainedDepth:14},{stopHoleDiameter:8.1},{stopPegFit:0.31},{stopPegFit:-0.31},
        {clearance:1.9},{drawerRearWall:5}]) {
        const d=drawerDefaults().drawers;
        Object.assign(d,{stopEnabled:true},patch);
        try { validateDrawerSystem(d);out.push(''); } catch(error) { out.push(error.message); }
      }
      const doc=drawerDefaults(),d=doc.drawers;
      Object.assign(d,{stopEnabled:true,columns:1,slotCount:1,handle:'none',labelMode:'none'});
      const divider=newDivider();divider.size.w=drawerDimensions(d).openW;divider.div.tabInset=0;
      const model=await buildDrawerSystem(doc,{},divider);
      const warning=model.warnings.some(w=>w.includes('clearance beside the divider')) &&
        model.warnings.some(w=>w.includes('no anti-tip guides'));
      Object.assign(d,{slotCount:0,printer:{...d.printer,width:40,mode:'split'}});
      try { await buildDrawerSystem(doc);out.push(''); } catch(error) {out.push(error.message);}
      return {out,warning};
    });
    errors.out.forEach((message,i)=>t.ok(message.length>0,'unsafe case '+i+' rejected'));
    t.ok(errors.warning,'missing guides are reported without blocking stops');
    t.ok(errors.out.at(-1).includes('stop features'));
  },
  'rejected enabling leaves stop dimensions editable so retention can be corrected': async t => {
    await t.open();await t.plainDrawers();
    await t.prop('drawers.autoEdges',false);
    await t.prop('drawers.outsideRadius',1);
    await t.prop('drawers.insideRadius',1);
    await t.prop('drawers.clearance',0.1);
    await t.prop('drawers.stopEnabled',true);
    t.eq(await t.eval(()=>L.drawers.stopEnabled),false,'unsafe enable is refused');
    t.ok((await t.page.locator('#st-msg').textContent()).includes('at least 0.15 mm'));
    await t.page.locator('.psection:visible summary', { hasText: 'Peg settings' }).click();
    t.ok(await t.page.locator('[data-p="drawers.stopRetainedDepth"]').isVisible(),'retained depth stays accessible after refusal');
    t.ok(await t.page.locator('[data-p="drawers.stopHoleDiameter"]').isVisible(),'peg fit stays accessible while stops are off');
    await t.prop('drawers.stopRetainedDepth',16);
    await t.prop('drawers.stopHoleDiameter',4.1);
    await t.prop('drawers.clearance',0.35);
    t.eq(await t.eval(()=>MODEL.meshes.filter(m=>m.role==='stop-peg').length),0,'inactive settings do not enable geometry');
    await t.prop('drawers.stopEnabled',true);
    t.eq(await t.eval(()=>[L.drawers.stopEnabled,L.drawers.stopRetainedDepth,L.drawers.stopHoleDiameter,
      MODEL.meshes.filter(m=>m.role==='stop-peg').length]),[true,16,4.1,4]);
    await t.prop('drawers.stopEnabled',false);
    t.ok(await t.page.locator('[data-p="drawers.stopRetainedDepth"]').isVisible(),'dimensions remain editable after disabling');
  },
  'stop and guide dimension errors identify corrections independently': async t => {
    await t.open();
    const results=await t.eval(()=>{
      const cases=[
        {patch:{clearance:1.6},fix:{clearance:0.35},words:['peg engagement is 0.4 mm','exceed 0.4 mm','Space around the drawer']},
        {patch:{clearance:0.1},fix:{clearance:0.15},words:['peg tips have 0.1 mm bottom clearance','at least 0.15 mm']}
      ];
      return cases.map(({patch,fix,words})=>{
        const d=Object.assign(drawerDefaults().drawers,{stopEnabled:true},patch);
        let error='',correctedError='';
        try { validateDrawerStops(d); } catch(e) { error=e.message; }
        Object.assign(d,fix);
        try { validateDrawerStops(d); } catch(e) { correctedError=e.message; }
        return {error,correctedError,words};
      });
    });
    for (const result of results) {
      result.words.forEach(word=>t.ok(result.error.includes(word),result.error+' should identify '+word));
      t.eq(result.correctedError,'','the suggested dimension correction passes the safety checks');
    }
  },
  'inclusive wall and peg clearance minima tolerate floating point rounding only': async t => {
    await t.open();
    const results=await t.eval(()=>[{}, {wall:2.75}, {clearance:0.15}, {wall:2.749}, {clearance:0.149}].map(patch=>{
      const d=Object.assign(drawerDefaults().drawers,{stopEnabled:true},patch);
      try { validateDrawerStops(d); return true; } catch { return false; }
    }));
    t.eq(results,[true,true,true,true,false]);
  },
  'new projects report divider interference without blocking stops and adjustable guides resolve it': async t => {
    await t.open();await t.act('newProject');
    await t.tab('drawers');await t.built();
    await t.prop('drawers.guideProjection',3);
    await t.page.locator('[data-p="drawers.stopEnabled"]').check();
    await t.page.waitForFunction(()=>!pendingBuild && building===0);
    t.ok(await t.eval(()=>!BUILD_ERR && MODEL.warnings.some(w=>w.includes('clearance beside the divider'))),'divider conflict is visible without blocking stops');
    await t.prop('drawers.guideProjection',2);
    const result=await t.eval(async()=>{
      if (BUILD_ERR) throw new Error(BUILD_ERR);
      const engine=await drawerManifold(),resources=[],keep=x=>{resources.push(x);return x;};
      try {
        const housing=keep(drawerMeshToSolid(engine,MODEL.meshes.find(m=>m.role==='housing')));
        const volumes=MODEL.meshes.filter(m=>m.role==='divider').map(mesh=>
          keep(housing.intersect(keep(drawerMeshToSolid(engine,mesh)))).volume());
        return {enabled:L.drawers.stopEnabled,volumes,pegs:MODEL.meshes.filter(m=>m.role==='stop-peg').length};
      } finally {resources.reverse().forEach(x=>x.delete());}
    });
    t.ok(result.enabled);
    t.eq(result.pegs,2);
    t.ok(result.volumes.length>0 && result.volumes.every(v=>v<0.0001),'actual fitted divider solids clear the housing and guides');
  },
  'pegs track preview opening, clamp at the stop and follow cached drawer colors': async t => {
    await t.open();await t.plainDrawers();await t.prop('drawers.stopEnabled',true);
    const result=await t.eval(async()=>{
      PROJECT.preview=normalizePreviewSettings({drawers:{'1-1':{opening:{unit:'percent',value:100}}}});
      const d=L.drawers,shown=drawerPreviewMeshes(MODEL,d,PROJECT.preview);
      const original=MODEL.meshes.find(m=>m.key==='stop-peg-1-1'),peg=shown.find(m=>m.key===original.key);
      const tray=shown.find(m=>m.key==='drawer-1'),pb=meshBounds([peg]),tb=meshBounds([tray]);
      window.stopModel=MODEL;window.stopPositions=original.pos;
      return {rear:tb.y1,max:previewPlacement(MODEL,d,0,PROJECT.preview).lengths.opening,
        expected:drawerStopLayout(d).maxOpening,pegY:pb.y0-(meshBounds([original]).y0),
        expectedY:d.pullOut-drawerStopLayout(d).maxOpening};
    });
    t.near(result.rear,15,0.001);
    t.near(result.max,result.expected,0.001);
    t.near(result.pegY,result.expectedY,0.001);
    await t.prop('drawers.drawerSlot',2);
    t.eq(await t.eval(()=>({same:MODEL===window.stopModel,positions:MODEL.meshes.find(m=>m.key==='stop-peg-1-1').pos===window.stopPositions,
      slots:MODEL.meshes.filter(m=>m.role==='stop-peg').map(m=>m.slot)})),{same:true,positions:true,slots:[2,2,2,2]});
    await t.prop('drawers.antiTipGuides',false);
    t.eq(await t.eval(()=>[L.drawers.antiTipGuides,L.drawers.stopEnabled]),[false,true]);
    t.ok(await t.eval(()=>MODEL.warnings.some(w=>w.includes('no anti-tip guides'))));
    t.eq(await t.page.locator('[data-stop-coupon]').count(),1);
  },
  'fit coupon exports actual three bore sizes and a separate head-down test peg': async t => {
    await t.open();await t.plainDrawers();await t.prop('drawers.stopEnabled',true);
    const file=await t.download(()=>t.page.click('[data-stop-coupon]'));
    t.ok(file.name.endsWith('.stl'));
    const bytes=Array.from(file.bytes);
    const result=await t.eval(async bytes=>{
      const view=new DataView(Uint8Array.from(bytes).buffer),n=view.getUint32(80,true),pos=[];
      for(let i=0;i<n;i++) for(let k=0;k<9;k++) pos.push(view.getFloat32(84+50*i+12+4*k,true));
      const geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      const surface=new THREE.Mesh(geo,mat),radii=[];
      for(let i=0;i<3;i++) radii.push(new THREE.Raycaster(new THREE.Vector3(6+12*i,6,0.35),
        new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance);
      const pegBottom=pos.filter((_,i)=>i%3===2 && pos[i-2]>38);
      geo.dispose();mat.dispose();
      return {radii,z0:Math.min(...pegBottom),z1:Math.max(...pegBottom)};
    },bytes);
    result.radii.forEach((r,i)=>t.near(r,1.95+i*0.05,0.003,'coupon bore'));
    t.near(result.z0,0,1e-4);t.near(result.z1,4,1e-4);
  },
  'round and square 4 and 8 mm pegs match their holes and contact both tracks': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const engine=await drawerManifold(),out=[];
      for (const square of [false,true]) for (const hole of [4,8]) for (const flange of [true,false]) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{stopEnabled:true,stopHoleDiameter:hole,stopPegFit:0.1,stopPegSquare:square,stopPegFlange:flange,
          stopRetainedDepth:20,columns:1,pullOut:0,handle:'none',labelMode:'none'});
        const dims=drawerDimensions(d),s=drawerStopLayout(d,dims),model=await buildDrawerSystem(doc);
        const tray=model.meshes.find(m=>m.role==='tray'),tb=meshBounds([tray]);
        const geometry=mesh=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(mesh.pos,3));g.setIndex(new THREE.BufferAttribute(mesh.idx,1));return g;};
        const tg=geometry(tray),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),surface=new THREE.Mesh(tg,mat);
        const housing=drawerMeshToSolid(engine,model.meshes.find(m=>m.role==='housing')),pegs=model.meshes.filter(m=>m.role==='stop-peg'),contacts=[];
        let bore=0,boreDiagonal=0,axis=0,diagonal=0,flush=0,projection=0;
        try {
          for (const peg of pegs) {
            const b=meshBounds([peg]),x=(b.x0+b.x1)/2,y=(b.y0+b.y1)/2,pg=geometry(peg),pSurface=new THREE.Mesh(pg,mat);
            bore=new THREE.Raycaster(new THREE.Vector3(x,y,tb.z0+0.35),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance;
            boreDiagonal=new THREE.Raycaster(new THREE.Vector3(x,y,tb.z0+0.35),new THREE.Vector3(1,1,0).normalize()).intersectObject(surface)[0].distance;
            axis=new THREE.Raycaster(new THREE.Vector3(x,y,tb.z0-1),new THREE.Vector3(1,0,0)).intersectObject(pSurface)[0].distance;
            diagonal=new THREE.Raycaster(new THREE.Vector3(x,y,tb.z0-1),new THREE.Vector3(1,1,0).normalize()).intersectObject(pSurface)[0].distance;
            flush=b.z1-(tb.z0+d.floor);projection=tb.z0-b.z0;
            const solid=drawerMeshToSolid(engine,peg);
            try {
              const cases=[];
              for (const lateral of [-d.clearance,0,d.clearance]) for(const opening of [0,s.maxOpening,s.maxOpening+0.5]) {
                const moved=solid.translate([lateral,-opening,0]),hit=housing.intersect(moved);
                try { cases.push({opening,volume:hit.volume()}); } finally { hit.delete();moved.delete(); }
              }
              contacts.push(cases);
            } finally {solid.delete();pg.dispose();}
          }
          out.push({square,hole,flange,bore,boreDiagonal,axis,diagonal,flush,projection,contacts,travel:s.maxOpening,
            closed:model.meshes.every(drawerMeshIsClosed),warnings:model.warnings});
        } finally {housing.delete();tg.dispose();mat.dispose();}
      }
      return out;
    });
    for (const r of results) {
      t.near(r.bore,r.hole/2,0.004,'actual bore width');
      t.near(r.boreDiagonal,r.hole/2*(r.square?Math.SQRT2:1),0.008,'actual bore shape');
      t.near(r.axis,(r.hole+0.1)/2,0.004,'actual peg width');
      t.near(r.diagonal,(r.hole+0.1)/2*(r.square?Math.SQRT2:1),0.008,'actual peg shape');
      t.near(r.flush,0,0.001);t.near(r.projection,2,0.001);
      t.ok(r.closed,'all meshes remain closed');
      t.ok(r.contacts.length===2,'both pegs checked');
      for (const cases of r.contacts) for (const c of cases) {
        if(c.opening<=r.travel) t.ok(c.volume<0.0001,'unobstructed travel '+JSON.stringify(r)+' '+c.volume);
        else t.ok(c.volume>0.01,'both pegs contact the stop');
      }
      t.ok(!r.warnings.some(w=>w.includes('Flush peg retention') || w.includes('capture at the drawer stops is not assured') || w.includes('Drawer stops retain')),
        'requested advisory warnings are absent');
    }
  },
  'flange toggle changes round and square pegs, bores and fit coupons': async t => {
    await t.open();await t.plainDrawers();await t.prop('drawers.stopEnabled',true);
    t.eq(await t.eval(()=>L.drawers.stopPegFlange),true,'flanges default on');
    for (const square of [false,true]) {
      await t.prop('drawers.stopPegSquare',square);
      for (const flange of [true,false]) {
        await t.prop('drawers.stopPegFlange',flange);
        const result=await t.eval(()=>{
          const d=L.drawers, s=drawerStopLayout(d),tray=MODEL.meshes.find(m=>m.role==='tray'),peg=MODEL.meshes.find(m=>m.role==='stop-peg');
          const tb=meshBounds([tray]),pb=meshBounds([peg]),x=(pb.x0+pb.x1)/2,y=(pb.y0+pb.y1)/2;
          const geom=mesh=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(mesh.pos,3));g.setIndex(new THREE.BufferAttribute(mesh.idx,1));return g;};
          const tg=geom(tray),pg=geom(peg),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
          const surface=new THREE.Mesh(tg,mat),pin=new THREE.Mesh(pg,mat),z=tb.z0+d.floor-0.3;
          const ray=(mesh,origin,direction)=>new THREE.Raycaster(origin,direction).intersectObject(mesh)[0];
          const bore=ray(surface,new THREE.Vector3(x,y,z),new THREE.Vector3(1,0,0)).distance;
          const shaft=ray(pin,new THREE.Vector3(x,y,z),new THREE.Vector3(1,0,0)).distance;
          const notch=ray(surface,new THREE.Vector3(x,y-s.headRadius-1,tb.z0+d.floor+1),new THREE.Vector3(0,0,-1)).point.z-tb.z0;
          tg.dispose();pg.dispose();mat.dispose();
          return {bore,shaft,notch,projection:tb.z0-pb.z0,flush:pb.z1-tb.z0-d.floor,closed:drawerMeshIsClosed(tray)&&drawerMeshIsClosed(peg)};
        });
        t.near(result.bore,flange?3.7:2,0.005,'top bore matches flange setting');
        t.near(result.shaft,flange?3.5:2,0.005,'top peg matches flange setting');
        t.near(result.notch,flange?1:2,0.005,'only flanged bores have a tool notch');
        t.near(result.projection,2,0.001);t.near(result.flush,0,0.001);t.ok(result.closed);
      }
      const file=await t.download(()=>t.page.click('[data-stop-coupon]'));
      const coupon=await t.eval(bytes=>{
        const view=new DataView(Uint8Array.from(bytes).buffer),n=view.getUint32(80,true),pos=[];
        for(let i=0;i<n;i++) for(let k=0;k<9;k++) pos.push(view.getFloat32(84+50*i+12+4*k,true));
        const geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
        geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
        const surface=new THREE.Mesh(geo,mat),bore=new THREE.Raycaster(new THREE.Vector3(18,6,1.7),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance;
        const pin=new THREE.Raycaster(new THREE.Vector3(43,6,0.3),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance;
        geo.dispose();mat.dispose();return {bore,pin};
      },Array.from(file.bytes));
      t.near(coupon.bore,2,0.005,'straight coupon bore');t.near(coupon.pin,2,0.005,'straight coupon peg');
    }
    await t.act('undo');t.eq(await t.eval(()=>L.drawers.stopPegFlange),true);
    await t.act('redo');t.eq(await t.eval(()=>L.drawers.stopPegFlange),false);
    await t.menu('export', 'saveProject');
    await t.page.selectOption('#dlg [name=location]','project');await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(item=>item.label.kind==='project'));
    await t.eval(()=>{const saved=SAVED.labels.find(item=>item.label.kind==='project');openProject(saved.label,saved.id);});
    await t.built();t.eq(await t.eval(()=>[L.drawers.stopPegSquare,L.drawers.stopPegFlange]),[true,false]);
    t.eq(await t.eval(()=>{const doc=drawerDefaults();delete doc.drawers.stopPegFlange;return normalizeDrawerSystem(doc).drawers.stopPegFlange;}),true,'legacy projects keep their flange');
  },
  'square peg settings and fit survive undo and project reopen': async t => {
    await t.open();await t.plainDrawers();
    await t.prop('drawers.stopHoleDiameter',8);
    await t.prop('drawers.stopPegSquare',true);
    await t.prop('drawers.stopEnabled',true);
    t.eq(await t.eval(()=>[L.drawers.stopEnabled,L.drawers.stopRetainedDepth]),[true,15],'8 mm works with the default retention');
    await t.prop('drawers.stopRetainedDepth',20);
    await t.prop('drawers.stopPegFit',0.1);
    await t.prop('drawers.stopEnabled',false);
    await t.prop('drawers.stopEnabled',true);
    await t.act('undo');t.eq(await t.eval(()=>L.drawers.stopEnabled),false);await t.act('redo');
    await t.menu('export', 'saveProject');
    await t.page.selectOption('#dlg [name=location]','project');await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(item=>item.label.kind==='project'));
    await t.eval(()=>{const saved=SAVED.labels.find(item=>item.label.kind==='project');openProject(saved.label,saved.id);});
    await t.built();
    t.eq(await t.eval(()=>[L.drawers.stopHoleDiameter,L.drawers.stopPegFit,L.drawers.stopPegSquare,L.drawers.stopEnabled]),[8,0.1,true,true]);
    const legacy=await t.eval(()=>{
      const doc=drawerDefaults();doc.drawers.stopHoleDiameter=4.1;
      delete doc.drawers.stopPegFit;delete doc.drawers.stopPegSquare;
      const old=normalizeDrawerSystem(doc).drawers;
      return [old.stopPegSquare,old.stopPegFit,drawerStopLayout(old).radius*2];
    });
    t.eq(legacy.slice(0,2),[false,-0.1]);t.near(legacy[2],4,1e-8);
    const file=await t.download(()=>t.page.click('[data-stop-coupon]'));
    t.ok(file.name.includes('7.9') && file.name.includes('8.1'),'coupon names identify its actual bore sizes');
    const result=await t.eval(bytes=>{
      const view=new DataView(Uint8Array.from(bytes).buffer),n=view.getUint32(80,true),pos=[];
      for(let i=0;i<n;i++) for(let k=0;k<9;k++) pos.push(view.getFloat32(84+50*i+12+4*k,true));
      const geo=new THREE.BufferGeometry(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      const surface=new THREE.Mesh(geo,mat),pitch=14.1,radii=[],ticks=[];
      for(let i=0;i<3;i++) {
        const x=pitch/2+pitch*i;
        radii.push(new THREE.Raycaster(new THREE.Vector3(x,pitch/2,0.35),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance);
        for(let tick=0;tick<=i;tick++)
          ticks.push(new THREE.Raycaster(new THREE.Vector3(x-i+2*tick,pitch-0.5,4),new THREE.Vector3(0,0,-1)).intersectObject(surface)[0].point.z);
      }
      const peg=new THREE.Raycaster(new THREE.Vector3(3.5*pitch+1,pitch/2,3),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance;
      geo.dispose();mat.dispose();return {radii,peg,ticks};
    },Array.from(file.bytes));
    result.radii.forEach((v,i)=>t.near(v,(7.9+i*0.1)/2,0.004,'square coupon bore'));
    t.near(result.peg,8.1/2,0.004,'coupon peg matches selected fit');
    result.ticks.forEach(v=>t.near(v,1.5,0.004,'coupon size notch'));
  }
};
