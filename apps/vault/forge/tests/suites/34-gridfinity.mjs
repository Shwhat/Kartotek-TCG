export const tests = {
  'Gridfinity sockets and feet are independent, centered and printable': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const out = [];
      for (const housing of ['single','modular']) for (const top of [false,true]) for (const bottom of [false,true]) {
        const doc=drawerDefaults(), d=doc.drawers;
        Object.assign(d,{housing,columns:1,rows:housing==='modular'?2:1,connectors:false,antiTipGuides:false,
          gridfinityTop:top,gridfinityBottom:bottom,handle:'none',labelMode:'none',autoEdges:false,
          frontEdge:'square',outsideRadius:0,insideRadius:0,housingDepth:90});
        d.perforation.floor='solid'; d.perforation.sides='solid'; syncDrawerDepth(d);
        const dims=drawerDimensions(d), model=await buildDrawerSystem(doc);
        const shells=model.meshes.filter(m=>m.role==='housing'), shell=shells[0], b=meshBounds([shell]);
        const cx=dims.moduleW/2-21, cy=dims.moduleD/2-21;
        const cast=(origin,direction) => {
          const geometry=new THREE.BufferGeometry();
          geometry.setAttribute('position',new THREE.BufferAttribute(shell.pos,3)); geometry.setIndex(new THREE.BufferAttribute(shell.idx,1));
          const object=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
          const point=new THREE.Raycaster(new THREE.Vector3(...origin),new THREE.Vector3(...direction)).intersectObject(object)[0]?.point;
          geometry.dispose(); object.material.dispose(); return point && [point.x,point.y,point.z];
        };
        const z0=0, z1=dims.moduleH;
        const foot=bottom ? [z0-4.35,z0-3,z0-1.075].map(z=>cast([cx,cy,z],[1,0,0])[0]-cx) : [];
        const socket=top ? [z1+1.15,z1+2,z1+4.375].map(z=>cast([cx,cy,z],[1,0,0])[0]-cx) : [];
        const floor=top ? cast([cx,cy,z1+6],[0,0,-1])[2] : null;
        const bytes=stlBinary([drawerPrintMesh(shell)]);
        let overlap=0;
        if (shells.length>1) {
          const engine=await drawerManifold(), a=drawerMeshToSolid(engine,shells[0]), other=drawerMeshToSolid(engine,shells[1]);
          const intersection=a.intersect(other);
          overlap=intersection.volume(); intersection.delete(); other.delete(); a.delete();
        }
        out.push({housing,top,bottom,foot,socket,floor,closed:shells.every(drawerMeshIsClosed),
          bounds:[b.z0,b.z1], outside:dims.outsideH, actual:meshBounds(shells).z1-meshBounds(shells).z0,
          print:bytes.length>84, overlap, step:housing==='modular'?meshBounds([shells[1]]).z0-b.z0:null, moduleStep:dims.moduleStep, moduleH:dims.moduleH});
      }
      return out;
    });
    for (const r of results) {
      const name=[r.housing,r.top,r.bottom].join('/');
      t.ok(r.closed && r.print,name+' closed and exportable');
      t.near(r.bounds[0],r.bottom?-4.75:0,.001,name+' bottom');
      t.near(r.bounds[1],r.moduleH+(r.top?5.45:0),.002,name+' top');
      t.near(r.actual,r.outside,.002,name+' outside height');
      t.near(r.overlap,0,.001,name+' modules do not collide');
      if (r.step !== null) t.near(r.step,r.moduleStep,.002,name+' module spacing');
      if (r.bottom) [18.2,18.6,19.675].forEach((value,i)=>t.near(r.foot[i],value,.02,name+' foot profile'));
      if (r.top) {
        [18.5,18.85,19.925].forEach((value,i)=>t.near(r.socket[i],value,.02,name+' socket profile'));
        t.near(r.floor,r.bounds[1]-4.65,.002,name+' socket floor');
      }
    }
  },
  'Gridfinity settings persist, undo, and validate minimum size': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.gridfinityTop',true); await t.prop('drawers.gridfinityBottom',true);
    t.eq(await t.eval(()=>[L.drawers.gridfinityTop,L.drawers.gridfinityBottom]),[true,true]);
    await t.act('undo'); t.eq(await t.eval(()=>[L.drawers.gridfinityTop,L.drawers.gridfinityBottom]),[true,false]);
    await t.act('redo');
    await t.menu('export', 'saveProject'); await t.page.selectOption('#dlg [name=location]','project'); await t.confirm();
    await t.page.waitForFunction(()=>SAVED.labels.some(item=>item.label.kind==='project'));
    await t.eval(()=>{const item=SAVED.labels.find(item=>item.label.kind==='project');openProject(item.label,item.id);}); await t.built();
    const state=await t.eval(()=>{
      const saved=normalizeDrawerSystem(JSON.parse(JSON.stringify(L))), old=drawerDefaults();
      delete old.drawers.gridfinityTop; delete old.drawers.gridfinityBottom;
      const restored=normalizeDrawerSystem(old);
      const small=drawerDefaults().drawers;
      Object.assign(small,{objectSizing:false,width:10,depth:10,gridfinityBottom:true});
      try { validateDrawerSystem(small); return {saved:saved.drawers,old:restored.drawers,error:''}; }
      catch(e) { return {saved:saved.drawers,old:restored.drawers,error:e.message}; }
    });
    t.eq([state.saved.gridfinityTop,state.saved.gridfinityBottom],[true,true]);
    t.eq([state.old.gridfinityTop,state.old.gridfinityBottom],[false,false]);
    t.ok(state.error.includes('42 mm'),'small housing is rejected');
  },
  'Gridfinity works with rounded housing and magnets and refuses unsafe splitting': async t => {
    await t.open();
    const result=await t.eval(async()=>{
      const doc=drawerDefaults(), d=doc.drawers;
      Object.assign(d,{columns:1,rows:1,gridfinityTop:true,gridfinityBottom:true,magnetCount:1,
        labelMode:'none',handle:'none',frontEdge:'round',frontEdgeSize:1,housingDepth:90});
      syncDrawerDepth(d);
      const model=await buildDrawerSystem(doc), shell=model.meshes.find(m=>m.role==='housing');
      d.magnetCount=0; syncDrawerDepth(d);
      Object.assign(d.printer,{width:50,depth:50,height:50,margin:0,mode:'split'});
      try { await buildDrawerSystem(doc); return {closed:drawerMeshIsClosed(shell),error:''}; }
      catch(e) { return {closed:drawerMeshIsClosed(shell),error:e.message}; }
    });
    t.ok(result.closed,'housing with magnet cavities remains closed');
    t.ok(result.error.includes('Gridfinity features'),'unsafe housing splitting is rejected');
  },
  'Gridfinity preserves stop tracks and side joints but rejects vertical joints': async t => {
    await t.open();
    const result=await t.eval(async()=>{
      const doc=drawerDefaults(), d=doc.drawers;
      Object.assign(d,{columns:1,rows:1,housing:'modular',gridfinityTop:true,gridfinityBottom:true,
        stopEnabled:true,jointEnabled:true,jointTop:'none',jointBottom:'none',
        handle:'none',labelMode:'none',frontEdge:'square',autoEdges:false,outsideRadius:0,insideRadius:0});
      d.perforation.floor='solid'; d.perforation.sides='solid';
      d.housingRearWall=drawerJointRearMinimum(d); syncDrawerDepth(d);
      const dims=drawerDimensions(d), layout=drawerJointLayout(d,dims), model=await buildDrawerSystem(doc);
      const shell=model.meshes.find(m=>m.role==='housing'), peg=model.meshes.find(m=>m.role==='stop-peg');
      const engine=await drawerManifold(), solid=drawerMeshToSolid(engine,shell), pin=drawerMeshToSolid(engine,peg);
      const moved=pin.translate([0,-drawerStopLayout(d,dims).maxOpening-0.5,0]), hit=solid.intersect(moved);
      const contact=hit.volume();
      const y=dims.moduleD-(d.housingRearWall-d.jointSkin)/2;
      const cube=engine.Manifold.cube([.1,.1,.1]), sample=cube.translate([.95,y-.05,layout.offsetZ-.05]);
      const joint=solid.intersect(sample), jointVolume=joint.volume();
      joint.delete(); sample.delete(); cube.delete(); hit.delete(); moved.delete(); pin.delete(); solid.delete();
      const errors=[];
      for (const patch of [{jointTop:'insert'},{jointTop:'none',jointBottom:'slot'},
        {jointBottom:'none',dowelEnabled:true,dowelTop:'press',dowelBottom:'none'}]) {
        Object.assign(d,patch);
        d.housingRearWall=Math.max(d.housingRearWall,drawerHardwareRearMinimum(d));
        try { validateDrawerSystem(d); errors.push(''); } catch(e) { errors.push(e.message); }
      }
      return {closed:drawerMeshIsClosed(shell),contact,jointVolume,errors};
    });
    t.ok(result.closed && result.contact>0,'combined housing remains closed and stop pegs contact their tracks');
    t.near(result.jointVolume,0,.00001,'side screw bore remains open');
    t.ok(result.errors.every(error=>error.includes('top or bottom screw or dowel joints')),'vertical joints are rejected');
  }
};
