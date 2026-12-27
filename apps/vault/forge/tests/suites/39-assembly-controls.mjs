export const tests = {
  'divider slot settings live under Dividers and refit the open divider': async t => {
    await t.open(); await t.act('newProject');
    await t.page.click('[data-design-kind="divider"] > summary');
    await t.built();
    const group = t.page.locator('[data-design-kind="divider"] [data-group="divider:Divider slots"]');
    t.ok(await group.isVisible());
    t.eq(await group.evaluate(el => [el.previousElementSibling.dataset.group, el.nextElementSibling.dataset.group]),
      ['divider:Divider','divider:Pattern']);
    t.eq(await t.page.locator('[data-design-kind="drawers"] [data-p="drawers.slotCount"]').count(),0);
    const initialWidth = await t.eval(() => L.size.w);
    await t.prop('drawers.slotCount',5);
    await t.prop('drawers.slotDepth',1.6);
    t.eq(await t.eval(() => [L.kind,projectDesign('drawers').drawers.slotCount]), ['divider',5]);
    t.near(await t.eval(() => L.size.w),initialWidth+0.8,0.011);
    await t.prop('drawers.slotDepth',100);
    t.eq(await t.eval(() => projectDesign('drawers').drawers.slotDepth),1.6);
  },
  'purchased knob cuts an adjustable through hole and countersink in the exported drawer': async t => {
    await t.open(); await t.act('newProject');
    await t.page.click('[data-design-kind="drawers"] > summary'); await t.built();
    await t.prop('drawers.handle','purchased');
    await t.prop('drawers.knobHoleDiameter',5);
    await t.prop('drawers.knobSinkDiameter',9);
    await t.prop('drawers.knobSinkDepth',2);
    const measure = () => t.eval(async () => {
      const d=L.drawers, plate=MODEL.meshes.find(mesh => mesh.key==='front-1');
      const group=drawerExportGroups(MODEL).find(group=>group.key==='drawer-1');
      const body=(await drawerFuseGroup(group)).meshes[0];
      const bounds=meshBounds([plate]), geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(body.pos,3));
      geo.setIndex(new THREE.BufferAttribute(body.idx,1));
      const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), surface=new THREE.Mesh(geo,mat);
      const x=(bounds.x0+bounds.x1)/2, z=bounds.z0+d.floor+(d.knobSinkDepth?d.knobSinkDiameter:d.knobHoleDiameter)/2;
      const radius = y => new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(1,0,0)).intersectObject(surface)[0].distance;
      const start=bounds.y1-d.frontThickness;
      const label=meshBounds(MODEL.meshes.filter(mesh=>mesh.assemblyKey==='label-1'));
      const result={bore:radius(start+0.1), seat:radius(bounds.y1-0.1),
        start:radius(bounds.y1-2.01), closed:drawerMeshIsClosed(body), belowLabel:label.z0>z+d.knobHoleDiameter/2,
        printedHandle:MODEL.meshes.some(mesh => mesh.role==='handle')};
      geo.dispose(); mat.dispose();
      return result;
    });
    const countersunk = await measure();
    t.near(countersunk.bore,2.5,0.002);
    t.near(countersunk.seat,4.4,0.002);
    t.near(countersunk.start,2.5,0.002);
    t.ok(countersunk.closed && countersunk.belowLabel && !countersunk.printedHandle);
    await t.prop('drawers.knobSeat','counterbore');
    const bored = await measure();
    t.near(bored.seat,4.5,0.002);
    t.near(bored.start,2.5,0.002);
    t.ok(bored.closed && bored.belowLabel);
    const file=await t.download(()=>t.eval(()=>exportDrawers('stl','drawer-1')));
    t.ok(file.bytes.length>84);
    await t.prop('drawers.knobSinkDepth',0);
    t.near((await measure()).seat,2.5,0.002);
  },
  'divider parent visibility and opacity preserve individual part settings': async t => {
    await t.open();
    await t.act('newProject');
    await t.eval(() => { applyLand(projectDesign('divider'), LANDS[0]); scheduleBuild(); });
    await t.built();
    await t.page.click('.visibility-group > summary');
    const drawer = t.page.locator('.drawer-part-group[data-pos="drawer-parts-1"]');
    const group = drawer.locator('div.part-group').filter({has: t.page.locator('[data-layer="divider-1"]')});
    await drawer.locator(':scope > summary').click();
    t.ok(!(await group.isVisible()),'collapsing a drawer hides its part controls');
    await t.eval(() => renderPartToggles());
    t.ok(!(await group.isVisible()),'the drawer stays collapsed after rerender');
    await drawer.locator(':scope > summary').click();
    await group.locator('summary').click();
    const keys = await group.locator('details input[data-layer]').evaluateAll(inputs => inputs.map(input => input.dataset.layer));
    t.ok(keys.length >= 2, 'divider base and details are nested');
    const child = group.locator(`[data-layer="${keys[1]}"]`);
    await child.uncheck();
    await group.locator('[data-layer="divider-1"]').uncheck();
    t.ok(await t.eval(keys => keys.every(key => !layerVisible(key)), keys));
    await group.locator('[data-layer="divider-1"]').check();
    t.ok(await t.eval(keys => layerVisible(keys[0]) && !layerVisible(keys[1]), keys));
    for (const [key, value] of [['divider-1', '50'], [keys[0], '60']]) {
      const range = group.locator(`[data-opacity="${key}"]`);
      await range.fill(value);
      await range.dispatchEvent('change');
    }
    t.near(await t.eval(key => V3.group.children.find(child => child.userData.key === key).material.opacity, keys[0]), 0.3, 1e-6);
  },
  'example card defaults ahead of the divider and can snap across slots': async t => {
    await t.open();
    await t.act('newProject');
    await t.page.click('.visibility-group > summary');
    const limits = () => t.eval(() => {
      const card = meshBounds(VIEW_MESHES.filter(mesh => mesh.role === 'card-preview'));
      const divider = meshBounds(VIEW_MESHES.filter(mesh => mesh.role === 'divider'));
      return {card: card.y1, divider: divider.y0};
    });
    const before = await limits();
    t.near(before.divider - before.card, 0.4, 1e-3);
    await t.page.check('[data-preview-snap]');
    await t.page.selectOption('[data-preview-slot]', '13');
    await t.eval(() => new Promise(requestAnimationFrame));
    const after = await limits();
    t.ok(after.card > before.card);
    t.near(after.divider - after.card, 0.4, 1e-3);
    await t.page.uncheck('[data-preview-snap]');
    t.ok(await t.page.locator('#preview-cardDepth').isVisible());
    await t.page.locator('#preview-positions summary').filter({hasText: /^Drawer$/}).click();
    t.ok(!(await t.page.locator('#preview-opening').isVisible()));
    t.ok(await t.page.locator('[data-preview-drawer]').isVisible());
  },
  'the current 3D view exports with a transparent background and preserves the camera': async t => {
    await t.open();
    const result = await t.eval(async () => {
      const camera = V3.camera.position.toArray();
      const transparent = await pngImage(MODEL, L.name, true);
      const opaque = await pngImage(MODEL, L.name);
      const pixel = async blob => {
        const bitmap = await createImageBitmap(blob), canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return ctx.getImageData(0, 0, 1, 1).data[3];
      };
      return {transparent: await pixel(transparent), opaque: await pixel(opaque), sameCamera: JSON.stringify(camera) === JSON.stringify(V3.camera.position.toArray())};
    });
    t.eq(result,{transparent:0,opaque:255,sameCamera:true});
    await t.act('exportDlg');
    await t.page.selectOption('#f_fmt','png');
    t.ok(await t.page.locator('#f_transparent').isVisible());
    await t.page.selectOption('#f_fmt','stl');
    t.ok(!(await t.page.locator('#f_transparent').isVisible()));
  },
  'new housings have closed guides above both side walls and angled grip blends export': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.columns',1);
    await t.prop('drawers.autoWallHeight',false);
    await t.prop('drawers.height',100);
    await t.prop('drawers.handle','angled');
    await t.prop('drawers.handleEdgeBlend',0.4);
    const result = await t.eval(() => {
      const d = L.drawers, dims = drawerDimensions(d);
      const housing = MODEL.meshes.find(mesh => mesh.role === 'housing');
      const handle = MODEL.meshes.find(mesh => mesh.role === 'handle');
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(housing.pos,3));
      geo.setIndex(new THREE.BufferAttribute(housing.idx,1));
      const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      const surface = new THREE.Mesh(geo,material);
      const y = d.frontThickness + 10, z = dims.housingWall + d.clearance + dims.trayH;
      const up = x => new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(0,0,1)).intersectObject(surface)[0].point.z - z;
      const gaps = [dims.housingWall+1,dims.housingWall+dims.openW-1].map(up);
      geo.dispose(); material.dispose();
      const hb = meshBounds([handle]), grip = new THREE.BufferGeometry();
      grip.setAttribute('position',new THREE.BufferAttribute(handle.pos,3));
      grip.setIndex(new THREE.BufferAttribute(handle.idx,1));
      const gripMaterial = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      const gripSurface = new THREE.Mesh(grip,gripMaterial);
      const x = (hb.x0+hb.x1)/2;
      const zAt = (z, direction) => new THREE.Raycaster(new THREE.Vector3(x,hb.y0+1,z),new THREE.Vector3(0,0,direction)).intersectObject(gripSurface)[0].point.z;
      const bottom = zAt(hb.z0-1,1), top = zAt(hb.z1+1,-1);
      const gripFace = z => new THREE.Raycaster(new THREE.Vector3(x,hb.y0-1,z),new THREE.Vector3(0,1,0)).intersectObject(gripSurface)[0].point.y;
      const middle = gripFace((bottom+top)/2);
      const edgeInsets = [gripFace(bottom+0.02)-middle,gripFace(top-0.02)-middle];
      grip.dispose(); gripMaterial.dispose();
      return {gaps, edgeInsets, headroom: dims.openH - d.clearance - dims.trayH, closed: drawerMeshIsClosed(housing) && drawerMeshIsClosed(handle), bias: V3.group.children.find(child => child.userData.key === handle.key).material.polygonOffset};
    });
    t.ok(result.headroom < 10.4);
    result.gaps.forEach(gap => t.near(gap,0.4,1e-3));
    t.ok(result.edgeInsets.every(inset => inset > 0.15), 'the top and bottom grip edges are rounded in the mesh');
    t.ok(result.closed && result.bias);
    const file = await t.download(() => t.eval(() => exportDrawers('stl', 'drawer-1')));
    t.ok(file.bytes.length > 84);
  }
};
