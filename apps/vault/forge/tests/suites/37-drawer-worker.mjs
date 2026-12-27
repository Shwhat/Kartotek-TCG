export const tests = {
  'worker trays match local geometry with slots, perforations and magnets': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const results = [];
      for (const variant of ['slots', 'magnets', 'no-front', 'circle', 'diamond', 'slot', 'simple', 'simple-front']) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { columns: 1, rows: 1, labelMode: 'none', handle: 'none' });
        if (variant === 'slots') {
          Object.assign(d, { slotCount: 12, autoEdges: false, insideRadius: 0, outsideRadius: 0 });
          d.perforation.floor = 'square';
          d.perforation.sides = 'square';
        } else if (variant === 'magnets') {
          d.magnetCount = 2;
        } else if (variant === 'no-front') {
          Object.assign(d, { frontOverlap: false, frontExtraWidth: 0, frontExtraHeight: 0 });
        } else if (variant.startsWith('simple')) {
          Object.assign(d, { autoEdges:false, insideRadius:0, outsideRadius:0 });
          if (variant === 'simple') Object.assign(d, { frontOverlap:false, frontExtraWidth:0, frontExtraHeight:0 });
          d.perforation.floor = 'square';
          d.perforation.sides = 'circle';
        } else {
          d.perforation.floor = variant;
          d.perforation.sides = variant;
        }
        syncDrawerDepth(d);
        const dims = drawerDimensions(d), front = d.frontOverlap || d.frontExtraWidth > 0 || d.frontExtraHeight > 0;
        const local = variant.startsWith('simple')
          ? drawerTray('drawer-1', 'Drawer 1-1', 1, dims.trayW, dims.trayD, dims.trayH, d.wall, d.floor, d.perforation)
          : drawerDetailedTray('drawer-1', 'Drawer 1-1', 1, dims.trayW, dims.trayD, dims.trayH, d.wall, d.floor, d.perforation, d);
        const expected = front ? await drawerTrimFrontWall(local, dims.trayW, dims.trayH, d.wall) : local;
        const wall = dims.housingWall;
        const ox = wall + d.clearance + (d.frontOverlap ? 0 : d.frontExtraWidth / 2);
        const oz = wall + d.clearance;
        const recessed = d.frontOverlap && d.alignFront && d.recessFront;
        const thickness = front ? d.frontThickness : 0;
        const oy = d.frontOverlap ? (recessed ? thickness : 0) - d.pullOut : d.clearance - d.pullOut + thickness;
        const positions = expected.pos.slice();
        for (let i = 0; i < positions.length; i += 3) {
          positions[i] += ox; positions[i + 1] += oy - dims.frontShift; positions[i + 2] += oz;
        }
        drawerTrayCache = null;
        let workerStarted = false;
        const OriginalWorker = window.Worker;
        window.Worker = class extends OriginalWorker {
          postMessage(input) { if (input.traySettings) workerStarted = true; return super.postMessage(input); }
        };
        let model;
        try { model = await buildDrawerSystem(doc); } finally { window.Worker = OriginalWorker; }
        const actual = model.meshes.find(mesh => mesh.role === 'tray');
        results.push({ variant, equal: actual.pos.length === positions.length && actual.idx.length === expected.idx.length &&
          actual.pos.every((value, i) => value === positions[i]) && actual.idx.every((value, i) => value === expected.idx[i]),
          perforations: actual.perforations, expectedPerforations: expected.perforations,
          skipped: actual.skippedSideHoles, expectedSkipped: expected.skippedSideHoles,
          workerStarted, topology: meshTopology(actual) });
      }
      return results;
    });
    for (const result of results) {
      t.ok(result.equal, `${result.variant}: worker output matches local printable arrays`);
      t.eq([result.perforations, result.skipped], [result.expectedPerforations, result.expectedSkipped],
        `${result.variant}: perforation metadata is unchanged`);
      t.eq([result.topology.invalid, result.topology.winding], [0, 0], `${result.variant}: tray topology remains valid`);
      t.ok(result.workerStarted, `${result.variant}: tray generation used a worker`);
    }
  },
  'worker tray trimming matches local geometry and reports invalid meshes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { slotCount: 12, autoEdges: false, insideRadius: 0, outsideRadius: 0 });
      d.perforation.floor = 'square';
      syncDrawerDepth(d);
      const dims = drawerDimensions(d);
      const tray = drawerDetailedTray('drawer-1', 'Drawer 1-1', 1, dims.trayW, dims.trayD,
        dims.trayH, d.wall, d.floor, d.perforation, d);
      const local = await drawerTrimFrontWall(tray, dims.trayW, dims.trayH, d.wall);
      const helpers = { drawerMeshIsClosed, drawerTrimFrontWall };
      const operation = ({ mesh, width, height, wall }) => drawerTrimFrontWall(mesh, width, height, wall);
      const input = { mesh: tray, width: dims.trayW, height: dims.trayH, wall: d.wall };
      const remote = await drawerGeometryWorker(helpers, operation, input);
      const failure = await drawerGeometryWorker(helpers, operation,
        { ...input, mesh: { ...tray, idx: new Uint32Array() } }).then(() => '', error => error.message);
      return {
        equal: local.pos.length === remote.pos.length && local.idx.length === remote.idx.length &&
          local.pos.every((value, i) => value === remote.pos[i]) &&
          local.idx.every((value, i) => value === remote.idx[i]),
        failure
      };
    });
    t.ok(result.equal, 'worker output is identical to the original trim');
    t.ok(result.failure.includes('not a closed mesh'), 'worker propagates invalid input errors');
  },
  'missing worker polygon library is reported': async t => {
    await t.open();
    const failure = await t.eval(async () => {
      const source = document.getElementById('clipper-source'), parent = source.parentNode, next = source.nextSibling;
      source.remove();
      try {
        return await drawerGeometryWorker({}, () => null, {}, null, true, true).then(() => '', error => error.message);
      } finally {
        parent.insertBefore(source, next);
      }
    });
    t.ok(failure.includes('could not load its polygon library'), 'missing Clipper is surfaced explicitly');
  },
  'tray worker cancellation terminates the obsolete build': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const original = window.Worker, controller = new AbortController();
      let terminated = 0;
      window.Worker = class {
        postMessage() {}
        terminate() { terminated++; }
      };
      try {
        const pending = drawerGeometryWorker({ drawerMeshIsClosed, drawerTrimFrontWall },
          ({ mesh, width, height, wall }) => drawerTrimFrontWall(mesh, width, height, wall), {}, controller.signal)
          .then(() => '', error => error.name);
        controller.abort();
        return { error: await pending, terminated };
      } finally {
        window.Worker = original;
      }
    });
    t.eq(result.error, 'AbortError');
    t.ok(result.terminated > 0, 'cancelled worker is terminated');
  },
  'cancelled tray construction does not populate the template cache': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const results = [], OriginalWorker = window.Worker;
      for (const variant of ['detailed', 'simple']) {
        const doc = drawerDefaults(), controller = new AbortController();
        Object.assign(doc.drawers, { slotCount:variant === 'detailed' ? 12 : 0, labelMode:'none', handle:'none' });
        if (variant === 'simple') Object.assign(doc.drawers, { autoEdges:false, insideRadius:0, outsideRadius:0,
          frontOverlap:false, frontExtraWidth:0, frontExtraHeight:0 });
        syncDrawerDepth(doc.drawers);
        drawerTrayCache = null;
        let terminated = 0, posted = false;
        window.Worker = class {
          postMessage(input) { posted = !!input.traySettings; }
          terminate() { terminated++; }
        };
        try {
          const pending = buildDrawerSystem(doc, {}, null, controller.signal).then(() => '', error => error.name);
          controller.abort();
          const error = await pending, cachedAfterAbort = drawerTrayCache !== null;
          window.Worker = OriginalWorker;
          const retry = await buildDrawerSystem(doc);
          results.push({ variant, error, posted, terminated, cachedAfterAbort,
            retried: retry.meshes.some(mesh => mesh.role === 'tray') && drawerTrayCache !== null });
        } finally {
          window.Worker = OriginalWorker;
          drawerTrayCache = null;
        }
      }
      return results;
    });
    for (const result of results) {
      t.eq(result.error, 'AbortError');
      t.ok(result.posted && result.terminated > 0, `the obsolete ${result.variant} tray worker is terminated`);
      t.ok(!result.cachedAfterAbort && result.retried, `${result.variant}: cancelled work is not cached and a later build succeeds`);
    }
  },
  'embedded label edits reuse only unchanged tray and shaping inputs': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, slotCount: 0 });
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 })];
      d.labels = [{ label: clone(label) }, { label: clone(label) }];
      syncDrawerDepth(d);
      const OriginalWorker = window.Worker;
      let workers = 0, trays = 0;
      window.Worker = class extends OriginalWorker {
        postMessage(input) { if (input.shapes) workers++; if (input.traySettings) trays++; return super.postMessage(input); }
      };
      const same = (left, right) => left.length === right.length && left.every((mesh, i) => {
        const other = right[i];
        return mesh.key === other.key && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      try {
        const first = await buildDrawerSystem(doc);
        d.labels[0].label.arr.rows[0].items[0].lines[0].text = 'Changed embedded label';
        let start = performance.now();
        const updated = await buildDrawerSystem(doc);
        const reusedMs = performance.now() - start;
        const reused = [workers, trays];
        d.showMagnets = !d.showMagnets;
        drawerTrayCache = null;
        drawerShapeCache = null;
        start = performance.now();
        const fresh = await buildDrawerSystem(doc);
        const freshMs = performance.now() - start;
        return { reused, invalidated: [workers, trays], reusedMs, freshMs,
          labelChanged: !same(first.meshes.filter(m => m.role === 'label'), updated.meshes.filter(m => m.role === 'label')),
          equal: same(updated.meshes, fresh.meshes),
          warnings: JSON.stringify(updated.warnings) === JSON.stringify(fresh.warnings) };
      } finally {
        window.Worker = OriginalWorker;
      }
    });
    t.eq(result.reused, [1, 1], 'embedded label content does not invalidate unrelated tray or shaping work');
    t.eq(result.invalidated, [2, 2], 'clearing both caches regenerates both components');
    t.ok(result.labelChanged && result.equal && result.warnings, 'updated printable meshes match a fresh build');
    console.log(`        embedded label update: reused ${Math.round(result.reusedMs)} ms, fresh ${Math.round(result.freshMs)} ms`);
  },
  'magnet diameter changes reuse unaffected front and handle shaping': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns:1, rows:1, magnetCount:2, labelMode:'none' });
      syncDrawerDepth(d);
      const OriginalWorker = window.Worker;
      let workers = 0;
      window.Worker = class extends OriginalWorker {
        postMessage(input) { if (input.shapes) workers++; return super.postMessage(input); }
      };
      const same = (left, right) => left.length === right.length && left.every((mesh, i) => {
        const other = right[i];
        return mesh.key === other.key && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      try {
        drawerShapeCache = null;
        const first = await buildDrawerSystem(doc);
        d.magnetDiameter += 1;
        const started = performance.now(), updated = await buildDrawerSystem(doc);
        const reusedMs = performance.now() - started, afterUpdate = workers;
        drawerShapeCache = null;
        const freshStarted = performance.now(), fresh = await buildDrawerSystem(doc);
        const freshMs = performance.now() - freshStarted, afterFresh = workers;
        const priorHousing = first.meshes.filter(mesh => mesh.role === 'housing');
        const updatedHousing = updated.meshes.filter(mesh => mesh.role === 'housing');
        Object.assign(d, { autoEdges:false, frontEdge:'round', frontEdgeSize:0.5,
          frontCornerRadius:0.5, recessFront:true, recessFrame:true });
        syncDrawerDepth(d);
        drawerShapeCache = null;
        const recessedFirst = await buildDrawerSystem(doc), beforeRecessedEdit = workers;
        d.magnetDiameter += 1;
        const recessedUpdated = await buildDrawerSystem(doc), afterRecessedEdit = workers;
        drawerShapeCache = null;
        const recessedFresh = await buildDrawerSystem(doc);
        return { afterUpdate, afterFresh, reusedMs, freshMs, housingChanged:!same(priorHousing, updatedHousing),
          equal:same(updated.meshes, fresh.meshes),
          warnings:JSON.stringify(updated.warnings) === JSON.stringify(fresh.warnings),
          recessedInvalidated:afterRecessedEdit === beforeRecessedEdit + 1,
          recessedHousingChanged:!same(recessedFirst.meshes.filter(mesh => mesh.role === 'housing'),
            recessedUpdated.meshes.filter(mesh => mesh.role === 'housing')),
          recessedEqual:same(recessedUpdated.meshes, recessedFresh.meshes) &&
            JSON.stringify(recessedUpdated.warnings) === JSON.stringify(recessedFresh.warnings) };
      } finally { window.Worker = OriginalWorker; drawerShapeCache = null; }
    });
    console.log(`        magnet diameter profile ${JSON.stringify(result)}`);
    t.eq([result.afterUpdate, result.afterFresh], [1, 2], 'only a forced miss reshapes unaffected front and handle meshes');
    t.ok(result.housingChanged && result.equal && result.warnings, 'changed magnet hosts match a fully fresh build');
    t.ok(result.recessedInvalidated && result.recessedHousingChanged && result.recessedEqual,
      'a shaped recessed housing remains a dependency and matches a fresh build');
  },
  'shaping reuses only unchanged drawer groups': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc=drawerDefaults(), d=doc.drawers;
      Object.assign(d,{columns:2,rows:2,labelMode:'none',handle:'loop'});
      syncDrawerDepth(d);
      const originalShape=drawerShapeEdges, originalWorker=drawerGeometryWorker;
      let mutate=false, local=false, submitted=[];
      drawerGeometryWorker=async (...args)=>{
        if(args[2].shapes) submitted.push(args[2].shapes.map(shape=>shape.i));
        return originalWorker(...args);
      };
      drawerShapeEdges=async (model,d,dims,shapes,signal)=>{
        if(mutate) {
          const handle=model.meshes.find(mesh=>mesh.key==='handle-2');
          for(let i=0;i<handle.pos.length;i+=3) handle.pos[i]+=0.1;
        }
        return local ? drawerShapeEdgesLocal(model,d,dims,shapes) : originalShape(model,d,dims,shapes,signal);
      };
      const same=(left,right)=>left.length===right.length && left.every((mesh,i)=>
        mesh.key===right[i].key && mesh.slot===right[i].slot &&
        mesh.pos.length===right[i].pos.length && mesh.idx.length===right[i].idx.length &&
        mesh.pos.every((value,j)=>value===right[i].pos[j]) && mesh.idx.every((value,j)=>value===right[i].idx[j]));
      try {
        drawerShapeCache=null;
        await buildDrawerSystem(doc);
        mutate=true; submitted=[];
        const updated=await buildDrawerSystem(doc), changed=submitted.slice();
        drawerShapeCache=null;
        const fresh=await buildDrawerSystem(doc);
        local=true;
        const baseline=await buildDrawerSystem(doc);
        return {changed,equal:same(updated.meshes,fresh.meshes) && same(updated.meshes,baseline.meshes),
          warnings:JSON.stringify(updated.warnings)===JSON.stringify(fresh.warnings) &&
            JSON.stringify(updated.warnings)===JSON.stringify(baseline.warnings)};
      } finally {
        drawerShapeEdges=originalShape; drawerGeometryWorker=originalWorker; drawerShapeCache=null;
      }
    });
    t.eq(result.changed,[[1]],'only the modified handle group is shaped again');
    t.ok(result.equal && result.warnings,'partial reuse matches fresh and original whole-set shaping');
  },
  'partial shaping retains warning order and rejects stale results': async t => {
    await t.open();
    const result=await t.eval(async () => {
      const original=drawerGeometryWorker, d=drawerDefaults().drawers;
      Object.assign(d,{handle:'loop',handleFillet:1});
      const shapes=[{i:0,edge:0,corner:0},{i:1,edge:0,corner:0}];
      const makeModel=()=>({meshes:shapes.map(shape=>({key:`handle-${shape.i+1}`,name:`Handle ${shape.i+1}`,
        role:'handle',pos:new Float32Array([shape.i,0,0]),idx:new Uint32Array([0])})),warnings:[]});
      let pending;
      drawerGeometryWorker=async (_helpers,_operation,input)=>input.shapes.map(shape=>({
        i:shape.i,meshes:input.meshes.filter(mesh=>mesh.key===`handle-${shape.i+1}`),warnings:[`warning ${shape.i}`]
      }));
      try {
        drawerShapeCache=null;
        await drawerShapeEdges(makeModel(),d,{},shapes);
        const updated=makeModel(); updated.meshes[1].pos[0]+=1;
        await drawerShapeEdges(updated,d,{},shapes);
        const saved=drawerShapeCache, stale=makeModel(), controller=new AbortController();
        stale.meshes[1].pos[0]+=2;
        drawerGeometryWorker=()=>new Promise(resolve=>{pending=resolve;});
        const build=drawerShapeEdges(stale,d,{},shapes,controller.signal).then(()=>'',error=>error.name);
        controller.abort();
        pending([{i:1,meshes:[stale.meshes[1]],warnings:[]}]);
        const error=await build;
        return {warnings:updated.warnings,error,cacheRetained:drawerShapeCache===saved};
      } finally { drawerGeometryWorker=original; drawerShapeCache=null; }
    });
    t.eq(result.warnings,['warning 0','warning 1'],'reused warnings retain drawer order');
    t.eq(result.error,'AbortError','an aborted partial build rejects its worker result');
    t.ok(result.cacheRetained,'an aborted partial build does not replace the cache');
  },
  'unchanged shaping inputs reuse worker output after a label edit': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, slotCount: 0 });
      d.labels = [{ labelId: 'label' }, { labelId: 'label' }];
      syncDrawerDepth(d);
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 })];
      const OriginalWorker = window.Worker;
      let workers = 0;
      window.Worker = class extends OriginalWorker {
        postMessage(input) { if (input.shapes) workers++; return super.postMessage(input); }
      };
      const shaped = model => model.meshes.filter(m => /^(front|holder|handle)-\d+$/.test(m.key) || m.role === 'housing');
      const same = (left, right) => left.length === right.length && left.every((mesh, i) => {
        const other = right[i];
        return mesh.key === other.key && mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
      });
      try {
        let start = performance.now();
        const first = await buildDrawerSystem(doc, { label });
        const firstMs = performance.now() - start;
        const updated = clone(label);
        updated.arr.rows[0].items[0].lines[0].text = 'Changed label';
        start = performance.now();
        const second = await buildDrawerSystem(doc, { label: updated });
        const reusedMs = performance.now() - start;
        const afterReuse = workers;
        const changedLabels = first.meshes.filter(m => m.role === 'label').reduce((n, m) => n + m.idx.length, 0) !==
          second.meshes.filter(m => m.role === 'label').reduce((n, m) => n + m.idx.length, 0);
        const distinctArrays = shaped(first).every((m, i) => m.pos !== shaped(second)[i].pos && m.idx !== shaped(second)[i].idx);
        d.showMagnets = !d.showMagnets;
        start = performance.now();
        const appearance = await buildDrawerSystem(doc, { label: updated });
        const appearanceMs = performance.now() - start;
        const afterAppearance = workers;
        drawerShapeCache = null;
        start = performance.now();
        const fresh = await buildDrawerSystem(doc, { label: updated });
        const freshMs = performance.now() - start;
        const afterInvalidation = workers;
        d.handleFillet *= 0.75;
        const filletChanged = await buildDrawerSystem(doc, { label: updated });
        const afterFillet = workers;
        drawerShapeCache = null;
        const filletFresh = await buildDrawerSystem(doc, { label: updated });
        const originalShape = drawerShapeEdges;
        try {
          drawerShapeEdges = async (model, ...args) => {
            const handle = model.meshes.find(m => m.role === 'handle');
            for (let i = 0; i < handle.pos.length; i += 3) handle.pos[i] += 0.1;
            return originalShape(model, ...args);
          };
          await buildDrawerSystem(doc, { label: updated });
        } finally {
          drawerShapeEdges = originalShape;
        }
        return { afterReuse, afterAppearance, afterInvalidation, afterFillet, afterMeshChange: workers, changedLabels, distinctArrays, firstMs, reusedMs, appearanceMs, freshMs,
          same: same(shaped(first), shaped(second)) && same(shaped(second), shaped(appearance)) && same(shaped(appearance), shaped(fresh)),
          filletSame: same(shaped(filletChanged), shaped(filletFresh)),
          warnings: JSON.stringify(second.warnings) === JSON.stringify(fresh.warnings) };
      } finally {
        window.Worker = OriginalWorker;
      }
    });
    t.eq([result.afterReuse, result.afterInvalidation], [1, 2], 'reuse only when all worker inputs match');
    t.eq(result.afterAppearance, 1, 'display settings do not rebuild shaping');
    t.eq(result.afterFillet, 3, 'changed fillet invalidates worker output');
    t.eq(result.afterMeshChange, 5, 'changed input mesh invalidates worker output');
    t.ok(result.filletSame, 'fillet change matches an independently shaped build');
    t.ok(result.changedLabels, 'label geometry reflects the edit');
    t.ok(result.same && result.distinctArrays && result.warnings, 'cached output matches independent worker output');
    console.log(`        label update: reused ${Math.round(result.reusedMs)} ms, fresh ${Math.round(result.freshMs)} ms`);
    console.log(`        display update: reused ${Math.round(result.appearanceMs)} ms, fresh shaping ${Math.round(result.freshMs)} ms`);
  },
  'worker preserves shaped meshes and keeps the main thread responsive': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc=drawerDefaults(), d=doc.drawers;
      Object.assign(d,{columns:2,rows:2,autoEdges:false,insideRadius:0,outsideRadius:0,
        frontEdge:'round',frontEdgeSize:0.4,frontCornerRadius:0.4,handle:'loop',handleFillet:1,labelMode:'none'});
      d.perforation.floor='solid'; d.perforation.sides='solid';
      syncDrawerDepth(d);
      let before, after, elapsed, pending;
      const original=drawerShapeEdges;
      drawerShapeEdges=async (model,d,dims,shapes,signal) => {
        before=structuredClone({model,d,dims,shapes});
        const start=performance.now();
        let finished=false;
        const timer=new Promise(resolve=>setTimeout(()=>resolve({elapsed:performance.now()-start,pending:!finished}),50));
        await original(model,d,dims,shapes,signal);
        after=structuredClone(model);
        finished=true;
        ({elapsed,pending}=await timer);
      };
      try { await buildDrawerSystem(doc); } finally { drawerShapeEdges=original; }
      await drawerShapeEdgesLocal(before.model,before.d,before.dims,before.shapes);
      const shaped=mesh=>/^(front|holder|handle)-\d+$/.test(mesh.key) || mesh.role==='housing';
      const same=(a,b)=>a.length===b.length && a.every((value,i)=>value===b[i]);
      const equal=after.meshes.filter(shaped).every((mesh,i)=>{
        const expected=before.model.meshes.filter(shaped)[i];
        return mesh.key===expected.key && same(mesh.pos,expected.pos) && same(mesh.idx,expected.idx);
      });
      return {elapsed,pending,equal,warnings:after.warnings,expectedWarnings:before.model.warnings};
    });
    t.ok(result.pending,'timer fired while the worker was still shaping geometry');
    t.ok(result.elapsed<1500,`main thread timer delayed ${result.elapsed} ms`);
    t.ok(result.equal,'worker meshes match the original main-thread algorithm exactly');
    t.eq(result.warnings,result.expectedWarnings,'worker preserves warnings');
  },
  'worker failures and cancellation are surfaced': async t => {
    await t.open();
    const result=await t.eval(async () => {
      const d=drawerDefaults().drawers;
      Object.assign(d,{handle:'loop',handleFillet:1});
      const shapes=[{i:0,edge:0,corner:0}], model={meshes:[],warnings:[]};
      const controller=new AbortController();
      const cancelled=drawerShapeEdges(model,d,{},shapes,controller.signal).then(()=>'',error=>error.name);
      controller.abort();
      const OriginalWorker=window.Worker;
      window.Worker=class {
        postMessage() { queueMicrotask(()=>this.onmessage({data:{error:'worker test failure'}})); }
        terminate() {}
      };
      try {
        const failure=await drawerShapeEdges(model,d,{},shapes).then(()=>'',error=>error.message);
        return {cancelled:await cancelled,failure};
      } finally { window.Worker=OriginalWorker; }
    });
    t.eq(result.cancelled,'AbortError');
    t.eq(result.failure,'worker test failure');
  },
  'dense perforation preparation reports main-thread cost': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns:1, rows:1, labelMode:'none', handle:'none',
        frontOverlap:false, frontExtraWidth:0, frontExtraHeight:0 });
      Object.assign(d.perforation, { floor:'square', sides:'square', w:2.5, h:2.5, cx:4, cy:4, stagger:false });
      syncDrawerDepth(d);
      validateDrawerSystem(d);
      const dims = drawerDimensions(d), samples = [];
      for (let i=0; i<3; i++) {
        const start = performance.now();
        const holes = drawerDetailedHoles(dims.trayW,dims.trayD,dims.trayH,d.wall,d.floor,d.perforation,d);
        samples.push({ ms:performance.now()-start, floor:holes.floor.length, sides:holes.sides.length });
      }
      drawerTrayCache = null;
      let done = false;
      const start = performance.now();
      const timer = new Promise(resolve => setTimeout(() => resolve({ delay:performance.now()-start, pending:!done }), 0));
      const model = await buildDrawerSystem(doc);
      done = true;
      const input = await timer, tray = model.meshes.find(mesh => mesh.role === 'tray');
      const total = performance.now()-start;
      Object.assign(d, { autoEdges:false, insideRadius:0, outsideRadius:0 });
      drawerTrayCache = null;
      done = false;
      const simpleStart = performance.now();
      const simpleTimer = new Promise(resolve => setTimeout(() => resolve({ delay:performance.now()-simpleStart, pending:!done }), 0));
      const simpleModel = await buildDrawerSystem(doc);
      done = true;
      const simpleInput = await simpleTimer, simpleTray = simpleModel.meshes.find(mesh => mesh.role === 'tray');
      return { samples, input, total, perforations:tray.perforations, simpleInput,
        simpleTotal:performance.now()-simpleStart, simplePerforations:simpleTray.perforations };
    });
    t.ok(result.samples.every(sample => sample.floor > 0 && sample.sides > 0), 'both dense patterns contain holes');
    t.ok(result.samples.every(sample => sample.floor === result.samples[0].floor && sample.sides === result.samples[0].sides),
      'repeated preparation produces consistent hole counts');
    t.ok(result.input.pending, 'input timer runs while the dense tray is being built');
    t.eq(result.perforations.floor, result.samples[0].floor, 'worker retains the prepared floor holes');
    t.ok(result.simpleInput.pending, 'input timer runs while the dense simple tray is being built');
    t.eq(result.simplePerforations.floor, result.samples[0].floor, 'simple worker retains the prepared floor holes');
    console.log(`        dense perforation preparation ${JSON.stringify(result)}`);
  },
  'large drawer rebuild allows input while geometry is being shaped': async t => {
    await t.open();
    const result=await t.eval(async () => {
      const doc=drawerDefaults(),d=doc.drawers;
      Object.assign(d,{columns:4,rows:4,autoEdges:false,insideRadius:0,outsideRadius:0,
        frontEdge:'square',frontCornerRadius:0,handle:'loop',handleFillet:2,labelMode:'none',
        slotCount:27,antiTipGuides:false});
      d.perforation.floor='square'; d.perforation.sides='solid';
      syncDrawerDepth(d);
      let done=false;
      const worker=drawerGeometryWorker, housing=drawerHousing, curved=drawerCurvedPull, shape=drawerShapeEdges;
      const durations={trayWorker:0,trim:0,housing:0,handles:0,beforeWorker:0};
      drawerGeometryWorker=async (...args)=>{ const start=performance.now(); try { return await worker(...args); } finally { if (args[2].traySettings) durations.trayWorker+=performance.now()-start; else if (args[2].mesh) durations.trim+=performance.now()-start; } };
      drawerHousing=(...args)=>{ const start=performance.now(); try { return housing(...args); } finally { durations.housing+=performance.now()-start; } };
      drawerCurvedPull=(...args)=>{ const start=performance.now(); try { return curved(...args); } finally { durations.handles+=performance.now()-start; } };
      const start=performance.now();
      drawerShapeEdges=async (...args)=>{ durations.beforeWorker=performance.now()-start; return shape(...args); };
      const input=new Promise(resolve=>setTimeout(()=>resolve(performance.now()-start),0));
      let last=start, maxGap=0;
      const interval=setInterval(()=>{ const now=performance.now(); maxGap=Math.max(maxGap,now-last); last=now; },10);
      const timer=new Promise(resolve=>setTimeout(()=>resolve({delay:performance.now()-start,pending:!done}),150));
      try {
        await buildDrawerSystem(doc);
        done=true;
        return {...await timer,input:await input,total:performance.now()-start,maxGap,durations};
      } finally {
        clearInterval(interval);
        drawerGeometryWorker=worker; drawerHousing=housing; drawerCurvedPull=curved; drawerShapeEdges=shape;
      }
    });
    t.ok(result.pending,'input timer ran before the build finished');
    t.ok(result.delay<2500,`150 ms input timer was delayed to ${Math.round(result.delay)} ms`);
    console.log(`        4x4 input timer ${Math.round(result.input)} ms; max 10 ms timer gap ${Math.round(result.maxGap)} ms; 150 ms timer ${Math.round(result.delay)} ms; total ${Math.round(result.total)} ms; stages ${JSON.stringify(result.durations)}`);
  },
  'new preview cancels obsolete shaping and retains the latest model': async t => {
    await t.open(); await t.act('newDrawers');
    await t.eval(() => {
      const original=drawerShapeEdges;
      window.workerBuilds={started:0,cancelled:0,finished:[]};
      drawerShapeEdges=async (model,d,dims,shapes,signal) => {
        window.workerBuilds.started++;
        try {
          await original(model,d,dims,shapes,signal);
          window.workerBuilds.finished.push(d.handleFillet);
        } catch(error) {
          if(error.name==='AbortError') window.workerBuilds.cancelled++;
          throw error;
        }
      };
      Object.assign(L.drawers,{columns:2,rows:2,autoEdges:false,handle:'loop',handleFillet:1});
      scheduleBuild();
    });
    await t.page.waitForFunction(()=>window.workerBuilds.started>0);
    await t.eval(()=>{ L.drawers.handleFillet=1.5; scheduleBuild(); });
    await t.built();
    const result=await t.eval(()=>({ ...window.workerBuilds, error:BUILD_ERR, fillet:L.drawers.handleFillet }));
    t.ok(result.cancelled>0,'obsolete worker was cancelled');
    t.eq(result.finished,[1.5],'only the latest worker completed');
    t.eq([result.error,result.fillet],['',1.5]);
  },
  'an interrupted export does not use a stale preview': async t => {
    await t.open(); await t.act('newDrawers');
    await t.eval(() => {
      const original=drawerShapeEdges;
      window.exportShapeStarted=false;
      drawerShapeEdges=async (...args)=>{ window.exportShapeStarted=true; return original(...args); };
      Object.assign(L.drawers,{columns:2,rows:2,autoEdges:false,handle:'loop',handleFillet:1});
      scheduleBuild();
      window.interruptedExport=exportDrawers('svg');
    });
    await t.page.waitForFunction(()=>window.exportShapeStarted);
    const result=await t.eval(async ()=>{
      L.drawers.handleFillet=1.5;
      scheduleBuild();
      return await window.interruptedExport;
    });
    t.eq(result,null,'export does not download the obsolete model');
    await t.built();
  }
};
