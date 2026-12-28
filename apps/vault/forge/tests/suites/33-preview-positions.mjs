const field = (key) => `#preview-positions input[type=number][data-preview-field="${key}"]`;
async function position(t, key, value) {
  await t.page.fill(field(key), String(value));
  await t.page.locator(field(key)).dispatchEvent("change");
  await t.eval(() => new Promise(requestAnimationFrame));
}
async function openPositions(t) {
  await t.page.locator("details.visibility-group > summary").click();
  await t.page.waitForSelector("#preview-positions");
}
export const tests = {
  "repeated tray previews share buffers and retain independent positions": async (t) => {
    await t.open();
    await t.act("newDrawers");
    await t.prop("drawers.rows", 2);
    await openPositions(t);
    const before = await t.eval(() => {
      const trays = V3.group.children.filter(child => child.userData.previewSource?.role === "tray");
      window.sharedTrayGeometry = trays[0].geometry;
      return { count:trays.length, unique:new Set(trays.map(child => child.geometry)).size,
        source:crc32(stlBinary(VIEW_MODEL.meshes)) };
    });
    t.eq([before.count, before.unique], [4, 1], "repeated trays share one preview geometry");
    await position(t, "opening", 25);
    const moved = await t.eval(() => {
      const trays = V3.group.children.filter(child => child.userData.previewSource?.role === "tray");
      let maxDifference = 0;
      for (const child of trays) {
        const mesh = VIEW_MESHES.find(item => (item.previewSource || item) === child.userData.previewSource);
        const positions = child.geometry.getAttribute("position").array, offset = child.position.toArray();
        for (let i=0;i<positions.length;i++)
          maxDifference = Math.max(maxDifference, Math.abs(Math.fround(positions[i]+Math.fround(offset[i%3]))-mesh.pos[i]));
      }
      return { maxDifference, same:trays.every(child => child.geometry === sharedTrayGeometry),
        source:crc32(stlBinary(VIEW_MODEL.meshes)) };
    });
    t.ok(moved.same && moved.maxDifference <= 0.0001, "moving one tray keeps each preview at its corresponding coordinates");
    t.eq(moved.source, before.source, "preview sharing and placement do not modify printable meshes");
    const visibility = await t.eval(() => {
      LAYERS_OFF.add("drawer-1"); draw3D();
      const remaining = V3.group.children.filter(child => child.userData.previewSource?.role === "tray");
      const retained = remaining.length === 3 && remaining.every(child => child.geometry === sharedTrayGeometry);
      LAYERS_OFF.delete("drawer-1"); draw3D();
      const restored = V3.group.children.filter(child => child.userData.previewSource?.role === "tray");
      return retained && restored.length === 4 && restored.every(child => child.geometry === sharedTrayGeometry);
    });
    t.ok(visibility, "hiding one tray preserves the shared buffer and restoring it reuses that buffer");
    const invalidation = await t.eval(() => {
      const mesh = VIEW_MESHES.find(item => item.key === "drawer-1"), source = mesh.previewSource;
      const originalPos = source.pos, originalIdx = source.idx;
      const altered = { ...mesh, pos:mesh.pos.slice() };
      altered.pos[0] += 0.1;
      try {
        const precision = sharedPreviewGeometry(altered) === null;
        source.pos = source.pos.slice();
        const replacedPositions = sharedPreviewGeometry(mesh) === null;
        source.pos = originalPos; source.idx = source.idx.slice();
        return { precision, replacedPositions, replacedIndices:sharedPreviewGeometry(mesh) === null };
      } finally {
        source.pos = originalPos; source.idx = originalIdx;
      }
    });
    t.ok(Object.values(invalidation).every(Boolean), "changed mesh arrays and out-of-tolerance positions do not share the template");
    const gpuRounding = await t.eval(() => {
      const x=-113.65045166015625, offset=2247.0177360729517;
      const template={pos:new Float32Array([x,0,0]),idx:new Uint32Array([0,0,0])};
      const source={pos:new Float32Array([x+offset,0,0]),idx:template.idx.slice()};
      DRAWER_PREVIEW_TEMPLATES.set(source,{template,pos:source.pos,idx:source.idx,offset:[offset,0,0]});
      return sharedPreviewGeometry(source) === null;
    });
    t.ok(gpuRounding, "float32 matrix rounding beyond the position bound disables sharing");
    const lifecycle = await t.eval(() => {
      const trays = () => V3.group.children.filter(child => child.userData.previewSource?.role === "tray");
      const geometry = trays()[0].geometry, keys = trays().map(child => child.userData.key);
      let disposed = 0;
      geometry.addEventListener("dispose", () => disposed++);
      const before = V3.renderer.info.memory.geometries;
      for (let i=0;i<5;i++) {
        keys.forEach(key => LAYERS_OFF.add(key)); draw3D();
        keys.forEach(key => LAYERS_OFF.delete(key)); draw3D();
      }
      return { disposed, unique:new Set(trays().map(child => child.geometry)).size,
        before, after:V3.renderer.info.memory.geometries };
    });
    t.eq([lifecycle.disposed, lifecycle.unique, lifecycle.after], [1, 1, lifecycle.before],
      "the shared buffer is disposed once after its last user and repeated visibility changes remain bounded");
    const fallback = await t.eval(() => {
      const supports = supportsIndexedPreview;
      try {
        supportsIndexedPreview = () => false; draw3D();
        const trays = V3.group.children.filter(child => child.userData.previewSource?.role === "tray");
        return trays.length === 4 && new Set(trays.map(child => child.geometry)).size === 1 &&
          trays.every(child => !child.geometry.index && child.geometry.getAttribute("normal") && !child.material.flatShading);
      } finally {
        supportsIndexedPreview = supports; draw3D();
      }
    });
    t.ok(fallback, "unsupported indexed rendering retains shared non-indexed tray geometry");
  },
  "purchased knob cuts do not use an uncut tray preview": async (t) => {
    await t.open();
    const result = await t.eval(async () => {
      const doc = drawerDefaults(), d = doc.drawers;
      Object.assign(d, { columns:1, rows:1, frontOverlap:false, frontExtraWidth:0, frontExtraHeight:0,
        labelMode:"none", handle:"purchased" });
      applyDrawerAutoEdges(d); syncDrawerDepth(d);
      const model = await buildDrawerSystem(doc), tray = model.meshes.find(mesh => mesh.role === "tray");
      const preview = positionPreviewMesh(tray, 0, 0);
      return { closed:drawerMeshIsClosed(tray), shared:!!sharedPreviewGeometry(preview),
        sameGeometry:tray.pos === DRAWER_PREVIEW_TEMPLATES.get(tray).pos };
    });
    t.ok(result.closed && !result.shared && !result.sameGeometry, "the cut tray uses its own closed preview geometry");
  },
  "drawer opening has percent and mm units and updates without rebuilding geometry": async (t) => {
    await t.open();
    await t.act("newProject");
    await openPositions(t);
    const before = await t.eval(() => {
      window.previewGeometry = V3.group.children[0].geometry;
      return {
        seq: BUILD_SEQ,
        designs: JSON.stringify([L, projectDesign("drawers"), projectDesign("divider")]),
        camera: V3.camera.position.toArray(),
        source: crc32(stlBinary(VIEW_MODEL.meshes))
      };
    });
    await position(t, "opening", 25);
    const state = await t.eval(() => {
      const d = VIEW_DOC.drawers, m = VIEW_MESHES.find((mesh) => mesh.key === "drawer-1");
      return {
        offset: m.previewOffset[1],
        expected: d.pullOut - previewMeasurements(VIEW_MODEL, d, 0).length / 4,
        seq: BUILD_SEQ,
        designs: JSON.stringify([L, projectDesign("drawers"), projectDesign("divider")]),
        camera: V3.camera.position.toArray(),
        source: crc32(stlBinary(VIEW_MODEL.meshes)),
        sameGeometry: previewGeometry === V3.group.children[0].geometry
      };
    });
    t.near(state.offset, state.expected, 1e-4);
    t.eq(state.seq, before.seq);
    t.eq(state.designs, before.designs);
    t.eq(state.camera, before.camera);
    t.eq(state.source, before.source);
    t.ok(state.sameGeometry);
    await t.page.selectOption('[data-preview-unit="opening"]', "mm");
    await t.eval(() => new Promise(requestAnimationFrame));
    t.near(await t.eval(() => VIEW_MESHES.find((mesh) => mesh.key === "drawer-1").previewOffset[1]), state.offset, 1e-4, "unit switch preserves opening");
    await position(t, "opening", 100);
    t.near(await t.eval(() => VIEW_MESHES.find((mesh) => mesh.key === "drawer-1").previewOffset[1]), -92, 1e-3);
    await t.page.selectOption('[data-preview-unit="opening"]', 'percent');
    await t.eval(() => new Promise(requestAnimationFrame));
    t.near(await t.eval(() => VIEW_MESHES.find(mesh => mesh.key === 'drawer-1').previewOffset[1]), -92, .001, 'switching back to percent preserves opening');
    await t.page.click("[data-preview-reset]");
    await t.eval(() => new Promise(requestAnimationFrame));
    t.eq(await t.page.inputValue(field("opening")), "50");
  },
  "each drawer retains its own preview position and units when depth changes": async (t) => {
    await t.open();
    await t.act("newDrawers");
    await t.prop("drawers.rows", 2);
    await openPositions(t);
    await t.page.selectOption("[data-preview-drawer]", "1-1");
    await t.page.selectOption('[data-preview-unit="opening"]', "mm");
    await position(t, "opening", 50);
    await t.page.selectOption("[data-preview-drawer]", "1-2");
    await position(t, "opening", 25);
    await t.prop("drawers.housingDepth", 300);
    t.near(await t.eval(() => previewPlacement(MODEL, L.drawers, 0, PROJECT.preview).opening), 50, 1e-4);
    t.near(await t.eval(() => {
      const p = previewPlacement(MODEL, L.drawers, 1, PROJECT.preview);
      return p.opening - p.lengths.opening / 4;
    }), 0, 1e-4);
    t.eq(await t.eval(() => previewPlacement(MODEL, L.drawers, 2, PROJECT.preview).opening), 0);
    await t.page.selectOption("[data-preview-drawer]", "1-1");
    t.eq(await t.page.inputValue(field("opening")), "50");
    await position(t, "opening", -10);
    t.eq(await t.page.inputValue(field("opening")), "0");
  },
  "divider and card depth and lift move with the selected drawer": async (t) => {
    await t.open();
    await t.act("newProject");
    await openPositions(t);
    const source = await t.eval(() => {
      const divider = meshBounds(VIEW_MODEL.meshes.filter((mesh) => mesh.role === "divider"));
      const card = meshBounds(VIEW_MODEL.previewMeshes.filter((mesh) => mesh.role === "card-preview"));
      return { divider, card };
    });
    await position(t, "opening", 0);
    await t.page.selectOption("[data-preview-slot]", "20");
    await position(t, "dividerLift", 50);
    await position(t, "cardDepth", 20);
    await position(t, "cardLift", 100);
    const result = await t.eval(() => {
      const d = VIEW_DOC.drawers, dims = drawerDimensions(d), inside = d.frontThickness - d.pullOut - dims.frontShift + d.wall + d.pullOut;
      return {
        divider: meshBounds(VIEW_MESHES.filter((mesh) => mesh.role === "divider")),
        card: meshBounds(VIEW_MESHES.filter((mesh) => mesh.role === "card-preview")),
        inside,
        depth: d.depth,
        slots: drawerSlotPositions(d)
      };
    });
    t.near((result.divider.y0 + result.divider.y1) / 2, result.inside + result.slots[20], 1e-3);
    t.near(result.divider.z0, source.divider.z0 + (source.divider.z1 - source.divider.z0) / 2, 1e-3);
    t.near((result.card.y0 + result.card.y1) / 2, result.inside + result.depth * 0.2, 1e-3);
    t.near(result.card.z0, source.card.z1, 1e-3);
    await t.page.selectOption("[data-preview-slot]", "1");
    await position(t, "opening", 50);
    const shifted = await t.eval(() => ({
      divider: meshBounds(VIEW_MESHES.filter((mesh) => mesh.role === "divider")),
      card: meshBounds(VIEW_MESHES.filter((mesh) => mesh.role === "card-preview")),
      travel: previewMeasurements(VIEW_MODEL, VIEW_DOC.drawers, 0).length / 2
    }));
    t.near((shifted.divider.y0 + shifted.divider.y1) / 2, result.inside + result.slots[1] - shifted.travel, 1e-3);
    t.near(shifted.card.y0, result.card.y0 - shifted.travel, 1e-3);
    const migrated = await t.eval(() => {
      const snapshot = projectAutosave();
      snapshot.preview.drawers["1-1"].dividerDepth = { unit: "percent", value: 75 };
      initProject(snapshot);
      return PROJECT.preview.drawers["1-1"].dividerDepth;
    });
    t.eq(migrated, { unit: "slot", value: 20 });
  },
  "preview positions save with the project and printable export stays identical": async (t) => {
    await t.open();
    await t.act("newDrawers");
    await openPositions(t);
    const before = await t.download(() => t.eval(() => exportDrawers("stl", "drawer-1")));
    await t.page.selectOption("[data-preview-drawer]", "1-1");
    await position(t, "opening", 90);
    await position(t, "cardLift", 80);
    const after = await t.download(() => t.eval(() => exportDrawers("stl", "drawer-1")));
    t.ok(before.bytes.equals(after.bytes), "STL export is unchanged by preview positions");
    await t.menu("export", "saveProject");
    await t.page.selectOption("#dlg [name=location]", "project");
    await t.confirm();
    await t.page.waitForFunction(() => SAVED.labels.some((item) => item.label.kind === "project"));
    await t.eval(() => {
      const item = SAVED.labels.find((item2) => item2.label.kind === "project");
      openProject(item.label, item.id);
    });
    await t.built();
    t.eq(await t.page.inputValue(field("opening")), "90");
    t.eq(await t.page.inputValue(field("cardLift")), "80");
    const legacy = await t.eval(() => {
      const snapshot = projectAutosave();
      delete snapshot.preview;
      initProject(snapshot);
      return PROJECT.preview;
    });
    t.eq(legacy, { selected: "", drawers: {} });
  }
};
