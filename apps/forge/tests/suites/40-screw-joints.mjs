export const tests = {
  'screw and insert holes align with the center of the pocket seat': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const results=[];
      for (const housing of ['single','modular']) for (const [extra,insert,blend,edge] of [[0,5.6,'off','square'],[3,5.6,'off','square'],[0,8,'round','square'],[3,8,'chamfer','round']]) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{housing,columns:2,rows:1,jointEnabled:true,jointInsertDiameter:insert,jointBlend:blend,handle:'none',labelMode:'none',antiTipGuides:false,frontEdge:edge,frontEdgeSize:1,autoEdges:false,outsideRadius:0,insideRadius:0});
        d.housingRearWall=drawerJointRearMinimum(d)+extra;syncDrawerDepth(d);
        const dims=drawerDimensions(d),layout=drawerJointLayout(d,dims),blendSize=drawerJointBlendSize(d,dims,layout),model=await buildDrawerSystem(doc);
        const mesh=model.meshes.find(m=>m.role==='housing'),b=meshBounds([mesh]),engine=await drawerManifold(),solid=drawerMeshToSolid(engine,mesh);
        const sample=point=>{const cube=engine.Manifold.cube([.04,.04,.04]),box=cube.translate(point.map(v=>v-.02)),hit=solid.intersect(box);try{return hit.volume();}finally{hit.delete();box.delete();cube.delete();}};
        const center=(b.y1+b.y1-d.housingRearWall+d.jointSkin)/2,z=b.z0+layout.offsetZ,x=b.x0+layout.offsetX;
        const measureCenter=(point,radius)=>{
          const edge=sign=>{
            let low=0,high=radius+.4;
            for(let i=0;i<12;i++){
              const mid=(low+high)/2,p=point.slice();p[1]=center+sign*mid;
              if(sample(p)<.000032) low=mid; else high=mid;
            }
            return (low+high)/2;
          };
          return (edge(1)-edge(-1))/2;
        };
        const values={
          leftLow:sample([b.x0+1,center-1.5,z]),leftHigh:sample([b.x0+1,center+1.5,z]),
          rightLow:sample([b.x1-1,center-2.3,z]),rightHigh:sample([b.x1-1,center+2.3,z]),
          bottomLow:sample([x,center-1.5,b.z0+1]),bottomHigh:sample([x,center+1.5,b.z0+1]),
          topLow:sample([x,center-2.3,b.z1-1]),topHigh:sample([x,center+2.3,b.z1-1])
        };
        const errors=[
          measureCenter([b.x0+1,center,z],d.jointScrewClearance/2),
          measureCenter([b.x1-1,center,z],d.jointPilotDiameter/2),
          measureCenter([x,center,b.z0+1],d.jointScrewClearance/2),
          measureCenter([x,center,b.z1-1],d.jointPilotDiameter/2)
        ];
        const pocketSkin=sample([b.x0+d.jointGrip+1,b.y1-d.housingRearWall+d.jointSkin/2,z]);
        const insertSkin=b.y1-center-d.jointInsertDiameter/2;
        solid.delete();results.push({housing,extra,blend,blendSize,values,errors,pocketSkin,insertSkin,skin:d.jointSkin,edge:edge==='square'?0:Math.min(d.frontEdgeSize,d.housingWall/2),closed:drawerMeshIsClosed(mesh)});
      }
      return results;
    });
    for (const r of results) {
      t.ok(r.closed);
      if(r.blend!=='off') t.ok(r.blendSize>0,`${r.blend} blend is active`);
      for (const [name,value] of Object.entries(r.values)) t.ok(value<1e-8,`${r.housing}, extra ${r.extra}, ${name} is centered`);
      for (const error of r.errors) t.near(error,0,.01,`${r.housing}, extra ${r.extra}, hole axis`);
      t.ok(r.pocketSkin>.00006 && r.insertSkin>=r.skin+r.edge-1e-5,'pocket and insert retain surrounding skin');
    }
  },
  'rear joints cut closed housings without moving magnets': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const results=[];
      for (const housing of ['single','modular']) {
        const doc=drawerDefaults(), d=doc.drawers;
        Object.assign(d,{housing,columns:2,rows:1,handle:'none',labelMode:'none',antiTipGuides:false,
          magnetCount:1,jointEnabled:true,frontEdge:'square',autoEdges:false,outsideRadius:0,insideRadius:0});
        d.perforation.floor='solid'; d.perforation.sides='solid';
        d.drawerRearWall=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
        d.housingRearWall=Math.max(d.drawerRearWall,drawerJointRearMinimum(d));
        syncDrawerDepth(d);
        const dims=drawerDimensions(d), layout=drawerJointLayout(d,dims), model=await buildDrawerSystem(doc);
        const meshes=model.meshes.filter(m=>m.role==='housing'), mesh=meshes[0], b=meshBounds([mesh]);
        validatePrintableMeshes(meshes);
        const y=(b.y1+b.y1-d.housingRearWall+d.jointSkin)/2;
        const offset=layout.offsetZ, engine=await drawerManifold(), solid=drawerMeshToSolid(engine,mesh);
        const volumeAt=point=>{
          const cube=engine.Manifold.cube([.1,.1,.1]), box=cube.translate(point), intersection=solid.intersect(box);
          try { return intersection.volume(); } finally { intersection.delete();box.delete();cube.delete(); }
        };
        const magnet=model.previewMeshes.find(m=>m.key==='cavity-preview-1-housing-1'), mb=meshBounds([magnet]);
        const magnetPoint=[(mb.x0+mb.x1)/2,(mb.y0+mb.y1)/2,(mb.z0+mb.z1)/2];
        const sample=point=>volumeAt(point.map(v=>v-.05));
        results.push({housing,count:meshes.length,closed:meshes.every(drawerMeshIsClosed),features:layout.features.length,
          shaft:sample([b.x0+1,y,b.z0+offset]), insert:sample([b.x1-1,y,b.z0+offset]),
          bottom:sample([b.x0+layout.offsetX,y,b.z0+1]), top:sample([b.x0+layout.offsetX,y,b.z1-1]),
          pocket:sample([b.x0+d.jointGrip+1,b.y1-.2,b.z0+offset]), magnet:sample(magnetPoint),
          shaftInner:sample([b.x0+1,y+1.55,b.z0+offset]),shaftOuter:sample([b.x0+1,y+1.85,b.z0+offset]),
          pilotInner:sample([b.x1-2,y+2.35,b.z0+offset]),pilotOuter:sample([b.x1-2,y+2.65,b.z0+offset]),
          pilotEnd:sample([b.x1-3.9,y,b.z0+offset]),pastPilot:sample([b.x1-4.2,y,b.z0+offset]),
          grip:sample([b.x0+1,b.y1-.2,b.z0+offset]),
          pocketEdge:sample([b.x0+d.jointGrip+1,b.y1-.2,b.z0+offset+3.8]),
          outsidePocket:sample([b.x0+d.jointGrip+1,b.y1-.2,b.z0+offset+4.2]),
          magnetDistance:mb.y0-(b.y1-d.housingRearWall), skin:d.magnetSkin,
          wall:sample([b.x0+1,y,b.z0+offset+8])});
        solid.delete();
      }
      return results;
    });
    for (const r of results) {
      t.eq(r.count,r.housing==='single'?1:2);
      t.ok(r.closed,r.housing+' housing remains closed');
      t.eq(r.features,8);
      for (const name of ['shaft','insert','bottom','top','pocket','magnet','shaftInner','pilotInner','pilotEnd','pocketEdge']) t.ok(r[name]<1e-8,r.housing+' '+name+' is empty');
      for (const name of ['wall','shaftOuter','pilotOuter','pastPilot','grip','outsidePocket']) t.ok(r[name]>0.0009,r.housing+' '+name+' retains material');
      t.near(r.magnetDistance,r.skin,.001,'magnet remains near the inner rear face');
    }
  },
  'joint controls preserve depth, validate fit, and save settings': async t => {
    await t.open(); await t.act('newProject'); await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.page.locator('[data-design-kind="assembly"]').evaluate(el=>{el.open=true;});
    const before=await t.eval(()=>({housing:L.drawers.housingDepth,depth:L.drawers.depth}));
    await t.prop('drawers.jointEnabled',true);
    const after=await t.eval(()=>({d:L.drawers,layout:drawerJointLayout(L.drawers,drawerDimensions(L.drawers)),info:MODEL.info.assembly}));
    t.near(after.d.housingDepth,before.housing,.001,'selected housing depth stays fixed');
    t.ok(after.d.depth<before.depth,'drawer depth decreases for the thicker back');
    t.ok(after.d.housingRearWall>=drawerJointRearMinimumValue(after.d),'rear wall fits the insert');
    t.ok(after.info.includes('5 to 6.05 mm'),'screw length range is shown');
    await t.prop('drawers.jointPilotDiameter',5.2);
    await t.prop('drawers.jointLeft','none');
    const saved=await t.eval(()=>normalizeDrawerSystem(clone(L)).drawers);
    t.near(saved.jointPilotDiameter,5.2,.001);
    t.eq(saved.jointLeft,'none');
    await t.prop('drawers.jointPilotDiameter',6);
    t.near(await t.eval(()=>L.drawers.jointPilotDiameter),5.2,.001,'invalid pilot is rejected');
    const exported=await t.eval(async()=>{const file=await exportDrawers('stl','all');return file&&{name:file.name,size:file.blob.size};});
    t.ok(exported && exported.name.endsWith('.stl') && exported.size>84,'jointed assembly exports as STL');
  },
  'opening older screw-joint settings preserves the selected depth': async t => {
    await t.open();
    const results=await t.eval(()=>{
      return ['housing','assembly'].map(driver=>{
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{jointEnabled:true,depthDriver:driver,frontEdge:'square',autoEdges:false});
        d.housingRearWall=2*d.jointSkin+Math.max(d.jointInsertDiameter,d.jointHeadDiameter)/2+d.jointInsertDiameter/2;
        syncDrawerDepth(d);
        const selected=driver==='housing'?d.housingDepth:d.assemblyDepth,oldWall=d.housingRearWall;
        const saved=normalizeDrawerSystem(doc).drawers;
        validateDrawerSystem(saved);
        return {driver,selected,after:driver==='housing'?saved.housingDepth:saved.assemblyDepth,oldWall,newWall:saved.housingRearWall};
      });
    });
    for (const r of results) {
      t.near(r.after,r.selected,.001,r.driver+' depth remains fixed');
      t.ok(r.newWall>r.oldWall,'older rear wall grows for centered joints');
    }
  },
  'dowels cut complementary blind holes in both housing styles': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const results=[];
      for (const housing of ['single','modular']) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{housing,columns:2,rows:1,dowelEnabled:true,handle:'none',labelMode:'none',antiTipGuides:false,frontEdge:'square',autoEdges:false,outsideRadius:0,insideRadius:0});
        d.housingRearWall=drawerHardwareRearMinimum(d);syncDrawerDepth(d);
        const layout=drawerJointLayout(d,drawerDimensions(d)), model=await buildDrawerSystem(doc);
        const meshes=model.meshes.filter(m=>m.role==='housing'), mesh=meshes[0], b=meshBounds([mesh]);
        const solid=drawerMeshToSolid(await drawerManifold(),mesh),engine=await drawerManifold();
        const y=b.y1-d.housingRearWall/2;
        const sample=point=>{
          const cube=engine.Manifold.cube([.04,.04,.04]), box=cube.translate(point.map(v=>v-.02)), hit=solid.intersect(box);
          try{return hit.volume();}finally{hit.delete();box.delete();cube.delete();}
        };
        const z=b.z0+layout.dowelOffsetZ, press=d.dowelLength/2, slip=press+d.dowelSlipExtra;
        const values={
          pressInside:sample([b.x1-2,y+3.00,z]),pressOutside:sample([b.x1-2,y+3.20,z]),
          slipInside:sample([b.x0+2,y+3.20,z]),slipOutside:sample([b.x0+2,y+3.35,z]),
          pressEnd:sample([b.x1-press-.1,y,z]),slipEnd:sample([b.x0+slip+.1,y,z]),
          pressNearEnd:sample([b.x1-press+.1,y,z]),slipNearEnd:sample([b.x0+slip-.1,y,z]),
          pressExtra:sample([b.x1-press-.15,y,z]),slipExtra:sample([b.x0+press+.15,y,z]),
          top:sample([b.x0+layout.dowelOffsetX,y,b.z1-2]),bottom:sample([b.x0+layout.dowelOffsetX,y,b.z0+2])
        };
        solid.delete();
        results.push({housing,count:meshes.length,closed:meshes.every(drawerMeshIsClosed),features:layout.features.length,values});
      }
      return results;
    });
    for (const r of results) {
      t.eq(r.count,r.housing==='single'?1:2);t.eq(r.features,8);t.ok(r.closed);
      for (const name of ['pressInside','slipInside','pressNearEnd','slipNearEnd','slipExtra','top','bottom']) t.ok(r.values[name]<1e-8,name+' is empty');
      for (const name of ['pressOutside','slipOutside','pressEnd','slipEnd','pressExtra']) t.ok(r.values[name]>0.00006,name+' retains material');
    }
  },
  'dowel holes remain centered in thicker rear walls': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const results=[];
      for (const housing of ['single','modular']) for (const [edge,joints,magnets] of [['square',false,false],['round',true,true],['chamfer',false,false]]) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{housing,columns:2,rows:1,dowelEnabled:true,jointEnabled:joints,magnetCount:magnets?1:0,handle:'none',labelMode:'none',antiTipGuides:false,frontEdge:edge,frontEdgeSize:1,autoEdges:false,outsideRadius:0,insideRadius:0});
        if(magnets) d.drawerRearWall=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
        d.housingRearWall=Math.max(d.drawerRearWall,drawerHardwareRearMinimum(d))+4;syncDrawerDepth(d);
        const layout=drawerJointLayout(d,drawerDimensions(d)),model=await buildDrawerSystem(doc);
        const mesh=model.meshes.find(m=>m.role==='housing'),b=meshBounds([mesh]),engine=await drawerManifold(),solid=drawerMeshToSolid(engine,mesh);
        const sample=point=>{const cube=engine.Manifold.cube([.04,.04,.04]),box=cube.translate(point.map(v=>v-.02)),hit=solid.intersect(box);try{return hit.volume();}finally{hit.delete();box.delete();cube.delete();}};
        const y=b.y1-d.housingRearWall/2,z=b.z0+layout.dowelOffsetZ,x=b.x0+layout.dowelOffsetX;
        const press=drawerDowelDiameter(d,'press')/2-.1,slip=drawerDowelDiameter(d,'slip')/2-.1;
        const measureCenter=(point,radius)=>{
          const findEdge=sign=>{
            let low=0,high=radius+.4;
            for(let i=0;i<12;i++){
              const mid=(low+high)/2,p=point.slice();p[1]=y+sign*mid;
              if(sample(p)<.000032) low=mid; else high=mid;
            }
            return (low+high)/2;
          };
          return (findEdge(1)-findEdge(-1))/2;
        };
        const values={
          leftLow:sample([b.x0+1,y-slip,z]),leftHigh:sample([b.x0+1,y+slip,z]),
          rightLow:sample([b.x1-1,y-press,z]),rightHigh:sample([b.x1-1,y+press,z]),
          bottomLow:sample([x,y-slip,b.z0+1]),bottomHigh:sample([x,y+slip,b.z0+1]),
          topLow:sample([x,y-press,b.z1-1]),topHigh:sample([x,y+press,b.z1-1])
        };
        const errors=[
          measureCenter([b.x0+1,y,z],drawerDowelDiameter(d,'slip')/2),
          measureCenter([b.x1-1,y,z],drawerDowelDiameter(d,'press')/2),
          measureCenter([x,y,b.z0+1],drawerDowelDiameter(d,'slip')/2),
          measureCenter([x,y,b.z1-1],drawerDowelDiameter(d,'press')/2)
        ];
        const minimum=drawerDowelRearMinimum(d),edgeSize=edge==='square'?0:Math.min(d.frontEdgeSize,d.housingWall/2);
        solid.delete();results.push({housing,edge,values,errors,margin:minimum/2-drawerDowelDiameter(d,'slip')/2-edgeSize,skin:d.jointSkin,closed:drawerMeshIsClosed(mesh)});
      }
      return results;
    });
    for (const r of results) {
      t.ok(r.closed);
      for (const [name,value] of Object.entries(r.values)) t.ok(value<1e-8,`${r.housing} ${name} is centered`);
      for (const error of r.errors) t.near(error,0,.01,`${r.housing} ${r.edge} dowel axis`);
      t.ok(r.margin>=r.skin-1e-5,`${r.edge} edge retains joint skin at the minimum thickness`);
    }
  },
  'reducing a dowel diameter shrinks an automatically sized rear wall': async t => {
    await t.open();await t.act('newProject');await t.page.click('[data-design-kind="drawers"] > summary');await t.built();
    await t.page.locator('[data-design-kind="assembly"]').evaluate(el=>{el.open=true;});
    await t.prop('drawers.magnetCount',0);
    await t.prop('drawers.dowelEnabled',true);
    const before=await t.eval(()=>({wall:L.drawers.housingRearWall,depth:L.drawers.housingDepth}));
    await t.prop('drawers.dowelEnabled',false);
    await t.prop('drawers.dowelEnabled',true);
    await t.prop('drawers.dowelDiameter',4);
    const after=await t.eval(()=>({wall:L.drawers.housingRearWall,depth:L.drawers.housingDepth,minimum:drawerHardwareRearMinimum(L.drawers)}));
    t.ok(after.wall<before.wall,'the rear wall shrinks with the smaller dowel');
    t.near(after.wall,after.minimum,.001,'the rear wall fits the reduced hole');
    t.near(after.depth,before.depth,.001,'the selected outside housing depth remains fixed');
  },
  'rear-wall sizing preserves manual minimums and other hardware': async t => {
    await t.open();await t.act('newProject');await t.page.click('[data-design-kind="drawers"] > summary');await t.built();
    await t.page.locator('[data-design-kind="assembly"]').evaluate(el=>{el.open=true;});
    await t.prop('drawers.magnetCount',0);
    await t.prop('drawers.housingRearWall',7.5);
    await t.prop('drawers.depthDriver','assembly');
    const depth=await t.eval(()=>L.drawers.assemblyDepth);
    await t.prop('drawers.dowelEnabled',true);
    await t.prop('drawers.dowelDiameter',4);
    let d=await t.eval(()=>normalizeDrawerSystem(clone(L)).drawers);
    t.near(d.housingRearWall,7.5,.001,'original manual minimum is preserved');
    t.near(d.housingRearWallBase,7.5,.001,'manual minimum survives saving');
    t.near(d.assemblyDepth,depth,.001,'selected overall depth stays fixed');
    await t.prop('drawers.housingRearWallBase',3.5);
    d=await t.eval(()=>({wall:L.drawers.housingRearWall,minimum:drawerHardwareRearMinimum(L.drawers)}));
    t.near(d.wall,d.minimum,.001,'lowering the manual minimum fits the current hardware');
    await t.prop('drawers.jointEnabled',true);
    await t.prop('drawers.dowelDiameter',3);
    d=await t.eval(()=>({wall:L.drawers.housingRearWall,minimum:drawerJointRearMinimum(L.drawers)}));
    t.near(d.wall,d.minimum,.001,'screw joints still determine the minimum wall');
    await t.prop('drawers.magnetThickness',12);
    await t.prop('drawers.magnetCount',1);
    await t.prop('drawers.dowelDiameter',2);
    d=await t.eval(()=>({wall:L.drawers.housingRearWall,minimum:L.drawers.magnetThickness+2*L.drawers.magnetTolerance+2*L.drawers.magnetSkin}));
    t.near(d.wall,d.minimum,.001,'magnets still determine the minimum wall');
  },
  'older oversized rear walls can be fitted without losing saved geometry': async t => {
    await t.open();await t.act('newProject');await t.page.click('[data-design-kind="drawers"] > summary');await t.built();
    await t.page.locator('[data-design-kind="assembly"]').evaluate(el=>{el.open=true;});
    const result=await t.eval(()=>{
      const doc=clone(L),d=doc.drawers;
      d.magnetCount=0;d.dowelEnabled=true;d.dowelDiameter=4;d.housingRearWall=12;
      delete d.housingRearWallBase;syncDrawerDepth(d);
      const saved=normalizeDrawerSystem(doc).drawers;
      validateDrawerSystem(saved);
      updateDrawerDesign(doc=>{doc.drawers=saved;});
      return {wall:saved.housingRearWall,base:saved.housingRearWallBase,depth:saved.housingDepth};
    });
    await t.built();
    t.near(result.wall,12,.001,'older saved wall remains unchanged');
    t.near(result.base,12,.001,'unknown legacy thickness is kept as an editable minimum');
    await t.prop('drawers.housingRearWallBase',3.5);
    const adjusted=await t.eval(()=>({wall:L.drawers.housingRearWall,minimum:drawerHardwareRearMinimum(L.drawers),depth:L.drawers.housingDepth}));
    t.near(adjusted.wall,adjusted.minimum,.001,'legacy wall fits the hardware after changing its minimum');
    t.near(adjusted.depth,result.depth,.001,'legacy design preserves the selected depth');
  },
  'dowel settings validate, preserve depth, and coexist with screws': async t => {
    await t.open();await t.act('newProject');await t.page.click('[data-design-kind="drawers"] > summary');await t.built();
    await t.page.locator('[data-design-kind="assembly"]').evaluate(el=>{el.open=true;});
    const before=await t.eval(()=>L.drawers.housingDepth);
    await t.prop('drawers.dowelEnabled',true);
    t.near(await t.eval(()=>L.drawers.housingDepth),before,.001,'housing depth stays fixed');
    await t.prop('drawers.dowelDiameter',8);
    t.near(await t.eval(()=>L.drawers.dowelDiameter),6.35,.001,'slip hole cannot exceed 8 mm');
    await t.prop('drawers.jointEnabled',true);
    const result=await t.eval(()=>{
      const d=normalizeDrawerSystem(clone(L)).drawers, layout=drawerJointLayout(d,drawerDimensions(d));
      let splitError='';
      try {validateDrawerPrintability(MODEL,{...d,printer:{width:10,depth:320,height:340,margin:0,mode:'split'}});} catch(e){splitError=e.message;}
      return {d,layout,splitError,closed:MODEL.meshes.filter(m=>m.role==='housing').every(drawerMeshIsClosed)};
    });
    t.ok(result.d.dowelEnabled && result.d.jointEnabled && result.closed);
    t.eq(result.layout.features.length,16,'two screws and two separate dowels on each side');
    t.ok(result.splitError.includes('joints'));
    const exported=await t.eval(async()=>{const file=await exportDrawers('stl','all');return file&&file.blob.size;});
    t.ok(exported>84,'combined joints export');
  },
  'joint controls rebuild the housing preview': async t => {
    await t.open();await t.act('newProject');await t.page.click('[data-design-kind="drawers"] > summary');await t.built();
    await t.page.locator('[data-design-kind="assembly"]').evaluate(el=>{el.open=true;});
    await t.prop('drawers.jointEnabled',true);
    const volume=()=>t.eval(async()=>{
      const mesh=MODEL.meshes.find(m=>m.role==='housing'),solid=drawerMeshToSolid(await drawerManifold(),mesh);
      try{return solid.volume();}finally{solid.delete();}
    });
    const square=await volume();
    await t.prop('drawers.jointBlend','round');
    const blended=await volume();
    await t.prop('drawers.dowelEnabled',true);
    const doweled=await volume();
    t.ok(Math.abs(square-blended)>.01,'changing the blend rebuilds housing geometry');
    t.ok(Math.abs(doweled-blended)>.01,'enabling dowels rebuilds housing geometry');
  },
  'combined dowels and screws avoid magnets and preserve assembly depth': async t => {
    await t.open();
    const r=await t.eval(async()=>{
      const doc=drawerDefaults(),d=doc.drawers;
      Object.assign(d,{housing:'modular',columns:2,rows:1,jointEnabled:true,dowelEnabled:true,magnetCount:1,
        jointOffsetX:3,jointOffsetZ:3,dowelOffsetX:3,dowelOffsetZ:3,handle:'none',labelMode:'none',antiTipGuides:false});
      d.depthDriver='assembly';const assembly=d.assemblyDepth;
      d.drawerRearWall=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
      d.housingRearWall=Math.max(d.drawerRearWall,drawerHardwareRearMinimum(d));syncDrawerDepth(d);
      const dims=drawerDimensions(d),layout=drawerJointLayout(d,dims),magnets=drawerJointMagnetBoxes(d,dims);
      const overlaps=(a,b)=>a.x0<b.x1+d.jointSkin && a.x1+d.jointSkin>b.x0 && a.z0<b.z1+d.jointSkin && a.z1+d.jointSkin>b.z0;
      const valid=layout.features.every((f,i)=>!magnets.some(m=>overlaps(f.box,m)) && !layout.features.slice(i+1).some(g=>overlaps(f.box,g.box)));
      const model=await buildDrawerSystem(doc);
      return {assembly,after:d.assemblyDepth,valid,layout,closed:model.meshes.filter(m=>m.role==='housing').every(drawerMeshIsClosed)};
    });
    t.near(r.after,r.assembly,.001);t.ok(r.valid && r.closed);
    t.ok(r.layout.dowelOffsetX>3 && r.layout.dowelOffsetZ>3,'dowel offsets adjust to avoid collisions');
  },
  'pointed pocket blends preserve seats and produce closed housings': async t => {
    await t.open();
    const results=await t.eval(async()=>{
      const results=[];
      for (const blend of ['off','round','chamfer','fallback']) {
        const doc=drawerDefaults(),d=doc.drawers;
        Object.assign(d,{jointEnabled:true,jointBlend:blend==='fallback'?'round':blend,handle:'none',labelMode:'none',antiTipGuides:false,frontEdge:'square',autoEdges:false,outsideRadius:0,insideRadius:0});
        if(blend==='fallback') d.jointPocketLength=d.jointHeadDiameter;
        d.housingRearWall=drawerHardwareRearMinimum(d);syncDrawerDepth(d);
        const dims=drawerDimensions(d),layout=drawerJointLayout(d,dims),size=drawerJointBlendSize(d,dims,layout),model=await buildDrawerSystem(doc);
        const mesh=model.meshes.find(m=>m.role==='housing'),b=meshBounds([mesh]),engine=await drawerManifold(),solid=drawerMeshToSolid(engine,mesh);
        const sample=point=>{const cube=engine.Manifold.cube([.04,.04,.04]),box=cube.translate(point.map(v=>v-.02)),hit=solid.intersect(box);try{return hit.volume();}finally{hit.delete();box.delete();cube.delete();}};
        const offset=layout.offsetZ;
        results.push({blend,size,closed:drawerMeshIsClosed(mesh),warnings:model.warnings,
          flare:sample([b.x0+d.jointGrip+1,b.y1-.03,b.z0+offset+d.jointPocketWidth/2+.05]),
          profile:sample([b.x0+d.jointGrip+1,b.y1-size/2,b.z0+offset+d.jointPocketWidth/2+size*.32]),
          tipSide:sample([b.x0+d.jointGrip+d.jointPocketLength-.5,b.y1-.1,b.z0+offset+3]),
          seat:sample([b.x0+d.jointGrip-.2,b.y1-.2,b.z0+offset])});
        solid.delete();
      }
      return results;
    });
    for(const r of results) {
      t.ok(r.closed);
      t.ok(r.seat>0.00006,'screw head seat remains');
      if(r.blend==='fallback') {t.eq(r.size,0);t.ok(r.warnings.some(w=>w.includes('remain unblended')));}
      else if(r.blend==='off') {t.eq(r.size,0);t.ok(r.flare>0.00006 && r.tipSide<1e-8);}
      else {t.ok(r.size>0);t.ok(r.flare<1e-8 && r.tipSide>0.00006,'opening is blended and pointed: '+JSON.stringify(r));}
    }
    t.ok(results.find(r=>r.blend==='round').profile>0.00006,'rounded profile retains material at its mid-height');
    t.ok(results.find(r=>r.blend==='chamfer').profile<1e-8,'chamfer cuts a straight profile at its mid-height');
  },
  'joint placement avoids collisions and protects split exports': async t => {
    await t.open();
    const r=await t.eval(async()=>{
      const doc=drawerDefaults(),d=doc.drawers;
      Object.assign(d,{housing:'modular',columns:2,rows:2,jointEnabled:true,jointOffsetX:3,jointOffsetZ:3,
        magnetCount:1,handle:'none',labelMode:'none',antiTipGuides:false});
      d.perforation.floor='solid';d.perforation.sides='solid';
      d.drawerRearWall=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
      d.housingRearWall=Math.max(d.drawerRearWall,drawerJointRearMinimum(d));
      syncDrawerDepth(d);
      const layout=drawerJointLayout(d,drawerDimensions(d)), model=await buildDrawerSystem(doc);
      const joints=model.meshes.filter(m=>m.role==='housing').map(m=>({bounds:meshBounds([m]),closed:drawerMeshIsClosed(m)}));
      let splitError='';
      try { validateDrawerPrintability(model,{...d,printer:{width:86,depth:320,height:340,margin:0,mode:'split'}}); }
      catch(error) { splitError=error.message; }
      return {offsetX:layout.offsetX,offsetZ:layout.offsetZ,joints,splitError};
    });
    t.ok(r.offsetX>3&&r.offsetZ>3,'corner offsets grow to avoid overlapping joints');
    t.eq(r.joints.length,4);
    t.ok(r.joints.every(j=>j.closed),'each module remains closed');
    t.ok(r.splitError.includes('screw joints'),'unsafe split is rejected');
  }
};

function drawerJointRearMinimumValue(d) {
  const edge=d.frontEdge==='square'?0:Math.min(d.frontEdgeSize,d.housingWall/2);
  return Math.ceil(Math.max(d.jointHeadDiameter+d.jointSkin,d.jointInsertDiameter+3*d.jointSkin+2*edge)*100)/100;
}
