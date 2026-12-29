// Drawer systems sized to a shelf, the shelf in the preview, and the large corner screw pockets.
const shelf = async (t, id) => {
  await t.eval(() => openProperties('assembly', 'layout', { keepView: true }));
  await t.page.selectOption('#props [data-p="drawers.shelf"]', id); await t.built();
};
const state = t => t.eval(() => {
  const d = L.drawers, dims = drawerDimensions(d), s = drawerShelf(d);
  return { columns: d.columns, rows: d.rows, width: dims.housingW, height: dims.outsideH, depth: d.housingDepth, front: drawerHandleReach(d), wall: d.wall, guide: d.guideProjection,
    shelf: s && [s.width, s.height, s.depth], error: BUILD_ERR, warnings: MODEL.warnings, meshes: VIEW_MESHES.filter(m => m.role === 'shelf-preview').length };
});
const begin = async t => { await t.open(); await t.act('newProject'); await t.act('workAssembly'); await t.eval(() => switchDesign('drawers')); await t.built(); };
export const tests = {
  'every shelf is filled with drawers that fit inside it': async t => {
    await begin(t);
    const columns = { kallax: 3, billy40: 4, billy80: 8, billy40deep: 4, billy80deep: 8 };
    for (const [id, count] of Object.entries(columns)) {
      await shelf(t, id);
      const r = await state(t);
      t.eq([r.error, r.warnings, r.columns], ['', [], count], id);
      t.ok(r.width <= r.shelf[0] && r.depth <= r.shelf[2] && (!r.shelf[1] || r.height <= r.shelf[1]), id + ' fits');
      t.eq(r.meshes > 0, true, id + ' is drawn');
      t.ok((await t.page.locator('#props [data-section="layout"] .calculated').first().textContent()).includes('mm beside'), 'the room left is shown');
    }
  },
  'thinner walls for a narrow shelf go back to normal without it': async t => {
    await begin(t);
    const before = await state(t);
    await shelf(t, 'billy40');
    const narrow = await state(t);
    t.ok(narrow.wall < before.wall && narrow.guide < before.guide, 'the walls and guides are trimmed');
    await shelf(t, 'none');
    const after = await state(t);
    t.eq([after.wall, after.guide, after.meshes], [before.wall, before.guide, 0]);
  },
  'recessed handles end behind the front of the shelf': async t => {
    await begin(t); await shelf(t, 'billy40');
    const out = await state(t);
    t.near(out.depth, out.shelf[2], 1e-6, 'handles stick out, so the housing fills the shelf');
    await t.page.selectOption('#props [data-p="drawers.shelfHandles"]', 'in'); await t.built();
    const recessed = await state(t);
    t.ok(recessed.front > 10 && recessed.depth + recessed.front <= recessed.shelf[2], 'the handles are inside the shelf');
    t.eq(await t.eval(() => { const s = meshBounds(VIEW_MESHES.filter(m => m.role === 'shelf-preview')), h = meshBounds(MODEL.meshes.filter(m => m.role === 'handle' && m.key !== 'handle-1')); return s.y0 <= h.y0 + L.drawers.pullOut; }), true);
  },
  'a custom shelf uses its own sizes and refuses drawers that are too large': async t => {
    await begin(t); await shelf(t, 'custom');
    await t.prop('drawers.shelfWidth', 200);
    const r = await state(t);
    t.eq([r.columns, r.error], [2, '']);
    t.ok(r.width <= 200);
    await t.eval(() => openProperties('assembly', 'layout', { keepView: true }));
    await t.page.fill('#props [data-p="drawers.shelfHeight"]', '100'); await t.page.press('#props [data-p="drawers.shelfHeight"]', 'Enter'); await t.built();
    t.ok((await t.eval(() => $('#st-msg').textContent)).includes('too tall'), 'the message says why');
    t.eq(await t.eval(() => L.drawers.shelfHeight), 300);
  },
  'the shelf can be hidden and is never exported': async t => {
    await begin(t); await shelf(t, 'kallax');
    t.eq(await t.eval(() => [MODEL.meshes, MODEL.parts].flat().some(m => m.role === 'shelf-preview')), false);
    await t.previewOptions();
    await t.page.uncheck('#parttoggles [data-layer="preview-shelf"]');
    t.eq(await t.eval(() => V3.group.children.some(m => m.userData.previewMesh?.role === 'shelf-preview')), false);
    await t.page.check('#parttoggles [data-layer="preview-shelf"]');
    t.eq(await t.eval(() => V3.group.children.some(m => m.userData.previewMesh?.role === 'shelf-preview')), true);
  },
  'one large pocket reaches both screws at a corner and stays clear of the magnets': async t => {
    await begin(t);
    const r = await t.eval(async () => {
      const d = L.drawers, dims = drawerDimensions(d), layout = drawerJointLayout(d, dims), engine = await drawerManifold();
      const mesh = MODEL.meshes.find(m => m.role === 'housing'), b = meshBounds([mesh]), solid = drawerMeshToSolid(engine, mesh);
      const filled = (x, y, z) => { const cube = engine.Manifold.cube([.1, .1, .1], true), box = cube.translate([x, y, z]), hit = solid.intersect(box); try { return hit.volume() / .001; } finally { hit.delete(); box.delete(); cube.delete(); } };
      const y = b.y1 - 3, slots = layout.features.filter(f => f.kind === 'slot');
      const reached = slots.map(f => layout.pockets.filter(({ box }) => f.side === 'Left' ? box.x0 < 5 && f.position > box.z0 + 3 && f.position < box.z1 - 3 : box.z0 < 5 && f.position > box.x0 + 3 && f.position < box.x1 - 3).length);
      const middles = layout.pockets.map(({ box }) => filled(b.x0 + (box.x0 + box.x1) / 2, y, b.z0 + (box.z0 + box.z1) / 2));
      const out = { size: layout.size, reached, middles, closed: drawerMeshIsClosed(mesh), raise: d.magnetRaise, warnings: MODEL.warnings };
      solid.delete(); return out;
    });
    t.eq(r.reached, [1, 1, 1, 1], 'every screw opens into one pocket');
    t.ok(r.middles.every(v => v < 1e-6), 'the pockets are open');
    t.ok(r.closed && r.size === 36 && r.raise > 0, 'the pocket has its full size and the magnets moved up');
    t.eq(r.warnings, []);
  },
  'more than six columns can be entered, up to a limit': async t => {
    await begin(t); await t.prop('drawers.columns', 7);
    t.eq((await state(t)).columns, 7);
    await t.eval(() => openProperties('assembly', 'layout', { keepView: true }));
    await t.page.fill('#props [data-p="drawers.columns"]', '13'); await t.page.press('#props [data-p="drawers.columns"]', 'Enter'); await t.built();
    t.eq(await t.eval(() => L.drawers.columns), 7);
  },
};
