export const tests = {
  'repeated label previews share only matching geometry and remain independently positioned': async t => {
    await t.open(); await t.act('newDrawers');
    const result = await t.eval(async () => {
      const label = newLabel();
      label.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const different = clone(label);
      different.arr.rows[0].items[0].lines[0].text = 'Different label';
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns:3, rows:1,
        labels:[{label:clone(label)},{label:clone(label)},{label:different}] });
      syncDrawerDepth(d);
      const model = await buildDrawerSystem(doc), original = { doc:VIEW_DOC,model:VIEW_MODEL,meshes:VIEW_MESHES,
        preview:clone(PROJECT.preview) };
      try {
        VIEW_DOC=doc; VIEW_MODEL=model; VIEW_MESHES=drawerPreviewMeshes(model,d); draw3D();
        const child = key => V3.group.children.find(item => item.userData.key === key);
        const first=child('label-1-text'), second=child('label-2-text'), third=child('label-3-text');
        const source=model.meshes.filter(mesh=>mesh.role==='label'), before=crc32(stlBinary(source));
        const shared=first.geometry===second.geometry, distinct=second.geometry!==third.geometry;
        const independent=source.every((mesh,i)=>source.every((other,j)=>i===j||
          (mesh.pos!==other.pos && mesh.idx!==other.idx)));
        const old=VIEW_MESHES.find(mesh=>mesh.key==='label-2-text');
        const moved=positionPreviewMesh(old.previewSource,old.previewOffset[1]-30,old.previewOffset[2]);
        VIEW_MESHES=VIEW_MESHES.map(mesh=>mesh===old?moved:mesh);
        moved.slot=3; draw3D();
        const updated=child('label-2-text'), positions=updated.geometry.getAttribute('position').array;
        const offset=updated.position.toArray();
        let difference=0;
        for(let i=0;i<positions.length;i++)
          difference=Math.max(difference,Math.abs(Math.fround(positions[i]+Math.fround(offset[i%3]))-moved.pos[i]));
        PROJECT.preview.drawers['1-1']={opening:{unit:'percent',value:25}};
        refreshPreviewPlacement();
        const placed=child('label-1-text'), placedMesh=VIEW_MESHES.find(mesh=>mesh.key==='label-1-text');
        const placedPos=placed.geometry.getAttribute('position').array, placedOffset=placed.position.toArray();
        let placementDifference=0;
        for(let i=0;i<placedPos.length;i++)
          placementDifference=Math.max(placementDifference,Math.abs(Math.fround(placedPos[i]+Math.fround(placedOffset[i%3]))-placedMesh.pos[i]));
        const sharedGeometry=placed.geometry;
        let disposed=0;
        sharedGeometry.addEventListener('dispose',()=>disposed++);
        LAYERS_OFF.add('label-1-text'); draw3D();
        const retained=child('label-2-text').geometry===sharedGeometry && disposed===0;
        LAYERS_OFF.add('label-2-text'); draw3D();
        const released=disposed===1;
        LAYERS_OFF.delete('label-1-text'); LAYERS_OFF.delete('label-2-text'); draw3D();
        const supports=supportsIndexedPreview;
        let fallback;
        try {
          supportsIndexedPreview=()=>false; draw3D();
          fallback=child('label-1-text').geometry===child('label-2-text').geometry &&
            !child('label-1-text').geometry.index && !!child('label-1-text').geometry.getAttribute('normal');
        } finally {
          supportsIndexedPreview=supports; draw3D();
        }
        return { shared,distinct,independent,difference,
          stillShared:first.geometry===updated.geometry,
          differentMaterial:first.material.color.getHex()!==updated.material.color.getHex(),
          placementDifference,retained,released,fallback,
          sameExport:before===crc32(stlBinary(source)) };
      } finally {
        PROJECT.preview=original.preview;
        VIEW_DOC=original.doc; VIEW_MODEL=original.model; VIEW_MESHES=original.meshes; draw3D();
      }
    });
    t.ok(result.shared && result.distinct && result.independent, 'only matching label parts share preview geometry');
    t.ok(result.stillShared && result.difference <= 0.0001 && result.differentMaterial,
      'position and material remain independent');
    t.ok(result.placementDifference <= 0.0001 && result.retained && result.released && result.fallback,
      'preview placement stays accurate, the last visible user releases geometry, and the fallback shares safely');
    t.ok(result.sameExport, 'preview changes do not modify printable meshes');
  },
  'inactive magnet dimensions reuse the printable tray template': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, original = drawerGeometryWorker;
      Object.assign(d, { columns:1, rows:1, labelMode:'none', handle:'none', magnetCount:0 });
      syncDrawerDepth(d);
      let builds = 0;
      drawerGeometryWorker = async (...args) => {
        if (args[2].traySettings || args[2].mesh) builds++;
        return original(...args);
      };
      const tray = model => model.meshes.find(mesh => mesh.role === 'tray');
      try {
        drawerTrayCache = null;
        const first = await buildDrawerSystem(doc);
        for (const [field, value] of [['magnetDiameter',7], ['magnetThickness',2.2],
          ['magnetTolerance',0.15], ['magnetSkin',0.7]]) {
          d[field] = value;
          await buildDrawerSystem(doc);
        }
        const afterInactive = builds;
        d.magnetCount = 1;
        d.drawerRearWall = d.housingRearWall = d.magnetThickness + 2 * d.magnetTolerance + 2 * d.magnetSkin;
        syncDrawerDepth(d);
        const enabled = await buildDrawerSystem(doc), afterEnable = builds;
        drawerTrayCache = null;
        const fresh = await buildDrawerSystem(doc), a = tray(enabled), b = tray(fresh);
        d.magnetDiameter += 1;
        const beforeActive = builds, active = tray(await buildDrawerSystem(doc));
        const activeInvalidated = builds === beforeActive + 1;
        drawerTrayCache = null;
        const activeFresh = tray(await buildDrawerSystem(doc));
        return { afterInactive, afterEnable,
          changed:a.idx.length !== tray(first).idx.length || a.pos.length !== tray(first).pos.length,
          equal:a.pos.length === b.pos.length && a.idx.length === b.idx.length &&
            a.pos.every((value, i) => Object.is(value, b.pos[i])) &&
            a.idx.every((value, i) => value === b.idx[i]),
          warnings:JSON.stringify(enabled.warnings) === JSON.stringify(fresh.warnings), activeInvalidated,
          activeEqual:active.pos.length === activeFresh.pos.length && active.idx.length === activeFresh.idx.length &&
            active.pos.every((value, i) => Object.is(value, activeFresh.pos[i])) &&
            active.idx.every((value, i) => value === activeFresh.idx[i]) };
      } finally { drawerGeometryWorker = original; drawerTrayCache = null; }
    });
    t.eq([result.afterInactive, result.afterEnable], [1, 2], 'only enabling magnets rebuilds the tray');
    t.ok(result.changed && result.equal && result.warnings, 'enabled magnet geometry matches a fresh tray');
    t.ok(result.activeInvalidated && result.activeEqual, 'active magnet dimensions invalidate the tray template');
  },
  'unchanged tray settings reuse a template without sharing placed meshes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, labelMode: 'none', handle: 'none' });
      syncDrawerDepth(d);
      const worker = drawerGeometryWorker;
      let builds = 0, trims = 0;
      drawerGeometryWorker = async (...args) => {
        if (args[2].traySettings) { builds++; if (args[2].front) trims++; }
        else if (args[2].mesh) trims++;
        return worker(...args);
      };
      const trays = model => model.meshes.filter(m => m.role === 'tray');
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        const first = await buildDrawerSystem(doc);
        const expected = structuredClone(trays(first));
        trays(first)[0].pos[0] += 1;
        const second = await buildDrawerSystem(doc);
        const reused = [builds, trims];
        d.showMagnets = !d.showMagnets;
        d.handleDepth += 0.5;
        let started = performance.now();
        const appearance = await buildDrawerSystem(doc);
        const reusedMs = performance.now() - started;
        const unrelated = [builds, trims];
        drawerTrayCache = null;
        started = performance.now();
        const fresh = await buildDrawerSystem(doc);
        const freshMs = performance.now() - started;
        const invalidated = [builds, trims];
        d.width += 1;
        await buildDrawerSystem(doc);
        return { reused, unrelated, invalidated, reusedMs, freshMs, changedDimensions: [builds, trims],
          equal: same(expected, trays(second)) && same(trays(second), trays(appearance)) && same(trays(appearance), trays(fresh)),
          warnings: JSON.stringify(second.warnings) === JSON.stringify(fresh.warnings),
          independent: trays(second).every((mesh, i) => mesh.pos !== trays(first)[i].pos && mesh.idx !== trays(first)[i].idx) };
      } finally {
        drawerGeometryWorker = worker;
      }
    });
    t.eq(result.reused, [1, 1], 'unchanged settings skip tray generation and trimming');
    t.eq(result.unrelated, [1, 1], 'handle and display settings do not rebuild the tray');
    t.eq(result.invalidated, [2, 2], 'clearing the cache rebuilds the template');
    t.eq(result.changedDimensions, [3, 3], 'changed dimensions invalidate the template');
    t.ok(result.equal && result.warnings && result.independent, 'reused trays match fresh, independent geometry');
    console.log(`        unrelated settings update: reused ${Math.round(result.reusedMs)} ms, fresh ${Math.round(result.freshMs)} ms`);
  },
  'tray geometry changes invalidate the template': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 1, rows: 1, labelMode: 'none', handle: 'none' });
      syncDrawerDepth(d);
      const worker = drawerGeometryWorker;
      let builds = 0;
      drawerGeometryWorker = async (...args) => {
        if (args[2].traySettings || args[2].mesh) builds++;
        return worker(...args);
      };
      const tray = model => model.meshes.find(mesh => mesh.role === 'tray');
      try {
        drawerTrayCache = null;
        await buildDrawerSystem(doc);
        const changes = [
          () => { d.slotWidth += 0.1; },
          () => { d.drawerRearWall += 0.1; },
          () => { d.insideRadius = 0; },
          () => { d.magnetCount = 2; },
          () => { d.perforation.floor = 'square'; }
        ];
        const samples = [];
        for (const change of changes) {
          change();
          const before = builds, updated = await buildDrawerSystem(doc), after = builds;
          drawerTrayCache = null;
          const fresh = await buildDrawerSystem(doc);
          const a = tray(updated), b = tray(fresh);
          samples.push({ invalidated: after === before + 1,
            equal: a.pos.length === b.pos.length && a.idx.length === b.idx.length &&
              a.pos.every((value, i) => value === b.pos[i]) && a.idx.every((value, i) => value === b.idx[i]),
            warnings: JSON.stringify(updated.warnings) === JSON.stringify(fresh.warnings) });
        }
        return samples;
      } finally {
        drawerGeometryWorker = worker;
        drawerTrayCache = null;
      }
    });
    t.ok(results.every(sample => sample.invalidated && sample.equal && sample.warnings),
      'slots, rear wall, radii, magnets and perforations rebuild to the same geometry as an uncached build');
  },
  'drawer quantity and position changes reuse tray generation without changing placed meshes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 1, rows: 1, labelMode: 'none', handle: 'none' });
      syncDrawerDepth(d);
      const worker = drawerGeometryWorker;
      let builds = 0, trims = 0;
      drawerGeometryWorker = async (...args) => {
        if (args[2].traySettings) { builds++; if (args[2].front) trims++; }
        else if (args[2].mesh) trims++;
        return worker(...args);
      };
      const trays = model => model.meshes.filter(mesh => mesh.role === 'tray');
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        drawerTrayCache = null;
        await buildDrawerSystem(doc);
        const samples = [];
        for (const [columns, rows, pullOut] of [[2, 1, 8], [2, 2, 8], [1, 1, 8], [1, 1, 10]]) {
          d.columns = columns; d.rows = rows; d.pullOut = pullOut;
          const cached = await buildDrawerSystem(doc);
          const beforeFresh = [builds, trims];
          drawerTrayCache = null;
          const fresh = await buildDrawerSystem(doc);
          samples.push({ beforeFresh, equal: same(trays(cached), trays(fresh)),
            independent: trays(cached).every((mesh, i, all) => all.every((other, j) => i === j || (mesh.pos !== other.pos && mesh.idx !== other.idx))),
            warnings: JSON.stringify(cached.warnings) === JSON.stringify(fresh.warnings) });
        }
        return samples;
      } finally {
        drawerGeometryWorker = worker;
        drawerTrayCache = null;
      }
    });
    t.eq(result.map(sample => sample.beforeFresh), [[1, 1], [2, 2], [3, 3], [4, 4]], 'quantity and position changes do not regenerate or trim trays');
    t.ok(result.every(sample => sample.equal && sample.independent && sample.warnings), 'placed printable trays match fresh independent builds');
  },
  'drawer column control retains its tray template': async t => {
    await t.open();
    await t.act('newDrawers');
    const columns = await t.eval(() => {
      const original = drawerGeometryWorker;
      window.quantityTrayBuilds = 0;
      drawerGeometryWorker = (...args) => {
        if (args[2].traySettings) window.quantityTrayBuilds++;
        return original(...args);
      };
      return L.drawers.columns;
    });
    await t.prop('drawers.columns', columns + 1);
    const result = await t.eval(() => ({ builds: window.quantityTrayBuilds,
      count: MODEL.meshes.filter(mesh => mesh.role === 'tray').length,
      expected: L.drawers.columns * L.drawers.rows }));
    t.eq(result.builds, 0, 'changing columns in the UI does not rebuild the template');
    t.eq(result.count, result.expected, 'preview has the new number of independently placed trays');
  },
  'repeated drawer labels reuse generation without changing printable meshes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 2, slotCount: 0, autoEdges: false, insideRadius: 0,
        outsideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, handle: 'none', antiTipGuides: false });
      d.perforation.floor = 'solid';
      d.perforation.sides = 'solid';
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example' }], slot: 2 })];
      d.labels = Array.from({ length: 4 }, () => ({ label: clone(label) }));
      d.labels[3].label.arr.rows[0].items[0].lines[0].text = 'Different';
      syncDrawerDepth(d);
      const original = buildLabel;
      let builds = 0;
      buildLabel = async (...args) => { builds++; return original(...args); };
      try {
        const cached = await buildDrawerSystem(doc);
        const cachedBuilds = builds;
        builds = 0;
        const distinct = clone(doc);
        distinct.drawers.labels.forEach((entry, i) => { entry.label.name = 'distinct-' + i; });
        const uncached = await buildDrawerSystem(distinct);
        const cachedLabels = cached.meshes.filter(m => m.role === 'label');
        const otherLabels = uncached.meshes.filter(m => m.role === 'label');
        const equal = cachedLabels.length === otherLabels.length && cachedLabels.every((mesh, i) => {
          const other = otherLabels[i];
          return mesh.key === other.key && mesh.slot === other.slot &&
            mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
            mesh.pos.every((value, j) => value === other.pos[j]) &&
            mesh.idx.every((value, j) => value === other.idx[j]);
        });
        return { cachedBuilds, uncachedBuilds: builds, equal,
          closed: cachedLabels.every(m => !meshTopology(m).invalid && !meshTopology(m).winding),
          independent: cachedLabels.every((m, i) => cachedLabels.every((other, j) => i === j || m.pos !== other.pos)) };
      } finally {
        buildLabel = original;
      }
    });
    t.eq([result.cachedBuilds, result.uncachedBuilds], [2, 4], 'only identical documents share generation');
    t.ok(result.equal, 'cached and independently built printable meshes match exactly');
    t.ok(result.closed, 'printable label meshes remain closed and consistently wound');
    t.ok(result.independent, 'placed meshes have independent position arrays');
  },
  'an asset failure does not cache an incomplete label for later drawers': async t => {
    await t.open();
    const builds = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, slotCount: 0, autoEdges: false, insideRadius: 0,
        outsideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, handle: 'none', antiTipGuides: false });
      d.perforation.floor = 'solid';
      d.perforation.sides = 'solid';
      const label = newLabel();
      label.arr.rows = [];
      d.labels = [{ label: clone(label) }, { label: clone(label) }];
      syncDrawerDepth(d);
      const original = buildLabel;
      let count = 0;
      buildLabel = async (...args) => {
        count++;
        const model = await original(...args);
        if (count === 1) assetLoadFailures++;
        return model;
      };
      try {
        await buildDrawerSystem(doc);
        return count;
      } finally {
        buildLabel = original;
      }
    });
    t.eq(builds, 2, 'a label is retried after an asset load failure');
  }
};
