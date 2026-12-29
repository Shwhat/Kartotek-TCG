export const tests = {
  'switching sections reuses the assembly until its inputs change': async t => {
    await t.open(); await t.act('newProject');
    await t.eval(() => {
      window.previewDrawerBuilds = 0;
      const original = buildDrawerSystem;
      buildDrawerSystem = async (...args) => { window.previewDrawerBuilds++; return original(...args); };
      window.originalPreviewModel = VIEW_MODEL;
    });
    for (const kind of ['drawers', 'label', 'divider']) {
      await t.eval(kind => switchDesign(kind), kind); await t.built();
    }
    t.eq(await t.eval(() => [window.previewDrawerBuilds, VIEW_MODEL === window.originalPreviewModel]), [0, true]);
    await t.eval(() => commit(() => { L.name = 'Changed divider'; })); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 1, 'divider changes rebuild the assembly');
    await t.eval(() => switchDesign('label')); await t.built();
    await t.eval(() => commit(() => { L.name = 'Changed assigned label'; })); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 2, 'assigned label changes rebuild the assembly');
    await t.eval(() => switchDesign('drawers')); await t.built();
    await t.eval(() => commit(() => { L.drawers.printer.margin += 0.1; })); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 3, 'drawer changes rebuild the assembly');
    await t.eval(() => { LIB = { ...LIB }; scheduleBuild(); }); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 4, 'library reloads invalidate the preview');
    await t.eval(() => { UPLOADS = [...UPLOADS]; scheduleBuild(); }); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 5, 'upload changes invalidate the preview');
  },
  'assembly preview retries assets after a temporary load failure': async t => {
    await t.open(); await t.plainProject(); await t.pickSet('NEO');
    await t.eval(() => {
      window.previewDrawerBuilds = 0;
      const originalBuild = buildDrawerSystem;
      buildDrawerSystem = async (...args) => { window.previewDrawerBuilds++; return originalBuild(...args); };
      window.originalFetch = window.fetch;
      window.fetch = (...args) => String(args[0]).startsWith('/fonts/') ?
        Promise.reject(new Error('Temporary font failure')) : window.originalFetch(...args);
      FONT_CACHE.clear();
      LIB = { ...LIB };
      scheduleBuild();
    });
    await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 1);
    await t.eval(() => { window.fetch = window.originalFetch; scheduleBuild(); }); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 2, 'failed asset loads do not cache an incomplete assembly');
    await t.eval(() => scheduleBuild()); await t.built();
    t.eq(await t.eval(() => window.previewDrawerBuilds), 2, 'the recovered assembly is cached');
  },
  'one section opens at a time and each row shows its current values': async t => {
    await t.open(); await t.plainProject();
    await t.page.click('[data-property-tab="drawers"]'); await t.built();
    t.eq(await t.page.locator('#prop-body [data-p]:visible').count(), 0, 'the list shows no fields');
    const row = t.page.locator('[data-open-section="walls"]');
    t.ok((await row.innerText()).includes(await t.eval(() => `${r2(L.drawers.wall)} mm walls`)));
    const before = await t.eval(() => JSON.stringify(PROJECT.tabs));
    await row.click();
    t.eq(await t.page.locator('.psection:visible').count(), 1);
    t.eq(await t.page.locator('[data-open-section]:visible').count(), 0);
    t.eq(await t.eval(() => JSON.stringify(PROJECT.tabs)), before, 'opening a section changes no setting');
    await t.page.fill('#props [data-p="drawers.wall"]', '3.2'); await t.page.press('#props [data-p="drawers.wall"]', 'Enter'); await t.built();
    t.ok(await t.page.locator('#props [data-p="drawers.wall"]').isVisible(), 'the section stays open after a change');
    await t.page.click('[data-property-back]');
    t.ok((await row.innerText()).includes('3.2 mm walls'));
  },
  'choosing a tab shows that design in the preview': async t => {
    await t.open(); await t.plainProject();
    for (const [tab, kind] of [['label','label'],['drawers','drawers'],['divider','divider'],['assembly','drawers']]) {
      await t.page.click(`[data-property-tab="${tab}"]`); await t.built();
      t.eq(await t.eval(() => [L.kind, VIEW_DOC.kind]), [kind, kind]);
      t.eq(await t.page.getAttribute(`[data-property-tab="${tab}"]`, 'aria-pressed'), 'true');
    }
  },
  'every setting is found by search and opens in its section': async t => {
    await t.open(); await t.plainProject();
    await t.page.fill('#prop-search', 'lip width');
    const results = t.page.locator('#prop-results button');
    t.eq(await results.count(), 1);
    t.ok((await results.innerText()).includes('Label holder'));
    await results.click(); await t.built();
    t.ok(await t.page.locator('#props [data-p="drawers.holderLipWidth"]').isVisible(), 'Fine tuning opens for the setting');
    t.eq(await t.page.inputValue('#prop-search'), '');
    await t.page.fill('#prop-search', 'no such setting');
    t.eq(await results.count(), 0);
    await t.page.press('#prop-search', 'Escape');
    t.eq(await t.page.inputValue('#prop-search'), '');
  },
  'settings of a feature are folded away while it is off, and stay reachable': async t => {
    await t.open(); await t.plainProject();
    await t.tab('drawers'); await t.prop('drawers.magnetCount', 0);
    const field = t.page.locator('#props [data-p="drawers.magnetDiameter"]');
    t.ok(!(await field.isVisible()));
    await t.page.locator('.psection:visible summary', { hasText: 'Magnet settings' }).click();
    t.ok(await field.isVisible());
    await t.prop('drawers.magnetCount', 1);
    t.ok(await field.isVisible());
  },
  'clicking a part opens its settings and dragging the view does not': async t => {
    await t.open(); await t.plainProject();
    await t.eval(() => { openProperties('assembly', '', { keepView: true }); });
    const at = await t.eval(() => {
      const r = V3.renderer.domElement.getBoundingClientRect();
      for (let y = r.top + 5; y < r.bottom; y += 6) for (let x = r.left + 5; x < r.right; x += 6)
        if (document.elementFromPoint(x, y) === V3.renderer.domElement && partSettings(pickPart3D(x, y) || '')?.section === 'handle') return { x, y };
      return null;
    });
    t.ok(at, 'the handle can be clicked');
    await t.page.mouse.move(at.x, at.y); await t.page.mouse.down(); await t.page.mouse.move(at.x + 40, at.y + 10, { steps: 4 }); await t.page.mouse.up();
    t.eq(await t.eval(() => [propertyTab(), PROPERTY.open.assembly || '']), ['assembly', '']);
    await t.eval(() => ACTIONS.fitView());
    const again = await t.eval(() => {
      const r = V3.renderer.domElement.getBoundingClientRect();
      for (let y = r.top + 5; y < r.bottom; y += 6) for (let x = r.left + 5; x < r.right; x += 6)
        if (document.elementFromPoint(x, y) === V3.renderer.domElement && partSettings(pickPart3D(x, y) || '')?.section === 'handle') return { x, y };
      return null;
    });
    await t.page.mouse.click(again.x, again.y); await t.built();
    t.eq(await t.eval(() => [propertyTab(), PROPERTY.open.drawers]), ['drawers', 'handle']);
    t.ok(await t.eval(() => V3.group.children.every(m => (m.material.emissive.getHex() !== 0) === (m.userData.previewMesh.role === 'handle'))), 'only the handle is tinted');
  },
  'the tint on the open part is left out of exported pictures': async t => {
    await t.open(); await t.plainProject();
    t.ok(await t.eval(async () => {
      openProperties('drawers', '', { keepView: true }); const plain = (await pngImage(VIEW_MODEL, 'a', true));
      openProperties('drawers', 'front', { keepView: true }); const tinted = (await pngImage(VIEW_MODEL, 'a', true));
      const same = JSON.stringify(plain) === JSON.stringify(tinted);
      return same && V3.group.children.some(m => m.material.emissive.getHex() !== 0);
    }));
  },
  'preview options hold the display settings and leave the design alone': async t => {
    await t.open(); await t.plainProject();
    await t.page.click('#preview-options-button');
    t.eq(await t.page.getAttribute('#preview-options-button', 'aria-expanded'), 'true');
    const before = await t.eval(() => JSON.stringify(PROJECT.tabs));
    await t.page.locator('#parttoggles [data-opacity="housing"]').fill('40');
    await t.page.locator('#parttoggles [data-opacity="housing"]').dispatchEvent('change');
    t.eq(await t.eval(() => JSON.stringify(PROJECT.tabs)), before);
    await t.page.click('#preview-options-close');
    t.ok(!(await t.page.locator('#preview-options').isVisible()));
    await t.page.click('#preview-options-button');
    await t.page.uncheck('#preview-guides');
    t.eq(await t.eval(() => PREFS.guides), false);
    await t.eval(() => ACTIONS.toggleGuides());
    t.ok(await t.page.isChecked('#preview-guides'), 'the G key and the panel show the same setting');
  },
  'housing has the drawer sizes and drawers only the supported front styles': async t => {
    await t.open(); await t.act('newDrawers');
    await t.eval(() => openProperties('assembly', 'layout'));
    t.eq(await t.page.locator('#props [data-drawer-preset]').count(),1);
    await t.eval(() => openProperties('drawers', 'front'));
    t.eq(await t.page.locator('#props [data-p="drawers.frontEdge"]').count(),1);
    t.eq(await t.page.locator('#props [data-p="drawers.frontPosition"] option').allTextContents(),['Surface','Recessed']);
    await t.prop('drawers.frontPosition','surface');
    t.eq(await t.eval(()=>drawerFrontStyle(L.drawers)),'surface');
    await t.prop('drawers.frontPosition','frameless');
    t.eq(await t.eval(()=>drawerFrontStyle(L.drawers)),'frameless');
    await t.act('undo');
    t.eq(await t.eval(()=>drawerFrontStyle(L.drawers)),'surface');
  }
};
