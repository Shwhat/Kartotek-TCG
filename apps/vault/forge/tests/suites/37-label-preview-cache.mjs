export const tests = {
  'unchanged mana outlines survive geometry edits and invalidate on asset or style changes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = newLabel();
      doc.arr.rows = [row({ t: 'mana', syms: [newMana('W')], size: 8 })];
      const originalShapes = manaShapes, originalFetch = fetchText;
      let builds = 0, changedAsset = false;
      manaShapes = (...args) => { builds++; return originalShapes(...args); };
      fetchText = async url => {
        const text = await originalFetch(url);
        return changedAsset ? text + '\n<!-- changed asset -->' : text;
      };
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        symbolShapeCache.clear();
        await buildLabel(doc);
        doc.size.w += 5;
        const cached = partMeshes(await buildLabel(doc)), reused = builds;
        symbolShapeCache.clear();
        const fresh = partMeshes(await buildLabel(doc)), freshCount = builds;
        doc.arr.rows[0].items[0].syms[0].style = 'icon';
        await buildLabel(doc);
        const styleCount = builds;
        changedAsset = true;
        await buildLabel(doc);
        return { reused, freshCount, styleCount, assetCount: builds, equal: same(cached, fresh) };
      } finally {
        manaShapes = originalShapes;
        fetchText = originalFetch;
        symbolShapeCache.clear();
      }
    });
    t.eq([result.reused, result.freshCount, result.styleCount, result.assetCount], [1, 2, 3, 4]);
    t.ok(result.equal, 'cached mana outlines produce identical printable meshes after a width edit');
  },
  'unchanged symbol outlines survive geometry edits and invalidate on asset or style changes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = newLabel();
      doc.symbol.src = 'brand-arcane-core';
      doc.arr.rows = [row(symItem())];
      const originalShapes = symbolShapes, originalFetch = fetchText;
      let builds = 0, changedAsset = false;
      symbolShapes = (...args) => { builds++; return originalShapes(...args); };
      fetchText = async url => {
        const text = await originalFetch(url);
        return changedAsset ? text + '\n<!-- changed asset -->' : text;
      };
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        symbolShapeCache.clear();
        await buildLabel(doc);
        doc.size.w += 5;
        const cached = partMeshes(await buildLabel(doc)), reused = builds;
        symbolShapeCache.clear();
        const fresh = partMeshes(await buildLabel(doc)), freshCount = builds;
        doc.symbol.style = 'silhouette';
        await buildLabel(doc);
        const styleCount = builds;
        changedAsset = true;
        await buildLabel(doc);
        return { reused, freshCount, styleCount, assetCount: builds, equal: same(cached, fresh) };
      } finally {
        symbolShapes = originalShapes;
        fetchText = originalFetch;
        symbolShapeCache.clear();
      }
    });
    t.eq([result.reused, result.freshCount, result.styleCount, result.assetCount], [1, 2, 3, 4]);
    t.ok(result.equal, 'cached symbol outlines produce identical printable meshes after a width edit');
  },
  'unchanged text outlines survive geometry edits and invalidate on text changes': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = newLabel();
      doc.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Short' }], slot: 2 })];
      const original = textBlock;
      let builds = 0;
      textBlock = (...args) => { builds++; return original(...args); };
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      try {
        textBlockCache.clear();
        await buildLabel(doc);
        doc.size.w += 5;
        const cached = partMeshes(await buildLabel(doc)), reused = builds;
        textBlockCache.clear();
        const fresh = partMeshes(await buildLabel(doc)), freshCount = builds;
        doc.arr.rows[0].items[0].lines[0].text = 'Changed';
        await buildLabel(doc);
        const changedCount = builds;
        doc.text.size += 1;
        await buildLabel(doc);
        const sizeCount = builds;
        doc.text.align = 'left';
        await buildLabel(doc);
        const alignCount = builds;
        doc.text.spacing += 0.1;
        await buildLabel(doc);
        const spacingCount = builds;
        doc.text.italic = !doc.text.italic;
        await buildLabel(doc);
        const italicCount = builds;
        const otherFont = LIB.fonts.find(font => font.id !== doc.text.font);
        if (!otherFont) throw new Error('The fixture needs a second font.');
        doc.text.font = otherFont.id;
        await buildLabel(doc);
        const fontCount = builds;
        for (let i = 0; i < 10; i++) {
          doc.arr.rows[0].items[0].lines[0].text = `Label ${i}`;
          await buildLabel(doc);
        }
        return { reused, freshCount, changedCount, sizeCount, alignCount, spacingCount, italicCount, fontCount,
          equal: same(cached, fresh), cacheSize: textBlockCache.size };
      } finally {
        textBlock = original;
        textBlockCache.clear();
      }
    });
    t.eq([result.reused, result.freshCount, result.changedCount, result.sizeCount, result.alignCount,
      result.spacingCount, result.italicCount, result.fontCount], [1, 2, 3, 4, 5, 6, 7, 8]);
    t.ok(result.equal, 'cached outlines produce identical printable meshes after a width edit');
    t.eq(result.cacheSize, 8, 'text outline cache remains bounded');
  },
  'label ring reuse preserves meshes and invalidates mutated paths': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = newLabel();
      doc.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      const model = await buildLabel(doc), initialWarnings = model.warnings.slice();
      const same = (left, right) => left.length === right.length && left.every((mesh, i) => {
        const other = right[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      const originalClean = CL.Clipper.CleanPolygons;
      let calls = 0;
      CL.Clipper.CleanPolygons = (...args) => { calls++; return originalClean(...args); };
      try {
        const freshModel = { ...model, warnings:initialWarnings.slice() };
        const fresh = partMeshes(freshModel), freshCalls = calls;
        calls = 0;
        const cached = partMeshes(model), cachedCalls = calls;
        const equal = same(fresh, cached) && JSON.stringify(freshModel.warnings) === JSON.stringify(model.warnings);
        const paths = model.parts.find(part => part.key === 'text').paths;
        paths[0][0].X += 1;
        const mutatedFreshModel = { ...model, warnings:initialWarnings.slice() };
        const mutatedFresh = partMeshes(mutatedFreshModel);
        model.warnings = initialWarnings.slice();
        const mutated = partMeshes(model);
        return { freshCalls, cachedCalls, equal,
          mutation: same(mutatedFresh, mutated) && JSON.stringify(mutatedFreshModel.warnings) === JSON.stringify(model.warnings) };
      } finally { CL.Clipper.CleanPolygons = originalClean; }
    });
    t.ok(result.equal && result.cachedCalls < result.freshCalls,
      'per-label cached ring trees avoid repeated construction without changing printable output');
    t.ok(result.mutation, 'changed path coordinates invalidate the stored tree');
  },
  'ring reuse invalidates structural edits and isolates concurrent label builds': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const cache = new WeakMap(), paths = gRect(10, 10, 0), originalClean = CL.Clipper.CleanPolygons;
      let calls = 0;
      CL.Clipper.CleanPolygons = (...args) => { calls++; return originalClean(...args); };
      try {
        ringTree(paths, cache);
        ringTree(paths, cache);
        const hit = calls === 1;
        paths[0].push({ X:paths[0][0].X, Y:paths[0][0].Y });
        const changed = ringTree(paths, cache), afterPoint = calls;
        const pointEqual = JSON.stringify(changed) === JSON.stringify(ringTree(paths));
        paths.push(...gRect(2, 2, 0, 20, 0));
        const added = ringTree(paths, cache), afterPath = calls;
        const pathEqual = JSON.stringify(added) === JSON.stringify(ringTree(paths));
        const label = newLabel(), divider = newDivider();
        label.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Concurrent label' }], slot:2 })];
        divider.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Divider back' }], slot:2 })];
        divider.div.back.mode = 'flush';
        const models = await Promise.all([buildLabel(label), buildLabel(divider)]);
        const matches = models.map(model => {
          const warnings = model.warnings.slice(), freshModel = { ...model, warnings:warnings.slice() };
          const cached = partMeshes(model), fresh = partMeshes(freshModel);
          const a = stlBinary(cached), b = stlBinary(fresh);
          return a.length === b.length && a.every((byte, i) => byte === b[i]) &&
            JSON.stringify(model.warnings) === JSON.stringify(freshModel.warnings);
        });
        return { hit, point:afterPoint === 2 && pointEqual, path:afterPath === 4 && pathEqual, matches };
      } finally { CL.Clipper.CleanPolygons = originalClean; }
    });
    t.ok(result.hit && result.point && result.path, 'point and path count changes invalidate the cache');
    t.eq(result.matches, [true, true], 'concurrent label and backed divider STL bytes and warnings match fresh output');
  },
  'repeated text edits reuse exact part meshing without stale warnings': async t => {
    await t.open();
    await t.pickSet('NEO');
    await t.eval(() => {
      clearPreviewPartMeshCache();
      L.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      const original = baseSolid;
      window.partMeshBuilds = 0;
      baseSolid = (...args) => { window.partMeshBuilds++; return original(...args); };
      L.arr.rows[1].items[0].lines[0].text = 'Another label';
      render();
    });
    await t.built();
    const afterChange = await t.eval(() => window.partMeshBuilds);
    await t.eval(() => { L.arr.rows[1].items[0].lines[0].text = 'Example label'; render(); });
    await t.built();
    const result = await t.eval(async () => {
      const builds = window.partMeshBuilds, freshModel = await buildLabel(clone(L));
      const fresh = partMeshes(freshModel);
      const equal = fresh.length === MESHES.length && fresh.every((mesh, i) => {
        const other = MESHES[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { builds, equal, warnings:JSON.stringify(MODEL.warnings) === JSON.stringify(freshModel.warnings) };
    });
    t.ok(afterChange > 0 && result.builds === afterChange, 'returning to previous text reuses the affected host mesh');
    t.ok(result.equal && result.warnings, 'cached printable meshes and warnings match a fresh build');
    const edgeCases = await t.eval(() => {
      clearPreviewPartMeshCache();
      const original = baseSolid;
      baseSolid = () => ({ pos:[0,0,0, 1,0,0, 0,1,0], idx:[0,1,2] });
      try {
        const part = { key:'invalid', name:'First', slot:1, solid:{ t:1 }, slabs:[] };
        const first = { parts:[part], warnings:[] }, second = { parts:[{ ...part, name:'Second', slot:2 }], warnings:[] };
        const a = partMeshes(first, true), b = partMeshes(second, true);
        const safe = previewPartMeshKey(part) !== null;
        const invalidInputs = [NaN, Infinity, -0, undefined].every(value =>
          previewPartMeshKey({ ...part, solid:{ t:value } }) === null);
        for (let i = 0; i < 20; i++) partMeshes({ parts:[{ ...part, key:`part-${i}` }], warnings:[] }, true);
        const bounded = previewPartMeshCache.size <= 12 && previewPartMeshCacheBytes <= PREVIEW_PART_CACHE_LIMIT;
        clearPreviewPartMeshCache();
        baseSolid = solid => {
          if (solid.t === 2) throw new Error('test meshing failure');
          return { pos:[0,0,0, 1,0,0, 0,1,0], idx:[0,1,2] };
        };
        const failed = { parts:[part, { ...part, solid:{ t:2 } }], warnings:[] };
        let threw = false;
        try { partMeshes(failed, true); } catch (error) {
          if (error.message !== 'test meshing failure') throw error;
          threw = true;
        }
        return { safe, invalidInputs, warning:first.warnings[0]?.includes('First') &&
          second.warnings[0]?.includes('Second'), shared:a[0].pos === b[0].pos,
          slot:b[0].slot, bounded, atomic:threw && !failed.warnings.length && !previewPartMeshCache.size };
      } finally { baseSolid = original; clearPreviewPartMeshCache(); }
    });
    t.ok(edgeCases.safe && edgeCases.invalidInputs && edgeCases.warning && edgeCases.shared &&
      edgeCases.slot === 2 && edgeCases.bounded && edgeCases.atomic,
    'cache guards inputs, preserves warnings, stays bounded and does not commit failed builds');
  },
  'local text edits retain only byte-identical preview meshes': async t => {
    await t.open();
    await t.pickSet('NEO');
    await t.eval(() => {
      L.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Example label' }], slot:2 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      window.localEditBefore = { model:MODEL, meshes:MESHES.slice(), geometries:new Map(previewGeometries) };
      L.arr.rows[1].items[0].lines[0].text = 'Another label';
      render();
    });
    await t.built();
    const edited = await t.eval(async () => {
      const prior = window.localEditBefore, symbol = MESHES.find(mesh => mesh.key === 'symbol');
      const text = MESHES.find(mesh => mesh.key === 'text');
      const fresh = partMeshes(await buildLabel(clone(L)));
      const equal = fresh.length === MESHES.length && fresh.every((mesh, i) => {
        const other = MESHES[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.name === other.name &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { rebuilt:MODEL !== prior.model, retained:symbol === prior.meshes.find(mesh => mesh.key === 'symbol'),
        geometry:previewGeometries.get(symbol) === prior.geometries.get(symbol),
        changedText:text !== prior.meshes.find(mesh => mesh.key === 'text'), equal };
    });
    t.ok(edited.rebuilt && edited.retained && edited.geometry && edited.changedText && edited.equal,
      'the unaffected symbol and its preview buffer survive while changed text matches a fresh build');
    await t.eval(() => { window.symbolBeforeShape = MESHES.find(mesh => mesh.key === 'symbol'); });
    await t.prop('symbol.style', 'silhouette');
    t.ok(await t.eval(() => MESHES.find(mesh => mesh.key === 'symbol') !== window.symbolBeforeShape),
      'changed symbol geometry does not retain the old mesh');
    const edgeCases = await t.eval(() => {
      const mesh = { key:'x', name:'X', slot:1, pos:new Float32Array([0, 1, 2]), idx:new Uint32Array([0, 1, 2]) };
      const copy = () => ({ ...mesh, pos:mesh.pos.slice(), idx:mesh.idx.slice() });
      const a = copy(), b = copy(), changed = copy(), changedIndex = copy(), otherName = copy(), otherSlot = copy();
      changed.pos[0] = -0; changedIndex.idx[0] = 2; otherName.name = 'Other'; otherSlot.slot = 2;
      const result = reuseMatchingLabelMeshes([a, b], [mesh]);
      return result[0] === mesh && result[1] === b &&
        reuseMatchingLabelMeshes([changed], [mesh])[0] === changed &&
        reuseMatchingLabelMeshes([changedIndex], [mesh])[0] === changedIndex &&
        reuseMatchingLabelMeshes([otherName], [mesh])[0] === otherName &&
        reuseMatchingLabelMeshes([otherSlot], [mesh])[0] === otherSlot;
    });
    t.ok(edgeCases, 'matching consumes each candidate once and rejects changed data or metadata');
  },
  'label redraws and base colors reuse geometry while dimensions rebuild it': async t => {
    await t.open();
    await t.eval(() => {
      const originalLabel = buildLabel, originalMeshes = partMeshes;
      window.labelPreviewCounts = { labels: 0, meshes: 0 };
      buildLabel = async (...args) => { window.labelPreviewCounts.labels++; return originalLabel(...args); };
      partMeshes = (...args) => { window.labelPreviewCounts.meshes++; return originalMeshes(...args); };
      window.labelPreviewBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
      render();
    });
    await t.built();
    const unchanged = await t.eval(() => ({
      counts: window.labelPreviewCounts,
      sameModel: MODEL === window.labelPreviewBefore.model,
      sameMeshes: MESHES.every((mesh, i) => mesh === window.labelPreviewBefore.meshes[i]),
      sameGeometry: [...window.labelPreviewBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry)
    }));
    t.eq(unchanged.counts, { labels: 0, meshes: 0 }, 'unchanged documents do not rebuild label geometry');
    t.ok(unchanged.sameModel && unchanged.sameMeshes && unchanged.sameGeometry, 'preview retains model, meshes and GPU geometry');
    await t.prop('base.slot', 2);
    const color = await t.eval(() => ({
      counts: window.labelPreviewCounts,
      sameModel: MODEL === window.labelPreviewBefore.model,
      sameMeshes: MESHES.every((mesh, i) => mesh === window.labelPreviewBefore.meshes[i]),
      part: MODEL.parts.find(part => part.key === 'base').slot,
      mesh: MESHES.find(mesh => mesh.key === 'base').slot,
      material: '#' + V3.group.children.find(child => child.userData.key === 'base').material.color.getHexString()
    }));
    t.eq(color.counts, { labels: 0, meshes: 0 }, 'base filament changes do not regenerate geometry');
    t.ok(color.sameModel && color.sameMeshes, 'base color retains the model and mesh');
    t.eq([color.part, color.mesh, color.material], [2, 2, '#ffffff'], 'part, printable mesh and preview material update');
    const width = await t.eval(() => Number(L.size.w));
    await t.prop('size.w', width + 1);
    const changed = await t.eval(() => ({
      counts: window.labelPreviewCounts, width: L.size.w,
      sameModel: MODEL === window.labelPreviewBefore.model
    }));
    t.ok(changed.counts.labels > 0 && changed.counts.meshes > 0 && !changed.sameModel, 'dimension changes rebuild the label');
    t.eq(Number(changed.width), width + 1);
  },
  'label title edits rebuild only when the name supplies text': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = newLabel();
      doc.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      doc.arr.rows = [row({ t:'text', lines:[{ src:'name' }], slot:2 })];
      const signal = new AbortController().signal;
      labelPreviewCaches.clear();
      try {
        const first = await buildPreviewLabel(doc, BUILD_SEQ, signal), samples = [];
        for (const name of ['First title', 'Second title', 'Third title']) {
          doc.name = name;
          const started = performance.now(), changed = await buildPreviewLabel(doc, BUILD_SEQ, signal);
          samples.push({ ms:performance.now() - started, reused:changed.model === first.model });
        }
        doc.set = null;
        const before = await buildPreviewLabel(doc, BUILD_SEQ, signal);
        doc.name = 'Changed printed name';
        const after = await buildPreviewLabel(doc, BUILD_SEQ, signal);
        const fresh = partMeshes(await buildLabel(doc));
        const equal = fresh.length === after.meshes.length && fresh.every((mesh, i) =>
          mesh.key === after.meshes[i].key && mesh.slot === after.meshes[i].slot &&
          mesh.pos.length === after.meshes[i].pos.length && mesh.idx.length === after.meshes[i].idx.length &&
          mesh.pos.every((value, j) => Object.is(value, after.meshes[i].pos[j])) &&
          mesh.idx.every((value, j) => value === after.meshes[i].idx[j]));
        const divider = newDivider();
        divider.set = clone(LIB.sets.find(set => set.code === 'NEO'));
        divider.arr.rows = [row({ t:'text', lines:[{ src:'short' }], slot:2 })];
        divider.div.back.mode = 'flush';
        const firstDivider = await buildPreviewLabel(divider, BUILD_SEQ, signal);
        divider.name = 'Different divider title';
        const renamedDivider = await buildPreviewLabel(divider, BUILD_SEQ, signal);
        divider.set = null;
        const beforeDivider = await buildPreviewLabel(divider, BUILD_SEQ, signal);
        divider.name = 'Changed printed divider name';
        const afterDivider = await buildPreviewLabel(divider, BUILD_SEQ, signal);
        const dividerFresh = partMeshes(await buildLabel(divider));
        const dividerEqual = dividerFresh.length === afterDivider.meshes.length && dividerFresh.every((mesh, i) =>
          mesh.key === afterDivider.meshes[i].key && mesh.slot === afterDivider.meshes[i].slot &&
          mesh.pos.length === afterDivider.meshes[i].pos.length && mesh.idx.length === afterDivider.meshes[i].idx.length &&
          mesh.pos.every((value, j) => Object.is(value, afterDivider.meshes[i].pos[j])) &&
          mesh.idx.every((value, j) => value === afterDivider.meshes[i].idx[j]));
        return { samples, rebuilt:before.model !== after.model, equal,
          dividerReused:firstDivider.model === renamedDivider.model,
          dividerRebuilt:beforeDivider.model !== afterDivider.model, dividerEqual };
      } finally { labelPreviewCaches.clear(); }
    });
    console.log('        LABEL_TITLE_PROFILE ' + JSON.stringify(result.samples));
    t.ok(result.samples.every(sample => sample.reused), 'set-based text does not depend on the document title');
    t.ok(result.rebuilt && result.equal, 'name-sourced text without a set rebuilds and matches fresh output');
    t.ok(result.dividerReused && result.dividerRebuilt && result.dividerEqual,
      'backed dividers follow the same dependency for short-name text');
  },
  'label preview cache invalidates dependencies and retries failures and cancellation': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const label = newLabel();
      label.set = clone(LIB.sets[0]);
      label.arr.rows = [row({ t: 'text', lines: [{ src: 'short' }], slot: 2 })];
      const original = buildLabel, names = SAVED.presets.shortNames, library = LIB;
      let builds = 0, fail = false, abort = null;
      buildLabel = async (...args) => {
        builds++;
        const model = await original(...args);
        if (fail) { assetLoadFailures++; fail = false; }
        if (abort) { abort.abort(); abort = null; }
        return model;
      };
      try {
        labelPreviewCaches.clear();
        const signal = new AbortController().signal;
        SAVED.presets.shortNames = { [label.set.code]: 'First' };
        const first = await buildPreviewLabel(label, BUILD_SEQ, signal);
        const cached = await buildPreviewLabel(label, BUILD_SEQ, signal);
        SAVED.presets.shortNames[label.set.code] = 'Changed short name';
        const changed = await buildPreviewLabel(label, BUILD_SEQ, signal);
        LIB = { ...LIB };
        await buildPreviewLabel(label, BUILD_SEQ, signal);
        label.size.w += 1;
        fail = true;
        await buildPreviewLabel(label, BUILD_SEQ, signal);
        await buildPreviewLabel(label, BUILD_SEQ, signal);
        label.size.w += 1;
        const controller = new AbortController();
        abort = controller;
        await buildPreviewLabel(label, BUILD_SEQ, controller.signal);
        await buildPreviewLabel(label, BUILD_SEQ, signal);
        return { builds, reused: first === cached, changed: changed !== first };
      } finally {
        buildLabel = original;
        SAVED.presets.shortNames = names;
        LIB = library;
        labelPreviewCaches.clear();
      }
    });
    t.eq(result.builds, 7, 'short names, library changes, failures and cancellation trigger regeneration');
    t.ok(result.reused && result.changed, 'unchanged documents reuse only valid entries');
  },
  'label symbol filament changes preserve printable two-tone geometry': async t => {
    await t.open();
    await t.pickSet('NEO');
    await t.prop('symbol.style', 'twotone');
    await t.eval(() => {
      const original = buildLabel;
      window.symbolBuilds = 0;
      buildLabel = async (...args) => { window.symbolBuilds++; return original(...args); };
      window.symbolBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
    });
    await t.prop('symbol.slot', 1);
    await t.prop('symbol.slot2', 2);
    const result = await t.eval(async () => {
      const builds = window.symbolBuilds;
      const reused = MODEL === window.symbolBefore.model && MESHES.every((mesh, i) => mesh === window.symbolBefore.meshes[i]) &&
        [...window.symbolBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry);
      const fresh = partMeshes(await buildLabel(clone(L)));
      const equal = fresh.length === MESHES.length && fresh.every((mesh, i) => {
        const other = MESHES[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { builds, reused, equal,
        slots: ['symbol', 'symbol2'].map(key => MESHES.find(mesh => mesh.key === key).slot),
        colors: ['symbol', 'symbol2'].map(key => '#' + V3.group.children.find(child => child.userData.key === key).material.color.getHexString()) };
    });
    t.eq(result.builds, 0, 'symbol slot changes do not regenerate geometry');
    t.ok(result.reused && result.equal, 'reused printable geometry matches a fresh build');
    t.eq(result.slots, [1, 2]);
    t.eq(result.colors, ['#161616', '#ffffff']);
  },
  'single text filament changes reuse geometry even when layout becomes custom': async t => {
    await t.open();
    await t.pickSet('NEO');
    await t.eval(() => { L.arr.rows = L.arr.rows.filter(row => !row.items.some(item => item.t === 'text' && item.lines[0].src === 'code')); render(); });
    await t.built();
    const location = await t.eval(() => {
      const original = buildLabel;
      window.textBuilds = 0;
      buildLabel = async (...args) => { window.textBuilds++; return original(...args); };
      window.textBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
      const ri = L.arr.rows.findIndex(row => row.items.some(item => item.t === 'text'));
      return { ri, ii: L.arr.rows[ri].items.findIndex(item => item.t === 'text') };
    });
    await t.page.selectOption(`#rows [data-ri="${location.ri}"] [data-ii="${location.ii}"] [data-if="slot"]`, '1');
    await t.built();
    const result = await t.eval(async () => {
      const builds = window.textBuilds;
      const reused = MODEL === window.textBefore.model && MESHES.every((mesh, i) => mesh === window.textBefore.meshes[i]) &&
        [...window.textBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry);
      const fresh = partMeshes(await buildLabel(clone(L)));
      const equal = fresh.length === MESHES.length && fresh.every((mesh, i) => {
        const other = MESHES[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { builds, reused, equal, layout: L.arr.id, slot: MESHES.find(mesh => mesh.key === 'text').slot,
        color: '#' + V3.group.children.find(child => child.userData.key === 'text').material.color.getHexString() };
    });
    t.eq(result.builds, 0, 'single text filament does not regenerate geometry');
    t.ok(result.reused && result.equal, 'reused model and GPU geometry match fresh printable meshes');
    t.eq([result.layout, result.slot, result.color], ['custom', 1, '#161616']);
  },
  'part color updates a shared text group without rebuilding': async t => {
    await t.open();
    await t.eval(() => {
      L.arr.rows = [
        row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 }),
        row({ t: 'text', lines: [{ src: 'custom', text: 'Second' }], slot: 2 })
      ];
      render();
    });
    await t.built();
    await t.eval(() => {
      const original = buildLabel;
      window.sharedTextBuilds = 0;
      buildLabel = async (...args) => { window.sharedTextBuilds++; return original(...args); };
      window.sharedTextBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
      setPartColor('text', 1);
    });
    await t.built();
    const result = await t.eval(async () => {
      const builds = window.sharedTextBuilds;
      const reused = MODEL === window.sharedTextBefore.model && MESHES.every((mesh, i) => mesh === window.sharedTextBefore.meshes[i]) &&
        [...window.sharedTextBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry);
      const fresh = partMeshes(await buildLabel(clone(L)));
      const equal = fresh.length === MESHES.length && fresh.every((mesh, i) => {
        const other = MESHES[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { builds, reused, equal, slots: L.arr.rows.map(row => row.items[0].slot),
        material: '#' + V3.group.children.find(child => child.userData.key === 'text').material.color.getHexString() };
    });
    t.eq(result.builds, 0, 'shared text part color does not regenerate geometry');
    t.ok(result.reused && result.equal, 'preview and printable geometry match a fresh build');
    t.eq([result.slots, result.material], [[1, 1], '#161616']);
  },
  'text filament changes preserve divider backs and rebuild changed grouping': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newDivider(), signal = new AbortController().signal;
      doc.div.back.mode = 'flush';
      doc.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 })];
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[0].items[0].slot = 1;
      const cached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = partMeshes(await buildLabel(doc));
      const equal = fresh.length === cached.meshes.length && fresh.every((mesh, i) => {
        const other = cached.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      const slots = ['text', 'text_b'].map(key => cached.meshes.find(mesh => mesh.key === key)?.slot);
      delete doc.arr.rows[0].items[0].slot;
      doc.text.slot = 3;
      const fallback = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fallbackFresh = partMeshes(await buildLabel(doc));
      const fallbackEqual = fallbackFresh.length === fallback.meshes.length && fallbackFresh.every((mesh, i) => {
        const other = fallback.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      doc.arr.rows[0].items[0].slot = 1;
      doc.arr.rows.push(row({ t: 'text', lines: [{ src: 'custom', text: 'Second' }], slot: 2 }));
      const separate = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.text.slot = 4;
      const unchanged = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[1].items[0].slot = 1;
      const merged = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const mergedFresh = partMeshes(await buildLabel(doc));
      const mergedEqual = mergedFresh.length === merged.meshes.length && mergedFresh.every((mesh, i) => {
        const other = merged.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      doc.arr.rows.forEach(row => { row.items[0].slot = 2; });
      const recolored = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const recoloredFresh = partMeshes(await buildLabel(doc));
      const recoloredEqual = recoloredFresh.length === recolored.meshes.length && recoloredFresh.every((mesh, i) => {
        const other = recolored.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      const recoloredSlots = ['text', 'text_b'].map(key => recolored.meshes.find(mesh => mesh.key === key)?.slot);
      delete doc.arr.rows[0].items[0].slot;
      doc.text.slot = 2;
      const sharedFallback = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.text.slot = 3;
      const split = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const splitFresh = partMeshes(await buildLabel(doc));
      const splitEqual = splitFresh.length === split.meshes.length && splitFresh.every((mesh, i) => {
        const other = split.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { reused: cached === initial, equal, slots, fallbackReused: fallback === initial, fallbackEqual,
        defaultReused: unchanged === separate, rebuilt: merged !== separate, mergedEqual,
        separateKeys: separate.meshes.map(mesh => mesh.key), mergedKeys: merged.meshes.map(mesh => mesh.key),
        recoloredReused: recolored === merged, recoloredEqual, recoloredSlots, sharedFallbackReused: sharedFallback === recolored,
        splitRebuilt: split !== recolored, splitEqual };
    });
    t.ok(result.reused && result.equal, 'single text front and back match freshly generated printable meshes');
    t.eq(result.slots, [1, 1]);
    t.ok(result.fallbackReused && result.fallbackEqual && result.defaultReused, 'fallback and unused default slots retain correct geometry');
    t.ok(result.rebuilt && result.mergedEqual, 'changing text grouping rebuilds exact printable geometry');
    t.ok(result.separateKeys.includes('text_s2') && !result.mergedKeys.includes('text_s2'));
    t.ok(result.recoloredReused && result.recoloredEqual, 'recoloring a shared text group reuses exact printable geometry');
    t.eq(result.recoloredSlots, [2, 2], 'shared group updates front and back slots');
    t.ok(result.sharedFallbackReused, 'shared groups may combine explicit and default slots');
    t.ok(result.splitRebuilt && result.splitEqual, 'splitting a shared text group rebuilds exact printable geometry');
  },
  'distinct text groups retain printable and engraved geometry when slots change': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newDivider(), signal = new AbortController().signal;
      doc.div.back.mode = 'flush';
      doc.arr.rows = [
        row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 }),
        row({ t: 'text', lines: [{ src: 'custom', text: 'Second' }], slot: 3 })
      ];
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[0].items[0].slot = 3;
      doc.arr.rows[1].items[0].slot = 2;
      const cached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = partMeshes(await buildLabel(doc));
      const equal = fresh.length === cached.meshes.length && fresh.every((mesh, i) => {
        const other = cached.meshes[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
      });
      const slots = ['text', 'text_b', 'text_s2', 'text_s2_b'].map(key => cached.meshes.find(mesh => mesh.key === key)?.slot);
      doc.depth.text.engrave = true;
      const engraved = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[0].items[0].slot = 2;
      doc.arr.rows[1].items[0].slot = 3;
      const engravedCached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const engravedFresh = await buildLabel(doc);
      return { reused: cached === initial, equal, slots, engravedReused: engravedCached === engraved,
        engraved: engravedCached.model.engraved, engravedFresh: engravedFresh.engraved };
    });
    t.ok(result.reused && result.equal, 'distinct text group swaps match fresh printable meshes');
    t.eq(result.slots, [3, 3, 2, 2], 'front and back identifiers and slots update');
    t.ok(result.engravedReused, 'engraved group recoloring reuses geometry');
    t.eq(result.engraved, result.engravedFresh, 'engraved text names, keys and paths match fresh generation');
  },
  'distinct text part color updates its preview without rebuilding': async t => {
    await t.open();
    await t.eval(() => {
      L.arr.rows = [
        row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 }),
        row({ t: 'text', lines: [{ src: 'custom', text: 'Second' }], slot: 3 })
      ];
      render();
    });
    await t.built();
    await t.eval(() => {
      const original = buildLabel;
      window.groupTextBuilds = 0;
      buildLabel = async (...args) => { window.groupTextBuilds++; return original(...args); };
      window.groupTextBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
      setPartColor('text_s3', 1);
    });
    await t.built();
    const result = await t.eval(() => ({
      builds: window.groupTextBuilds, slots: L.arr.rows.map(row => row.items[0].slot),
      sameModel: MODEL === window.groupTextBefore.model,
      sameMeshes: MESHES.every((mesh, i) => mesh === window.groupTextBefore.meshes[i]),
      sameGeometry: [...window.groupTextBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry),
      material: '#' + V3.group.children.find(child => child.userData.key === 'text_s1').material.color.getHexString()
    }));
    t.eq([result.builds, result.slots, result.material], [0, [2, 1], '#161616']);
    t.ok(result.sameModel && result.sameMeshes && result.sameGeometry, 'text color retains preview geometry and updates its key');
  },
  'text filament changes rebuild warnings that name the old slot': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newLabel(), signal = new AbortController().signal;
      doc.arr.rows = [
        row({ t: 'text', lines: [{ src: 'custom', text: 'First' }], slot: 2 }),
        row({ t: 'text', lines: [{ src: 'custom', text: 'Second' }], slot: 3 })
      ];
      Object.assign(doc.depth.text, { raise: 0, sink: 0, engrave: false });
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[1].items[0].slot = 1;
      const changed = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = await buildLabel(doc);
      return { rebuilt: changed !== initial, warnings: changed.model.warnings, expected: fresh.warnings };
    });
    t.ok(result.rebuilt, 'named warnings prevent stale reuse');
    t.eq(result.warnings, result.expected, 'warnings use the new text slot');
    t.ok(result.warnings.some(warning => warning.includes('Text, slot 1')), 'the fixture exercises a slot-specific warning');
  },
  'label and divider caches retain independent printable geometry': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const label = newLabel(), divider = newDivider(), signal = new AbortController().signal;
      const firstLabel = await buildPreviewLabel(label, BUILD_SEQ, signal);
      const firstDivider = await buildPreviewLabel(divider, BUILD_SEQ, signal);
      label.base.slot = 3;
      divider.base.slot = 2;
      const reusedLabel = await buildPreviewLabel(label, BUILD_SEQ, signal);
      const reusedDivider = await buildPreviewLabel(divider, BUILD_SEQ, signal);
      const freshLabel = partMeshes(await buildLabel(label));
      const freshDivider = partMeshes(await buildLabel(divider));
      const same = (left, right) => left.length === right.length && left.every((mesh, i) =>
        mesh.key === right[i].key && mesh.slot === right[i].slot &&
        mesh.pos.length === right[i].pos.length && mesh.idx.length === right[i].idx.length &&
        mesh.pos.every((value, j) => value === right[i].pos[j]) &&
        mesh.idx.every((value, j) => value === right[i].idx[j]));
      return { labelReused: firstLabel === reusedLabel, dividerReused: firstDivider === reusedDivider,
        labelEqual: same(reusedLabel.meshes, freshLabel), dividerEqual: same(reusedDivider.meshes, freshDivider) };
    });
    t.ok(result.labelReused && result.dividerReused, 'both document kinds retain their own cache entry');
    t.ok(result.labelEqual && result.dividerEqual, 'cached printable meshes match fresh builds after slot changes');
  },
  'divider symbol slot changes update front and back without rebuilding': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newDivider(), signal = new AbortController().signal;
      doc.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      doc.symbol.style = 'twotone';
      doc.div.back.mode = 'flush';
      doc.arr.rows = [row(symItem())];
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.symbol.slot = 1;
      doc.symbol.slot2 = 2;
      const cached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = partMeshes(await buildLabel(doc));
      const keys = ['symbol', 'symbol2', 'symbol_b', 'symbol2_b'];
      const slots = keys.map(key => cached.meshes.find(mesh => mesh.key === key)?.slot);
      const equal = fresh.length === cached.meshes.length && fresh.every((mesh, i) => {
        const other = cached.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      return { reused: cached === initial, slots, equal };
    });
    t.ok(result.reused && result.equal, 'cached front and back match freshly generated printable meshes');
    t.eq(result.slots, [1, 2, 1, 2]);
  },
  'independent symbol and grid slot changes reuse front and back geometry': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newDivider(), signal = new AbortController().signal;
      doc.div.back.mode = 'flush';
      doc.arr.rows = [
        row({ t: 'symbol', src: 'set', set: 'NEO', rarity: 'C', style: 'twotone', slot: 2, slot2: 3 }),
        row({ t: 'grid', codes: ['NEO'], cols: 1, rarity: 'C', style: 'twotone', slot: 3, slot2: 1 })
      ];
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      Object.assign(doc.arr.rows[0].items[0], { slot: 1, slot2: 2 });
      delete doc.arr.rows[1].items[0].slot;
      doc.arr.rows[1].items[0].slot2 = 2;
      const cached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = partMeshes(await buildLabel(doc));
      const equal = fresh.length === cached.meshes.length && fresh.every((mesh, i) => {
        const other = cached.meshes[i];
        return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
          mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      const slots = ['sym_0_0', 'sym_0_0_2', 'sym_0_0_b', 'sym_0_0_2_b',
        'grid_1_0', 'grid_1_0_2', 'grid_1_0_b', 'grid_1_0_2_b']
        .map(key => cached.meshes.find(mesh => mesh.key === key)?.slot);
      doc.arr.rows[0].items[0].style = 'silhouette';
      const changed = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      return { reused: cached === initial, equal, slots, rebuilt: changed !== cached };
    });
    t.ok(result.reused && result.equal, 'recolored printable meshes match a fresh build');
    t.eq(result.slots, [1, 2, 1, 2, 2, 2, 2, 2], 'two-tone symbol and grid slots update on both faces');
    t.ok(result.rebuilt, 'a symbol style change rebuilds geometry');
  },
  'grid part color updates its preview without rebuilding': async t => {
    await t.open();
    await t.eval(() => {
      L.arr.rows = [row({ t: 'grid', codes: ['NEO'], cols: 1, rarity: 'C', style: 'twotone', slot: 2, slot2: 3 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      const original = buildLabel;
      window.gridBuilds = 0;
      buildLabel = async (...args) => { window.gridBuilds++; return original(...args); };
      window.gridBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
      setPartColor('grid_0_0_2', 1);
    });
    await t.built();
    const result = await t.eval(() => ({
      builds: window.gridBuilds, slot: L.arr.rows[0].items[0].slot2,
      sameModel: MODEL === window.gridBefore.model,
      sameMeshes: MESHES.every((mesh, i) => mesh === window.gridBefore.meshes[i]),
      sameGeometry: [...window.gridBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry),
      material: '#' + V3.group.children.find(child => child.userData.key === 'grid_0_0_2').material.color.getHexString()
    }));
    t.eq([result.builds, result.slot, result.material], [0, 1, '#161616']);
    t.ok(result.sameModel && result.sameMeshes && result.sameGeometry, 'grid fill color retains preview geometry');
  },
  'shared mana filament changes preserve printable and engraved identifiers': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newDivider(), signal = new AbortController().signal;
      doc.div.back.mode = 'flush';
      doc.arr.rows = [row({ t: 'mana', syms: [{ ...newMana('W'), slot: 2 }, { ...newMana('U'), slot: 2 }], size: 8 })];
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[0].items[0].syms.forEach(symbol => { symbol.slot = 3; });
      const cached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = partMeshes(await buildLabel(doc));
      const equal = fresh.length === cached.meshes.length && fresh.every((mesh, i) => {
        const other = cached.meshes[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
      });
      const slots = ['mana_s3', 'mana_s3_b'].map(key => cached.meshes.find(mesh => mesh.key === key)?.slot);
      doc.arr.rows[0].items[0].syms[1].slot = 1;
      const split = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const splitFresh = partMeshes(await buildLabel(doc));
      const splitEqual = splitFresh.length === split.meshes.length && splitFresh.every((mesh, i) => {
        const other = split.meshes[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
      });
      doc.arr.rows[0].items[0].syms[0].slot = 1;
      doc.arr.rows[0].items[0].syms[1].slot = 3;
      const swapped = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const swappedFresh = partMeshes(await buildLabel(doc));
      const swappedEqual = swappedFresh.length === swapped.meshes.length && swappedFresh.every((mesh, i) => {
        const other = swapped.meshes[i];
        return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
      });
      doc.arr.rows[0].items[0].syms[0].slot = 3;
      doc.arr.rows[0].items[0].syms[1].slot = 3;
      doc.depth.symbol.engrave = true;
      const engraved = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[0].items[0].syms.forEach(symbol => { symbol.slot = 2; });
      const engravedCached = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const engravedFresh = await buildLabel(doc);
      return { reused: cached === initial, equal, slots, splitRebuilt: split !== cached, splitEqual,
        swappedReused: swapped === split, swappedEqual,
        engravedReused: engravedCached === engraved, engraved: engravedCached.model.engraved,
        engravedFresh: engravedFresh.engraved };
    });
    t.ok(result.reused && result.equal, 'shared mana recoloring preserves exact printable meshes');
    t.eq(result.slots, [3, 3], 'front and back mana parts receive their new identifiers');
    t.ok(result.splitRebuilt && result.splitEqual, 'splitting mana groups rebuilds exact printable meshes');
    t.ok(result.swappedReused && result.swappedEqual, 'recoloring distinct mana groups reuses exact printable meshes');
    t.ok(result.engravedReused, 'engraved mana recoloring reuses geometry');
    t.eq(result.engraved, result.engravedFresh, 'engraved names, keys and paths match fresh generation');
  },
  'mana part color retains geometry and updates picking identity': async t => {
    await t.open();
    await t.eval(() => {
      L.arr.rows = [row({ t: 'mana', syms: [{ ...newMana('W'), slot: 2 }, { ...newMana('U'), slot: 3 }], size: 8 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      const original = buildLabel;
      window.manaBuilds = 0;
      buildLabel = async (...args) => { window.manaBuilds++; return original(...args); };
      window.manaBefore = { model: MODEL, meshes: MESHES.slice(), geometries: new Map(previewGeometries) };
      setPartColor('mana_s2', 1);
    });
    await t.built();
    const result = await t.eval(() => ({
      builds: window.manaBuilds, slots: L.arr.rows[0].items[0].syms.map(symbol => symbol.slot),
      sameModel: MODEL === window.manaBefore.model,
      sameMeshes: MESHES.every((mesh, i) => mesh === window.manaBefore.meshes[i]),
      sameGeometry: [...window.manaBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry),
      material: '#' + V3.group.children.find(child => child.userData.key === 'mana_s1').material.color.getHexString()
    }));
    t.eq([result.builds, result.slots, result.material], [0, [1, 3], '#161616']);
    t.ok(result.sameModel && result.sameMeshes && result.sameGeometry, 'mana color retains preview geometry and updates its key');
  },
  'mana filament changes rebuild warnings that name the old slot': async t => {
    await t.open();
    const result = await t.eval(async () => {
      labelPreviewCaches.clear();
      const doc = newLabel(), signal = new AbortController().signal;
      doc.arr.rows = [row({ t: 'mana', syms: [{ ...newMana('W'), slot: 2 }], size: 8 })];
      Object.assign(doc.depth.symbol, { raise: 0, sink: 0, engrave: false });
      const initial = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      doc.arr.rows[0].items[0].syms[0].slot = 3;
      const changed = await buildPreviewLabel(doc, BUILD_SEQ, signal);
      const fresh = await buildLabel(doc);
      return { rebuilt: changed !== initial, warnings: changed.model.warnings, expected: fresh.warnings };
    });
    t.ok(result.rebuilt, 'named warnings prevent stale reuse');
    t.eq(result.warnings, result.expected, 'warnings use the new mana slot');
    t.ok(result.warnings.some(warning => warning.includes('Mana, slot 3')), 'the fixture exercises a slot-specific warning');
  },
  'repeated label edits keep preview resources bounded': async t => {
    await t.open();
    const before = await t.eval(() => {
      paint3D();
      return { width: Number(L.size.w), geometries: V3.renderer.info.memory.geometries, children: V3.group.children.length };
    });
    for (let i = 0; i < 6; i++) await t.prop('size.w', before.width + (i % 2 ? 0 : 1));
    const after = await t.eval(() => {
      paint3D();
      return { geometries: V3.renderer.info.memory.geometries, children: V3.group.children.length, cached: labelPreviewCaches.size };
    });
    t.eq([after.geometries, after.children], [before.geometries, before.children], 'old scene resources are released');
    t.ok(after.cached <= 2, 'the preview cache is bounded by document kind');
  }
};
