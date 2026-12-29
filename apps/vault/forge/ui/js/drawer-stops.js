'use strict';

function drawerStopHeadRadius(size) {
  // Preserve the original 4 mm head and keep at least 1 mm of flange on larger pegs.
  return size/2 + Math.max(1, 1.5 - Math.max(0,size-4)/8);
}
function drawerStopLayout(d, dims = drawerDimensions(d)) {
  const radius = (d.stopHoleDiameter + d.stopPegFit) / 2, headRadius = drawerStopHeadRadius(2*radius);
  const offset = Math.max(8, d.wall + headRadius + 0.4, d.drawerRearWall + headRadius + 0.4);
  const projection = 2, mount = d.floor - 1, head = 1;
  const seating = d.frontOverlap ? (d.alignFront && d.recessFront ? d.frontThickness : 0)
    : d.clearance + (drawerHasFront(d) ? d.frontThickness : 0);
  const closedRear = seating - dims.frontShift + dims.trayD;
  const pad = headRadius + 2, y = dims.trayD - offset;
  return {
    offset, radius, headRadius, projection, mount, head, seating, closedRear,
    maxOpening: closedRear - d.stopRetainedDepth,
    trackWidth: Math.max(4.6, 2 * radius + 2 * d.clearance + 0.2),
    trackDepth: 2,
    trackStart: d.stopRetainedDepth - offset - radius,
    trackEnd: closedRear - offset + radius + 0.4,
    pads: [offset, dims.trayW - offset].map((x, i) => ({
      x, y, x0: i ? x - pad : d.wall - 0.1,
      x1: i ? dims.trayW - d.wall + 0.1 : x + pad,
      y0: y - pad, y1: dims.trayD - d.drawerRearWall + 0.1
    }))
  };
}
function drawerGuideDimensions(d) {
  return { projection: d.guideProjection, gap: d.guideGap, setback: d.guideSetback, leadIn: d.guideLeadIn };
}
function validateDrawerStops(d) {
  if (typeof d.stopEnabled !== 'boolean') throw new Error('Choose a valid drawer-stop setting.');
  if (!d.stopEnabled) return;
  if (!Number.isFinite(d.stopRetainedDepth) || d.stopRetainedDepth < 15 ||
      !Number.isFinite(d.stopHoleDiameter) || d.stopHoleDiameter < 3.8 || d.stopHoleDiameter > 8)
    throw new Error('Drawer stops need at least 15 mm of depth that stays inside when open, and a peg hole size from 3.8 to 8 mm.');
  if (!Number.isFinite(d.stopPegFit) || d.stopPegFit < -0.3 || d.stopPegFit > 0.3 ||
      typeof d.stopPegSquare !== 'boolean' || typeof d.stopPegFlange !== 'boolean')
    throw new Error('Choose a peg fit adjustment from -0.3 to 0.3 mm and valid peg shape and flange settings.');
  const dims = drawerDimensions(d), s = drawerStopLayout(d, dims);
  if (d.housingWall < s.trackDepth + 1 - 1e-6)
    throw new Error('Drawer stops need housing walls at least 3 mm thick to leave 1 mm below the tracks.');
  if (d.floor < 2 || dims.trayH - Math.max(d.insideRadius, d.outsideRadius) <= d.floor + 0.5 ||
      d.wall > 4.1 + 1e-6 || d.drawerRearWall > 4.1 + 1e-6 ||
      dims.trayW < 2 * (s.offset + s.headRadius + 3) || dims.trayD < d.wall + 2 * s.offset)
    throw new Error('Flush drawer stops need a floor at least 2 mm thick, space for the heads, and side and rear walls no thicker than 4.1 mm.');
  if (s.maxOpening < 1 || s.trackEnd > dims.moduleD - d.housingRearWall - 1 ||
      s.trackStart < Math.max(2, drawerFrontEdge(d) + 1) - 1e-6)
    throw new Error('Drawer stops do not leave enough travel or material at the track ends. Adjust the depth that stays inside when open, front edges, or housing depth.');
  const engagement = s.projection - d.clearance;
  if (engagement <= 0.4)
    throw new Error(`Drawer stop peg engagement is ${r2(engagement)} mm; must exceed 0.4 mm. Reduce Space around the drawer.`);
  const bottomGap = s.trackDepth - engagement;
  if (bottomGap < 0.15 - 1e-6)
    throw new Error(`Drawer stop peg tips have ${r2(bottomGap)} mm bottom clearance; need at least 0.15 mm. Increase Space around the drawer.`);
  const padTop = s.mount + s.head;
  if (d.magnetCount && d.floor + d.height / 2 + (d.magnetRaise || 0) - (d.magnetDiameter + 2 * d.magnetTolerance) / 2 < padTop + d.magnetSkin)
    throw new Error('Drawer stop pads and peg heads need more height below the rear magnets.');
  if (d.slotCount && dims.trayH - d.slotHeight < padTop + 0.4 &&
      drawerSlotPositions(d).some(y => d.wall + y + d.slotWidth / 2 > s.pads[0].y0))
    throw new Error('Rear divider slots overlap the drawer stop pads. Move the slots forward or reduce their height.');
  if (d.pullOut > s.maxOpening)
    throw new Error(`Drawer pull-out exceeds the stop travel of ${r2(s.maxOpening)} mm.`);
}
function drawerStopFloorHoles(holes, d, w, dep) {
  if (!d.stopEnabled) return holes;
  const s = drawerStopLayout(d, { trayW: w, trayD: dep, frontShift: 0 });
  return holes.filter(ring => {
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    return !s.pads.some(pad => Math.min(...xs) < pad.x1 + 1 && Math.max(...xs) > pad.x0 - 1 &&
      Math.min(...ys) < pad.y1 + 1 && Math.max(...ys) > pad.y0 - 1);
  });
}
function drawerStopPeg(key, name, slot, x, y, z, floor, size, square, flange) {
  const W = drawerWelder(key, name, slot), n = square ? 4 : 64;
  const shoulder = floor - 1;
  const radius = size / 2, headRadius = drawerStopHeadRadius(size);
  const profile = [[radius-0.3,-2],[radius,-1.7]];
  if (flange) {
    profile.push([radius,shoulder-0.2]);
    for (let i = 1; i <= 8; i++) {
      const a = Math.PI - i * Math.PI / 16;
      profile.push([radius+0.2 + 0.2 * Math.cos(a), shoulder-0.2 + 0.2 * Math.sin(a)]);
    }
    profile.push([headRadius,shoulder],[headRadius,floor-0.2],[headRadius-0.2,floor]);
  } else profile.push([radius,floor]);
  const rings = profile.map(([r,h]) => Array.from({length:n}, (_, i) => {
    const a = 2 * Math.PI * i / n + (square ? Math.PI/4 : 0), scale = square ? Math.SQRT2 : 1;
    return [x + r * scale * Math.cos(a), y + r * scale * Math.sin(a), z + h];
  }));
  W.face(rings[0], [0,0,-1]);
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const next = (i + 1) % n, a = 2 * Math.PI * (i + 0.5) / n + (square ? Math.PI/4 : 0);
    const dr = profile[j+1][0] - profile[j][0], dh = profile[j+1][1] - profile[j][1];
    W.face([rings[j][i],rings[j][next],rings[j+1][next],rings[j+1][i]],
      [dh*Math.cos(a),dh*Math.sin(a),-dr]);
  }
  W.face(rings.at(-1), [0,0,1]);
  return W.mesh();
}
function drawerStopBoreTools(M, keep, x, y, floor, hole, headRadius, square, flange) {
  const r = hole / 2, mount = floor - 1, pocket = headRadius + 0.2;
  const prism = (size,height,z) => keep(keep(M.cube([size,size,height])).translate([x-size/2,y-size/2,z]));
  const tools = [square ? prism(hole,floor+0.2,-0.1) :
    keep(keep(M.cylinder(floor+0.2,r,r,64)).translate([x,y,-0.1]))];
  if (flange) {
    if (square) tools.push(prism(hole+0.8,0.4,mount-0.3),prism(2*pocket,1.1,mount));
    else tools.push(keep(keep(M.cylinder(0.4,r,r+0.4,64)).translate([x,y,mount-0.3])),
      keep(keep(M.cylinder(1.1,pocket,pocket,64)).translate([x,y,mount])));
    tools.push(keep(keep(M.cube([1.6,2,1.1])).translate([x-0.8,y-headRadius-1.9,mount])));
  }
  return tools;
}
async function addDrawerStopPads(mesh, d, dims) {
  const engine = await drawerManifold(), M = engine.Manifold, resources = [];
  const keep = solid => { resources.push(solid); return solid; };
  const s = drawerStopLayout(d, dims);
  try {
    const solid = keep(drawerMeshToSolid(engine, mesh)), tools = [];
    for (const p of s.pads) {
      tools.push(...drawerStopBoreTools(M,keep,p.x,p.y,d.floor,d.stopHoleDiameter,s.headRadius,d.stopPegSquare,d.stopPegFlange));
    }
    const cut = keep(solid.subtract(keep(M.union(tools))));
    if (cut.status() !== 'NoError' || cut.isEmpty()) throw new Error('Could not build recessed drawer stop bores.');
    drawerSolidToMesh(mesh, cut);
    if (!drawerMeshIsClosed(mesh)) throw new Error('Drawer stop pads are not a closed mesh.');
    return mesh;
  } finally { resources.reverse().forEach(solid => solid.delete()); }
}
async function cutDrawerStopTracks(meshes, d, dims) {
  const engine = await drawerManifold(), M = engine.Manifold, resources = [];
  const keep = solid => { resources.push(solid); return solid; };
  const s = drawerStopLayout(d, dims), cols = d.housing === 'single' ? d.columns : 1;
  const rows = d.housing === 'single' ? d.rows : 1;
  try {
    for (const mesh of meshes) {
      const b = meshBounds([mesh]), tools = [];
      for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) {
        const ox = b.x0 + d.housingWall + col * (dims.openW + d.housingWall) +
          d.clearance + (d.frontOverlap ? 0 : d.frontExtraWidth / 2);
        const floor = b.z0 + d.housingWall + row * (dims.openH + d.housingWall);
        for (const p of s.pads) {
          // A flat contact face keeps the stop position independent of lateral drawer play.
          const ring = drawerCornerRing(ox+p.x-s.trackWidth/2,s.trackStart,
            ox+p.x+s.trackWidth/2,s.trackEnd,d.stopPegSquare ? 0 : 0.5,'round');
          const section = new engine.CrossSection([ring]);
          try {
            tools.push(keep(keep(section.extrude(s.trackDepth+0.05)).translate([0,0,floor-s.trackDepth])));
          } finally { section.delete(); }
        }
      }
      const solid = keep(drawerMeshToSolid(engine, mesh)), cut = keep(solid.subtract(keep(M.union(tools))));
      if (cut.status() !== 'NoError' || cut.isEmpty()) throw new Error('Could not cut drawer stop tracks in ' + mesh.name + '.');
      drawerSolidToMesh(mesh, cut);
      if (!drawerMeshIsClosed(mesh)) throw new Error('Drawer stop tracks are not a closed mesh.');
    }
    return meshes;
  } finally { resources.reverse().forEach(solid => solid.delete()); }
}
async function exportDrawerStopCoupon() {
  const d = projectDesign('drawers').drawers;
  if (d.floor < 2) throw new Error('The peg test print needs a drawer floor at least 2 mm thick.');
  if (!Number.isFinite(d.stopHoleDiameter) || d.stopHoleDiameter < 3.8 || d.stopHoleDiameter > 8 ||
      !Number.isFinite(d.stopPegFit) || d.stopPegFit < -0.3 || d.stopPegFit > 0.3 ||
      typeof d.stopPegSquare !== 'boolean' || typeof d.stopPegFlange !== 'boolean') throw new Error('Choose a valid peg size, fit adjustment, shape and flange setting before exporting the peg test print.');
  const sizes=[d.stopHoleDiameter-0.1,d.stopHoleDiameter,d.stopHoleDiameter+0.1];
  const meshes = await drawerGeometryWorker({drawerWelder,drawerStopHeadRadius,drawerStopPeg,drawerStopBoreTools,drawerBox,drawerMeshToSolid,drawerSolidToMesh},
    async ({floor,hole,fit,square,flange}) => {
      const engine = await drawerManifold(), M = engine.Manifold, resources = [];
      const keep = solid => { resources.push(solid); return solid; };
      try {
        const size=hole+fit, headRadius=drawerStopHeadRadius(size), pitch=Math.max(12,2*headRadius+4), width=3*pitch, depth=pitch;
        const coupon = drawerBox('stop-coupon','Peg fit coupon',1,0,0,0,width,depth,floor);
        const tools = [];
        for (let i = 0; i < 3; i++) {
          const x = pitch/2 + pitch*i, y=depth/2;
          tools.push(...drawerStopBoreTools(M,keep,x,y,floor,hole+(i-1)*0.1,headRadius,square,flange));
          for (let tick = 0; tick <= i; tick++)
            tools.push(keep(keep(M.cube([0.6,2,0.6])).translate([x-i+2*tick-0.3,depth-2,floor-0.5])));
        }
        drawerSolidToMesh(coupon,keep(keep(drawerMeshToSolid(engine,coupon)).subtract(keep(M.union(tools)))));
        const peg = drawerStopPeg('stop-test-peg','Test peg',1,width+pitch/2+1,depth/2,0,floor,size,square,flange);
        for (let i = 0; i < peg.pos.length; i += 3) {
          peg.pos[i+1] = depth - peg.pos[i+1];
          peg.pos[i+2] = floor - peg.pos[i+2];
        }
        return [coupon,peg];
      } finally { resources.reverse().forEach(solid => solid.delete()); }
    }, {floor:d.floor,hole:d.stopHoleDiameter,fit:d.stopPegFit,square:d.stopPegSquare,flange:d.stopPegFlange});
  meshes.forEach(mesh => { mesh.slot = d.drawerSlot; });
  validatePrintableMeshes(meshes);
  const name = `Drawer stop peg test print - 1 notch ${r2(sizes[0])} - 2 notches ${r2(sizes[1])} - 3 notches ${r2(sizes[2])}.stl`;
  const blob = new Blob([stlBinary(meshes,name)], {type:'model/stl'});
  download(name,blob);
  flash(`Exported peg test print: 1 notch = ${r2(sizes[0])} mm, 2 = ${r2(sizes[1])} mm, 3 = ${r2(sizes[2])} mm. Test the separate ${r2(d.stopHoleDiameter+d.stopPegFit)} mm peg.`);
  return {name,blob};
}
