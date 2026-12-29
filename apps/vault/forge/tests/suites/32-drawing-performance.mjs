export const tests = {
  'a failed generation clears stale pages and can be retried': async t => {
    await t.open();
    const result = await t.eval(async () => {
      PROJECT.drawings.scope='label'; PREFS.view='drawings';
      await openEngineeringDrawings();
      const original=buildDrawerSystem;
      let attempts=0;
      buildDrawerSystem=async (...args)=>{
        if (++attempts===1) throw new Error('Temporary drawing build failure');
        return original(...args);
      };
      PROJECT.drawings.scope='drawers';
      await openEngineeringDrawings();
      const failedPages=drawingPages.length;
      await openEngineeringDrawings();
      buildDrawerSystem=original;
      return {attempts,failedPages,recovered:drawingPages.length>0,busy:drawingBusy};
    });
    t.eq(result.attempts,2);t.eq(result.failedPages,0);t.ok(result.recovered);t.eq(result.busy,false);
  },
  'configured assemblies reuse the current drawer preview for drawings': async t => {
    await t.open(); await t.plainProject();
    const result = await t.eval(async () => {
      const original = buildDrawerSystem;
      let calls = 0;
      buildDrawerSystem = async (...args) => { calls++; return original(...args); };
      PREFS.view = 'drawings';
      await openEngineeringDrawings();
      buildDrawerSystem = original;
      return { calls, pages: drawingPages.length, hasDrawer: drawingData.components.some(mesh => mesh.drawingGroup === 'drawers') };
    });
    t.eq(result.calls,0,'reuse the completed assembly preview');
    t.ok(result.pages>5); t.ok(result.hasDrawer);
    await t.page.waitForTimeout(1600);
    await t.page.reload();
    await t.page.waitForFunction(() => window.TL_READY && !pendingBuild && !building && !drawingBusy && drawingData?.project === PROJECT);
    t.ok(await t.page.locator('#drawing-sheet svg').isVisible());
    t.eq(await t.page.getAttribute('[data-property-tab="drawings"]', 'aria-pressed'), 'true', 'the Drawings tab is selected again');
  },
  'unchanged drawings reuse models and projections and keep the SVG compact': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const originalDrawer = buildDrawerSystem, originalEdges = THREE.EdgesGeometry;
      let drawerBuilds = 0, edgeBuilds = 0;
      buildDrawerSystem = async (...args) => { drawerBuilds++; return originalDrawer(...args); };
      THREE.EdgesGeometry = function(...args) { edgeBuilds++; return new originalEdges(...args); };
      PREFS.view = 'drawings';
      let start = performance.now(); await openEngineeringDrawings(); const cold = performance.now() - start;
      const lazyViews = [...new Set(drawingData.components.flatMap(mesh => [...drawingGeometry(mesh).projections.keys()]))];
      const baseline = { drawerBuilds, edgeBuilds };
      start = performance.now(); await openEngineeringDrawings(); const reopen = performance.now() - start;
      start = performance.now(); PROJECT.drawings.paper = 'a4'; refreshDrawingPages(false); const paper = performance.now() - start;
      const geometry = drawingPages[0].lines.length;
      const elements = document.querySelector('#drawing-sheet svg').querySelectorAll('*').length;
      const pages = drawingPages;
      const input = document.querySelector('[data-drawing-setting="exportFormat"]');
      input.value = 'svg'; input.dispatchEvent(new Event('change', { bubbles: true }));
      const samePages = pages === drawingPages;
      buildDrawerSystem = originalDrawer; THREE.EdgesGeometry = originalEdges;
      return { lazyViews, baseline, current: { drawerBuilds, edgeBuilds }, geometry, elements, samePages, cold, reopen, paper };
    });
    console.log('Drawing timings (ms) '+JSON.stringify({cold:result.cold,reopen:result.reopen,paper:result.paper}));
    t.eq(result.lazyViews,[0],'opening prepares only the selected view');
    t.eq(result.current,result.baseline,'warm actions perform no mesh builds or edge extraction');
    t.ok(result.geometry > 1000,'representative geometry');
    t.ok(result.elements < 50,'SVG uses a batched path');
    t.ok(result.samePages,'export format changes preserve the rendered pages');
  },
  'label scope avoids drawer builds and document changes invalidate its model': async t => {
    await t.open();
    await t.eval(() => {
      PROJECT.drawings.scope='label';
      window.drawerBuildCount=0;
      const original=buildDrawerSystem;
      buildDrawerSystem=async(...args)=>{window.drawerBuildCount++;return original(...args);};
      PREFS.view='drawings';
    });
    await t.eval(() => openEngineeringDrawings());
    t.eq(await t.eval(()=>window.drawerBuildCount),0);
    const originalWidth=await t.eval(()=>meshBounds(drawingData.components).x1-meshBounds(drawingData.components).x0);
    await t.eval(()=>commit(()=>{L.size.w+=5;}));
    await t.built();
    await t.page.waitForFunction(()=>!drawingBusy);
    const updatedWidth=await t.eval(()=>meshBounds(drawingData.components).x1-meshBounds(drawingData.components).x0);
    t.near(updatedWidth,originalWidth+5,.001);
  },
  'overlapping opens share model builds and a scope change supersedes pending work': async t => {
    await t.open();
    const result=await t.eval(async()=>{
      const original=buildDrawerSystem;
      let calls=0;
      buildDrawerSystem=async(...args)=>{calls++;await new Promise(resolve=>setTimeout(resolve,20));return original(...args);};
      PREFS.view='drawings';
      const first=openEngineeringDrawings(), second=openEngineeringDrawings();
      await Promise.all([first,second]);
      const sharedCalls=calls;
      const third=openEngineeringDrawings();
      PROJECT.drawings.scope='label';
      const fourth=openEngineeringDrawings();
      await Promise.all([third,fourth]);
      buildDrawerSystem=original;
      return {sharedCalls,groups:[...new Set(drawingData.components.map(mesh=>mesh.drawingGroup))],busy:drawingBusy,status:document.querySelector('#drawing-status').textContent};
    });
    t.eq(result.sharedCalls,1,'duplicate requests share the expensive drawer build');
    t.eq(result.groups,['label']);t.eq(result.busy,false);t.eq(result.status,'');
  }
};
