// Fixed designs for tests that measure or change particular dimensions, so those tests do not depend on the
// settings that new projects start with. Runs in the editor page.
window.plainDrawers = () => openLabel(newDrawerSystem(L), '');
window.plainProject = () => {
  L = newLabel(); labelId = ''; dirty = false; undoStack = []; redoStack = [];
  initProject();
  for (const kind of DESIGN_KINDS) projectDesign(kind);
  const label = projectDesign('label'), divider = projectDesign('divider'), d = projectDesign('drawers').drawers;
  Object.assign(label.size, { preset: 'custom', w: 76.59, h: 99.59, t: 1.4906, r: 0, edge: 'none', edgeR: 0.0035 });
  Object.assign(label.arr, { margin: 6.48, gap: 2.77 });
  label.depth = { id: 'custom', sync: true, symbol: { raise: 0.3993, sink: 0.1996, engrave: false }, text: { raise: 0.3993, sink: 0.1996, engrave: false } };
  label.base.slot = 5; Object.assign(label.text, { size: 6.48, min: 2.77 });
  Object.assign(divider.size, { preset: 'custom', w: 78.4, h: 74.65, t: 1.3, r: 0.54, edge: 'none', edgeR: 0.3009 });
  divider.depth = { id: 'custom', sync: true, symbol: { raise: 0, sink: 0.3009, engrave: false }, text: { raise: 0, sink: 0.3009, engrave: false } };
  Object.assign(divider.div, { shape: 'custom', band: 12.45, tabH: 34.65, tabInset: 1.2, pattern: { kind: 'slot', border: 2, w: 3, h: 16, cx: 5.5, cy: 18, stagger: false } });
  Object.assign(d, { columns: 1, wall: 3.1, frontThickness: 4.3, frontGap: 1, frameWidth: 0.8,
    perforation: { floor: 'square', sides: 'solid', w: 6, h: 6, cx: 8, cy: 8, stagger: true, border: 2 }, outsideRadius: 1.5,
    slotCount: 27, slotWidth: 2, slotDepth: 1.2, slotHeight: 30, magnetCount: 2,
    labelWidth: 77, labelHeight: 100, autoFit: true, labelClearX: 0.2, labelClearY: 0.2, labelClearDepth: 0.2,
    holderLipWidth: 3, holderLipThickness: 1, holderBackThickness: 1, holderSlotGap: 2.3,
    housingDepth: 295, labels: [{ labelId: activeDesignId('label') }] });
  d.drawerRearWall = d.housingRearWall = d.magnetThickness + 2 * d.magnetTolerance + 2 * d.magnetSkin;
  applyDrawerObjectSizing(d); fitDrawerFrontAttachments(d); applyDrawerAutoEdges(d); syncDrawerDepth(d); validateDrawerSystem(d);
  fitDocumentToDrawer(label, d, true); fitDocumentToDrawer(divider, d, true);
  PREFS.workView = 'assembly'; savePrefs(); V3.fitted = ''; render(); scheduleAutosave();
};
