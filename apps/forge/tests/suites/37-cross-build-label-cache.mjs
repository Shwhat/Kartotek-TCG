export const tests = {
  'unchanged project dividers reuse printable meshes across drawer builds': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, slotCount: 1, labelMode: 'none', handle: 'none' });
      syncDrawerDepth(d);
      const divider = newDivider();
      divider.set = clone(LIB.sets[0]);
      divider.arr.rows = [row({ t: 'text', lines: [{ src: 'short' }], slot: 2 })];
      const original = buildLabel, library = LIB, uploads = UPLOADS, names = SAVED.presets.shortNames;
      let builds = 0;
      buildLabel = async (...args) => { builds++; return original(...args); };
      const dividers = model => model.meshes.filter(mesh => mesh.role === 'divider');
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        drawerDividerCache = null;
        SAVED.presets.shortNames = { [divider.set.code]: 'First' };
        const first = await buildDrawerSystem(doc, {}, divider);
        d.width += 1;
        const second = await buildDrawerSystem(doc, {}, divider);
        const reused = builds;
        drawerDividerCache = null;
        const fresh = await buildDrawerSystem(doc, {}, divider);
        const freshCount = builds;
        SAVED.presets.shortNames[divider.set.code] = 'Changed short name';
        const changed = await buildDrawerSystem(doc, {}, divider);
        const changedCount = builds;
        divider.arr.rows[0].items[0].lines[0] = { src: 'custom', text: 'Different' };
        await buildDrawerSystem(doc, {}, divider);
        const documentCount = builds;
        UPLOADS = UPLOADS.slice();
        await buildDrawerSystem(doc, {}, divider);
        const uploadsCount = builds;
        LIB = { ...LIB };
        await buildDrawerSystem(doc, {}, divider);
        return { reused, freshCount, changedCount, documentCount, uploadsCount, libraryCount: builds,
          equal: same(dividers(second), dividers(fresh)), changed: !same(dividers(second), dividers(changed)),
          independent: dividers(first).every((mesh, i) => mesh.pos !== dividers(second)[i].pos && mesh.idx !== dividers(second)[i].idx) };
      } finally {
        buildLabel = original;
        LIB = library;
        UPLOADS = uploads;
        SAVED.presets.shortNames = names;
        drawerDividerCache = null;
      }
    });
    t.eq([result.reused, result.freshCount, result.changedCount, result.documentCount, result.uploadsCount, result.libraryCount], [1, 2, 3, 4, 5, 6],
      'drawer changes reuse dividers while document, short names and asset changes invalidate them');
    t.ok(result.equal && result.changed && result.independent, 'reused divider placements match fresh independent printable meshes');
  },
  'failed and aborted divider builds are not retained': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 1, rows: 1, slotCount: 1, labelMode: 'none', handle: 'none' });
      syncDrawerDepth(d);
      const divider = newDivider(), original = buildLabel, controller = new AbortController();
      let builds = 0, fail = true, abort = false;
      buildLabel = async (...args) => {
        builds++;
        const model = await original(...args);
        if (fail) { assetLoadFailures++; fail = false; }
        if (abort) { controller.abort(); abort = false; }
        return model;
      };
      try {
        drawerDividerCache = null;
        await buildDrawerSystem(doc, {}, divider);
        await buildDrawerSystem(doc, {}, divider);
        const afterFailure = builds;
        drawerDividerCache = null;
        abort = true;
        let cancelled = false;
        try { await buildDrawerSystem(doc, {}, divider, controller.signal); }
        catch (error) { if (error.name !== 'AbortError') throw error; cancelled = true; }
        await buildDrawerSystem(doc, {}, divider);
        return { afterFailure, afterAbort: builds, cancelled };
      } finally {
        buildLabel = original;
        drawerDividerCache = null;
      }
    });
    t.eq([result.afterFailure, result.afterAbort], [2, 4], 'failed and cancelled divider generation is retried');
    t.ok(result.cancelled, 'the cancelled drawer build is rejected');
  },
  'unchanged labels reuse meshes across drawer builds and invalidate on changes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, slotCount: 0, autoEdges: false, insideRadius: 0,
        outsideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, handle: 'none', antiTipGuides: false });
      d.perforation.floor = 'solid';
      d.perforation.sides = 'solid';
      d.labels = [{ labelId: 'label' }, { labelId: 'label' }];
      syncDrawerDepth(d);
      const label = newLabel();
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example' }], slot: 2 })];
      const originalBuild = buildLabel, originalLib = LIB;
      let builds = 0;
      buildLabel = async (...args) => { builds++; return originalBuild(...args); };
      const labels = model => model.meshes.filter(m => m.role === 'label');
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        const first = await buildDrawerSystem(doc, { label });
        d.showMagnets = !d.showMagnets;
        const second = await buildDrawerSystem(doc, { label });
        const reused = builds;
        const distinctArrays = labels(first).every((mesh, i) => mesh.pos !== labels(second)[i].pos && mesh.idx !== labels(second)[i].idx);
        const freshLabel = clone(label);
        freshLabel.name = 'fresh build';
        const fresh = await buildDrawerSystem(doc, { label: freshLabel });
        const freshCount = builds;
        const changed = clone(label);
        changed.arr.rows[0].items[0].lines[0].text = 'Changed';
        const changedModel = await buildDrawerSystem(doc, { label: changed });
        const changedCount = builds;
        LIB = { ...LIB };
        await buildDrawerSystem(doc, { label: changed });
        return { reused, freshCount, changedCount, libraryCount: builds, distinctArrays,
          equal: same(labels(second), labels(fresh)), changed: !same(labels(second), labels(changedModel)) };
      } finally {
        buildLabel = originalBuild;
        LIB = originalLib;
      }
    });
    t.eq([result.reused, result.freshCount, result.changedCount, result.libraryCount], [1, 2, 3, 4],
      'document and library changes invalidate the retained template');
    t.ok(result.distinctArrays && result.equal && result.changed, 'placed labels match fresh output and remain independent');
  },
  'failed assets are retried before a label is retained across builds': async t => {
    await t.open();
    const builds = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 2, rows: 1, slotCount: 0, autoEdges: false, insideRadius: 0,
        outsideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, handle: 'none', antiTipGuides: false });
      d.perforation.floor = 'solid';
      d.perforation.sides = 'solid';
      const label = newLabel();
      label.arr.rows = [];
      d.labels = [{ labelId: 'label' }, { labelId: 'label' }];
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
        await buildDrawerSystem(doc, { label });
        await buildDrawerSystem(doc, { label });
        return count;
      } finally {
        buildLabel = original;
      }
    });
    t.eq(builds, 2, 'failed asset builds are retried and only the successful result is retained');
  },
  'short-name edits invalidate retained label geometry': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 1, rows: 1, slotCount: 0, autoEdges: false, insideRadius: 0,
        outsideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, handle: 'none', antiTipGuides: false });
      d.perforation.floor = 'solid';
      d.perforation.sides = 'solid';
      const label = newLabel();
      label.set = clone(LIB.sets[0]);
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'short' }], slot: 2 })];
      d.labels = [{ label: clone(label) }];
      syncDrawerDepth(d);
      const original = buildLabel, names = SAVED.presets.shortNames;
      let builds = 0;
      buildLabel = async (...args) => { builds++; return original(...args); };
      try {
        SAVED.presets.shortNames = { [label.set.code]: 'First' };
        const signal = new AbortController().signal, seq = BUILD_SEQ;
        const first = await buildPreviewDrawer(doc, seq, signal);
        const unchanged = await buildPreviewDrawer(doc, seq, signal);
        SAVED.presets.shortNames[label.set.code] = 'Changed short name';
        const second = await buildPreviewDrawer(doc, seq, signal);
        const text = model => model.meshes.find(m => m.role === 'label' && m.key.endsWith('-text'));
        const a = text(first), b = text(second);
        return { builds, reused: first === unchanged, changed: a.idx.length !== b.idx.length || a.pos.length !== b.pos.length ||
          a.pos.some((value, i) => value !== b.pos[i]) };
      } finally {
        buildLabel = original;
        SAVED.presets.shortNames = names;
      }
    });
    t.eq(result.builds, 2, 'short-name changes rebuild the label');
    t.ok(result.reused && result.changed, 'preview reuse invalidates and printable text reflects the new short name');
  },
  'an aborted label build is not retained for a later request': async t => {
    await t.open();
    const builds = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns: 1, rows: 1, slotCount: 0, autoEdges: false, insideRadius: 0,
        outsideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, handle: 'none', antiTipGuides: false });
      d.perforation.floor = 'solid';
      d.perforation.sides = 'solid';
      const label = newLabel();
      label.arr.rows = [];
      d.labels = [{ labelId: 'label' }];
      syncDrawerDepth(d);
      const original = buildLabel, controller = new AbortController();
      let count = 0;
      buildLabel = async (...args) => {
        count++;
        const model = await original(...args);
        if (count === 1) controller.abort();
        return model;
      };
      try {
        let cancelled = false;
        try {
          await buildDrawerSystem(doc, { label }, null, controller.signal);
        } catch (error) {
          if (error.name !== 'AbortError') throw error;
          cancelled = true;
        }
        if (!cancelled) throw new Error('Expected the obsolete build to be cancelled.');
        await buildDrawerSystem(doc, { label });
        return count;
      } finally {
        buildLabel = original;
      }
    });
    t.eq(builds, 2, 'an aborted generation cannot populate the retained template');
  }
};
