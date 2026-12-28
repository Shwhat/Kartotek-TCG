const LABEL = { size: { preset: 'custom', w: 76, h: 100, t: 1.6, r: 0.99, edge: 'round', edgeR: 0.0024 }, margin: 6.43, gap: 2.75, sink: 0.4, text: 6.43 };
const DIVIDER = { size: { preset: 'custom', w: 80, h: 87, t: 2, r: 0.55, edge: 'none', edgeR: 0.4 }, margin: 1.5, gap: 2, sink: 0.2407, text: 7 };
const DRAWERS = { width: 76.7, depth: 77.05, height: 65, columns: 1, rows: 1, housing: 'modular', wall: 4, drawerRearWall: 3.4, housingRearWall: 12.2,
  frontExtraHeight: 46.5, frontThickness: 7, frontEdgeSize: 1.6, slotCount: 10, slotWidth: 2.7, slotDepth: 2, magnetDiameter: 8, handle: 'angled', handleEdgeBlend: 1.5,
  holderSize: 'toploader', labelWidth: 76.4, labelHeight: 101, stopEnabled: true, jointEnabled: true, dowelEnabled: true, dowelDiameter: 2, drawerSlot: 2, housingSlot: 10, housingDepth: 100 };
const summary = kind => {
  const l = kind === L.kind ? L : projectDesign(kind);
  return { size: l.size, margin: l.arr.margin, gap: l.arr.gap, sink: l.depth.symbol.sink, text: l.text.size };
};
export const tests = {
  'new projects start with the chosen label, divider, drawer, color and opacity settings': async t => {
    await t.open(); await t.act('newProject');
    t.eq(await t.eval(summary, 'label'), LABEL);
    t.eq(await t.eval(summary, 'divider'), DIVIDER);
    const drawers = await t.eval(() => projectDesign('drawers').drawers);
    for (const [key, value] of Object.entries(DRAWERS)) typeof value === 'number' ? t.near(drawers[key], value, 1e-6, key) : t.eq(drawers[key], value, key);
    t.eq(await t.eval(() => [palette().length, slotColor(9), PREFS.partOpacity]), [12, '#B00EDD', { 'drawer-1': 0.15, 'module-1': 0.45, 'preview-cavities': 0.26 }]);
    t.eq(await t.eval(() => projectDesign('label').arr.rows.map(r => r.items.map(i => i.t))), [['symbol'], ['text']]);
  },
  'the starting drawer system exports as a 3MF with its softened angled handle': async t => {
    await t.open(); await t.act('newProject'); await t.eval(() => switchDesign('drawers')); await t.built();
    const file = await t.download(() => t.eval(() => exportDrawers('3mfasm').then(() => null)));
    t.ok(file.name.endsWith('.3mf') && file.bytes.length > 1000, 'the 3MF is downloaded');
  },
  'new and reset labels and dividers use the starting settings': async t => {
    await t.open(); await t.act('newLabel'); t.eq(await t.eval(summary, 'label'), LABEL);
    await t.prop('size.w', 50); await t.act('resetLabel'); t.eq(await t.eval(summary, 'label'), LABEL);
    await t.act('newDivider'); t.eq(await t.eval(summary, 'divider'), DIVIDER);
  },
  'a layout, palette and opacity chosen in the project are kept by a new project': async t => {
    await t.open();
    await t.eval(() => { PREFS.defaultArr = 'text'; PREFS.palette = clone(DEFAULT_PALETTE); PREFS.partOpacity = { housing: 0.5 }; });
    await t.act('newProject');
    t.eq(await t.eval(() => [projectDesign('label').arr.id, palette().length, projectDesign('drawers').drawers.housingSlot, PREFS.partOpacity]), ['text', 8, 8, { housing: 0.5 }]);
  },
  'opening a saved project leaves its designs and colors alone': async t => {
    await t.open(); await t.plainProject();
    const same = await t.eval(() => {
      openProject(projectAutosave(), '');
      const saved = projectAutosave(), before = JSON.stringify(saved.tabs);
      openProject(clone(saved), '');
      return [JSON.stringify(projectAutosave().tabs) === before, palette().length, PREFS.partOpacity ?? null];
    });
    t.eq(same, [true, 8, null]);
  },
};
