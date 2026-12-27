import fs from 'fs';
import path from 'path';

export const tests = process.env.FORGE_MESH_EXPERIMENT ? {
  'evaluate exact-coordinate cleanup across drawer handle styles': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const engine = await drawerManifold(), results = [];
      window.ZERO_FACE_CAPTURE = {};
      const components = mesh => {
        const parent = new Map();
        const root = v => {
          if (!parent.has(v)) parent.set(v, v);
          let p = v;
          while (parent.get(p) !== p) p = parent.get(p);
          while (parent.get(v) !== v) { const next = parent.get(v); parent.set(v, p); v = next; }
          return p;
        };
        for (let i = 0; i < mesh.idx.length; i += 3) {
          const a = root(mesh.idx[i]);
          for (const v of [mesh.idx[i + 1], mesh.idx[i + 2]]) { const b = root(v); if (a !== b) parent.set(b, a); }
        }
        return new Set([...parent.keys()].map(root)).size;
      };
      const quality = mesh => {
        const points = new Set(), used = new Set(mesh.idx);
        for (let i=0; i<mesh.pos.length; i+=3) points.add(`${mesh.pos[i]},${mesh.pos[i+1]},${mesh.pos[i+2]}`);
        let zero = 0;
        for (let i=0; i<mesh.idx.length; i+=3) {
          const [a,b,c] = Array.from(mesh.idx.slice(i,i+3)), p=mesh.pos;
          const u=[0,1,2].map(j=>p[3*b+j]-p[3*a+j]), v=[0,1,2].map(j=>p[3*c+j]-p[3*a+j]);
          if (u[1]*v[2]-u[2]*v[1]===0 && u[2]*v[0]-u[0]*v[2]===0 && u[0]*v[1]-u[1]*v[0]===0) zero++;
        }
        return { zero, duplicates:mesh.pos.length/3-points.size, unused:mesh.pos.length/3-used.size };
      };
      const badVertexLinks = mesh => {
        const links = new Map();
        for (let i=0; i<mesh.idx.length; i+=3) {
          const [a,b,c] = mesh.idx.slice(i,i+3);
          for (const [vertex, x, y] of [[a,b,c], [b,c,a], [c,a,b]]) {
            if (!links.has(vertex)) links.set(vertex, []);
            links.get(vertex).push([x, y]);
          }
        }
        let badLinks = 0;
        for (const edges of links.values()) {
          const neighbors = new Map();
          for (const [a, b] of edges) {
            if (!neighbors.has(a)) neighbors.set(a, []);
            if (!neighbors.has(b)) neighbors.set(b, []);
            neighbors.get(a).push(b); neighbors.get(b).push(a);
          }
          const seen = new Set(), stack = [neighbors.keys().next().value];
          while (stack.length) {
            const v = stack.pop();
            if (seen.has(v)) continue;
            seen.add(v); stack.push(...neighbors.get(v));
          }
          if (seen.size !== neighbors.size || [...neighbors.values()].some(n => n.length !== 2)) badLinks++;
        }
        return badLinks;
      };
      const cases = ['loop', 'square', 'angled', 'bar', 'knob', 'recessed'].map(style => ({ style, magnets:0 }));
      cases.push({ style:'loop', magnets:2 }, { style:'loop', magnets:2, columns:2, rows:2 },
        { style:'bar', magnets:2 }, { style:'loop', magnets:0, stops:true },
        { style:'loop', magnets:0, labelMode:'holder', slotCount:3 });
      for (const { style, magnets, columns=1, rows=1, stops=false, labelMode='none', slotCount=0 } of cases) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { columns, rows, handle:style, labelMode, slotCount, pullOut:0, magnetCount:magnets, stopEnabled:stops });
        applyDrawerAutoEdges(d); syncDrawerDepth(d);
        const model = await buildDrawerSystem(doc);
        const groups = await Promise.all(drawerExportGroups(model).map(drawerFuseGroup));
        const objects = groups.map(group => ({ name:group.name, meshes:group.meshes.map(drawerPrintMesh) }));
        const bed = { w:d.printer.width, h:d.printer.depth };
        const placements = packPlates(objects.map(o => { const b=meshBounds(o.meshes); return { w:b.x1-b.x0, h:b.y1-b.y0 }; }), bed, 2, d.printer.margin);
        objects.forEach((o, i) => Object.assign(o, placements[i]));
        if ((style === 'loop' && magnets === 2 && columns === 1 && rows === 1) || (style === 'bar' && magnets === 0)) {
          window.ZERO_FACE_CAPTURE[style === 'bar' ? 'bar' : 'magnets'] = { bed, original:objects,
            cleaned:objects.map(o => ({ ...o, meshes:o.meshes.map(repairExactDegeneracies) })) };
        }
        for (const mesh of objects.flatMap(group => group.meshes)) {
          const start = performance.now(), candidate = repairExactDegeneracies(mesh), repairMs = performance.now() - start;
          const topology = meshTopology(candidate), badLinks = badVertexLinks(candidate);
          const entry = { style, magnets, columns, rows, stops, labelMode, slotCount, name:mesh.name,
            triangles:mesh.idx.length/3, removed:quality(mesh).zero, repairMs,
            topology, badLinks, quality:quality(candidate), components:[components(mesh), components(candidate)] };
          if (!topology.invalid && !topology.winding && !badLinks) {
            const original = drawerMeshToSolid(engine, mesh), cleaned = drawerMeshToSolid(engine, candidate);
            let missing, added;
            try {
              entry.status = [original.status(), cleaned.status()];
              entry.volume = [original.volume(), cleaned.volume()];
              if (entry.status.every(status => status === 'NoError')) {
                missing = original.subtract(cleaned); added = cleaned.subtract(original);
                entry.differenceStatus = [missing.status(), added.status()];
                entry.differenceVolume = [missing.volume(), added.volume()];
              }
            } finally {
              if (missing) missing.delete();
              if (added) added.delete();
              cleaned.delete(); original.delete();
            }
          }
          results.push(entry);
        }
      }
      return results;
    });
    console.log('        ZERO_FACE_EXPERIMENT ' + JSON.stringify(results));
    t.eq([...new Set(results.map(r => r.style))], ['loop', 'square', 'angled', 'bar', 'knob', 'recessed']);
    t.ok(results.some(r => r.removed > 0), 'the samples include exact zero-area faces');
    t.eq(results.find(r => r.magnets === 2 && r.columns === 1 && r.name === 'Housing').components, [3, 3],
      'the housing and two enclosed magnet cavity shells remain distinct');
    for (const result of results) {
      t.eq([result.topology.invalid, result.topology.winding, result.badLinks], [0,0,0],
        result.name + ': repaired candidate is edge- and vertex-manifold');
      t.eq(result.quality, { zero:0, duplicates:0, unused:0 }, result.name + ': candidate has no exact degeneracies or orphan vertices');
      t.eq(result.components[0], result.components[1], result.name + ': component count is unchanged');
      t.eq(result.status, ['NoError', 'NoError'], result.name + ': solid conversion succeeds');
      t.eq(result.differenceStatus, ['NoError', 'NoError'], result.name + ': solid comparison succeeds');
      t.near(result.volume[0], result.volume[1], 1e-8, result.name + ': volume is unchanged');
      t.ok(result.differenceVolume.every(v => Math.abs(v) < 1e-8), result.name + ': no measurable solid difference');
    }
    if (process.env.FORGE_MESH_CAPTURE) {
      for (const fixture of ['magnets', 'bar']) for (const mode of ['original', 'cleaned']) {
        const file = await t.download(() => t.eval(async ({ fixture, mode }) => {
          const capture = window.ZERO_FACE_CAPTURE[fixture];
          download(fixture + '-' + mode + '.3mf', await standardAssembly3MF(capture[mode], { bedSize:capture.bed }));
        }, { fixture, mode }));
        fs.writeFileSync(path.join(process.env.FORGE_MESH_CAPTURE, fixture + '-' + mode + '.3mf'), file.bytes, { flag:'wx' });
      }
    }
  },
} : {};
