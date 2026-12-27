function testDrawer() {
  const doc = drawerDefaults(), d = doc.drawers;
  Object.assign(d, { columns: 1, rows: 1, pullOut: 0, labelMode: 'none', handle: 'none', autoEdges: false,
    outsideRadius: 0, insideRadius: 0, frontEdge: 'square', frontCornerRadius: 0, frontGap: .5, clearance: .35, frameWidth: .8 });
  d.perforation.floor = 'solid'; d.perforation.sides = 'solid';
  return doc;
}
export const tests = {
  'recess floors stay flat and trays keep clearance across housing and front settings': async t => {
    await t.open();
    const results = await t.eval(async factory => {
      const make = eval('(' + factory + ')'), out = [];
      for (const housing of ['single', 'modular']) for (const grid of [1, 2]) for (const position of ['surface', 'framed', 'frameless', 'independent']) for (const gap of [.2, .5]) {
        const doc = make(), d = doc.drawers;
        Object.assign(d, { housing, columns: grid, rows: grid, frontGap: gap, frontOverlap: position !== 'independent', frontExtraWidth: 0, recessFront: ['framed', 'frameless'].includes(position), recessFrame: position === 'framed',
          objectWidth: grid === 1 ? 76 : 110, objectHeight: grid === 1 ? 100 : 120, wall: gap === .2 ? 2 : 4, housingWall: grid === 1 ? 3 : 5, clearance: grid === 1 ? .35 : .6 });
        const model = await buildDrawerSystem(doc), dims = drawerDimensions(d);
        const cast = (mesh, origin, direction) => {
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));geometry.setIndex(new THREE.BufferAttribute(mesh.idx, 1));
          const object = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
          const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(object)[0];
          geometry.dispose();object.material.dispose();return hit?.point;
        };
        for (let i = 0; i < grid * grid; i++) {
          const row = Math.floor(i / grid), col = i % grid, spacing = d.connectors ? d.connectorClearance : 0;
          const ox = housing === 'single' ? d.housingWall + col * (dims.openW + d.housingWall) : col * (dims.moduleW + spacing) + d.housingWall;
          const oz = housing === 'single' ? d.housingWall + row * (dims.openH + d.housingWall) : row * (dims.moduleH + spacing) + d.housingWall;
          const shell = model.meshes.find(m => m.key === (housing === 'single' ? 'housing' : `module-${i + 1}`));
          const tray = meshBounds([model.meshes.find(m => m.key === `drawer-${i + 1}`)]), front = meshBounds([model.meshes.find(m => m.key === `front-${i + 1}`)]);
          // Read the printable binary STL back into assembly coordinates before measuring it.
          const bytes = stlBinary([drawerPrintMesh(shell)]), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          const pos = [], idx = [];
          for (let face = 0; face < view.getUint32(80, true); face++) for (let vertex = 0; vertex < 3; vertex++) {
            const offset = 84 + face * 50 + 12 + vertex * 12;
            pos.push(view.getFloat32(offset, true), -view.getFloat32(offset + 8, true), view.getFloat32(offset + 4, true));idx.push(idx.length);
          }
          const exported = { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
          const floors = [.1, d.frontThickness - .1, d.frontThickness + .1].map(y => cast(exported, [ox + dims.openW / 2, y, oz + d.clearance + 1], [0, 0, -1])?.z);
          const sampleY = d.frontThickness + 10, sampleZ = tray.z0 + d.floor + d.height / 2;
          const left = cast(shell, [tray.x0, sampleY, sampleZ], [-1, 0, 0])?.x;
          const right = cast(shell, [tray.x1, sampleY, sampleZ], [1, 0, 0])?.x;
          out.push({ name: [housing, grid, position, gap, i].join('/'), floors, floor: oz, gap: d.frontGap, clearance: d.clearance,
            left: tray.x0 - left, right: right - tray.x1, bottom: tray.z0 - floors[2], frontBottom: front.z0 - oz,
            closed: drawerMeshIsClosed(shell) && model.meshes.filter(m => m.key === `front-${i + 1}`).every(drawerMeshIsClosed) });
        }
      }
      return out;
    }, testDrawer.toString());
    for (const result of results) {
      result.floors.forEach(z => t.near(z, result.floor, .001, result.name + ' flat floor'));
      for (const key of ['left', 'right', 'bottom']) t.near(result[key], result.clearance, .001, result.name + ' ' + key + ' clearance');
      t.near(result.frontBottom, result.clearance, .001, result.name + ' front bottom');
      t.ok(result.closed, result.name + ' closed meshes');
    }
  },
  'handle blend meets the original profile without a cross-section step': async t => {
    await t.open();
    const results = await t.eval(async factory => {
      const make = eval('(' + factory + ')'), out = [], e = await drawerManifold();
      for (const style of ['loop', 'square', 'angled', 'bar', 'knob', 'recessed']) for (const radius of [.5, 2, 5]) {
        const doc = make(), d = doc.drawers;
        Object.assign(d, { handle: style, handleFillet: radius, handleGrip: style === 'loop' ? 4 : 0 });
        const blended = await buildDrawerSystem(doc);d.handleFillet = 0;const plain = await buildDrawerSystem(doc);
        const section = (model, depth) => {
          let area = 0;
          for (const mesh of model.meshes.filter(m => m.key === 'handle-1')) {
            const solid = drawerMeshToSolid(e, mesh), turned = solid.rotate([90, 0, 0]), slice = turned.slice(-depth);
            area += slice.area();slice.delete();turned.delete();solid.delete();
          }
          return area;
        };
        const handles = blended.meshes.filter(m => m.key === 'handle-1');
        out.push({ style, radius, join: section(blended, radius) - section(plain, radius), beyond: section(blended, radius + .01) - section(plain, radius + .01),
          closed: handles.every(drawerMeshIsClosed), separate: handles.every(m => m.role === 'handle'),
          bottom: meshBounds(handles).z0, frontBottom: meshBounds(blended.meshes.filter(m => m.key === 'front-1')).z0 });
      }
      return out;
    }, testDrawer.toString());
    for (const result of results) {
      const label = result.style + ' radius ' + result.radius;
      t.near(result.join, 0, .02, label + ' joins the source handle profile');
      t.near(result.beyond, 0, .002, label + ' preserves the handle beyond the blend');
      t.ok(result.closed && result.separate, label + ' stays closed and separately colorable');
      t.near(result.bottom, result.frontBottom, .001, label + ' follows front bottom');
    }
  }
};
