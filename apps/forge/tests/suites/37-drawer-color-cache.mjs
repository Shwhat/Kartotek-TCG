export const tests = {
  'inactive magnet dimensions do not rebuild assembly preview': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, signal = new AbortController().signal;
      Object.assign(d, { columns:1, rows:1, labelMode:'none', magnetCount:0 });
      syncDrawerDepth(d);
      const original = buildDrawerSystem;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      const same = (left, right) => left.length === right.length && left.every((mesh, i) => {
        const other = right[i];
        return mesh.key === other.key && mesh.slot === other.slot &&
          mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
          mesh.pos.every((value, j) => Object.is(value, other.pos[j])) &&
          mesh.idx.every((value, j) => value === other.idx[j]);
      });
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, BUILD_SEQ, signal), samples = [];
        for (const [field, value] of [['magnetDiameter',7], ['magnetThickness',2.2],
          ['magnetTolerance',0.15], ['magnetSkin',0.7]]) {
          d[field] = value;
          const started = performance.now(), model = await buildPreviewDrawer(doc, BUILD_SEQ, signal);
          samples.push({ field, ms:performance.now() - started, reused:model === first });
        }
        const afterInactive = builds;
        d.magnetDiameter = 0;
        let invalid = false;
        try { await buildPreviewDrawer(doc, BUILD_SEQ, signal); }
        catch (error) { invalid = error.message.includes('magnetDiameter'); }
        d.magnetDiameter = 7;
        d.magnetCount = 1;
        d.drawerRearWall = d.housingRearWall = d.magnetThickness + 2 * d.magnetTolerance + 2 * d.magnetSkin;
        syncDrawerDepth(d);
        const enabled = await buildPreviewDrawer(doc, BUILD_SEQ, signal), afterEnable = builds;
        drawerPreviewCache = null;
        const fresh = await buildPreviewDrawer(doc, BUILD_SEQ, signal);
        d.magnetDiameter += 1;
        const beforeActive = builds, active = await buildPreviewDrawer(doc, BUILD_SEQ, signal);
        const activeInvalidated = builds === beforeActive + 1;
        drawerPreviewCache = null;
        const activeFresh = await buildPreviewDrawer(doc, BUILD_SEQ, signal);
        return { samples, afterInactive, invalid, afterEnable, rebuilt:enabled !== first,
          equal:same(enabled.meshes, fresh.meshes) && JSON.stringify(enabled.warnings) === JSON.stringify(fresh.warnings),
          activeInvalidated, activeEqual:same(active.meshes, activeFresh.meshes) &&
            JSON.stringify(active.warnings) === JSON.stringify(activeFresh.warnings) };
      } finally { buildDrawerSystem = original; drawerPreviewCache = null; }
    });
    console.log('        INACTIVE_MAGNET_PROFILE ' + JSON.stringify(result.samples));
    t.eq([result.afterInactive, result.afterEnable], [1, 2], 'only enabling magnets rebuilds geometry');
    t.ok(result.samples.every(sample => sample.reused) && result.invalid && result.rebuilt && result.equal,
      'inactive settings reuse geometry, still validate, and apply when magnets are enabled');
    t.ok(result.activeInvalidated && result.activeEqual, 'active magnet dimensions rebuild to fresh geometry');
  },
  'drawer colors reuse meshes while updating preview and export slots': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.eval(() => {
      const original = buildDrawerSystem;
      window.colorBuilds = 0;
      buildDrawerSystem = async (...args) => { window.colorBuilds++; return original(...args); };
      window.colorBefore = {
        model: MODEL,
        meshes: MODEL.meshes.slice(),
        geometries: new Map(previewGeometries),
        children: V3.group.children.slice(),
        materials: V3.group.children.map(child => child.material)
      };
    });
    for (const [field, role] of [['handleSlot', 'handle'], ['housingSlot', 'housing'], ['drawerSlot', 'tray']]) {
      await t.prop('drawers.' + field, 2);
      const result = await t.eval(role => ({
        builds: window.colorBuilds,
        sameModel: MODEL === window.colorBefore.model,
        sameMeshes: MODEL.meshes.every((m, i) => m === window.colorBefore.meshes[i]),
        sameGeometry: [...window.colorBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry),
        sameChildren: window.colorBefore.children.every((child, i) => V3.group.children[i] === child && child.material === window.colorBefore.materials[i]),
        meshSlots: MODEL.meshes.filter(m => m.role === role).map(m => m.slot),
        partSlots: MODEL.parts.filter(m => m.role === role).map(m => m.slot),
        previewSlots: VIEW_MESHES.filter(m => m.role === role).map(m => m.slot),
        colors: V3.group.children.filter(child => VIEW_MESHES.some(m => m.role === role && m.key === child.userData.key))
          .map(child => '#' + child.material.color.getHexString())
      }), role);
      t.eq(result.builds, 0, field + ' must not rebuild geometry');
      t.ok(result.sameModel && result.sameMeshes && result.sameGeometry && result.sameChildren, field + ' reuses model, scene objects, materials and GPU geometry');
      t.ok(result.meshSlots.length && result.meshSlots.every(slot => slot === 2), field + ' printable meshes');
      t.ok(result.partSlots.every(slot => slot === 2) && result.previewSlots.every(slot => slot === 2), field + ' part and preview slots');
      t.ok(result.colors.length && result.colors.every(color => color.toLowerCase() === '#ffffff'), field + ' material color');
    }
    await t.prop('drawers.cardOpacity', 40);
    t.eq(await t.eval(() => ({
      builds: window.colorBuilds,
      opacity: V3.group.children.filter(child => child.userData.previewSource.cardSurface === 'card').map(child => child.material.opacity)
    })), { builds: 0, opacity: [0.4, 0.4] }, 'card appearance changes without geometry regeneration');
    await t.prop('drawers.sleeveColor', '#a23b72');
    const sleeve = await t.eval(() => ({
      builds: window.colorBuilds,
      colors: V3.group.children.filter(child => child.userData.previewSource.cardSurface === 'sleeve').map(child => '#' + child.material.color.getHexString())
    }));
    t.eq(sleeve.builds, 0, 'sleeve material changes without geometry regeneration');
    t.ok(sleeve.colors.length && sleeve.colors.every(color => color === '#a23b72'), 'sleeve material color updates');
    await t.act('undo');
    t.eq(await t.eval(() => L.drawers.sleeveColor), '#314783', 'undo restores appearance');
    await t.prop('drawers.rows', 2);
    t.ok(await t.eval(() => window.colorBuilds > 0), 'drawer quantity changes invalidate geometry');
  },
  'drawer label and divider base colors reuse the assembly without changing printable output': async t => {
    await t.open(); await t.act('newProject');
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, label = newLabel();
      Object.assign(d, { columns:2, rows:1, slotCount:1, handle:'none', antiTipGuides:false });
      label.arr.rows = [];
      const projectId = activeDesignId('label'), projectLabel = projectDesign('label'), divider = projectDesign('divider');
      d.labels = [{ label }, { labelId:projectId }];
      syncDrawerDepth(d);
      const original = buildDrawerSystem, signal = new AbortController().signal, seq = BUILD_SEQ;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, seq, signal), meshes = first.meshes.slice();
        label.base.slot = 3;
        projectLabel.base.slot = 4;
        divider.base.slot = 5;
        const reused = await buildPreviewDrawer(doc, seq, signal), afterReuse = builds;
        const slots = ['label-1-base', 'label-2-base', 'divider-1-base', 'divider-2-base'].map(key =>
          [reused.meshes.find(mesh => mesh.key === key)?.slot, reused.parts.find(part => part.key === key)?.slot]);
        const sameMeshes = first === reused && meshes.every((mesh, i) => reused.meshes[i] === mesh);
        drawerPreviewCache = null; drawerLabelCache = null; drawerDividerCache = null;
        const fresh = await buildPreviewDrawer(doc, seq, signal);
        const equal = reused.meshes.length === fresh.meshes.length && reused.meshes.every((mesh, i) => {
          const other = fresh.meshes[i];
          return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
            mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
            mesh.idx.every((value, j) => value === other.idx[j]);
        });
        projectLabel.size.w += 1;
        const changed = await buildPreviewDrawer(doc, seq, signal);
        return { afterReuse, slots, sameMeshes, equal, changed:changed !== fresh, builds };
      } finally {
        buildDrawerSystem = original;
        drawerPreviewCache = null;
      }
    });
    t.eq(result.afterReuse, 1, 'base color changes do not rebuild the assembly');
    t.eq(result.slots, [[3,3], [4,4], [5,5], [5,5]], 'placed meshes and printable parts receive their own current slots');
    t.ok(result.sameMeshes && result.equal, 'reused meshes match a fresh printable build');
    t.ok(result.changed && result.builds === 3, 'a geometric label change still invalidates the assembly');
  },
  'assembly part color actions retain model and preview geometry': async t => {
    await t.open(); await t.act('newProject');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.eval(() => {
      const label = projectDesign('label'), divider = projectDesign('divider');
      label.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      label.symbol.style = 'twotone';
      label.arr.rows = [row(symItem()), row({ t:'text', lines:[{ src:'custom', text:'Label' }], slot:2 }),
        row({ t:'text', lines:[{ src:'custom', text:'Other' }], slot:4 }),
        row({ t:'mana', syms:[{ ...newMana('W'), slot:2 }, { ...newMana('U'), slot:4 }], size:8 })];
      divider.arr.rows = [row({ t:'grid', codes:['NEO'], cols:1, rarity:'C', style:'twotone', slot:2, slot2:3 }),
        row({ t:'text', lines:[{ src:'custom', text:'Divider' }], slot:2 }),
        row({ t:'mana', syms:[{ ...newMana('U'), slot:2 }], size:8 })];
      render();
    });
    await t.built();
    await t.eval(() => {
      const original = buildDrawerSystem;
      window.assemblyColorBuilds = 0;
      buildDrawerSystem = async (...args) => { window.assemblyColorBuilds++; return original(...args); };
      window.assemblyColorBefore = { model:MODEL, meshes:MODEL.meshes.slice(), geometries:new Map(previewGeometries) };
    });
    for (const [key, slot, currentKey = key] of [['label-1-base', 7], ['label-1-symbol2', 4], ['label-1-text', 3],
      ['label-1-text_s4', 5, 'label-1-text_s5'],
      ['divider-1-grid_0_0_2', 5], ['divider-1-text', 3], ['divider-1-base', 4],
      ['label-1-mana_s2', 3, 'label-1-mana_s3'], ['label-1-mana_s4', 5, 'label-1-mana_s5'],
      ['divider-1-mana_s2', 4, 'divider-1-mana_s4']]) {
      await t.eval(key => openPartMenu(key, 200, 200), key);
      await t.page.click(`#dropdown [data-part-slot="${slot}"]`); await t.built();
      const result = await t.eval(key => ({
        builds:window.assemblyColorBuilds,
        sameModel:MODEL === window.assemblyColorBefore.model,
        sameMeshes:MODEL.meshes.every((mesh, i) => mesh === window.assemblyColorBefore.meshes[i]),
        sameGeometry:[...window.assemblyColorBefore.geometries].every(([mesh, geometry]) => previewGeometries.get(mesh) === geometry),
        meshSlot:MODEL.meshes.find(mesh => mesh.key === key)?.slot,
        partSlot:MODEL.parts.find(part => part.key === key)?.slot,
        previewSlot:VIEW_MESHES.find(mesh => mesh.key === key)?.slot,
        picking: V3.group.children.some(child => child.userData.key === key)
      }), currentKey);
      t.eq(result.builds, 0, `${key}: no assembly rebuild`);
      t.ok(result.sameModel && result.sameMeshes && result.sameGeometry, `${key}: model and preview geometry are retained`);
      t.eq([result.meshSlot, result.partSlot, result.previewSlot], [slot, slot, slot], `${key}: slots are updated`);
      t.ok(result.picking, `${key}: preview uses the current part identity`);
    }
  },
  'assembly symbol and grid colors reuse independent front and back meshes': async t => {
    await t.open(); await t.act('newProject');
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, embedded = newLabel();
      Object.assign(d, { columns:2, rows:1, slotCount:1, handle:'none', antiTipGuides:false });
      embedded.set = clone(LIB.sets.find(set => set.code === 'NEO'));
      embedded.symbol.style = 'twotone';
      embedded.arr.rows = [row(symItem()), row({ t:'grid', codes:['NEO'], cols:1, rarity:'C', style:'twotone', slot:2, slot2:3 })];
      const projectId = activeDesignId('label'), projectLabel = projectDesign('label'), divider = projectDesign('divider');
      projectLabel.arr.rows = [row({ t:'symbol', src:'set', set:'NEO', rarity:'C', style:'twotone', slot:2, slot2:3 })];
      divider.div.back.mode = 'flush';
      divider.arr.rows = [row({ t:'grid', codes:['NEO'], cols:1, rarity:'C', style:'twotone', slot:2, slot2:3 })];
      d.labels = [{ label:embedded }, { labelId:projectId }];
      syncDrawerDepth(d);
      const original = buildDrawerSystem, signal = new AbortController().signal, seq = BUILD_SEQ;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, seq, signal), meshes = first.meshes.slice();
        Object.assign(embedded.symbol, { slot:3, slot2:4 });
        Object.assign(embedded.arr.rows[1].items[0], { slot:5, slot2:6 });
        delete projectLabel.arr.rows[0].items[0].slot;
        projectLabel.arr.rows[0].items[0].slot2 = 5;
        Object.assign(divider.arr.rows[0].items[0], { slot:6, slot2:7 });
        const reused = await buildPreviewDrawer(doc, seq, signal), afterReuse = builds;
        const keys = ['label-1-symbol', 'label-1-symbol2', 'label-1-grid_1_0', 'label-1-grid_1_0_2',
          'label-2-sym_0_0', 'label-2-sym_0_0_2', 'divider-1-grid_0_0', 'divider-1-grid_0_0_2',
          'divider-1-grid_0_0_b', 'divider-1-grid_0_0_2_b'];
        const slots = keys.map(key => [reused.meshes.find(mesh => mesh.key === key)?.slot,
          reused.parts.find(part => part.key === key)?.slot]);
        const sameMeshes = first === reused && meshes.every((mesh, i) => reused.meshes[i] === mesh);
        drawerPreviewCache = null; drawerLabelCache = null; drawerDividerCache = null;
        const fresh = await buildPreviewDrawer(doc, seq, signal);
        const equal = reused.meshes.length === fresh.meshes.length && reused.meshes.every((mesh, i) => {
          const other = fresh.meshes[i];
          return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
            mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
            mesh.idx.every((value, j) => value === other.idx[j]);
        });
        embedded.symbol.style = 'silhouette';
        const changed = await buildPreviewDrawer(doc, seq, signal);
        return { afterReuse, slots, sameMeshes, equal, changed:changed !== fresh, builds };
      } finally {
        buildDrawerSystem = original;
        drawerPreviewCache = null;
      }
    });
    t.eq(result.afterReuse, 1, 'independent symbol and grid color changes do not rebuild');
    t.eq(result.slots, [[3,3], [4,4], [5,5], [6,6], [2,2], [5,5], [6,6], [7,7], [6,6], [7,7]]);
    t.ok(result.sameMeshes && result.equal, 'reused front and back meshes match a fresh printable build');
    t.ok(result.changed && result.builds === 3, 'a symbol style change rebuilds the assembly');
  },
  'assembly single text groups reuse geometry but splitting or merging rebuilds': async t => {
    await t.open(); await t.act('newProject');
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, label = newLabel();
      Object.assign(d, { columns:1, rows:1, slotCount:1, handle:'none', antiTipGuides:false });
      label.arr.rows = [
        row({ t:'text', lines:[{ src:'custom', text:'First' }] }),
        row({ t:'text', lines:[{ src:'custom', text:'Second' }], slot:2 })
      ];
      const divider = projectDesign('divider');
      divider.div.back.mode = 'flush';
      divider.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Divider' }], slot:2 })];
      d.labels = [{ label }];
      syncDrawerDepth(d);
      const original = buildDrawerSystem, signal = new AbortController().signal, seq = BUILD_SEQ;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, seq, signal), meshes = first.meshes.slice();
        label.text.slot = 3;
        label.arr.rows[1].items[0].slot = 3;
        divider.arr.rows[0].items[0].slot = 4;
        const reused = await buildPreviewDrawer(doc, seq, signal), afterReuse = builds;
        const keys = ['label-1-text', 'divider-1-text', 'divider-1-text_b'];
        const slots = keys.map(key => [reused.meshes.find(mesh => mesh.key === key)?.slot,
          reused.parts.find(part => part.key === key)?.slot]);
        const sameMeshes = first === reused && meshes.every((mesh, i) => reused.meshes[i] === mesh);
        drawerPreviewCache = null; drawerLabelCache = null; drawerDividerCache = null;
        const fresh = await buildPreviewDrawer(doc, seq, signal);
        const equal = reused.meshes.length === fresh.meshes.length && reused.meshes.every((mesh, i) => {
          const other = fresh.meshes[i];
          return mesh.key === other.key && mesh.slot === other.slot && mesh.pos.length === other.pos.length &&
            mesh.idx.length === other.idx.length && mesh.pos.every((value, j) => value === other.pos[j]) &&
            mesh.idx.every((value, j) => value === other.idx[j]);
        });
        label.arr.rows[1].items[0].slot = 5;
        const split = await buildPreviewDrawer(doc, seq, signal);
        const splitCount = builds;
        label.arr.rows[1].items[0].slot = 3;
        const merged = await buildPreviewDrawer(doc, seq, signal);
        return { afterReuse, slots, sameMeshes, equal, split:split !== fresh, splitCount,
          splitPart:split.meshes.some(mesh => mesh.key === 'label-1-text_s5'), merged:merged !== split, builds };
      } finally {
        buildDrawerSystem = original;
        drawerPreviewCache = null;
      }
    });
    t.eq(result.afterReuse, 1, 'single text color changes do not rebuild');
    t.eq(result.slots, [[3,3], [4,4], [4,4]], 'text slots update on printable front and back parts');
    t.ok(result.sameMeshes && result.equal, 'reused text meshes match a fresh printable build');
    t.ok(result.split && result.splitPart && result.splitCount === 3 && result.merged && result.builds === 4,
      'splitting and merging groups each rebuild the assembly');
  },
  'assembly single mana groups retain geometry and update part identities': async t => {
    await t.open(); await t.act('newProject');
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, label = newLabel();
      Object.assign(d, { columns:1, rows:1, slotCount:1, handle:'none', antiTipGuides:false });
      label.arr.rows = [row({ t:'mana', syms:[{ ...newMana('W'), slot:2 }, { ...newMana('U'), slot:2 }], size:8 })];
      const divider = projectDesign('divider');
      divider.div.back.mode = 'flush';
      divider.arr.rows = [row({ t:'mana', syms:[{ ...newMana('W'), slot:2 }], size:8 })];
      d.labels = [{ label }];
      syncDrawerDepth(d);
      const original = buildDrawerSystem, signal = new AbortController().signal, seq = BUILD_SEQ;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, seq, signal), meshes = first.meshes.slice();
        label.arr.rows[0].items[0].syms.forEach(sym => { sym.slot = 3; });
        divider.arr.rows[0].items[0].syms[0].slot = 4;
        const reused = await buildPreviewDrawer(doc, seq, signal), afterReuse = builds;
        const sameMeshes = first === reused && meshes.every((mesh, i) => reused.meshes[i] === mesh);
        const keys = ['label-1-mana_s3', 'divider-1-mana_s4', 'divider-1-mana_s4_b'];
        const parts = keys.map(key => [reused.meshes.find(mesh => mesh.key === key)?.slot,
          reused.parts.find(part => part.key === key)?.slot, reused.parts.find(part => part.key === key)?.name]);
        drawerPreviewCache = null; drawerLabelCache = null; drawerDividerCache = null;
        const fresh = await buildPreviewDrawer(doc, seq, signal);
        const equal = reused.meshes.length === fresh.meshes.length && reused.meshes.every((mesh, i) => {
          const other = fresh.meshes[i];
          return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
            mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
            mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
        });
        label.arr.rows[0].items[0].syms[1].slot = 5;
        const split = await buildPreviewDrawer(doc, seq, signal);
        const splitCount = builds;
        label.arr.rows[0].items[0].syms[1].slot = 3;
        const merged = await buildPreviewDrawer(doc, seq, signal);
        return { afterReuse, sameMeshes, parts, equal, split:split !== fresh, splitCount,
          splitPart:split.meshes.some(mesh => mesh.key === 'label-1-mana_s5'), merged:merged !== split, builds };
      } finally {
        buildDrawerSystem = original;
        drawerPreviewCache = null;
      }
    });
    t.eq(result.afterReuse, 1, 'single mana color changes do not rebuild');
    t.ok(result.sameMeshes && result.equal, 'reused mana meshes match fresh printable output');
    t.eq(result.parts, [[3,3,'Mana, slot 3 1-1'], [4,4,'Mana, slot 4 1-1'], [4,4,'Mana, slot 4 (back) 1-1']]);
    t.ok(result.split && result.splitPart && result.splitCount === 3 && result.merged && result.builds === 4,
      'splitting and merging mana groups rebuilds the assembly');
  },
  'assembly multiple text and mana groups reuse geometry only when membership is unchanged': async t => {
    await t.open(); await t.act('newProject');
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, label = newLabel();
      Object.assign(d, { columns:1, rows:1, slotCount:1, handle:'none', antiTipGuides:false });
      label.arr.rows = [
        row({ t:'text', lines:[{ src:'custom', text:'First' }], slot:2 }),
        row({ t:'text', lines:[{ src:'custom', text:'Second' }], slot:3 }),
        row({ t:'mana', syms:[{ ...newMana('W'), slot:2 }, { ...newMana('U'), slot:3 },
          { ...newMana('R'), slot:2 }], size:8 })
      ];
      const divider = projectDesign('divider');
      divider.div.back.mode = 'flush';
      divider.arr.rows = clone(label.arr.rows);
      d.labels = [{ label }];
      syncDrawerDepth(d);
      const original = buildDrawerSystem, signal = new AbortController().signal, seq = BUILD_SEQ;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, seq, signal), meshes = first.meshes.slice();
        for (const design of [label, divider]) {
          design.arr.rows[0].items[0].slot = 3;
          design.arr.rows[1].items[0].slot = 2;
          design.arr.rows[2].items[0].syms[0].slot = 3;
          design.arr.rows[2].items[0].syms[1].slot = 2;
          design.arr.rows[2].items[0].syms[2].slot = 3;
        }
        const reused = await buildPreviewDrawer(doc, seq, signal), afterReuse = builds;
        const sameMeshes = first === reused && meshes.every((mesh, i) => reused.meshes[i] === mesh);
        const keys = ['label-1-text', 'label-1-text_s2', 'label-1-mana_s3', 'label-1-mana_s2',
          'divider-1-text_b', 'divider-1-text_s2_b', 'divider-1-mana_s3_b', 'divider-1-mana_s2_b'];
        const slots = keys.map(key => [reused.meshes.find(mesh => mesh.key === key)?.slot,
          reused.parts.find(part => part.key === key)?.slot]);
        drawerPreviewCache = null; drawerLabelCache = null; drawerDividerCache = null;
        const fresh = await buildPreviewDrawer(doc, seq, signal);
        const equal = reused.meshes.length === fresh.meshes.length && reused.meshes.every((mesh, i) => {
          const other = fresh.meshes[i];
          return mesh.key === other.key && mesh.name === other.name && mesh.slot === other.slot &&
            mesh.pos.length === other.pos.length && mesh.idx.length === other.idx.length &&
            mesh.pos.every((value, j) => value === other.pos[j]) && mesh.idx.every((value, j) => value === other.idx[j]);
        });
        label.arr.rows[2].items[0].syms[2].slot = 2;
        const redistributed = await buildPreviewDrawer(doc, seq, signal);
        label.arr.rows[2].items[0].syms[2].slot = 3;
        label.arr.rows[1].items[0].slot = 3;
        const merged = await buildPreviewDrawer(doc, seq, signal);
        return { afterReuse, sameMeshes, slots, equal, redistributed:redistributed !== fresh,
          merged:merged !== redistributed, builds };
      } finally {
        buildDrawerSystem = original;
        drawerPreviewCache = null;
      }
    });
    t.eq(result.afterReuse, 1, 'swapping independent group slots reuses the assembly');
    t.eq(result.slots, [[3,3], [2,2], [3,3], [2,2], [3,3], [2,2], [3,3], [2,2]]);
    t.ok(result.sameMeshes && result.equal, 'reused front and back groups match fresh printable output');
    t.ok(result.redistributed && result.merged && result.builds === 4,
      'changing membership without merging and merging groups each rebuild the assembly');
  },
  'unused text defaults and layout metadata do not rebuild assigned designs': async t => {
    await t.open(); await t.act('newProject');
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers, label = newLabel();
      Object.assign(d, { columns:1, rows:1, slotCount:1, handle:'none', antiTipGuides:false });
      label.arr.rows = [];
      const divider = projectDesign('divider');
      divider.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'Explicit' }], slot:2 })];
      d.labels = [{ label }];
      syncDrawerDepth(d);
      const original = buildDrawerSystem, signal = new AbortController().signal, seq = BUILD_SEQ;
      let builds = 0;
      buildDrawerSystem = async (...args) => { builds++; return original(...args); };
      try {
        drawerPreviewCache = null;
        const first = await buildPreviewDrawer(doc, seq, signal);
        label.text.slot = 3;
        label.arr.id = 'custom';
        label.arr.name = 'Renamed layout';
        divider.text.slot = 4;
        const reused = await buildPreviewDrawer(doc, seq, signal), afterReuse = builds;
        label.arr.rows = [row({ t:'text', lines:[{ src:'custom', text:'New' }] })];
        const added = await buildPreviewDrawer(doc, seq, signal);
        const slot = added.meshes.find(mesh => mesh.key === 'label-1-text')?.slot;
        delete label.arr.rows;
        label.arr.kind = 'text';
        label.text.lines = [{ src:'custom', text:'Legacy' }];
        const legacy = await buildPreviewDrawer(doc, seq, signal);
        label.text.slot = 5;
        const changedLegacy = await buildPreviewDrawer(doc, seq, signal);
        return { reused:reused === first, afterReuse, added:added !== reused, slot,
          legacyRebuilt:changedLegacy !== legacy, legacySlot:changedLegacy.meshes.find(mesh => mesh.key === 'label-1-text')?.slot, builds };
      } finally {
        buildDrawerSystem = original;
        drawerPreviewCache = null;
      }
    });
    t.ok(result.reused && result.afterReuse === 1, 'unused defaults and layout metadata do not rebuild');
    t.ok(result.added, 'adding text invalidates the assembly');
    t.eq(result.slot, 3, 'new text inherits the current default slot');
    t.ok(result.legacyRebuilt && result.builds === 4, 'legacy layout colors remain dependencies');
    t.eq(result.legacySlot, 5, 'legacy text inherits the current default slot');
  },
  'repeated material and visibility updates release removed resources': async t => {
    await t.open();
    await t.act('newDrawers');
    const result = await t.eval(() => {
      paint3D();
      const before = { children: V3.group.children.length, geometries: V3.renderer.info.memory.geometries };
      for (let i = 0; i < 10; i++) {
        LAYER_OPACITY.set('handle-1', i % 2 ? 0.5 : 1);
        draw3D();
        LAYERS_OFF.add('handle-1');
        draw3D();
        LAYERS_OFF.delete('handle-1');
        draw3D();
      }
      LAYER_OPACITY.delete('handle-1');
      draw3D();
      return { before, after: { children: V3.group.children.length, geometries: V3.renderer.info.memory.geometries } };
    });
    t.eq(result.after, result.before, 'scene and renderer geometry counts return to baseline');
  }
};
