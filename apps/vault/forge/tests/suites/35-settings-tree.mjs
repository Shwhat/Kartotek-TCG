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
    await t.open(); await t.act('newProject'); await t.pickSet('NEO');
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
  'tree actions preserve the active design and view and survive panel updates': async t => {
    await t.open();await t.act('newProject');
    const before=await t.eval(()=>({kind:L.kind,view:PREFS.view}));
    await t.eval(()=>{window.treeModel=MODEL;window.treeDoc=JSON.stringify(L);});
    await t.page.click('#props > .tree-actions [data-tree-action="collapse"]');
    t.ok(await t.eval(()=>[...$('#props').querySelectorAll('details')].every(d=>!d.open)),'global collapse closes all levels');
    await t.page.click('#props > .tree-actions [data-tree-action="expand"]');
    t.ok(await t.eval(()=>[...$('#props').querySelectorAll('details')].every(d=>d.open)),'global expand opens all levels');
    await t.page.click('[data-design-kind="assembly"] > summary [data-tree-action="collapse"]');
    t.ok(await t.eval(()=>{const root=$('[data-design-kind="assembly"]');return !root.open&&[...root.querySelectorAll('details')].every(d=>!d.open)&&$('[data-design-kind="drawers"]').open;}),'section collapse leaves other sections expanded');
    await t.page.click('[data-design-kind="assembly"] > summary [data-tree-action="expand"]');
    await t.page.click('#drawing-properties > summary [data-tree-action="collapse"]');
    await t.eval(()=>{renderProps();renderDrawingProperties($('#props'));renderPartToggles();});
    t.ok(await t.eval(()=>!$('#drawing-properties').open&&[...$('#drawing-properties').querySelectorAll('details')].every(d=>!d.open)),'drawing collapse persists through replacement');
    t.ok(await t.eval(()=>MODEL===window.treeModel&&JSON.stringify(L)===window.treeDoc),'tree actions preserve model and document');
    t.eq(await t.eval(()=>({kind:L.kind,view:PREFS.view})),{kind:before.kind,view:before.view});
    await t.page.click('.visibility-group > summary [data-tree-action="collapse"]');
    await t.page.click('.visibility-group > summary [data-tree-action="expand"]');
    await t.eval(()=>renderPartToggles());
    t.ok(await t.eval(()=>[...$('.visibility-group').querySelectorAll('details')].every(d=>d.open)),'visibility children retain expansion');
    t.ok(await t.eval(()=>{const root=$('.visibility-group');root.open=false;rememberPropertyDetails($('#props'));root.open=true;renderPartToggles();return root.open;}),'a refresh keeps a section opened before its toggle event fires');
    // A section that has not been populated yet still uses the global expansion choice.
    await t.page.click('[data-design-kind="label"] > summary');await t.built();
    t.eq(await t.eval(()=>[...$('[data-design-kind="label"]').querySelectorAll('details')].filter(d=>!d.open).map(d=>({key:d.dataset.treeKey,scope:d.dataset.treeScope}))),[],'newly populated section follows expand all');
  },
  'assembly exposes the starting preset and only the supported front styles': async t => {
    await t.open(); await t.act('newDrawers');
    const assembly = t.page.locator('[data-design-kind="assembly"]');
    t.eq(await assembly.locator('[data-drawer-preset]').count(),1);
    t.eq(await assembly.locator('[data-p="drawers.frontEdge"]').count(),1);
    t.eq(await assembly.locator('[data-p="drawers.frontPosition"] option').allTextContents(),['Surface','Recessed']);
    t.eq(await t.page.locator('[data-group="drawers:Drawer front"], #drawerparts').count(),0);
    await t.prop('drawers.frontPosition','surface');
    t.eq(await t.eval(()=>drawerFrontStyle(L.drawers)),'surface');
    await t.prop('drawers.frontPosition','frameless');
    t.eq(await t.eval(()=>drawerFrontStyle(L.drawers)),'frameless');
    await t.act('undo');
    t.eq(await t.eval(()=>drawerFrontStyle(L.drawers)),'surface');
  }
};
