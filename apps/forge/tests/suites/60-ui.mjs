// Themes, views, panels, menus, shortcuts and the demo labels.
export const tests = {
  'preview background follows the theme and can be customized': async t => {
    await t.open();
    await t.menu('view', 'toggleTheme');
    t.eq(await t.eval(() => [document.documentElement.dataset.theme, document.documentElement.dataset.surface, PREFS.theme]), ['dark', 'dark', 'dark']);
    t.eq(await t.eval(() => getComputedStyle($('#work')).backgroundColor), 'rgb(56, 59, 64)');
    await t.menu('view', 'surfaceColors');
    await t.page.fill('#dlg input[name="dark"]','#456789'); await t.confirm();
    t.eq(await t.eval(() => [getComputedStyle($('#work')).backgroundColor,V3.scene.background.getHexString()]), ['rgb(69, 103, 137)','456789']);
    await t.menu('view', 'toggleTheme');
    t.eq(await t.eval(() => document.documentElement.dataset.surface), 'light');
  },
  'views, fit and guides by keyboard': async t => {
    await t.open(); await t.page.click('#workhead .whname');
    await t.key('2'); t.eq(await t.eval(() => [$('#work').dataset.view, getComputedStyle($('#pane3d')).display]), ['2d', 'none']);
    await t.key('b'); t.eq(await t.eval(() => [getComputedStyle($('#pane2d')).display, getComputedStyle($('#pane3d')).display]), ['block', 'block']);
    t.ok(await t.eval(() => document.querySelectorAll('#view2d .v2guide').length === 4), 'guides drawn: the content area and three items');
    await t.key('g'); t.ok(await t.eval(() => document.querySelectorAll('#view2d .v2guide').length === 0), 'guides off');
    await t.key('3'); t.eq(await t.eval(() => $('#work').dataset.view), '3d');
    t.ok(await t.eval(() => V3.renderer && V3.group.children.length === MESHES.length), '3D meshes shown');
  },
  'hiding a part in the views keeps it in the export': async t => {
    await t.open(); await t.pickSet('NEO');
    await t.page.locator('details.property-group', {hasText:'Model visibility and opacity'}).locator(':scope > summary').click();
    await t.page.uncheck('#parttoggles input[data-layer="text"]');
    t.eq(await t.eval(() => [V3.group.children.length, MESHES.length]), [2, 3]);
  },
  'panels hide, show and resize': async t => {
    await t.open();
    await t.menu('view', 'panelLeft');
    t.ok(await t.eval(() => $('#dock-left').classList.contains('hidden')), 'hidden');
    await t.act('togglePanels');
    t.ok(await t.eval(() => !$('#dock-left').classList.contains('hidden') && !$('#dock-right').classList.contains('hidden')), 'all shown');
    const box = await t.page.locator('#dock-right .dedge').boundingBox();
    await t.page.mouse.move(box.x + 3, box.y + 200); await t.page.mouse.down(); await t.page.mouse.move(box.x - 77, box.y + 200, { steps: 4 }); await t.page.mouse.up();
    t.near(await t.eval(() => PREFS.sizes.right), 410, 3, 'wider');
  },
  'floating panels and named workspaces survive reload without replacing designs': async t => {
    await t.open(); await t.prop('size.w', 88);
    await t.page.click('[data-design-kind="divider"] > summary'); await t.built();
    await t.page.click('#dock-right [data-pmove="right"]'); await t.page.click('#dropdown [data-dockto="float"]');
    const win = t.page.locator('[data-float="right"]');
    t.ok(await win.isVisible(), 'properties floats');
    const handle = await win.locator('.float-resize').boundingBox();
    await t.page.mouse.move(handle.x + 8, handle.y + 8); await t.page.mouse.down(); await t.page.mouse.move(handle.x + 68, handle.y + 48); await t.page.mouse.up();
    t.near(await t.eval(() => PREFS.floats.right.w), 390, 2, 'floating width');
    await t.menu('workspace', 'workspaceSave');
    await t.page.fill('#f_name', 'My layout'); await t.confirm();
    await t.page.click('[data-design-kind="label"] > summary'); await t.built();
    await t.page.click('[data-float="right"] [data-pmove="right"]'); await t.page.click('#dropdown [data-dockto="right"]');
    await t.page.click('.menu[data-menu="workspace"]'); await t.page.click('#dropdown [data-ws-use="3"]'); await t.built();
    t.eq(await t.eval(() => [PROJECT.active, PREFS.dock.right, Math.round(PREFS.floats.right.w), PROJECT.tabs.label.doc.size.w]), ['divider', 'float', 390, 88]);
    await t.page.waitForTimeout(2200); await t.page.reload(); await t.page.waitForFunction(() => window.TL_READY === true); await t.built();
    t.eq(await t.eval(() => [PROJECT.active, PREFS.dock.right, Math.round(PREFS.floats.right.w), PROJECT.tabs.label.doc.size.w]), ['divider', 'float', 390, 88]);
    t.ok(await win.isVisible(), 'floating panel restored');
    await t.menu('workspace', 'workspaceManage'); await t.page.selectOption('#f_name', 'My layout'); await t.page.click('#delete-workspace');
    t.eq(await t.eval(() => PREFS.workspaces.length), 0, 'saved workspace deleted');
    await t.key('Escape');
    await t.menu('workspace', 'workspaceManage'); await t.page.selectOption('#f_name', 'Focused'); await t.confirm();
    t.eq(await t.eval(() => [PREFS.panels.left, PREFS.panels.right, PREFS.panels.bottom, PROJECT.tabs.label.doc.size.w]), [false, true, false, 88]);
  },
  'dragging a panel to the work area floats it and dragging it back docks it': async t => {
    await t.open();
    const tab = await t.page.locator('#dock-left [data-ptab="left"]').boundingBox(), center = await t.page.locator('#work').boundingBox();
    await t.page.mouse.move(tab.x + 10, tab.y + 8); await t.page.mouse.down();
    await t.page.mouse.move(center.x + center.width / 2, center.y + center.height / 2, { steps: 8 }); await t.page.mouse.up();
    t.eq(await t.eval(() => PREFS.dock.left), 'float');
    const floating = await t.page.locator('[data-float="left"] [data-ptab="left"]').boundingBox(), dock = await t.page.locator('#dock-right').boundingBox();
    await t.page.mouse.move(floating.x + 10, floating.y + 8); await t.page.mouse.down();
    await t.page.mouse.move(dock.x + dock.width / 2, dock.y + dock.height / 2, { steps: 8 }); await t.page.mouse.up();
    t.eq(await t.eval(() => [PREFS.dock.left, $('#setspanel').parentElement.id]), ['right', 'dock-right']);
  },
  'design tab closes About and returns to the selected design': async t => {
    await t.open(); await t.menu('help', 'about');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    t.eq(await t.eval(() => [L.kind, $('#aboutview').classList.contains('hidden')]), ['drawers', true]);
  },
  'arrow keys step millimetres by 0.1': async t => {
    await t.open(); await t.pickSet('NEO');
    await t.page.focus('#props [data-p="depth.symbol.raise"]'); await t.key('ArrowUp'); await t.key('ArrowUp'); await t.key('Enter'); await t.built();
    t.eq(await t.eval(() => [L.depth.symbol.raise, L.depth.text.raise]), [1.2, 1.2]);
    t.eq(await t.eval(() => [$('#props [data-p="size.w"]').step, $('#props [data-p="arr.symPct"]').step, $('#props [data-p="text.spacing"]').step]), ['0.1', '1', '0.05']);
    await t.act('sizeDlg');
    t.eq(await t.eval(() => [$('#dlg input[name=w]').step, $('#dlg input[name=scale]').step]), ['0.1', '1']);
    await t.key('Escape');
  },
  'keyboard shortcuts dialog and menus open by keyboard': async t => {
    await t.open();
    await t.key('F1');
    t.ok(await t.eval(() => $('#dlg').open && $('#dlgtitle').textContent === 'Keyboard shortcuts'), 'shortcuts');
    await t.key('Escape');
    await t.page.click('.menu[data-menu="account"]');
    t.ok(await t.eval(() => [...document.querySelectorAll('#dropdown .dd')].some(d => d.textContent.includes('Sign out'))), 'account menu on the server');
    await t.page.hover('.menu[data-menu="label"]');
    t.ok(await t.eval(() => $('.menu[data-menu="label"]').classList.contains('open')), 'hover switches menus');
  },
  'demo labels build and identify known unprintable topology': async t => {
    await t.open();
    for (const id of await t.eval(() => DEMOS.map(d => d.id))) {
      await t.act('demo'); await t.page.selectOption('#dlg select[name=id]', id); await t.enter();
      const r = await t.eval(() => [MODEL.warnings, MODEL.parts.length]);
      t.eq(r[0], [], id + ' warnings'); t.ok(r[1] >= 1, id + ' parts');
    }
    t.eq(await t.eval(() => [L.kind, L.set.code, L.depth.id, MODEL.parts.map(p => p.key)]), ['divider', 'BLB', 'standard', ['base', 'symbol', 'text']]);
  },
};
