export const tests = {
  'project downloads replace an unavailable picker and reopen as projects': async t => {
    await t.open();
    await t.plainProject();
    await t.eval(() => { window.showSaveFilePicker = undefined; });
    await t.menu('export', 'saveProject');
    t.eq(await t.page.inputValue('#f_location'), 'download');
    t.eq(await t.page.locator('#f_location option').count(), 2);
    const file = await t.download(() => t.confirm());
    t.eq(JSON.parse(file.bytes).format, 'TopLabel project');
    await t.plainDrawers();
    const chooser = t.page.waitForEvent('filechooser');
    await t.menu('open', 'openProjectFile');
    await (await chooser).setFiles({name: file.name, mimeType: 'application/json', buffer: file.bytes});
    await t.page.waitForFunction(() => PROJECT.fileSaved && PROJECT.active === 'label');
    t.eq(await t.eval(() => PROJECT.tabs.drawers.doc.drawers.slotCount), 27);
  },
  'drawer settings restore filament colors, opacity, and project label assignments': async t => {
    await t.open();
    await t.act('newProject');
    const id = await t.eval(() => {
      const doc = newLabel();
      doc.name = 'Alternate design';
      const tab = addDesign('label', doc, 'Alternate label');
      projectDesign('drawers').drawers.labels[0] = {labelId: tab.pid};
      projectDesign('drawers').drawers.handleSlot = 2;
      PREFS.palette = clone(palette());
      PREFS.palette[1].color = '#1177CC';
      LAYER_OPACITY.set('handle-1', 0.42);
      return tab.pid;
    });
    const file = await t.download(() => t.eval(() => exportProjectSettings('drawers')));
    await t.eval(() => { PREFS.palette = []; LAYER_OPACITY.clear(); });
    const chooser = t.page.waitForEvent('filechooser');
    await t.menu('open', 'openProjectFile');
    await (await chooser).setFiles({name: file.name, mimeType: 'application/json', buffer: file.bytes});
    await t.page.waitForFunction(() => L.kind === 'drawers' && LAYER_OPACITY.has('handle-1'));
    await t.built();
    t.eq(await t.eval(() => ({
      color: slotColor(L.drawers.handleSlot),
      opacity: LAYER_OPACITY.get('handle-1'),
      labelId: L.drawers.labels[0].labelId,
      design: projectLabelDocs(L)[L.drawers.labels[0].labelId].name,
      parts: ['holder-1', 'handle-1'].map(key => partToggleItems().get(key).name)
    })), {color: '#1177CC', opacity: 0.42, labelId: id, design: 'Alternate design',
      parts: ['Label Holder 1-1', 'Pull handle 1-1']});
  },
  'the view cube changes orientation in every 3D work view': async t => {
    await t.open();
    await t.act('newProject');
    for (const view of ['workAssembly', 'workDrawers', 'workLabels', 'workDividers']) {
      await t.act(view);
      await t.page.click('[data-cube-view="iso"]');
      await t.page.waitForFunction(() => !V3.turning);
      const iso = await t.eval(() => V3.camera.position.clone().sub(V3.controls.target).normalize().toArray());
      const axis = 1 / Math.sqrt(3);
      iso.forEach((value, i) => t.near(value, i === 1 ? -axis : axis, 1e-5));
      await t.page.click('[data-cube-view="front"]');
      await t.page.waitForFunction(() => !V3.turning);
      const front = await t.eval(() => V3.camera.position.clone().sub(V3.controls.target).normalize().toArray());
      t.near(front[1], -1, 1e-5);
      await t.page.click('[data-cube-view="fit"]');
      await t.page.waitForFunction(() => !V3.turning);
      t.eq(await t.eval(() => V3.moved), false);
    }
  }
};
