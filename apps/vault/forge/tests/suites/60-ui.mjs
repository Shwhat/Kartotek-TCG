// Themes, views, panels, menus, shortcuts and the demo labels.
export const tests = {
  'preview background follows the theme and can be customized': async t => {
    await t.open();
    await t.eval(() => { PREFS.theme = PREFS.theme === 'dark' ? 'light' : 'dark'; applyTheme(); });
    t.eq(await t.eval(() => [document.documentElement.dataset.theme, document.documentElement.dataset.surface, PREFS.theme]), ['dark', 'dark', 'dark']);
    t.eq(await t.eval(() => getComputedStyle($('#work')).backgroundColor), 'rgb(56, 59, 64)');
    await t.menu('view', 'surfaceColors');
    await t.page.fill('#dlg input[name="dark"]','#456789'); await t.confirm();
    t.eq(await t.eval(() => [getComputedStyle($('#work')).backgroundColor,V3.scene.background.getHexString()]), ['rgb(69, 103, 137)','456789']);
    await t.eval(() => { PREFS.theme = PREFS.theme === 'dark' ? 'light' : 'dark'; applyTheme(); });
    t.eq(await t.eval(() => document.documentElement.dataset.surface), 'light');
  },
  'views, fit and guides by keyboard': async t => {
    await t.open(); await t.page.click('#workhead .whname');
    await t.key('2'); t.eq(await t.eval(() => [$('#work').dataset.view, getComputedStyle($('#pane3d')).display]), ['2d', 'none']);
    await t.key('b'); t.eq(await t.eval(() => [getComputedStyle($('#pane2d')).display, getComputedStyle($('#pane3d')).display]), ['block', 'block']);
    t.ok(await t.eval(() => document.querySelectorAll('#view2d .v2guide').length > 0), 'guides drawn');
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
  'the work area and panels go where they are placed, and the rest is hidden': async t => {
    await t.open(); await t.prop('size.w', 88);
    const box = q => t.eval(q => { const r = $(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, q);
    const before = await box('#center');
    await t.eval(() => arrange({ work: { left: 300, top: 40, width: 500, height: 400 }, sets: { left: 0, top: 40, width: 280, height: 300 }, properties: { left: 400, top: 100, width: 300, height: 200 } }));
    t.eq([await box('#center'), await box('#setspanel'), await box('#props')], [[300, 40, 500, 400], [0, 40, 280, 300], [400, 100, 300, 200]]);
    t.ok(await t.page.isHidden('#labelspanel'), 'a closed panel is hidden');
    t.ok(await t.eval(() => $('#props').contains(document.elementFromPoint(550, 200))), 'the later panel is in front');
    t.eq(await t.eval(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)', 'the page shows between them');
    await t.page.waitForFunction(() => $('#view3d canvas').clientWidth === $('#view3d').clientWidth);
    await t.eval(() => arrange(null));
    t.eq(await box('#center'), before, 'back in the page');
    t.ok(await t.page.isVisible('#labelspanel'), 'every panel is back');
    t.eq(await t.eval(() => L.size.w), 88);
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
  'F1 asks Vault for its list of shortcuts': async t => {
    await t.open();
    await t.eval(() => { window.asked = 0; ACTIONS.shortcuts = () => { window.asked++; }; }); await t.key('F1');
    t.eq(await t.eval(() => window.asked), 1);
    await t.key('Escape');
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
