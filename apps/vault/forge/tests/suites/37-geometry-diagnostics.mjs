export const tests = {
  'indexed preview preserves flat shading and reduces buffers': async t => {
    await t.open();
    const label = await t.eval(() => {
      window.indexedPreviewExperiment = () => {
        const renderer = V3.renderer, target = new THREE.WebGLRenderTarget(320, 192);
        const oldTarget = renderer.getRenderTarget(), originals = [];
        const pixels = () => {
          const out = new Uint8Array(320 * 192 * 4);
          renderer.setRenderTarget(target);
          renderer.render(V3.scene, V3.camera);
          renderer.readRenderTargetPixels(target, 0, 0, 320, 192, out);
          return out;
        };
        const hits = () => {
          const ray = new THREE.Raycaster(), result = [];
          for (const x of [-0.5, 0, 0.5]) for (const y of [-0.5, 0, 0.5]) {
            ray.setFromCamera(new THREE.Vector2(x, y), V3.camera);
            const hit = ray.intersectObjects(V3.group.children, false)[0];
            result.push(hit ? hit.object.userData.key : null);
          }
          return result;
        };
        try {
          const indexed = pixels(), indexedHits = hits();
          let before = 0, after = 0;
          for (const mesh of V3.group.children) {
            if (!mesh.geometry.index || !mesh.material.flatShading) throw new Error('Expected an indexed flat-shaded preview.');
            const geometry = mesh.geometry.toNonIndexed();
            geometry.computeVertexNormals();
            for (const attr of Object.values(geometry.attributes)) before += attr.array.byteLength;
            for (const attr of Object.values(mesh.geometry.attributes)) after += attr.array.byteLength;
            after += mesh.geometry.index.array.byteLength;
            originals.push({ mesh, geometry: mesh.geometry, flat: mesh.material.flatShading, legacy: geometry });
            mesh.geometry = geometry;
            mesh.material.flatShading = false;
            mesh.material.needsUpdate = true;
          }
          const baseline = pixels();
          let total = 0, different = 0;
          for (let i = 0; i < indexed.length; i++) {
            const diff = Math.abs(indexed[i] - baseline[i]);
            total += diff;
            if (diff > 2) different++;
          }
          return { before, after, mean: total / indexed.length, different: different / indexed.length,
            picking: JSON.stringify(indexedHits) === JSON.stringify(hits()), hitCount: indexedHits.filter(Boolean).length };
        } finally {
          for (const item of originals) {
            item.mesh.geometry = item.geometry;
            item.mesh.material.flatShading = item.flat;
            item.mesh.material.needsUpdate = true;
            item.legacy.dispose();
          }
          renderer.setRenderTarget(oldTarget);
          target.dispose();
          paint3D();
        }
      };
      return window.indexedPreviewExperiment();
    });
    await t.act('newDrawers');
    const drawer = await t.eval(() => window.indexedPreviewExperiment());
    await t.prop('drawers.cardImage', '__builtin_alpha');
    await t.page.waitForFunction(() => !!CARD_TEXTURES.get('__builtin_alpha'));
    await t.built();
    const textured = await t.eval(() => ({
      ...window.indexedPreviewExperiment(),
      count: V3.group.children.filter(mesh => mesh.material.map && mesh.geometry.getAttribute('uv')).length
    }));
    for (const [name, result] of [['label', label], ['drawer', drawer], ['textured drawer', textured]]) {
      console.log(`        indexed ${name} preview: ${JSON.stringify(result)}`);
      t.ok(result.after < result.before, `${name}: indexed positions and indices use less buffer memory`);
      t.ok(result.mean < 2 && result.different < 0.02, `${name}: indexed pixels match legacy flat shading closely`);
      t.ok(result.picking && result.hitCount > 0, `${name}: raycast picking matches the legacy preview`);
    }
    t.ok(textured.count > 0, 'textured card UVs are included in the comparison');
  },
  'preview falls back when indexed flat shading is unavailable': async t => {
    await t.open();
    const fallback = await t.eval(() => {
      const supports = supportsIndexedPreview;
      VIEW_MESHES = VIEW_MESHES.map(mesh => ({ ...mesh }));
      supportsIndexedPreview = () => false;
      try {
        draw3D();
        return V3.group.children.length > 0 &&
          V3.group.children.every(mesh => !mesh.geometry.index && !mesh.material.flatShading && !!mesh.geometry.getAttribute('normal')) &&
          !supports({ capabilities: { isWebGL2: false }, extensions: { has: () => false } }) &&
          !supports({ capabilities: { isWebGL2: false }, extensions: { has: name => name === 'OES_standard_derivatives' } }) &&
          supports({ capabilities: { isWebGL2: false }, extensions: { has: () => true } });
      } finally { supportsIndexedPreview = supports; }
    });
    t.ok(fallback, 'unsupported WebGL devices retain the non-indexed normal-buffer path');
  },
  'diagnostics are opt-in and report geometry, cache and renderer activity': async t => {
    await t.open();
    t.eq(await t.eval(() => typeof window.forgeGeometryDiagnostics), 'undefined', 'diagnostics are disabled by default');
    await t.open('?geometryDiagnostics=1');
    await t.eval(() => { window.forgeGeometryDiagnostics.reset(); render(); });
    await t.built();
    const reused = await t.eval(() => {
      paint3D();
      const report = window.forgeGeometryDiagnostics.snapshot();
      return { report, actual: meshStats(MESHES) };
    });
    t.eq([reused.report.printable.triangles, reused.report.printable.vertices],
      [reused.actual.tris, reused.actual.verts], 'reported printable totals match the model');
    t.ok(reused.report.printable.components.length > 0 && reused.report.printable.uniqueBufferBytes > 0, 'component counts and buffer bytes are reported');
    t.ok(reused.report.caches.labelPreview.hits > 0, 'unchanged preview cache hits are counted');
    t.ok(reused.report.renderer.geometries > 0 && reused.report.render.lastCpuMs >= 0, 'renderer activity is reported');
    t.eq(reused.report.memory.gpuBytes, null, 'unavailable GPU memory is explicit');
    const width = await t.eval(() => Number(L.size.w));
    await t.prop('size.w', width + 1);
    const changed = await t.eval(() => window.forgeGeometryDiagnostics.snapshot());
    t.ok(changed.caches.labelPreview.misses > 0, 'geometry changes report a cache miss');
    t.ok(changed.caches.labelPreview.lastReason.includes('document.size.w'), 'label misses identify the changed field');
    const categories = await t.eval(() => {
      const cached = { key: JSON.stringify([{ a:1, b:2 }]) };
      return {
        reordered: previewCacheMissReason(cached, JSON.stringify([{ b:2, a:1 }]), ['document'], []),
        asset: previewCacheMissReason(cached, cached.key, ['document'], [['library', true]])
      };
    });
    t.eq(categories.reordered, 'document serialization changed', 'serialization-only misses are identified');
    t.ok(categories.asset.includes('library'), 'changed asset references are identified');
    t.ok(changed.timings.labelGenerationAndMeshing.count > 0 && changed.timings.labelGenerationAndMeshing.lastMs >= 0,
      'label generation and meshing are timed');
    const booleans = await t.eval(() => {
      window.forgeGeometryDiagnostics.reset();
      const a = gRect(20, 20), b = gRect(10, 10);
      gUnion(a); gDiff(a, b); gInter(a, b);
      return window.forgeGeometryDiagnostics.snapshot().timings;
    });
    for (const operation of ['polygonUnion', 'polygonDifference', 'polygonIntersection'])
      t.ok(booleans[operation].count === 1 && booleans[operation].lastMs >= 0, `${operation} is measured independently`);
    const workerPolygons = await t.eval(async () => {
      window.forgeGeometryDiagnostics.reset();
      drawerTrayCache = null;
      const doc = drawerDefaults();
      Object.assign(doc.drawers, { columns:1, rows:1, labelMode:'none', handle:'none' });
      await buildDrawerSystem(doc);
      return window.forgeGeometryDiagnostics.snapshot().timings;
    });
    t.ok(workerPolygons.polygonIntersection.count > 0 && workerPolygons.polygonUnion.count > 0,
      'polygon timings from the tray worker are included in diagnostics');
    await t.act('newDrawers');
    const drawer = await t.eval(() => window.forgeGeometryDiagnostics.snapshot());
    t.ok(drawer.timings.trayConstructionWorker.count > 0 && drawer.timings.shapeWorker.count > 0, 'worker stages are timed');
    t.ok(drawer.timings.manifoldEvaluationAndExtraction.count > 0 &&
      drawer.timings.manifoldEvaluationAndExtraction.lastMs >= 0,
      'lazy Manifold evaluation and mesh extraction in workers are timed');
    t.ok(drawer.caches.tray.misses > 0 && drawer.caches.drawerPreview.misses > 0, 'drawer cache misses are counted');
    const housingWall = await t.eval(() => L.drawers.housingWall);
    await t.prop('drawers.housingWall', housingWall + 0.1);
    const drawerReason = await t.eval(() => window.forgeGeometryDiagnostics.snapshot().caches.drawerPreview.lastReason);
    t.ok(drawerReason.includes('document.drawers.housingWall'), 'assembly misses identify the changed field');
    const reasons = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 1, rows: 1, labelMode: 'none' });
      syncDrawerDepth(d);
      drawerTrayCache = null; drawerShapeCache = null;
      await buildDrawerSystem(doc);
      d.slotWidth += 0.1;
      await buildDrawerSystem(doc);
      const tray = window.forgeGeometryDiagnostics.snapshot().caches.tray.lastReason;
      d.handleFillet *= 0.75;
      await buildDrawerSystem(doc);
      const shaping = window.forgeGeometryDiagnostics.snapshot().caches.shaping.lastReason;
      const original = drawerShapeEdges;
      try {
        drawerShapeEdges = async (model, ...args) => {
          const handle = model.meshes.find(mesh => mesh.role === 'handle');
          for (let i = 0; i < handle.pos.length; i += 3) handle.pos[i] += 0.1;
          return original(model, ...args);
        };
        await buildDrawerSystem(doc);
        return { tray, shaping, mesh: window.forgeGeometryDiagnostics.snapshot().caches.shaping.lastReason };
      } finally { drawerShapeEdges = original; }
    });
    t.ok(reasons.tray.includes('slotWidth'), 'tray misses identify the changed dependency');
    t.ok(reasons.shaping.includes('handleFillet'), 'shaping misses identify the changed dependency');
    t.ok(reasons.mesh.includes('input meshes'), 'shaping misses identify changed input geometry');
  }
};
