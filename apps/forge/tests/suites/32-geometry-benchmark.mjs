export const tests = {
  'profile isolated geometry worker startup': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const samples = [];
      for (let i = 0; i < 5; i++) {
        const start = performance.now();
        await drawerGeometryWorker({}, async () => true, {}, null);
        const empty = performance.now() - start;
        const initialized = performance.now();
        await drawerGeometryWorker({}, async () => { await drawerManifold(); return true; }, {}, null);
        samples.push({ empty, initialized:performance.now() - initialized });
      }
      return samples;
    });
    console.log('        WORKER_STARTUP_PROBE ' + JSON.stringify(report));
    t.ok(report.every(sample => Number.isFinite(sample.empty) && Number.isFinite(sample.initialized)),
      'worker startup and engine initialization timings are available');
  },
  'profile handle shaping engine calls': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const engine = await drawerManifold(), originalShape = drawerShapeEdges;
      const timing = {}, restored = [];
      let shapeMs = 0;
      const instrument = (object, method, label) => {
        const original = object[method];
        if (typeof original !== 'function') throw new Error(`Missing engine operation ${label}.`);
        object[method] = function(...args) {
          const started = performance.now();
          try { return original.apply(this, args); }
          finally {
            const entry = timing[label] || (timing[label] = { calls:0, ms:0 });
            entry.calls++;
            entry.ms += performance.now() - started;
          }
        };
        restored.push(() => { object[method] = original; });
      };
      const doc = drawerDefaults();
      Object.assign(doc.drawers, { columns:1, rows:1, labelMode:'none', handle:'loop', autoEdges:false,
        frontEdge:'square', frontCornerRadius:0, handleFillet:2 });
      syncDrawerDepth(doc.drawers);
      const sampleSolid = engine.Manifold.cube([1, 1, 1]), sampleSection = sampleSolid.slice(0.5);
      const solidPrototype = Object.getPrototypeOf(sampleSolid), sectionPrototype = Object.getPrototypeOf(sampleSection);
      sampleSection.delete(); sampleSolid.delete();
      try {
        drawerShapeEdges = async (model, d, dims, shapes) => {
          try {
            for (const method of ['hull', 'union']) instrument(engine.Manifold, method, `Manifold.${method}`);
            for (const method of ['slice', 'rotate', 'intersect', 'add', 'getMesh', 'status'])
              instrument(solidPrototype, method, `solid.${method}`);
            for (const method of ['decompose', 'hull', 'offset', 'toPolygons'])
              instrument(sectionPrototype, method, `section.${method}`);
            const started = performance.now();
            try { await drawerShapeEdgesLocal(model, d, dims, shapes); }
            finally { shapeMs = performance.now() - started; }
          } finally { restored.splice(0).reverse().forEach(restore => restore()); }
        };
        const started = performance.now(), model = await buildDrawerSystem(doc);
        return { totalMs:performance.now() - started, shapeMs, timing,
          triangles:meshStats(model.meshes).tris };
      } finally {
        drawerShapeEdges = originalShape;
        restored.reverse().forEach(restore => restore());
      }
    });
    console.log('        SHAPING_ENGINE_CALLS ' + JSON.stringify(report));
    t.ok(report.triangles > 0 && report.timing['solid.getMesh']?.calls > 0,
      'the sample generated meshes and measured engine evaluation');
  },
  'compare grouped handle fillet union': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const engine = await drawerManifold(), originalShape = drawerShapeEdges, originalUnion = engine.Manifold.union;
      const doc = drawerDefaults(), samples = [];
      Object.assign(doc.drawers, { columns:1, rows:1, labelMode:'none', handle:'loop', autoEdges:false,
        frontEdge:'square', frontCornerRadius:0, handleFillet:2 });
      syncDrawerDepth(doc.drawers);
      const run = async grouped => {
        let shapeMs = 0, groupCount = 0;
        drawerShapeEdges = async (model, d, dims, shapes) => {
          if (grouped) engine.Manifold.union = solids => {
            if (solids.length < 4) return originalUnion(solids);
            groupCount++;
            const left = originalUnion(solids.filter((_, i) => i % 2 === 0));
            const right = originalUnion(solids.filter((_, i) => i % 2 === 1));
            try { return originalUnion([left, right]); }
            finally { left.delete(); right.delete(); }
          };
          const started = performance.now();
          try { await drawerShapeEdgesLocal(model, d, dims, shapes); }
          finally { shapeMs = performance.now() - started; engine.Manifold.union = originalUnion; }
        };
        const model = await buildDrawerSystem(doc);
        return { mesh:model.meshes.find(mesh => mesh.key === 'handle-1'), shapeMs, groupCount };
      };
      try {
        for (let i = 0; i < 3; i++) {
          let baseline, grouped;
          if (i % 2) { grouped = await run(true); baseline = await run(false); }
          else { baseline = await run(false); grouped = await run(true); }
          const a = drawerMeshToSolid(engine, baseline.mesh), b = drawerMeshToSolid(engine, grouped.mesh);
          const missing = a.subtract(b), added = b.subtract(a);
          try {
            const same = baseline.mesh.pos.length === grouped.mesh.pos.length &&
              baseline.mesh.idx.length === grouped.mesh.idx.length &&
              baseline.mesh.pos.every((value, j) => Object.is(value, grouped.mesh.pos[j])) &&
              baseline.mesh.idx.every((value, j) => value === grouped.mesh.idx[j]);
            samples.push({ baselineMs:baseline.shapeMs, groupedMs:grouped.shapeMs, groups:grouped.groupCount,
              same, baselineTriangles:baseline.mesh.idx.length / 3, groupedTriangles:grouped.mesh.idx.length / 3,
              topology:[meshTopology(baseline.mesh), meshTopology(grouped.mesh)],
              status:[a.status(), b.status(), missing.status(), added.status()],
              missing:missing.volume(), added:added.volume() });
          } finally { missing.delete(); added.delete(); a.delete(); b.delete(); }
        }
      } finally { drawerShapeEdges = originalShape; engine.Manifold.union = originalUnion; }
      return samples;
    });
    console.log('        GROUPED_FILLET_UNION_EXPERIMENT ' + JSON.stringify(report));
    t.ok(report.every(sample => sample.groups === 1), 'each candidate grouped the handle fillet layers');
  },
  'compare whole-foot fillet hulls': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const e = await drawerManifold(), M = e.Manifold, originalShape = drawerShapeEdges;
      const doc = drawerDefaults();
      Object.assign(doc.drawers, { columns:1, rows:1, labelMode:'none', handle:'loop', autoEdges:false,
        frontEdge:'square', frontCornerRadius:0, handleFillet:2 });
      syncDrawerDepth(doc.drawers);
      const run = async candidate => {
        let shapeMs = 0;
        drawerShapeEdges = async (model, d, dims, shapes) => {
          const started = performance.now();
          if (!candidate) { await drawerShapeEdgesLocal(model, d, dims, shapes); shapeMs = performance.now() - started; return; }
          const s = shapes[0], fillet = d.handleFillet, temp = [], keep = item => { temp.push(item); return item; };
          try {
            const flat = drawerFrontRing(s, s.edge);
            const clip = keep(M.hull([...flat.map(([x,z]) => [x,s.yf-fillet-1,z]), ...flat.map(([x,z]) => [x,s.yf+0.05,z])]));
            const mesh = model.meshes.find(item => item.key === 'handle-1');
            const solid = keep(drawerMeshToSolid(e, mesh)), turned = keep(solid.rotate([90,0,0])), sections = [];
            for (let k = 0; k <= 16; k++) {
              const t = fillet * k / 16, offset = fillet - Math.sqrt(Math.max(0, fillet * fillet - (fillet - t) ** 2));
              const section = keep(turned.slice(s.yf - t)), rings = [];
              for (const part of section.decompose()) {
                keep(part);
                if (part.area() < 1e-6) continue;
                const hull = keep(part.hull()), outline = offset > 1e-6 ? keep(hull.offset(offset, 'Round', 2, 48)) : hull;
                rings.push(outline.toPolygons()[0].map(([x,y]) => [x,s.yf-t,-y]));
              }
              rings.sort((a,b) => a.reduce((sum,p) => sum+p[0], 0) / a.length - b.reduce((sum,p) => sum+p[0], 0) / b.length);
              sections.push(rings);
            }
            if (sections.some(rings => rings.length !== sections[0].length)) throw new Error('Fillet section counts differ.');
            const feet = sections[0].map((first, i) => keep(M.hull(
              first.map(([x,y,z]) => [x,y+0.05,z]).concat(...sections.map(rings => rings[i])))));
            drawerSolidToMesh(mesh, keep(solid.add(keep(keep(M.union(feet)).intersect(clip)))));
          } finally { temp.reverse().forEach(item => item.delete()); shapeMs = performance.now() - started; }
        };
        const model = await buildDrawerSystem(doc);
        return { mesh:model.meshes.find(mesh => mesh.key === 'handle-1'), shapeMs };
      };
      try {
        const baseline = await run(false), candidate = await run(true);
        const a = drawerMeshToSolid(e, baseline.mesh), b = drawerMeshToSolid(e, candidate.mesh);
        const missing = a.subtract(b), added = b.subtract(a);
        try {
          return { baselineMs:baseline.shapeMs, candidateMs:candidate.shapeMs,
            baselineTriangles:baseline.mesh.idx.length / 3, candidateTriangles:candidate.mesh.idx.length / 3,
            topology:[meshTopology(baseline.mesh), meshTopology(candidate.mesh)],
            status:[a.status(), b.status(), missing.status(), added.status()],
            missing:missing.volume(), added:added.volume() };
        } finally { missing.delete(); added.delete(); a.delete(); b.delete(); }
      } finally { drawerShapeEdges = originalShape; }
    });
    console.log('        WHOLE_FOOT_HULL_EXPERIMENT ' + JSON.stringify(report));
    t.ok(report.status.every(status => status === 'NoError'), 'the sampled solids support a difference comparison');
  },
  'label text edits profile repeated ring construction': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const label = newLabel();
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const original = ringTree, report = [];
      try {
        for (const text of ['Example label', 'Another label', 'Third label']) {
          const seen = new Set(), seenPaths = new WeakSet(), calls = [];
          let phase = 'build';
          ringTree = paths => {
            const keyStart = performance.now(), key = JSON.stringify(paths), keyMs = performance.now() - keyStart;
            const repeated = seen.has(key), sameObject = seenPaths.has(paths);
            seen.add(key);
            seenPaths.add(paths);
            const start = performance.now(), result = original(paths);
            calls.push({ phase, repeated, sameObject, keyMs, ms:performance.now() - start });
            return result;
          };
          label.arr.rows[1].items[0].lines[0].text = text;
          const model = await buildLabel(label);
          phase = 'mesh';
          const meshes = partMeshes(model);
          report.push({ calls, triangles:meshStats(meshes).tris });
        }
      } finally { ringTree = original; }
      return report;
    });
    t.ok(report.every(sample => sample.calls.length && sample.triangles > 0),
      'text samples produced measurable ring construction and printable meshes');
    console.log('        LABEL_RING_CONSTRUCTION_AUDIT ' + JSON.stringify(report));
  },
  'label text edits profile repeated polygon operations': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const label = newLabel();
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const original = clip;
      const seen = new Map(), report = [];
      let calls;
      const profile = (...args) => {
        const name = args[0] === CL.ClipType.ctUnion ? 'union' :
          args[0] === CL.ClipType.ctDifference ? 'diff' : 'inter';
        const keyStart = performance.now(), key = JSON.stringify(args), keyMs = performance.now() - keyStart;
        const previous = seen.get(name + key);
        const start = performance.now(), result = original(...args), ms = performance.now() - start;
        calls.push({ name, repeated:previous !== undefined, keyMs, ms, paths:result.length });
        seen.set(name + key, true);
        return result;
      };
      try {
        clip = profile;
        for (const text of ['Example label', 'Another label', 'Third label']) {
          calls = [];
          label.arr.rows[1].items[0].lines[0].text = text;
          const start = performance.now(), model = await buildLabel(label), ms = performance.now() - start;
          report.push({ ms, calls, parts:model.parts.length });
        }
      } finally { clip = original; }
      return report;
    });
    t.ok(report.every(sample => sample.parts > 0 && sample.calls.length),
      'text edits generated measurable polygon operations');
    console.log('        LABEL_POLYGON_REUSE_AUDIT ' + JSON.stringify(report));
  },
  'repeated divider preview reports buffer use': async t => {
    await t.open(); await t.act('newDrawers');
    const report = await t.eval(async () => {
      const doc=drawerDefaults(), d=doc.drawers, divider=newDivider();
      Object.assign(d,{columns:2,rows:2,slotCount:1,labelMode:'none',handle:'none'});
      syncDrawerDepth(d);
      divider.arr.rows=[row({t:'text',lines:[{src:'custom',text:'Example divider'}],slot:2})];
      const model=await buildDrawerSystem(doc,{},divider);
      const previous={doc:VIEW_DOC,model:VIEW_MODEL,meshes:VIEW_MESHES};
      try {
        VIEW_DOC=doc; VIEW_MODEL=model; VIEW_MESHES=drawerPreviewMeshes(model,d);
        const start=performance.now(); draw3D(); const drawMs=performance.now()-start;
        const parts=V3.group.children.filter(child=>child.userData.key.startsWith('divider-'));
        const geometries=new Set(parts.map(part=>part.geometry));
        let bytes=0;
        for(const geometry of geometries) {
          for(const attribute of Object.values(geometry.attributes)) bytes+=attribute.array.byteLength;
          if(geometry.index) bytes+=geometry.index.array.byteLength;
        }
        return {parts:parts.length,geometries:geometries.size,bytes,drawMs,
          printable:model.meshes.filter(mesh=>mesh.role==='divider').length};
      } finally { VIEW_DOC=previous.doc; VIEW_MODEL=previous.model; VIEW_MESHES=previous.meshes; draw3D(); }
    });
    t.ok(report.parts > 0 && report.geometries > 0 && report.bytes > 0 && report.printable > 0,
      'repeated dividers produce measurable preview and printable meshes');
    console.log('        DIVIDER_PREVIEW_BUFFER_BENCHMARK ' + JSON.stringify(report));
  },
  'label text edits compare scoped ring reuse': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const label = newLabel();
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const original = ringTree, originalClean = CL.Clipper.CleanPolygons, report = [];
      let cleanCalls = 0;
      CL.Clipper.CleanPolygons = (...args) => { cleanCalls++; return originalClean(...args); };
      try {
        for (const [index, text] of ['Example label', 'Another label', 'Third label'].entries()) {
          label.arr.rows[1].items[0].lines[0].text = text;
          let fresh, reused, freshWarnings, reusedWarnings, freshCalls, reuseCalls;
          const baseline = async () => {
            textBlockCache.clear();
            symbolShapeCache.clear();
            ringTree = paths => original(paths);
            cleanCalls = 0;
            const start = performance.now();
            try {
              const model = await buildLabel(label);
              fresh = partMeshes(model);
              freshWarnings = model.warnings;
              freshCalls = cleanCalls;
            } finally { ringTree = original; }
            return performance.now() - start;
          };
          const candidate = async () => {
            textBlockCache.clear();
            symbolShapeCache.clear();
            cleanCalls = 0;
            const start = performance.now();
            try {
              const model = await buildLabel(label);
              reused = partMeshes(model);
              reusedWarnings = model.warnings;
              reuseCalls = cleanCalls;
            }
            finally { ringTree = original; }
            return performance.now() - start;
          };
          let freshMs, reuseMs;
          if (index % 2) { reuseMs = await candidate(); freshMs = await baseline(); }
          else { freshMs = await baseline(); reuseMs = await candidate(); }
          const equal = fresh.length === reused.length && fresh.every((mesh, i) => {
            const other = reused[i];
            return mesh.key === other.key && mesh.slot === other.slot && mesh.name === other.name &&
              mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
              mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
              mesh.idx.every((value, j) => value === other.idx[j]);
          });
          report.push({ freshMs, reuseMs, hits:freshCalls - reuseCalls,
            equal:equal && JSON.stringify(freshWarnings) === JSON.stringify(reusedWarnings) });
        }
      } finally { ringTree = original; CL.Clipper.CleanPolygons = originalClean; }
      return report;
    });
    console.log('        LABEL_RING_REUSE_BENCHMARK ' + JSON.stringify(report));
    t.ok(report.every(sample => sample.equal && sample.hits > 0),
      'scoped reuse preserves printable meshes and warnings in the samples');
  },
  'repeated text edits profile a bounded part meshing cache': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const label = newLabel();
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      clearPreviewPartMeshCache();
      const samples = [];
      const same = (left, right) => left.length === right.length && left.every((mesh, i) => {
        const other = right[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      for (const [index, text] of ['Example label', 'Another label', 'Example label', 'Another label',
        'Third label', 'Fourth label', 'Fifth label'].entries()) {
        label.arr.rows[1].items[0].lines[0].text = text;
        const model = await buildLabel(label), freshWarnings = model.warnings.slice(), cachedWarnings = model.warnings.slice();
        let fresh, reused, hits;
        const baseline = () => {
          const started = performance.now();
          fresh = partMeshes({ parts:model.parts, warnings:freshWarnings });
          return performance.now() - started;
        };
        const candidate = () => {
          hits = model.parts.filter(part => previewPartMeshCache.has(previewPartMeshKey(part))).map(part => part.key);
          const started = performance.now();
          reused = partMeshes({ parts:model.parts, warnings:cachedWarnings }, true);
          return performance.now() - started;
        };
        let baselineMs, candidateMs;
        if (index % 2) { candidateMs = candidate(); baselineMs = baseline(); }
        else { baselineMs = baseline(); candidateMs = candidate(); }
        samples.push({ baselineMs, candidateMs, hits, cacheSize:previewPartMeshCache.size,
          equal:same(fresh, reused) && JSON.stringify(freshWarnings) === JSON.stringify(cachedWarnings) });
      }
      clearPreviewPartMeshCache();
      return samples;
    });
    t.ok(report.every(sample => sample.equal), 'candidate meshes and warnings match fresh output');
    t.ok(report[2].hits.includes('base') && report[2].hits.includes('text'),
      'returning to a previous text retains its matching host and text');
    console.log('        LABEL_PART_MESH_CACHE_BENCHMARK ' + JSON.stringify(report));
  },
  'label text input reports preview buffer reuse frame opportunities': async t => {
    await t.open();
    await t.pickSet('NEO');
    await t.eval(() => {
      L.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      const originalReuse = reuseMatchingLabelMeshes, originalDraw = draw3D,
        originalPreview = buildPreviewLabel, originalBuild = buildLabel, originalMeshes = partMeshes;
      window.textInputBenchmark = { force:false, start:null, target:null, samples:[] };
      reuseMatchingLabelMeshes = (meshes, previous) => window.textInputBenchmark.force
        ? meshes : originalReuse(meshes, previous);
      buildPreviewLabel = async (...args) => {
        const bench = window.textInputBenchmark;
        if (bench.start !== null) bench.beforePreviewMs = performance.now() - bench.start;
        return originalPreview(...args);
      };
      buildLabel = async (...args) => {
        const started = performance.now(), model = await originalBuild(...args);
        if (window.textInputBenchmark.start !== null) window.textInputBenchmark.buildMs = performance.now() - started;
        return model;
      };
      partMeshes = (...args) => {
        const started = performance.now(), meshes = originalMeshes(...args);
        if (window.textInputBenchmark.start !== null) window.textInputBenchmark.meshMs = performance.now() - started;
        return meshes;
      };
      document.addEventListener('change', event => {
        if (event.target.matches('#rows [data-ri="1"] [data-ii="0"] [data-lf="text"]')) {
          window.textInputBenchmark.start = performance.now();
          window.textInputBenchmark.target = event.target.value;
          window.textInputBenchmark.symbol = MESHES.find(mesh => mesh.key === 'symbol');
        }
      }, true);
      draw3D = (...args) => {
        const drawStart = performance.now(), result = originalDraw(...args), bench = window.textInputBenchmark;
        if (bench.start !== null && !pendingBuild && L.arr.rows[1].items[0].lines[0].text === bench.target) {
          const start = bench.start, retained = MESHES.find(mesh => mesh.key === 'symbol') === bench.symbol;
          const stages = { beforePreviewMs:bench.beforePreviewMs, buildMs:bench.buildMs,
            meshMs:bench.meshMs, drawMs:performance.now() - drawStart };
          bench.start = null;
          requestAnimationFrame(() => requestAnimationFrame(() => bench.samples.push({ ms:performance.now() - start, retained, stages })));
        }
        return result;
      };
    });
    const report = { reuse:[], fresh:[] };
    const modes = ['reuse', 'fresh', 'fresh', 'reuse', 'reuse', 'fresh'];
    for (const [index, mode] of modes.entries()) {
      await t.eval(force => { window.textInputBenchmark.force = force; }, mode === 'fresh');
      const input = t.page.locator('#rows [data-ri="1"] [data-ii="0"] [data-lf="text"]');
      await input.fill(index % 2 ? 'Example label' : 'Another label');
      await input.press('Tab');
      await t.page.waitForFunction(count => window.textInputBenchmark.samples.length >= count, index + 1);
      report[mode].push(await t.eval(index => window.textInputBenchmark.samples[index], index));
    }
    t.ok(report.reuse.every(sample => sample.retained) && report.fresh.every(sample => !sample.retained),
      'text inputs compare retained and fresh symbol buffers');
    console.log('        LABEL_TEXT_INPUT_REUSE_BENCHMARK ' + JSON.stringify(report));
  },
  'label text edits profile unchanged preview buffer reuse': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const saved = { doc: VIEW_DOC, model: VIEW_MODEL, meshes: VIEW_MESHES };
      const label = newLabel();
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const build = async () => {
        const model = await buildLabel(label);
        return { model, meshes:partMeshes(model) };
      };
      const samples = [];
      try {
        let previous = await build();
        for (const [sampleIndex, text] of ['Another label', 'Example label', 'Another label',
          'Example label', 'Another label', 'Example label'].entries()) {
          label.arr.rows[1].items[0].lines[0].text = text;
          const current = await build();
          const start = performance.now();
          const reused = reuseMatchingLabelMeshes(current.meshes, previous.meshes);
          const comparisonMs = performance.now() - start;
          const draw = meshes => {
            VIEW_DOC = label; VIEW_MODEL = previous.model; VIEW_MESHES = previous.meshes; draw3D();
            VIEW_MODEL = current.model; VIEW_MESHES = meshes;
            const started = performance.now(); draw3D();
            return performance.now() - started;
          };
          let baselineMs, candidateMs;
          if (sampleIndex % 2) { candidateMs = draw(reused); baselineMs = draw(current.meshes); }
          else { baselineMs = draw(current.meshes); candidateMs = draw(reused); }
          samples.push({ comparisonMs, baselineMs, candidateMs, first:sampleIndex % 2 ? 'candidate' : 'baseline',
            retained: reused.filter((mesh, i) => mesh !== current.meshes[i]).map(mesh => ({
              key:mesh.key, triangles:mesh.idx.length / 3, bytes:mesh.pos.byteLength + mesh.idx.byteLength
            })) });
          previous = { model:current.model, meshes:reused };
        }
      } finally {
        VIEW_DOC = saved.doc; VIEW_MODEL = saved.model; VIEW_MESHES = saved.meshes; draw3D();
      }
      return samples;
    });
    t.ok(report.every(sample => sample.retained.some(mesh => mesh.key === 'symbol')),
      'text edits retain a byte-equivalent symbol candidate');
    console.log('        LABEL_PREVIEW_BUFFER_REUSE_AUDIT ' + JSON.stringify(report));
  },
  'label text edits report unchanged part meshing opportunities': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const label = newLabel();
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const first = await buildLabel(label);
      const samples = [];
      for (const text of ['Another label', 'Example label', 'Another label']) {
        label.arr.rows[1].items[0].lines[0].text = text;
        const start = performance.now(), model = await buildLabel(label), built = performance.now();
        const before = performance.now();
        const prior = new Map(first.parts.map(part => [part.key, JSON.stringify([part.solid, part.slabs])]));
        const candidates = model.parts.map(part => ({ key:part.key,
          same:prior.get(part.key) === JSON.stringify([part.solid, part.slabs]) }));
        const compared = performance.now();
        partMeshes(model);
        const meshMs = performance.now() - compared;
        const partTimes = model.parts.map(part => {
          const started = performance.now(), meshes = partMeshes({ parts:[part], warnings:[] });
          return { key:part.key, ms:performance.now() - started, triangles:meshStats(meshes).tris };
        });
        samples.push({ buildMs:built - start, comparisonMs:compared - before,
          meshMs, candidates, partTimes });
      }
      return samples;
    });
    t.ok(report.every(sample => sample.candidates.some(part => part.key === 'symbol' && part.same)),
      'the sampled text edits leave the symbol mesh inputs unchanged');
    console.log('        LABEL_PART_REUSE_AUDIT ' + JSON.stringify(report));
  },
  'solid overlap audit reports cross-component intersections': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const engine = await drawerManifold();
      const scan = meshes => {
        const components = meshes.map((mesh, index) => {
          const solid = drawerMeshToSolid(engine, mesh);
          return { mesh, index, bounds: meshBounds([mesh]), solid, status: solid.status() };
        });
        const pairs = [];
        try {
          for (let i = 0; i < components.length; i++) for (let j = i + 1; j < components.length; j++) {
            const a = components[i], b = components[j];
            if (!['x', 'y', 'z'].every(axis => Math.min(a.bounds[axis + '1'], b.bounds[axis + '1']) >
                Math.max(a.bounds[axis + '0'], b.bounds[axis + '0']))) continue;
            if (a.status !== 'NoError' || b.status !== 'NoError') {
              pairs.push({ a: a.mesh.key, ai: a.index, b: b.mesh.key, bi: b.index, statuses: [a.status, b.status], volume: null });
              continue;
            }
            const intersection = a.solid.intersect(b.solid);
            try {
              const status = intersection.status();
              pairs.push({ a: a.mesh.key, ai: a.index, b: b.mesh.key, bi: b.index,
                status, volume: status === 'NoError' ? intersection.volume() : null });
            } finally { intersection.delete(); }
          }
          return { statuses: components.map(c => ({ key: c.mesh.key, status: c.status })), pairs };
        } finally { components.forEach(component => component.solid.delete()); }
      };
      const control = scan([
        drawerBox('a', 'A', 1, 0, 0, 0, 10, 10, 10),
        drawerBox('b', 'B', 1, 5, 0, 0, 15, 10, 10),
        drawerBox('c', 'C', 1, 20, 0, 0, 30, 10, 10)
      ]);
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example label' }], slot: 2 })];
      const doc = drawerDefaults();
      Object.assign(doc.drawers, { columns: 2, rows: 2, handleSlot: 2,
        labels: Array.from({ length: 4 }, () => ({ label: clone(label) })) });
      syncDrawerDepth(doc.drawers);
      const model = await buildDrawerSystem(doc);
      const group = await drawerFuseGroup({ name: 'Drawer assembly 1-1',
        meshes: model.meshes.filter(mesh => mesh.assemblyKey === 'drawer-1') });
      return { control, repeated: scan(model.meshes), exported: {
        slots: group.meshes.map(mesh => ({ key: mesh.key, slot: mesh.slot })),
        ...scan(group.meshes)
      } };
    });
    t.eq(report.control.pairs.length, 1, 'disjoint bounding boxes are excluded');
    t.near(report.control.pairs[0].volume, 500, 1e-5, 'overlapping control solids report their intersection volume');
    t.ok(report.repeated.pairs.length > 0, 'the repeated project has candidate component pairs');
    console.log('        CROSS_COMPONENT_OVERLAP_AUDIT ' + JSON.stringify(report.repeated));
    console.log('        FUSED_EXPORT_OVERLAP_AUDIT ' + JSON.stringify(report.exported));
  },
  'handle overlap subtraction experiment reports topology and union differences': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const engine = await drawerManifold(), results = [];
      const cases = ['loop', 'square', 'angled', 'bar', 'knob', 'recessed'].map(style => ({ style, variant: 'default' }));
      cases.push({ style: 'loop', variant: 'no-holder' }, { style: 'loop', variant: 'rounded-front' });
      for (const { style, variant } of cases) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { columns: 1, rows: 1, handle: style, handleSlot: 2, pullOut: 0 });
        if (variant === 'no-holder') d.labelMode = 'none';
        if (variant === 'rounded-front') d.frontEdge = 'round';
        applyDrawerAutoEdges(d);
        syncDrawerDepth(d);
        const model = await buildDrawerSystem(doc);
        const groupMeshes = model.meshes.filter(mesh => mesh.assemblyKey === 'drawer-1');
        const group = await drawerFuseGroup({ name: 'Drawer assembly 1-1', meshes: groupMeshes });
        const body = group.meshes.find(mesh => mesh.role === 'tray');
        const handle = group.meshes.find(mesh => mesh.role === 'handle');
        const solids = [], keep = solid => { solids.push(solid); return solid; };
        try {
          const started = performance.now();
          const a = keep(drawerMeshToSolid(engine, body)), b = keep(drawerMeshToSolid(engine, handle));
          const overlap = keep(a.intersect(b)), removed = keep(b.subtract(a));
          const raw = removed.getMesh();
          const candidate = { ...handle, pos: new Float32Array(raw.vertProperties), idx: new Uint32Array(raw.triVerts) };
          const c = keep(drawerMeshToSolid(engine, candidate)), remaining = keep(a.intersect(c));
          const originalUnion = keep(a.add(b)), candidateUnion = keep(a.add(c));
          const missing = keep(originalUnion.subtract(candidateUnion)), added = keep(candidateUnion.subtract(originalUnion));
          const components = c.decompose();
          const connected = components.filter(component => component.volume() > 0).length;
          components.forEach(component => component.delete());
          const sources = [];
          if (style === 'loop' && variant !== 'rounded-front') for (const mesh of groupMeshes.filter(mesh =>
            ['tray', 'front', 'holder'].includes(mesh.role))) {
            const source = keep(drawerMeshToSolid(engine, mesh)), piece = keep(source.intersect(b));
            sources.push({ name: mesh.name, role: mesh.role, status: piece.status(), volume: piece.volume() });
          }
          results.push({ style, variant, originalStatus: [a.status(), b.status()], candidateStatus: c.status(),
            overlap: overlap.volume(), remaining: remaining.volume(), missing: missing.volume(), added: added.volume(),
            differenceStatus: [remaining.status(), missing.status(), added.status()],
            topology: meshTopology(candidate), connected, sources, elapsedMs: performance.now() - started,
            originalTriangles: handle.idx.length / 3, candidateTriangles: candidate.idx.length / 3 });
        } finally { solids.reverse().forEach(solid => solid.delete()); }
      }
      return results;
    });
    t.eq(results.length, 8, 'every handle style and two variants were examined');
    console.log('        HANDLE_OVERLAP_SUBTRACTION_EXPERIMENT ' + JSON.stringify(results));
  },
  'mesh audit reports exact duplicate vertices and faces': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const inspect = mesh => {
        const points = [], distinct = new Set(), faces = new Set();
        let duplicateVertices = 0, duplicateFaces = 0, zeroAreaFaces = 0, duplicateZeroAreaFaces = 0, zeroExample = null;
        for (let i = 0; i < mesh.pos.length; i += 3) {
          const point = [mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]], key = point.join(',');
          points.push(point);
          if (distinct.has(key)) duplicateVertices++; else distinct.add(key);
        }
        for (let i = 0; i < mesh.idx.length; i += 3) {
          const [a, b, c] = [points[mesh.idx[i]], points[mesh.idx[i + 1]], points[mesh.idx[i + 2]]];
          const ab = b.map((value, j) => value - a[j]), ac = c.map((value, j) => value - a[j]);
          const normal = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
          const zeroArea = normal.every(value => value === 0);
          if (zeroArea) {
            zeroAreaFaces++;
            if (!zeroExample) zeroExample = { indices: Array.from(mesh.idx.slice(i, i + 3)), points: [a, b, c] };
          }
          const key = [a.join(','), b.join(','), c.join(',')].sort().join('|');
          if (faces.has(key)) { duplicateFaces++; if (zeroArea) duplicateZeroAreaFaces++; } else faces.add(key);
        }
        return { key: mesh.key, triangles: mesh.idx.length / 3, vertices: mesh.pos.length / 3,
          duplicateVertices, duplicateFaces, zeroAreaFaces, duplicateZeroAreaFaces, zeroExample };
      };
      const summarize = meshes => {
        const components = meshes.map(inspect);
        return { triangles: components.reduce((sum, item) => sum + item.triangles, 0),
          duplicateVertices: components.reduce((sum, item) => sum + item.duplicateVertices, 0),
          duplicateFaces: components.reduce((sum, item) => sum + item.duplicateFaces, 0),
          zeroAreaFaces: components.reduce((sum, item) => sum + item.zeroAreaFaces, 0),
          duplicateZeroAreaFaces: components.reduce((sum, item) => sum + item.duplicateZeroAreaFaces, 0),
          affected: components.filter(item => item.duplicateVertices || item.duplicateFaces || item.zeroAreaFaces) };
      };
      const box = drawerBox('box', 'Box', 1, 0, 0, 0, 10, 20, 30);
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example label' }], slot: 2 })];
      const text = partMeshes(await buildLabel(label));
      const drawer = drawerDefaults();
      const single = await buildDrawerSystem(drawer);
      const repeated = drawerDefaults();
      Object.assign(repeated.drawers, { columns: 2, rows: 2, labels: Array.from({ length: 4 }, () => ({ label: clone(label) })) });
      syncDrawerDepth(repeated.drawers);
      const multi = await buildDrawerSystem(repeated);
      return { box: summarize([box]), text: summarize(text), drawer: summarize(single.meshes), repeated: summarize(multi.meshes) };
    });
    t.eq([report.box.triangles, report.box.duplicateVertices, report.box.duplicateFaces, report.box.zeroAreaFaces],
      [12, 0, 0, 0], 'primitive audit has no exact duplication or zero-area faces');
    console.log('        MESH_DUPLICATION_AUDIT ' + JSON.stringify(report));
  },
  'geometry benchmark reports primitive, label and drawer costs': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const report = {};
      const summarize = (meshes, ms) => ({
        ms: Math.round(ms * 10) / 10,
        triangles: meshes.reduce((n, m) => n + m.idx.length / 3, 0),
        vertices: meshes.reduce((n, m) => n + m.pos.length / 3, 0),
        components: meshes.map(m => ({ key: m.key, triangles: m.idx.length / 3, vertices: m.pos.length / 3 }))
      });
      const clearCaches = () => {
        drawerTrayCache = null; drawerShapeCache = null; drawerLabelCache = null; drawerDividerCache = null;
        textBlockCache.clear(); symbolShapeCache.clear();
      };
      const coldSamples = async build => {
        const samples = [];
        let value;
        for (let i = 0; i < 3; i++) {
          clearCaches();
          const started = performance.now();
          value = await build();
          samples.push(Math.round((performance.now() - started) * 10) / 10);
        }
        return { value, samples };
      };
      let start = performance.now();
      const box = drawerBox('box', 'Box', 1, 0, 0, 0, 10, 20, 30);
      report.box = summarize([box], performance.now() - start);
      const label = newLabel();
      label.arr.rows = [];
      let measured = await coldSamples(async () => partMeshes(await buildLabel(label)));
      report.blankLabel = { ...summarize(measured.value, measured.samples[0]), coldSamplesMs:measured.samples };
      const text = newLabel();
      text.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example label' }], slot: 2 })];
      measured = await coldSamples(async () => partMeshes(await buildLabel(text)));
      report.textLabel = { ...summarize(measured.value, measured.samples[0]), coldSamplesMs:measured.samples };
      const symbol = newLabel();
      symbol.arr.rows = [row(symItem())];
      symbol.symbol.src = 'brand-arcane-core';
      measured = await coldSamples(async () => partMeshes(await buildLabel(symbol)));
      report.svgLabel = { ...summarize(measured.value, measured.samples[0]), coldSamplesMs:measured.samples };
      for (const [name, columns, rows, magnets] of [['drawer', 1, 1, 0], ['magnets', 1, 1, 2], ['multiDrawer', 2, 2, 0]]) {
        const doc = drawerDefaults();
        Object.assign(doc.drawers, { columns, rows, magnetCount: magnets });
        syncDrawerDepth(doc.drawers);
        measured = await coldSamples(() => buildDrawerSystem(doc));
        const model = measured.value;
        report[name] = { ...summarize(model.meshes, measured.samples[0]), coldSamplesMs:measured.samples };
        report[name].preview = summarize(model.previewMeshes, 0);
      }
      const repeated = drawerDefaults();
      Object.assign(repeated.drawers, { columns: 2, rows: 2, labels: Array.from({ length: 4 }, () => ({ label: clone(text) })) });
      syncDrawerDepth(repeated.drawers);
      let labelBuilds = 0;
      const originalBuildLabel = buildLabel;
      buildLabel = async (...args) => { labelBuilds++; return originalBuildLabel(...args); };
      try {
        const builds = [];
        measured = await coldSamples(async () => {
          labelBuilds = 0;
          const model = await buildDrawerSystem(repeated);
          builds.push(labelBuilds);
          return model;
        });
        report.repeatedLabels = { ...summarize(measured.value.meshes, measured.samples[0]), coldSamplesMs:measured.samples, labelBuilds:builds };
        start = performance.now();
        const warm = await buildDrawerSystem(repeated);
        report.repeatedLabels.warmMs = Math.round((performance.now() - start) * 10) / 10;
        report.repeatedLabels.warmLabelBuilds = labelBuilds - builds[builds.length - 1];
        report.repeatedLabels.warmTriangles = warm.meshes.reduce((n, m) => n + m.idx.length / 3, 0);
      } finally {
        buildLabel = originalBuildLabel;
      }
      return report;
    });
    t.eq(result.box.triangles, 12, 'rectangular solid triangle count');
    t.eq([result.repeatedLabels.labelBuilds, result.repeatedLabels.warmLabelBuilds], [[1, 1, 1], 0],
      'initial repeated labels build once and the warm build reuses the template');
    t.eq(result.repeatedLabels.warmTriangles, result.repeatedLabels.triangles, 'warm reuse preserves printable triangle count');
    console.log('        GEOMETRY_BENCHMARK ' + JSON.stringify(result));
  },
  'indexed and legacy preview rotation report frame opportunities': async t => {
    await t.open();
    const label = await t.eval(async () => {
      window.previewFrameBenchmark = async () => {
        const camera = V3.camera, target = V3.controls.target, startPosition = camera.position.clone();
        const axis = new THREE.Vector3(0, 0, 1), originals = [];
        const samples = { indexed: [], legacy: [] };
        const run = () => new Promise(resolve => {
          const timestamps = [], cpu = [];
          let frame = 0;
          const tick = timestamp => {
            const rotated = startPosition.clone().sub(target).applyAxisAngle(axis, frame * 0.003);
            camera.position.copy(rotated.add(target)); camera.lookAt(target);
            const started = performance.now(); paint3D();
            if (frame >= 2) { timestamps.push(timestamp); cpu.push(performance.now() - started); }
            if (++frame < 32) requestAnimationFrame(tick);
            else resolve({ callbackFps: 1000 * (timestamps.length - 1) / (timestamps[timestamps.length - 1] - timestamps[0]),
              maxFrameGapMs: Math.max(...timestamps.slice(1).map((value, i) => value - timestamps[i])),
              meanPaintCpuMs: cpu.reduce((sum, value) => sum + value, 0) / cpu.length });
          };
          requestAnimationFrame(tick);
        });
        try {
          for (let i = 0; i < 3; i++) samples.indexed.push(await run());
          for (const mesh of V3.group.children) {
            if (!mesh.geometry.index) throw new Error('Benchmark requires indexed preview support.');
            const legacy = mesh.geometry.toNonIndexed();
            legacy.computeVertexNormals();
            originals.push({ mesh, geometry: mesh.geometry, flat: mesh.material.flatShading, legacy });
            mesh.geometry = legacy; mesh.material.flatShading = false; mesh.material.needsUpdate = true;
          }
          paint3D();
          for (let i = 0; i < 3; i++) samples.legacy.push(await run());
          return { samples, renderer: { calls: V3.renderer.info.render.calls,
            triangles: V3.renderer.info.render.triangles }, viewport: [V3.renderer.domElement.width, V3.renderer.domElement.height] };
        } finally {
          for (const item of originals) {
            item.mesh.geometry = item.geometry; item.mesh.material.flatShading = item.flat;
            item.mesh.material.needsUpdate = true; item.legacy.dispose();
          }
          camera.position.copy(startPosition); camera.lookAt(target); paint3D();
        }
      };
      return window.previewFrameBenchmark();
    });
    await t.act('newDrawers');
    const drawer = await t.eval(() => window.previewFrameBenchmark());
    t.ok([label, drawer].every(result => Object.values(result.samples).every(samples =>
      samples.length === 3 && samples.every(sample => sample.callbackFps > 0 && sample.meanPaintCpuMs >= 0))),
    'each scene and representation reports three frame callback samples');
    console.log('        PREVIEW_ROTATION_FRAME_BENCHMARK ' + JSON.stringify({ label, drawer }));
  },
  'translated tray preview experiment reports geometry sharing fidelity': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.rows', 2);
    const report = await t.eval(() => {
      const renderer = V3.renderer, target = new THREE.WebGLRenderTarget(320, 192);
      const oldTarget = renderer.getRenderTarget();
      const trays = V3.group.children.filter(child => child.userData.previewSource?.role === 'tray');
      const original = trays.map(child => ({ child, geometry:child.geometry, position:child.position.clone() }));
      const created = [];
      const ray = new THREE.Raycaster();
      const sample = () => {
        V3.scene.updateMatrixWorld(true);
        const pixels = new Uint8Array(320 * 192 * 4), hits = [];
        renderer.setRenderTarget(target); renderer.render(V3.scene, V3.camera);
        renderer.readRenderTargetPixels(target, 0, 0, 320, 192, pixels);
        for (let y=0;y<13;y++) for (let x=0;x<21;x++) {
          ray.setFromCamera(new THREE.Vector2((x+0.5)*2/21-1, 1-(y+0.5)*2/13), V3.camera);
          const hit = ray.intersectObjects(V3.group.children, false)[0];
          hits.push(hit ? { key:hit.object.userData.key, distance:hit.distance } : null);
        }
        return { pixels, hits, calls:renderer.info.render.calls };
      };
      try {
        const after = sample();
        let maxVertexDifference = 0;
        for (const {child, geometry, position} of original) {
          const mesh = child.userData.previewMesh, p = geometry.getAttribute('position');
          const offset = position.toArray();
          for (let i=0;i<p.count;i++) for (let axis=0;axis<3;axis++) {
            maxVertexDifference = Math.max(maxVertexDifference,
              Math.abs(Math.fround(p.array[i*3+axis]+Math.fround(offset[axis]))-mesh.pos[i*3+axis]));
          }
          const separate = new THREE.BufferGeometry();
          separate.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
          separate.setIndex(new THREE.BufferAttribute(mesh.idx, 1));
          child.geometry = separate; child.position.set(0,0,0);
          created.push(separate);
        }
        const before = sample();
        let pixelDifference = 0, changedHits = 0, maxHitDistanceDifference = 0;
        for (let i=0;i<before.pixels.length;i++) pixelDifference += Math.abs(before.pixels[i]-after.pixels[i]);
        for (let i=0;i<before.hits.length;i++) {
          const a=before.hits[i], b=after.hits[i];
          if (a?.key !== b?.key) changedHits++;
          else if (a && b) maxHitDistanceDifference = Math.max(maxHitDistanceDifference, Math.abs(a.distance-b.distance));
        }
        const bytes = geometry => Object.values(geometry.attributes).reduce((sum, attribute) => sum+attribute.array.byteLength, 0)
          + (geometry.index?.array.byteLength || 0);
        return { trays:trays.length, sharedGeometries:new Set(original.map(item => item.geometry)).size,
          maxVertexDifference, changedHits, maxHitDistanceDifference,
          meanPixelDifference:pixelDifference/before.pixels.length, callsBefore:before.calls, callsAfter:after.calls,
          bytesBefore:created.reduce((sum, geometry) => sum+bytes(geometry), 0),
          bytesAfter:[...new Set(original.map(item => item.geometry))].reduce((sum, geometry) => sum+bytes(geometry), 0) };
      } finally {
        original.forEach(({child, geometry, position}) => { child.geometry=geometry; child.position.copy(position); });
        created.forEach(geometry => geometry.dispose());
        renderer.setRenderTarget(oldTarget); target.dispose(); paint3D();
      }
    });
    t.eq(report.trays, 4, 'four tray previews');
    t.eq(report.sharedGeometries, 1, 'four tray previews share one geometry');
    t.ok(report.maxVertexDifference <= 0.0001 && report.changedHits === 0 &&
      report.maxHitDistanceDifference <= 0.0001 && report.meanPixelDifference < 0.1,
      'shared previews retain their sampled positions, picking and pixels');
    console.log('        SHARED_TRAY_PREVIEW_EXPERIMENT ' + JSON.stringify(report));
  },
  'tray preview sharing reports scene reconstruction cost': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.rows', 2);
    const report = await t.eval(() => {
      const originalMeshes = VIEW_MESHES, originalSharing = sharedPreviewGeometry;
      const samples = { separate:[], shared:[] };
      try {
        for (let i=0;i<6;i++) for (const mode of i%2 ? ['shared','separate'] : ['separate','shared']) {
          VIEW_MESHES = originalMeshes.map(mesh => ({ ...mesh }));
          sharedPreviewGeometry = mode === 'shared' ? originalSharing : () => null;
          const started = performance.now(); draw3D();
          samples[mode].push(performance.now()-started);
        }
        return samples;
      } finally {
        sharedPreviewGeometry = originalSharing;
        VIEW_MESHES = originalMeshes;
        draw3D();
      }
    });
    t.ok(Object.values(report).every(samples => samples.length === 6 && samples.every(value => value >= 0)),
      'both preview representations report six reconstruction samples');
    console.log('        SHARED_TRAY_RECONSTRUCTION_PROFILE ' + JSON.stringify(report));
  },
  'repeated label preview experiment measures translated buffer sharing': async t => {
    await t.open();
    await t.act('newDrawers');
    const report = await t.eval(async () => {
      const previous = { doc:VIEW_DOC, model:VIEW_MODEL, meshes:VIEW_MESHES,
        position:V3.camera.position.clone(), target:V3.controls.target.clone(), fitted:V3.fitted };
      const label = newLabel();
      label.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns:2, rows:2, labels:Array.from({ length:4 }, () => ({ label:clone(label) })) });
      syncDrawerDepth(d);
      const model = await buildDrawerSystem(doc), renderer = V3.renderer;
      const target = new THREE.WebGLRenderTarget(320,192), oldTarget = renderer.getRenderTarget(), original = [], created = [];
      const sample = () => {
        V3.scene.updateMatrixWorld(true);
        const pixels = new Uint8Array(320*192*4), hits = [], ray = new THREE.Raycaster();
        renderer.setRenderTarget(target); renderer.render(V3.scene,V3.camera);
        renderer.readRenderTargetPixels(target,0,0,320,192,pixels);
        for(let y=0;y<13;y++) for(let x=0;x<21;x++) {
          ray.setFromCamera(new THREE.Vector2((x+0.5)*2/21-1,1-(y+0.5)*2/13),V3.camera);
          const hit=ray.intersectObjects(V3.group.children,false)[0];
          hits.push(hit ? { key:hit.object.userData.key, distance:hit.distance } : null);
        }
        return { pixels,hits,calls:renderer.info.render.calls };
      };
      try {
        VIEW_DOC=doc; VIEW_MODEL=model; VIEW_MESHES=drawerPreviewMeshes(model,d);
        draw3D(); fit3D();
        const after=sample(), groups=new Map();
        for(const child of V3.group.children) {
          if(child.userData.previewSource?.role!=='label') continue;
          const key=child.userData.key.replace(/^label-\d+-/,'');
          if(!groups.has(key)) groups.set(key,[]);
          groups.get(key).push(child);
        }
        let maxVertexDifference=0, bytesBefore=0, bytesAfter=0;
        const bytes=geometry=>Object.values(geometry.attributes).reduce((sum,attribute)=>sum+attribute.array.byteLength,0)
          +(geometry.index?.array.byteLength||0);
        for(const children of groups.values()) {
          bytesAfter += [...new Set(children.map(child => child.geometry))].reduce((sum,geometry)=>sum+bytes(geometry),0);
          for(const child of children) {
            const geometry=child.geometry, pos=geometry.getAttribute('position'), mesh=child.userData.previewMesh;
            original.push({child,geometry,position:child.position.clone()});
            const offset=child.position.toArray();
            for(let i=0;i<pos.count;i++) for(let axis=0;axis<3;axis++)
              maxVertexDifference=Math.max(maxVertexDifference,
                Math.abs(Math.fround(pos.array[i*3+axis]+Math.fround(offset[axis]))-mesh.pos[i*3+axis]));
            const separate=new THREE.BufferGeometry();
            separate.setAttribute('position',new THREE.BufferAttribute(mesh.pos,3));
            separate.setIndex(new THREE.BufferAttribute(mesh.idx,1));
            bytesBefore+=bytes(separate); created.push(separate);
            child.geometry=separate; child.position.set(0,0,0);
          }
        }
        const before=sample();
        let pixelDifference=0, changedHits=0, maxHitDistanceDifference=0;
        for(let i=0;i<before.pixels.length;i++) pixelDifference+=Math.abs(before.pixels[i]-after.pixels[i]);
        for(let i=0;i<before.hits.length;i++) {
          const a=before.hits[i], b=after.hits[i];
          if(a?.key!==b?.key) changedHits++;
          else if(a&&b) maxHitDistanceDifference=Math.max(maxHitDistanceDifference,Math.abs(a.distance-b.distance));
        }
        const sharedGeometries=[...groups.values()].map(children=>new Set(children.map(child=>
          original.find(item=>item.child===child).geometry)).size);
        const sharing=sharedPreviewGeometry, view=VIEW_MESHES, reconstruction={separate:[],shared:[]};
        renderer.setRenderTarget(oldTarget);
        try {
          for(let i=0;i<6;i++) for(const mode of i%2 ? ['shared','separate'] : ['separate','shared']) {
            VIEW_MESHES=view.map(mesh=>({...mesh}));
            sharedPreviewGeometry=mode==='shared'?sharing:mesh=>
              (mesh.previewSource || mesh).role==='label' ? null : sharing(mesh);
            const started=performance.now(); draw3D();
            reconstruction[mode].push(performance.now()-started);
          }
        } finally {
          sharedPreviewGeometry=sharing; VIEW_MESHES=view;
        }
        return { groups:[...groups.values()].map(children=>children.length),
          sharedGeometries,maxVertexDifference,reconstruction,
          changedHits,maxHitDistanceDifference,meanPixelDifference:pixelDifference/before.pixels.length,
          callsBefore:before.calls,callsAfter:after.calls,bytesBefore,bytesAfter };
      } finally {
        original.forEach(({child,geometry,position})=>{child.geometry=geometry;child.position.copy(position);});
        created.forEach(geometry=>geometry.dispose());
        VIEW_DOC=previous.doc; VIEW_MODEL=previous.model; VIEW_MESHES=previous.meshes;
        V3.camera.position.copy(previous.position); V3.controls.target.copy(previous.target); V3.fitted=previous.fitted;
        renderer.setRenderTarget(oldTarget); target.dispose(); draw3D();
      }
    });
    t.eq(report.groups, [4,4], 'four copies of both label parts are measured');
    t.eq(report.sharedGeometries, [1,1], 'each repeated label part shares its geometry');
    t.ok(report.maxVertexDifference <= 0.0001 && report.changedHits === 0 &&
      report.maxHitDistanceDifference <= 0.0001 && report.meanPixelDifference < 0.1,
      'sampled coordinates, picking and pixels are retained');
    console.log('        SHARED_LABEL_PREVIEW_EXPERIMENT ' + JSON.stringify(report));
  },
  'drawer quantity changes profile unchanged shaping inputs': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const doc=drawerDefaults(), d=doc.drawers, original=drawerGeometryWorker, samples=[];
      Object.assign(d,{columns:1,rows:1,labelMode:'none',handle:'loop'});
      const sameMeshes=(left,right)=>left.length===right.length && left.every((mesh,i)=>
        mesh.key===right[i].key && mesh.name===right[i].name && mesh.role===right[i].role && mesh.slot===right[i].slot &&
        mesh.pos.length===right[i].pos.length && mesh.idx.length===right[i].idx.length &&
        mesh.pos.every((value,j)=>value===right[i].pos[j]) && mesh.idx.every((value,j)=>value===right[i].idx[j]));
      let submitted=[];
      drawerGeometryWorker=async (...args)=>{
        const input=args[2];
        if(input.shapes) submitted.push(input.shapes.filter(Boolean).length);
        return original(...args);
      };
      try {
        drawerShapeCache=null;
        for(const [columns,rows] of [[1,1],[2,1],[2,2],[1,1]]) {
          Object.assign(d,{columns,rows}); syncDrawerDepth(d);
          submitted=[];
          const started=performance.now(), updated=await buildDrawerSystem(doc), ms=performance.now()-started;
          const groups=submitted.slice(), saved=drawerShapeCache;
          drawerShapeCache=null;
          const freshStarted=performance.now(), fresh=await buildDrawerSystem(doc), freshMs=performance.now()-freshStarted;
          drawerShapeCache=saved;
          samples.push({columns,rows,ms,freshMs,groups,
            equal:sameMeshes(updated.meshes,fresh.meshes) && JSON.stringify(updated.warnings)===JSON.stringify(fresh.warnings)});
        }
        return samples;
      } finally { drawerGeometryWorker=original; drawerShapeCache=null; }
    });
    t.eq(report.map(sample=>sample.groups),[[1],[1],[2],[]], 'only changed groups enter the worker');
    t.ok(report.every(sample=>sample.equal), 'each updated model and its warnings match a fresh build');
    console.log('        SHAPING_QUANTITY_INPUT_PROFILE '+JSON.stringify(report));
  },
  'holder batching experiment reports preview fidelity and draw calls': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.rows', 2);
    const report = await t.eval(async () => {
      const renderer = V3.renderer, originalChildren = V3.group.children.slice(), created = [];
      const target = new THREE.WebGLRenderTarget(320, 192), oldTarget = renderer.getRenderTarget();
      const render = () => {
        const pixels = new Uint8Array(320 * 192 * 4);
        renderer.setRenderTarget(target); renderer.render(V3.scene, V3.camera);
        renderer.readRenderTargetPixels(target, 0, 0, 320, 192, pixels);
        return { pixels, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      };
      const frames = () => new Promise(resolve => {
        const times = [];
        const tick = time => {
          paint3D(); times.push(time);
          if (times.length < 32) requestAnimationFrame(tick);
          else resolve(1000 * (times.length - 3) / (times[times.length - 1] - times[2]));
        };
        requestAnimationFrame(tick);
      });
      try {
        const before = render(); renderer.setRenderTarget(oldTarget);
        const fpsBefore = await frames();
        const groups = new Map();
        for (const mesh of originalChildren) {
          if (mesh.userData.previewSource?.role !== 'holder' || mesh.material.opacity !== 1 ||
              mesh.material.map || !mesh.geometry.index) continue;
          const key = mesh.userData.key;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(mesh);
        }
        for (const meshes of groups.values()) {
          if (meshes.length < 2) continue;
          const positions = [], indices = [];
          for (const mesh of meshes) {
            const p = mesh.geometry.getAttribute('position'), ix = mesh.geometry.index, offset = positions.length / 3;
            for (let i = 0; i < p.count; i++) positions.push(p.getX(i), p.getY(i), p.getZ(i));
            for (let i = 0; i < ix.count; i++) indices.push(ix.getX(i) + offset);
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
          const merged = new THREE.Mesh(geometry, meshes[0].material);
          merged.userData = { ...meshes[0].userData };
          merged.position.copy(meshes[0].position);
          meshes.forEach(mesh => V3.group.remove(mesh));
          V3.group.add(merged); created.push(merged);
        }
        const after = render(); renderer.setRenderTarget(oldTarget);
        const fpsAfter = await frames();
        let difference = 0;
        for (let i = 0; i < before.pixels.length; i++) difference += Math.abs(before.pixels[i] - after.pixels[i]);
        return { beforeCalls: before.calls, afterCalls: after.calls, beforeTriangles: before.triangles,
          afterTriangles: after.triangles, groups: created.length, meanPixelDifference: difference / before.pixels.length,
          callbackFpsBefore: fpsBefore, callbackFpsAfter: fpsAfter };
      } finally {
        created.forEach(mesh => { V3.group.remove(mesh); mesh.geometry.dispose(); });
        for (const mesh of V3.group.children.slice()) V3.group.remove(mesh);
        originalChildren.forEach(mesh => V3.group.add(mesh));
        renderer.setRenderTarget(oldTarget); target.dispose(); paint3D();
      }
    });
    t.ok(report.groups > 0 && report.afterCalls < report.beforeCalls, 'holder batching reduces draw calls in the sample');
    t.eq(report.afterTriangles, report.beforeTriangles, 'the experiment retains every submitted triangle');
    console.log('        HOLDER_BATCHING_EXPERIMENT ' + JSON.stringify(report));
  },
  'translated handle reuse experiment reports solid differences': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const engine = await drawerManifold(), results = [];
      for (const style of ['loop', 'square', 'angled', 'bar', 'knob', 'recessed']) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { columns: 2, rows: 2, handle: style, labelMode: 'none', pullOut: 0 });
        applyDrawerAutoEdges(d); syncDrawerDepth(d);
        const start = performance.now(), model = await buildDrawerSystem(doc), elapsedMs = performance.now() - start;
        const dims = drawerDimensions(d), handles = model.meshes.filter(mesh => mesh.role === 'handle');
        const groups = Array.from({ length: 4 }, (_, i) => handles.filter(mesh => mesh.key === `handle-${i + 1}`));
        const copies = [];
        for (let i = 1; i < groups.length; i++) for (let part = 0; part < groups[0].length; part++) {
          const first = groups[0][part], target = groups[i][part];
          if (!target) throw new Error(`Missing ${style} handle part ${part} in drawer ${i + 1}.`);
          const dx = (i % d.columns) * (dims.openW + dims.housingWall);
          const dz = Math.floor(i / d.columns) * (dims.openH + dims.housingWall);
          const pos = first.pos.slice();
          for (let j = 0; j < pos.length; j += 3) { pos[j] += dx; pos[j + 2] += dz; }
          const candidate = { ...target, pos, idx: first.idx.slice() };
          const original = drawerMeshToSolid(engine, target), reused = drawerMeshToSolid(engine, candidate);
          let missing, added;
          try {
            const originalStatus = original.status(), reusedStatus = reused.status();
            const sample = { drawer: i + 1, part, originalStatus, reusedStatus, topology: meshTopology(candidate),
              originalTriangles: target.idx.length / 3, reusedTriangles: candidate.idx.length / 3 };
            if (originalStatus === 'NoError' && reusedStatus === 'NoError') {
              missing = original.subtract(reused); added = reused.subtract(original);
              sample.differenceStatus = [missing.status(), added.status()];
              sample.missing = missing.volume(); sample.added = added.volume();
            }
            copies.push(sample);
          } finally {
            if (missing) missing.delete();
            if (added) added.delete();
            reused.delete(); original.delete();
          }
        }
        results.push({ style, elapsedMs, groupSizes: groups.map(group => group.length), copies });
      }
      return results;
    });
    console.log('        TRANSLATED_HANDLE_REUSE_EXPERIMENT ' + JSON.stringify(report));
    t.ok(report.length === 6 && report.every(result => result.groupSizes[0] > 0 &&
      result.groupSizes.every(size => size === result.groupSizes[0]) && result.copies.length === 3 * result.groupSizes[0]),
      'all repeated handles were compared');
    t.ok(report.every(result => result.copies.every(copy => copy.originalStatus === 'NoError' &&
      copy.reusedStatus === 'NoError' && copy.differenceStatus.every(status => status === 'NoError') &&
      copy.topology.invalid === 0 && copy.topology.winding === 0 &&
      Number.isFinite(copy.missing) && Number.isFinite(copy.added))),
      'each comparison produced valid solids, topology and finite differences');
  },
  'drawer appearance update reports rebuild cost': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.eval(() => {
      const original = buildDrawerSystem;
      window.benchmarkBuilds = 0;
      buildDrawerSystem = async (...args) => { window.benchmarkBuilds++; return original(...args); };
      window.benchmarkBefore = { model: MODEL, meshes: MODEL.meshes.slice() };
    });
    const start = Date.now();
    await t.prop('drawers.handleSlot', 2);
    const elapsed = Date.now() - start;
    const result = await t.eval(() => ({
      builds: window.benchmarkBuilds,
      sameModel: window.benchmarkBefore.model === MODEL,
      sameMeshes: MODEL.meshes.filter((mesh, i) => mesh === window.benchmarkBefore.meshes[i]).length,
      count: MODEL.meshes.length
    }));
    console.log('        APPEARANCE_BENCHMARK ' + JSON.stringify({ elapsed, ...result }));
  },
  'label base color update reports reuse and forced rebuild costs': async t => {
    await t.open();
    await t.eval(() => {
      const originalLabel = buildLabel, originalMeshes = partMeshes;
      window.labelBenchmark = { builds: 0, meshBuilds: 0, force: false };
      buildLabel = async (...args) => { window.labelBenchmark.builds++; return originalLabel(...args); };
      partMeshes = (...args) => { window.labelBenchmark.meshBuilds++; return originalMeshes(...args); };
      const originalPreview = buildPreviewLabel;
      buildPreviewLabel = async (...args) => {
        if (window.labelBenchmark.force) { labelPreviewCaches.clear(); clearPreviewPartMeshCache(); }
        return originalPreview(...args);
      };
    });
    const samples = { cached: [], forced: [] };
    for (const mode of ['cached', 'forced']) {
      await t.eval(force => { window.labelBenchmark.force = force; }, mode === 'forced');
      const before = await t.eval(() => ({ builds: window.labelBenchmark.builds, meshBuilds: window.labelBenchmark.meshBuilds }));
      for (const slot of mode === 'cached' ? [2, 1, 2] : [1, 2, 1]) {
        const start = Date.now();
        await t.prop('base.slot', slot);
        samples[mode].push(Date.now() - start);
      }
      const after = await t.eval(() => ({ builds: window.labelBenchmark.builds, meshBuilds: window.labelBenchmark.meshBuilds }));
      samples[mode + 'Builds'] = { builds: after.builds - before.builds, meshBuilds: after.meshBuilds - before.meshBuilds };
    }
    t.eq(samples.cachedBuilds, { builds: 0, meshBuilds: 0 }, 'base slot changes reuse label geometry');
    t.eq(samples.forcedBuilds, { builds: 3, meshBuilds: 3 }, 'comparison regenerates label geometry');
    console.log('        LABEL_APPEARANCE_BENCHMARK ' + JSON.stringify(samples));
  },
  'text label reports 2D Boolean timings': async t => {
    await t.open('?geometryDiagnostics=1');
    const samples = await t.eval(async () => {
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example label' }], slot: 2 })];
      await buildLabel(label);
      const samples = [];
      for (let i = 0; i < 3; i++) {
        window.forgeGeometryDiagnostics.reset();
        textBlockCache.clear();
        const start = performance.now(), meshes = partMeshes(await buildLabel(label));
        const elapsedMs = performance.now() - start;
        const timings = window.forgeGeometryDiagnostics.snapshot().timings;
        samples.push({ elapsedMs, triangles: meshes.reduce((n, mesh) => n + mesh.idx.length / 3, 0),
          union: timings.polygonUnion, difference: timings.polygonDifference });
      }
      return samples;
    });
    t.ok(samples.every(sample => sample.triangles > 0 && sample.union?.count > 0 && sample.difference?.count > 0),
      'text geometry exercises the measured polygon operations');
    console.log('        POLYGON_TIMING_BENCHMARK ' + JSON.stringify(samples));
  },
  'label width updates report text outline reuse costs': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const doc = newLabel();
      doc.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example label' }], slot: 2 })];
      const original = textBlock;
      let builds = 0;
      textBlock = (...args) => { builds++; return original(...args); };
      try {
        textBlockCache.clear();
        await buildLabel(doc);
        const samples = {}, width = doc.size.w;
        for (const mode of ['cached', 'forced']) {
          doc.size.w = width;
          samples[mode] = [];
          const before = builds;
          for (let i = 0; i < 3; i++) {
            doc.size.w += 1;
            if (mode === 'forced') textBlockCache.clear();
            const start = performance.now(), meshes = partMeshes(await buildLabel(doc));
            samples[mode].push({ ms: performance.now() - start, triangles: meshStats(meshes).tris });
          }
          samples[mode + 'Builds'] = builds - before;
        }
        return samples;
      } finally {
        textBlock = original;
        textBlockCache.clear();
      }
    });
    t.eq([report.cachedBuilds, report.forcedBuilds], [0, 3], 'only the forced path regenerates text outlines');
    console.log('        TEXT_OUTLINE_BENCHMARK ' + JSON.stringify(report));
  },
  'label width updates report SVG outline reuse costs': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const doc = newLabel();
      doc.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      doc.arr.rows = [row(symItem())];
      doc.symbol.style = 'twotone';
      const original = symbolShapes;
      let builds = 0;
      symbolShapes = (...args) => { builds++; return original(...args); };
      try {
        symbolShapeCache.clear();
        await buildLabel(doc);
        const samples = {}, width = doc.size.w;
        for (const mode of ['cached', 'forced']) {
          doc.size.w = width;
          samples[mode] = [];
          const before = builds;
          for (let i = 0; i < 3; i++) {
            doc.size.w += 1;
            if (mode === 'forced') symbolShapeCache.clear();
            const start = performance.now(), meshes = partMeshes(await buildLabel(doc));
            samples[mode].push({ ms: performance.now() - start, triangles: meshStats(meshes).tris });
          }
          samples[mode + 'Builds'] = builds - before;
        }
        return samples;
      } finally {
        symbolShapes = original;
        symbolShapeCache.clear();
      }
    });
    t.eq([report.cachedBuilds, report.forcedBuilds], [0, 3], 'only the forced path regenerates SVG outlines');
    console.log('        SVG_OUTLINE_BENCHMARK ' + JSON.stringify(report));
  },
  'label color input reports post-render frame opportunities': async t => {
    await t.open();
    await t.eval(() => {
      const originalPreview = buildPreviewLabel, originalDraw = draw3D;
      window.frameBenchmark = { force: false, start: null, target: null, samples: [] };
      buildPreviewLabel = async (...args) => {
        if (window.frameBenchmark.force) { labelPreviewCaches.clear(); clearPreviewPartMeshCache(); }
        return originalPreview(...args);
      };
      document.addEventListener('change', event => {
        if (event.target.matches('#props [data-p="base.slot"]')) {
          window.frameBenchmark.start = performance.now();
          window.frameBenchmark.target = Number(event.target.value);
        }
      }, true);
      draw3D = (...args) => {
        const result = originalDraw(...args), bench = window.frameBenchmark;
        if (bench.start !== null && !pendingBuild && L.base.slot === bench.target) {
          const start = bench.start;
          bench.start = null;
          requestAnimationFrame(() => requestAnimationFrame(() => bench.samples.push(performance.now() - start)));
        }
        return result;
      };
    });
    const report = {};
    for (const mode of ['cached', 'forced']) {
      await t.eval(force => { window.frameBenchmark.force = force; window.frameBenchmark.samples = []; }, mode === 'forced');
      for (const [index, slot] of (mode === 'cached' ? [2, 1, 2] : [1, 2, 1]).entries()) {
        await t.prop('base.slot', slot);
        await t.page.waitForFunction(count => window.frameBenchmark.samples.length >= count, index + 1);
      }
      report[mode] = await t.eval(() => window.frameBenchmark.samples);
    }
    t.ok(report.cached.every(ms => ms >= 0) && report.forced.every(ms => ms >= 0), 'each input reaches a post-render frame opportunity');
    console.log('        LABEL_FRAME_OPPORTUNITY_BENCHMARK ' + JSON.stringify(report));
  },
  'assembly label color reports post-render frame opportunities': async t => {
    await t.open(); await t.act('newProject');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.eval(() => {
      const label = projectDesign('label');
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.symbol.style = 'twotone';
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 }),
        row({ t:'text', lines:[{ src:'custom', text:'Other' }], slot:4 }),
        row({ t:'mana', syms:[{ ...newMana('W'), slot:2 }, { ...newMana('U'), slot:4 }], size:8 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      const originalPreview = buildPreviewDrawer, originalDraw = draw3D, originalBuild = buildDrawerSystem;
      window.assemblyColorBenchmark = { force:false, start:null, target:null, key:null, samples:[], builds:0 };
      buildDrawerSystem = async (...args) => { window.assemblyColorBenchmark.builds++; return originalBuild(...args); };
      buildPreviewDrawer = async (...args) => {
        if (window.assemblyColorBenchmark.force) drawerPreviewCache = null;
        return originalPreview(...args);
      };
      draw3D = (...args) => {
        const result = originalDraw(...args), bench = window.assemblyColorBenchmark;
        const part = VIEW_MODEL?.parts.find(part => part.key === bench.key);
        if (bench.start !== null && !pendingBuild && part?.slot === bench.target) {
          const start = bench.start;
          bench.start = null;
          requestAnimationFrame(() => requestAnimationFrame(() => bench.samples.push(performance.now() - start)));
        }
        return result;
      };
    });
    const report = {};
    for (const key of ['label-1-base', 'label-1-symbol2', 'label-1-text', 'label-1-text_s4',
      'label-1-mana_s2', 'label-1-mana_s4']) {
      const samples = {};
      await t.eval(key => { window.assemblyColorBenchmark.key = key; }, key);
      for (const mode of ['cached', 'forced']) {
        const before = await t.eval(force => {
          window.assemblyColorBenchmark.force = force;
          window.assemblyColorBenchmark.samples = [];
          return window.assemblyColorBenchmark.builds;
        }, mode === 'forced');
        const secondGroup = /_s4$/.test(key);
        const slots = secondGroup ? (mode === 'cached' ? [5, 6, 5] : [6, 5, 6]) :
          (mode === 'cached' ? [1, 3, 1] : [3, 1, 3]);
        for (const [index, slot] of slots.entries()) {
          await t.eval(target => {
            const bench = window.assemblyColorBenchmark;
            bench.target = target;
            bench.start = performance.now();
            setPartColor(bench.key, target);
            bench.key = bench.key.replace(/(mana|text)_s\d+$/, `$1_s${target}`);
          }, slot);
          await t.page.waitForFunction(count => window.assemblyColorBenchmark.samples.length >= count, index + 1);
        }
        samples[mode] = await t.eval(() => window.assemblyColorBenchmark.samples);
        samples[mode + 'Builds'] = await t.eval(before => window.assemblyColorBenchmark.builds - before, before);
      }
      t.eq([samples.cachedBuilds, samples.forcedBuilds], [0, 3], `${key}: only forced color changes rebuild`);
      t.ok(samples.cached.every(ms => ms >= 0) && samples.forced.every(ms => ms >= 0),
        `${key}: each action reaches a post-render frame opportunity`);
      report[key] = samples;
    }
    console.log('        ASSEMBLY_LABEL_COLOR_FRAME_BENCHMARK ' + JSON.stringify(report));
  },
  'text group color reports post-render frame opportunities': async t => {
    await t.open();
    await t.eval(() => {
      L.arr.rows = [
        row({ t: 'text', lines: [{ src: 'custom', text: 'First label text' }], slot: 2 }),
        row({ t: 'text', lines: [{ src: 'custom', text: 'Second label text' }], slot: 3 })
      ];
      render();
    });
    await t.built();
    await t.eval(() => {
      const originalPreview = buildPreviewLabel, originalDraw = draw3D, originalBuild = buildLabel;
      window.textGroupBenchmark = { force: false, start: null, target: null, samples: [], builds: 0 };
      buildLabel = async (...args) => { window.textGroupBenchmark.builds++; return originalBuild(...args); };
      buildPreviewLabel = async (...args) => {
        if (window.textGroupBenchmark.force) { labelPreviewCaches.clear(); clearPreviewPartMeshCache(); }
        return originalPreview(...args);
      };
      draw3D = (...args) => {
        const result = originalDraw(...args), bench = window.textGroupBenchmark;
        if (bench.start !== null && !pendingBuild && L.arr.rows[1].items[0].slot === bench.target) {
          const start = bench.start;
          bench.start = null;
          requestAnimationFrame(() => requestAnimationFrame(() => bench.samples.push(performance.now() - start)));
        }
        return result;
      };
    });
    const report = {};
    for (const mode of ['cached', 'forced']) {
      const before = await t.eval(force => {
        window.textGroupBenchmark.force = force;
        window.textGroupBenchmark.samples = [];
        return window.textGroupBenchmark.builds;
      }, mode === 'forced');
      for (const [index, slot] of (mode === 'cached' ? [1, 3, 1] : [3, 1, 3]).entries()) {
        await t.eval(target => {
          const bench = window.textGroupBenchmark, old = L.arr.rows[1].items[0].slot;
          bench.target = target;
          bench.start = performance.now();
          setPartColor(`text_s${old}`, target);
        }, slot);
        await t.page.waitForFunction(count => window.textGroupBenchmark.samples.length >= count, index + 1);
      }
      report[mode] = await t.eval(() => window.textGroupBenchmark.samples);
      report[mode + 'Builds'] = await t.eval(before => window.textGroupBenchmark.builds - before, before);
    }
    t.eq([report.cachedBuilds, report.forcedBuilds], [0, 3], 'only forced color changes regenerate geometry');
    t.ok(report.cached.every(ms => ms >= 0) && report.forced.every(ms => ms >= 0), 'each action reaches a post-render frame opportunity');
    console.log('        TEXT_GROUP_FRAME_OPPORTUNITY_BENCHMARK ' + JSON.stringify(report));
  },
  'exact-position weld experiment reports handle solid equivalence': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const engine = await drawerManifold(), results = [];
      for (const style of ['loop', 'square', 'angled', 'bar', 'knob', 'recessed']) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { handle: style, labelMode: 'none', pullOut: 0 });
        applyDrawerAutoEdges(d);
        syncDrawerDepth(d);
        const model = await buildDrawerSystem(doc);
        for (const mesh of model.meshes.filter(m => m.role === 'handle')) {
          const vertices = new Map(), pos = [], remap = [], idx = [];
          for (let i = 0; i < mesh.pos.length; i += 3) {
            const point = [mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]], key = point.join(':');
            if (!vertices.has(key)) { vertices.set(key, pos.length / 3); pos.push(...point); }
            remap.push(vertices.get(key));
          }
          for (let i = 0; i < mesh.idx.length; i += 3) {
            const face = [remap[mesh.idx[i]], remap[mesh.idx[i + 1]], remap[mesh.idx[i + 2]]];
            if (new Set(face).size === 3) idx.push(...face);
          }
          const welded = { ...mesh, pos: new Float32Array(pos), idx: new Uint32Array(idx) };
          const original = drawerMeshToSolid(engine, mesh), candidate = drawerMeshToSolid(engine, welded);
          let missing, added;
          try {
            const originalStatus = original.status(), candidateStatus = candidate.status();
            const result = { style, name: mesh.name, originalStatus, candidateStatus,
              collapsed: (mesh.idx.length - idx.length) / 3, topology: meshTopology(welded),
              originalVolume: originalStatus === 'NoError' ? original.volume() : null,
              candidateVolume: candidateStatus === 'NoError' ? candidate.volume() : null };
            if (originalStatus === 'NoError' && candidateStatus === 'NoError') {
              missing = original.subtract(candidate);
              added = candidate.subtract(original);
              result.differenceStatus = [missing.status(), added.status()];
              result.differenceVolume = [missing.volume(), added.volume()];
            }
            results.push(result);
          } finally {
            if (missing) missing.delete();
            if (added) added.delete();
            candidate.delete();
            original.delete();
          }
        }
      }
      return results;
    });
    t.eq([...new Set(results.map(result => result.style))], ['loop', 'square', 'angled', 'bar', 'knob', 'recessed'],
      'every handle style was examined');
    console.log('        WELD_EXPERIMENT ' + JSON.stringify(results));
  },
  'drawer generation stage profile reports mesh and render metrics': async t => {
    await t.open();
    await t.act('newDrawers');
    const result = await t.eval(async () => {
      const doc = drawerDefaults();
      Object.assign(doc.drawers, { columns: 2, rows: 2 });
      syncDrawerDepth(doc.drawers);
      const stages = {};
      let beforeShape, afterShape;
      const countDegenerate = model => model.meshes.filter(m => m.role === 'handle' || m.role === 'housing').map(mesh => {
        let count = 0;
        for (let i = 0; i < mesh.idx.length; i += 3) {
          const points = [0, 1, 2].map(n => Array.from(mesh.pos.slice(mesh.idx[i + n] * 3, mesh.idx[i + n] * 3 + 3)));
          const a = points[1].map((v, j) => v - points[0][j]), b = points[2].map((v, j) => v - points[0][j]);
          if (Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) < 1e-10) count++;
        }
        return { key: mesh.key, count };
      });
      const original = { drawerGeometryWorker, drawerShapeEdges, blendDrawerHousingEdges };
      const add = (name, start) => {
        const entry = stages[name] || (stages[name] = { calls: 0, ms: 0 });
        entry.calls++;
        entry.ms += performance.now() - start;
      };
      drawerGeometryWorker = async (...args) => { const start = performance.now(); try { return await original.drawerGeometryWorker(...args); } finally { if (args[2].traySettings) add('trayConstructionWorker', start); else if (args[2].mesh) add('trimWorker', start); } };
      drawerShapeEdges = async (...args) => {
        beforeShape = countDegenerate(args[0]);
        const start = performance.now();
        try { return await original.drawerShapeEdges(...args); }
        finally { add('shapeWorker', start); afterShape = countDegenerate(args[0]); }
      };
      blendDrawerHousingEdges = async (...args) => { const start = performance.now(); try { return await original.blendDrawerHousingEdges(...args); } finally { add('housingBlend', start); } };
      try {
        const start = performance.now();
        const model = await buildDrawerSystem(doc);
        const totalMs = performance.now() - start;
        const components = model.meshes.map(mesh => {
          let zeroArea = 0, duplicateFaces = 0;
          const faces = new Set(), vertices = new Map(), pos = [], remap = [];
          for (let i = 0; i < mesh.pos.length; i += 3) {
            const point = [mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]];
            const key = point.join(':');
            if (!vertices.has(key)) {
              vertices.set(key, pos.length / 3);
              pos.push(...point);
            }
            remap.push(vertices.get(key));
          }
          const weldedIndices = [];
          let collapsedFaces = 0;
          for (let i = 0; i < mesh.idx.length; i += 3) {
            const ids = [mesh.idx[i], mesh.idx[i + 1], mesh.idx[i + 2]];
            const welded = ids.map(id => remap[id]);
            if (new Set(welded).size < 3) collapsedFaces++;
            else weldedIndices.push(...welded);
            const key = ids.slice().sort((a, b) => a - b).join(':');
            if (faces.has(key)) duplicateFaces++;
            faces.add(key);
            const p = ids.map(id => [mesh.pos[id * 3], mesh.pos[id * 3 + 1], mesh.pos[id * 3 + 2]]);
            const a = p[1].map((v, j) => v - p[0][j]), b = p[2].map((v, j) => v - p[0][j]);
            const cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
            if (Math.hypot(...cross) < 1e-10) zeroArea++;
          }
          const welded = { pos: new Float32Array(pos), idx: new Uint32Array(weldedIndices) };
          return { key: mesh.key, triangles: mesh.idx.length / 3, zeroArea, duplicateFaces, collapsedFaces,
            coincidentVertices: mesh.pos.length / 3 - pos.length / 3, weldedTopology: meshTopology(welded) };
        });
        return { totalMs, stages, beforeShape, afterShape, components, rendered: {
          calls: V3.renderer.info.render.calls,
          triangles: V3.renderer.info.render.triangles,
          geometries: V3.renderer.info.memory.geometries
        } };
      } finally {
        drawerGeometryWorker = original.drawerGeometryWorker;
        drawerShapeEdges = original.drawerShapeEdges;
        blendDrawerHousingEdges = original.blendDrawerHousingEdges;
      }
    });
    t.ok(result.components.length > 0, 'profile contains drawer components');
    console.log('        STAGE_PROFILE ' + JSON.stringify(result));
  }
};
