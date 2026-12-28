// ---------- mesh: closed triangle meshes from the parts of a built label ----------
// Each slab of outlines is extruded between its z values into a closed solid: top, bottom and side walls,
// with shared vertices, outward-facing triangles and no gaps, as slicers expect.
// The triangulation joins each hole to the outline along a horizontal line from the hole's leftmost point. Holes that
// share a straight horizontal edge (for example pattern holes cut off by the same border) can make that line run
// exactly along their edges, and an edge of the face goes missing, leaving the solid open. When that happens, a copy
// turned by a small angle is triangulated instead and used if it keeps every edge; its triangles index the same
// points, so the face keeps the original coordinates.
const TRI_TURN = [Math.cos(0.0137), Math.sin(0.0137)];
function triangulate(ex) {
  const V = THREE.Vector2, rings = [ex.outer, ...ex.holes], points = rings.flat();
  const run = f => THREE.ShapeUtils.triangulateShape(ex.outer.map(f), ex.holes.map(h => h.map(f)));
  const keepsEdges = tris => {
    const used = new Set();
    for (const [a, b, c] of tris) for (const [p, q] of [[a, b], [b, c], [c, a]]) used.add(p < q ? p + ':' + q : q + ':' + p);
    let start = 0;
    for (const r of rings) {
      for (let i = 0; i < r.length; i++) { const p = start + i, q = start + (i + 1) % r.length; if (!used.has(p < q ? p + ':' + q : q + ':' + p)) return false; }
      start += r.length;
    }
    return true;
  };
  let tris = run(([x, y]) => new V(x, y));
  if (!keepsEdges(tris)) {
    const [c, s] = TRI_TURN, turned = run(([x, y]) => new V(x * c - y * s, x * s + y * c));
    if (keepsEdges(turned)) tris = turned;
  }
  const area = (a, b, c) => (points[b][0] - points[a][0]) * (points[c][1] - points[a][1]) -
    (points[b][1] - points[a][1]) * (points[c][0] - points[a][0]);
  if (tris.some(([a, b, c]) => area(a, b, c) === 0)) {
    const valid = candidate => {
      const edges = new Map(), boundary = new Set();
      let total = 0, expected = 0, start = 0;
      for (const [a, b, c] of candidate) {
        const cross = area(a, b, c);
        if (cross === 0) return false;
        total += Math.abs(cross);
        const tri = cross > 0 ? [a, b, c] : [a, c, b];
        for (let i = 0; i < 3; i++) {
          const p = tri[i], q = tri[(i + 1) % 3], key = p < q ? p + ':' + q : q + ':' + p;
          if (!edges.has(key)) edges.set(key, []);
          edges.get(key).push(p < q ? 1 : -1);
        }
      }
      for (const [index, ring] of rings.entries()) {
        let ringArea = 0;
        for (let i = 0; i < ring.length; i++) {
          const p = start + i, q = start + (i + 1) % ring.length;
          boundary.add(p < q ? p + ':' + q : q + ':' + p);
          ringArea += ring[i][0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * ring[i][1];
        }
        expected += (index ? -1 : 1) * Math.abs(ringArea);
        start += ring.length;
      }
      if (Math.abs(total - expected) > Math.max(1, Math.abs(expected)) * 1e-10) return false;
      for (const key of boundary) if (!edges.has(key) || edges.get(key).length !== 1) return false;
      return [...edges].every(([key, directions]) => boundary.has(key) ? directions.length === 1 :
        directions.length === 2 && directions[0] !== directions[1]);
    };
    for (const [c, s] of [[Math.cos(Math.PI / 12), Math.sin(Math.PI / 12)], [0, 1]]) {
      const candidate = run(([x, y]) => new V(x * c - y * s, x * s + y * c));
      if (valid(candidate)) return { pts:points, tris:candidate, invalid:false };
    }
    // Holes cut off by the same border put many points on one line, and no direction avoids flat triangles there.
    // Give the long side of each flat triangle's neighbour to the point between: the flat triangle disappears.
    const repaired = tris.map(t => t.slice()), distance = (p, q) => Math.hypot(points[p][0] - points[q][0], points[p][1] - points[q][1]);
    // rounding leaves points on a slanted line a hair off it
    const flat = (a, b, c) => Math.abs(area(a, b, c)) < 1e-9;
    const owner = new Map(), edge = (p, q) => p + ':' + q;
    const own = i => { const t = repaired[i]; for (let k = 0; k < 3; k++) owner.set(edge(t[k], t[(k + 1) % 3]), i); };
    repaired.forEach((_, i) => own(i));
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < repaired.length; i++) {
        const t = repaired[i]; if (!flat(...t)) continue;
        const k = [0, 1, 2].reduce((best, j) => distance(t[j], t[(j + 1) % 3]) > distance(t[best], t[(best + 1) % 3]) ? j : best, 0);
        const p = t[k], q = t[(k + 1) % 3], middle = t[(k + 2) % 3], other = owner.get(edge(q, p));
        // a flat neighbour is repaired first, from its own other side
        if (other === undefined || flat(...repaired[other])) continue;
        const far = repaired[other].find(v => v !== p && v !== q);
        // both new triangles must have an area, so every change leaves one flat triangle less
        if (flat(middle, p, far) || flat(q, middle, far)) continue;
        repaired[i] = [middle, p, far]; repaired[other] = [q, middle, far];
        owner.delete(edge(p, q)); owner.delete(edge(q, p)); own(i); own(other);
        changed = true;
      }
    }
    if (valid(repaired)) return { pts:points, tris:repaired, invalid:false };
    return { pts:points, tris, invalid:true };
  }
  return { pts:points, tris, invalid:false };
}
// A mesh builder that joins vertices at the same position, so faces built separately share their edges.
function welder() {
  const map = new Map(), pos = [], idx = [];
  const v = (x, y, z) => { const k = `${Math.round(x * GU)},${Math.round(y * GU)},${Math.round(z * 1e4)}`; let i = map.get(k); if (i === undefined) { i = pos.length / 3; pos.push(x, y, z); map.set(k, i); } return i; };
  const tri = (a, b, c) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); };
  return { v, tri, pos, idx };
}
// flat face at height z; up = facing +z
function faceAt(W, ex, z, up) {
  const { pts, tris, invalid } = triangulate(ex);
  if (invalid) W.triangulationInvalid = true;
  for (const [a, b, c] of tris) {
    const [ax, ay] = pts[a], [bx, by] = pts[b], [cx, cy] = pts[c];
    const cr = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const ccw = cr > 0;
    const A = W.v(ax, ay, z), B = W.v(bx, by, z), C = W.v(cx, cy, z);
    if (ccw === up) W.tri(A, B, C); else W.tri(A, C, B);
  }
}
// walls of every ring of an outline between z0 and z1; outward = the solid is on the left of each ring edge
function wallsOf(W, ex, z0, z1, outward) {
  for (const ring of [ex.outer, ...ex.holes]) {
    for (let i = 0, m = ring.length; i < m; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % m];
      const a0 = W.v(ax, ay, z0), b0 = W.v(bx, by, z0), a1 = W.v(ax, ay, z1), b1 = W.v(bx, by, z1);
      if (outward) { W.tri(a0, b0, b1); W.tri(a0, b1, a1); } else { W.tri(a0, b1, b0); W.tri(a0, a1, b1); }
    }
  }
}
// points that lie on the straight line between their neighbours add nothing but can upset triangulation
function dropCollinear(r) {
  let out = r.slice(), changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length && out.length > 3; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cr = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X), len = Math.hypot(c.X - a.X, c.Y - a.Y) || 1;
      if (Math.abs(cr) / len < 0.5) { out.splice(i, 1); i--; changed = true; }
    }
  }
  return out;
}
// outlines as a tree of rings in mm: outers (counter-clockwise) holding holes (clockwise) holding outers again
const labelRingCaches = new WeakMap();
function ringTree(paths, cache, populate = true) {
  const cached = cache?.get(paths);
  if (cached && paths.length === cached.snapshot.length && paths.every((path, i) =>
    path.length * 2 === cached.snapshot[i].length &&
    path.every((point, j) => Object.is(point.X, cached.snapshot[i][j * 2]) &&
      Object.is(point.Y, cached.snapshot[i][j * 2 + 1])))) return cached.tree;
  const c = new CL.Clipper(); c.StrictlySimple = true;
  c.AddPaths(CL.Clipper.CleanPolygons(paths, 2), CL.PolyType.ptSubject, true);
  const tree = new CL.PolyTree(); c.Execute(CL.ClipType.ctUnion, tree, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
  const ring = (n, ccw) => { let r = n.Contour(); if ((gArea(r) > 0) !== ccw) r = r.slice().reverse(); return dropCollinear(r).map(q => [q.X / GU, q.Y / GU]); };
  const outer = n => ({ ring: ring(n, true), holes: n.Childs().filter(h => h.IsHole()).map(h => ({ ring: ring(h, false), outers: h.Childs().filter(o => !o.IsHole() && Math.abs(gArea(o.Contour())) > 1).map(outer) })) });
  const result = tree.Childs().filter(n => !n.IsHole() && Math.abs(gArea(n.Contour())) > 1).map(outer);
  if (cache && (populate || cached)) cache.set(paths, { tree:result,
    snapshot:paths.map(path => Float64Array.from(path.flatMap(point => [point.X, point.Y]))) });
  return result;
}
// A point contact in an outline becomes a four-face vertical edge after extrusion.
// Clear only the contact, before the same outline is used for both the inlay and its pocket.
function separateOutlineContacts(paths, cache) {
  const seen = new Set(), cuts = new Map();
  const visit = ({ ring, holes }) => {
    for (const points of [ring, ...holes.map(h => h.ring)]) for (const [x, y] of points) {
      const key = x + ':' + y;
      if (seen.has(key) && !cuts.has(key)) cuts.set(key, gRect(0.024, 0.024, 0, x, y)[0]);
      seen.add(key);
    }
    for (const hole of holes) hole.outers.forEach(visit);
  };
  ringTree(paths, cache).forEach(visit);
  return cuts.size ? gDiff(paths, [...cuts.values()]) : paths;
}
// a slab of outlines extruded between its z values, nested islands included
function slabSolid(W, slab, cache) {
  const walk = o => {
    const ex = { outer: o.ring, holes: o.holes.map(h => h.ring) };
    faceAt(W, ex, slab.z0, false); faceAt(W, ex, slab.z1, true); wallsOf(W, ex, slab.z0, slab.z1, true);
    for (const h of o.holes) h.outers.forEach(walk);
  };
  ringTree(slab.paths, cache, false).forEach(walk);
}
// The base as one closed solid: its outline (holes included) extruded to its thickness, with pockets cut into the
// top and into the bottom. Used when the pockets lie inside the outline, pockets on one side do not overlap, and
// pockets from both sides do not meet; otherwise null, and the base is built from stacked slabs. Faces and walls
// use the very same rings, so every edge is shared by exactly two triangles.
function baseSolid(solid, cache) {
  const { outline, t } = solid;
  const tree = ringTree(outline, cache, false); if (tree.length !== 1) return null;
  const out = tree[0]; if (out.holes.some(h => h.outers.length)) return null;
  const inner = gOffset(outline, -0.05, CL.JoinType.jtMiter);
  const regions = { top: [], bottom: [] };
  for (const side of ['top', 'bottom']) {
    const byZ = new Map(); for (const p of solid.pockets.filter(p => (p.side || 'top') === side)) byZ.set(p.z, (byZ.get(p.z) || []).concat(p.paths));
    regions[side] = [...byZ.entries()].map(([z, paths]) => ({ z, paths: gUnion(paths) })).filter(r => r.paths.length && (side === 'top' ? r.z < t - 1e-6 : r.z > 1e-6));
    const rs = regions[side];
    for (const r of rs) if (gTotalArea(gDiff(r.paths, inner)) > 1e-6) return null;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (gTotalArea(gInter(rs[i].paths, rs[j].paths)) > 1e-6) return null;
  }
  for (const a of regions.top) for (const b of regions.bottom) if (b.z >= a.z - 1e-6 && gTotalArea(gInter(a.paths, b.paths)) > 1e-6) return null;
  // a rounded or chamfered top edge: the outer wall steps in ring by ring up to the top face
  const rings = [out.ring], zs = [0];
  if (solid.edge) {
    const lim = gOffset(outerOnly(outline), -(solid.edge.r + 0.05));
    for (const r of [...regions.top, ...regions.bottom]) if (gTotalArea(gDiff(r.paths, lim)) > 1e-6) return null;
    for (const h of out.holes) if (gTotalArea(gDiff([h.ring.map(([x, y]) => ({ X: Math.round(x * GU), Y: Math.round(y * GU) }))], lim)) > 1e-6) return null;
    for (const st of solid.edge.steps.slice(1)) {
      const tr = ringTree(gOffset(outerOnly(outline), -st.d), cache, false); if (tr.length !== 1 || tr[0].holes.length) return null;
      rings.push(tr[0].ring); zs.push(st.z);
    }
  }
  const W = welder();
  const holes = out.holes.map(h => h.ring);
  zs.push(t);
  for (let k = 0; k < rings.length; k++) {
    wallsOf(W, { outer: rings[k], holes: [] }, zs[k], zs[k + 1], true);
    if (k) faceAt(W, { outer: rings[k - 1], holes: [rings[k]] }, zs[k], true);
  }
  if (holes.length) wallsOf(W, { outer: [], holes }, 0, t, true);
  for (const side of ['top', 'bottom']) {
    const top = side === 'top', zFace = top ? t : 0;
    const faces = [], pocketOuters = [];
    for (const r of regions[side]) {
      const walk = o => {
        pocketOuters.push(o.ring);
        const ex = { outer: o.ring, holes: o.holes.map(h => h.ring) };
        faceAt(W, ex, r.z, top);                          // pocket floor (top) or ceiling (bottom)
        wallsOf(W, ex, top ? r.z : 0, top ? t : r.z, false);
        for (const h of o.holes) { faces.push({ outer: h.ring.slice().reverse(), holes: h.outers.map(x => x.ring) }); h.outers.forEach(walk); }
      };
      ringTree(r.paths, cache, false).forEach(walk);
    }
    const nested = new Set(faces.flatMap(f => f.holes));
    faces.push({ outer: top ? rings[rings.length - 1] : out.ring, holes: holes.concat(pocketOuters.filter(r => !nested.has(r))) });
    for (const f of faces) faceAt(W, f, zFace, top);
  }
  return W;
}
// one mesh per part: { name, slot, pos: Float32Array, idx: Uint32Array }
function meshTopology(mesh,repair=false) {
  const edges=new Map(),triangles=mesh.idx.length/3;
  for(let face=0;face<triangles;face++)for(let corner=0;corner<3;corner++) {
    const a=mesh.idx[face*3+corner],b=mesh.idx[face*3+(corner+1)%3],key=a<b?a+':'+b:b+':'+a;
    if(!edges.has(key))edges.set(key,[]);edges.get(key).push({face,sign:a<b?1:-1});
  }
  const invalid=[...edges.values()].filter(edge=>edge.length!==2).length;
  let winding=[...edges.values()].filter(edge=>edge.length===2&&edge[0].sign===edge[1].sign).length;
  if(repair&&!invalid&&winding) {
    const adjacent=Array.from({length:triangles},()=>[]),flips=new Map();let consistent=true;
    for(const [a,b] of edges.values()){const same=a.sign===b.sign;adjacent[a.face].push([b.face,same]);adjacent[b.face].push([a.face,same]);}
    for(let start=0;start<triangles;start++)if(!flips.has(start)) {
      const group=[start];flips.set(start,false);
      for(let i=0;i<group.length;i++)for(const [next,same] of adjacent[group[i]]) {
        const flip=flips.get(group[i])!==same;
        if(flips.has(next)){if(flips.get(next)!==flip)consistent=false;}else{flips.set(next,flip);group.push(next);}
      }
      if(group.filter(face=>flips.get(face)).length>group.length/2)for(const face of group)flips.set(face,!flips.get(face));
    }
    if(consistent){for(const [face,flip] of flips)if(flip){const i=face*3;[mesh.idx[i+1],mesh.idx[i+2]]=[mesh.idx[i+2],mesh.idx[i+1]];}winding=0;}
  }
  return {invalid,winding};
}
function validatePrintableMeshes(meshes) {
  for(const mesh of meshes){const issue=meshTopology(mesh);if(mesh.triangulationInvalid||issue.invalid||issue.winding)throw new Error(`${mesh.name||mesh.key} has invalid mesh topology or winding and cannot be exported for printing. Change the design or symbol.`);}
}
function repairExactDegeneracies(mesh) {
  const p=mesh.pos, positions=new Map(), remap=[];
  for(let i=0;i<p.length;i+=3) {
    const key=`${p[i]},${p[i+1]},${p[i+2]}`;
    if(!positions.has(key)) positions.set(key,i/3);
    remap.push(positions.get(key));
  }
  const zeroFace=(a,b,c)=>{
    const u=[0,1,2].map(j=>p[3*b+j]-p[3*a+j]),v=[0,1,2].map(j=>p[3*c+j]-p[3*a+j]);
    return u[1]*v[2]-u[2]*v[1]===0 && u[2]*v[0]-u[0]*v[2]===0 && u[0]*v[1]-u[1]*v[0]===0;
  };
  const faces=[], middlePoints=new Set();
  let removed=0;
  for(let i=0;i<mesh.idx.length;i+=3) {
    const a=remap[mesh.idx[i]],b=remap[mesh.idx[i+1]],c=remap[mesh.idx[i+2]];
    if(zeroFace(a,b,c)) {
      removed++;
      if(a!==b && b!==c && c!==a) {
        const distance=(x,y)=>[0,1,2].reduce((sum,j)=>sum+(p[3*x+j]-p[3*y+j])**2,0);
        const pairs=[[a,b,c],[b,c,a],[c,a,b]].sort((x,y)=>distance(y[0],y[1])-distance(x[0],x[1]));
        middlePoints.add(pairs[0][2]);
      }
    } else faces.push(a,b,c);
  }
  if(!removed) return mesh;
  for(const middle of middlePoints) {
    for(let i=0;i<faces.length;i+=3) for(let k=0;k<3;k++) {
      const a=faces[i+k],b=faces[i+(k+1)%3],c=faces[i+(k+2)%3];
      if(middle===a || middle===b) continue;
      const edge=[0,1,2].map(j=>p[3*b+j]-p[3*a+j]),offset=[0,1,2].map(j=>p[3*middle+j]-p[3*a+j]);
      const cross=[edge[1]*offset[2]-edge[2]*offset[1],edge[2]*offset[0]-edge[0]*offset[2],edge[0]*offset[1]-edge[1]*offset[0]];
      const dot=edge.reduce((sum,value,j)=>sum+value*offset[j],0),length=edge.reduce((sum,value)=>sum+value*value,0);
      if(cross.some(value=>value!==0) || dot<=0 || dot>=length) continue;
      faces.splice(i,3,a,middle,c,middle,b,c);i+=3;break;
    }
  }
  let remainingZero=false;
  for(let i=0;i<faces.length;i+=3) if(zeroFace(faces[i],faces[i+1],faces[i+2]))remainingZero=true;
  const compact=new Map(),pos=[],idx=[];
  for(const vertex of faces) {
    if(!compact.has(vertex)) { compact.set(vertex,pos.length/3);pos.push(p[3*vertex],p[3*vertex+1],p[3*vertex+2]); }
    idx.push(compact.get(vertex));
  }
  const candidate=Object.assign({},mesh,{pos:new Float32Array(pos),idx:new Uint32Array(idx)});
  const components=indices=>{
    const parent=new Map();
    const root=v=>{if(!parent.has(v))parent.set(v,v);let r=v;while(parent.get(r)!==r)r=parent.get(r);while(parent.get(v)!==v){const next=parent.get(v);parent.set(v,r);v=next;}return r;};
    for(let i=0;i<indices.length;i+=3) {const a=root(indices[i]);for(const v of [indices[i+1],indices[i+2]]){const b=root(v);if(a!==b)parent.set(b,a);}}
    return new Set([...parent.keys()].map(root)).size;
  };
  const links=new Map();
  for(let i=0;i<idx.length;i+=3) {
    const [a,b,c]=idx.slice(i,i+3);
    for(const [vertex,x,y] of [[a,b,c],[b,c,a],[c,a,b]]) {if(!links.has(vertex))links.set(vertex,[]);links.get(vertex).push([x,y]);}
  }
  let invalidLinks=0;
  for(const edges of links.values()) {
    const adjacent=new Map();
    for(const [a,b] of edges) {
      if(!adjacent.has(a))adjacent.set(a,[]);
      if(!adjacent.has(b))adjacent.set(b,[]);
      adjacent.get(a).push(b);adjacent.get(b).push(a);
    }
    const seen=new Set(),stack=[adjacent.keys().next().value];
    while(stack.length){const vertex=stack.pop();if(seen.has(vertex))continue;seen.add(vertex);stack.push(...adjacent.get(vertex));}
    if(seen.size!==adjacent.size || [...adjacent.values()].some(list=>list.length!==2))invalidLinks++;
  }
  const topology=meshTopology(candidate);
  if(!idx.length || remainingZero || topology.invalid || topology.winding || invalidLinks || components(mesh.idx)!==components(candidate.idx))
    throw new Error(`${mesh.name||mesh.key} has degenerate geometry that cannot be safely repaired for export.`);
  return candidate;
}
const PREVIEW_PART_CACHE_LIMIT = 8 * 1024 * 1024;
const previewPartMeshCache = new Map();
let previewPartMeshCacheBytes = 0;
function previewPartMeshKey(part) {
  let safe = true;
  const key = JSON.stringify([part.key, part.solid || null, part.slabs], (_, value) => {
    if (value === undefined || typeof value === 'function' || typeof value === 'symbol' ||
        (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0)))) safe = false;
    return value;
  });
  return safe ? key : null;
}
function clearPreviewPartMeshCache() {
  previewPartMeshCache.clear();
  previewPartMeshCacheBytes = 0;
}
function partMeshes(model, previewCache = false) {
  const meshes = [], warnings = [], additions = [], ringCache = labelRingCaches.get(model);
  for (const p of model.parts) {
    const key = previewCache ? previewPartMeshKey(p) : null;
    let entry = key === null ? null : previewPartMeshCache.get(key);
    if (previewCache) geometryDiagnosticCache('labelPartMesh', !!entry, entry ? 'matching mesh inputs' : 'mesh inputs changed or not cacheable');
    let mesh, invalid;
    if (entry) {
      previewPartMeshCache.delete(key);
      previewPartMeshCache.set(key, entry);
      mesh = { key:p.key, name:p.name, slot:p.slot, pos:entry.pos, idx:entry.idx, triangulationInvalid:entry.triangulationInvalid };
      invalid = entry.invalid;
    } else {
      let W = p.solid ? baseSolid(p.solid, ringCache) : null;
      if (!W) { W = welder(); for (const s of p.slabs) slabSolid(W, s, ringCache); }
      mesh = { key:p.key, name:p.name, slot:p.slot, pos:new Float32Array(W.pos), idx:new Uint32Array(W.idx),
        triangulationInvalid:!!W.triangulationInvalid };
      if (!mesh.idx.length) continue;
      const issue = meshTopology(mesh, true);
      invalid = !!(mesh.triangulationInvalid || issue.invalid || issue.winding);
      if (key !== null) {
        const bytes = key.length * 2 + mesh.pos.byteLength + mesh.idx.byteLength;
        if (bytes <= PREVIEW_PART_CACHE_LIMIT) additions.push({ key, entry:{ pos:mesh.pos, idx:mesh.idx, triangulationInvalid:mesh.triangulationInvalid, invalid, bytes } });
      }
    }
    if (invalid) {
      const warning = `${mesh.name} has invalid mesh topology and needs repair before printing.`;
      if (!model.warnings.includes(warning) && !warnings.includes(warning)) warnings.push(warning);
    }
    meshes.push(mesh);
  }
  for (const { key, entry } of additions) {
    if (previewPartMeshCache.has(key)) {
      previewPartMeshCacheBytes -= previewPartMeshCache.get(key).bytes;
      previewPartMeshCache.delete(key);
    }
    while (previewPartMeshCache.size && (previewPartMeshCache.size >= 12 ||
        previewPartMeshCacheBytes + entry.bytes > PREVIEW_PART_CACHE_LIMIT)) {
      const oldest = previewPartMeshCache.keys().next().value;
      previewPartMeshCacheBytes -= previewPartMeshCache.get(oldest).bytes;
      previewPartMeshCache.delete(oldest);
    }
    previewPartMeshCache.set(key, entry);
    previewPartMeshCacheBytes += entry.bytes;
  }
  model.warnings.push(...warnings);
  return meshes;
}
function meshStats(meshes) { return { tris: meshes.reduce((s, m) => s + m.idx.length / 3, 0), verts: meshes.reduce((s, m) => s + m.pos.length / 3, 0) }; }
