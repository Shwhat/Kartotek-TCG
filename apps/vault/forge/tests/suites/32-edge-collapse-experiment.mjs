export const tests = {
  'coincident edge collapse preserves topology and solid geometry in sampled handles': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const engine = await drawerManifold(), results = [];
      const collapse = mesh => {
        let indices = Array.from(mesh.idx), removed = 0;
        const samePosition = (a, b) => [0, 1, 2].every(k => mesh.pos[3 * a + k] === mesh.pos[3 * b + k]);
        for (;;) {
          const edges = new Map(), neighbors = new Map();
          const link = (a, b) => {
            if (!neighbors.has(a)) neighbors.set(a, new Set());
            neighbors.get(a).add(b);
            const lo = Math.min(a, b), hi = Math.max(a, b), key = `${lo}:${hi}`;
            if (!edges.has(key)) edges.set(key, { a: lo, b: hi, count: 0 });
            edges.get(key).count++;
          };
          for (let i = 0; i < indices.length; i += 3) {
            const [a, b, c] = indices.slice(i, i + 3);
            link(a, b); link(b, a); link(b, c); link(c, b); link(c, a); link(a, c);
          }
          const candidates = [], chosen = [], occupied = new Set();
          for (const { a, b, count } of edges.values()) {
            if (count !== 4 || !samePosition(a, b)) continue;
            const common = [...neighbors.get(a)].filter(vertex => neighbors.get(b).has(vertex));
            if (common.length !== 2) continue;
            const edge = { a, b };
            candidates.push(edge);
            const affected = new Set([a, b, ...neighbors.get(a), ...neighbors.get(b)]);
            if ([...affected].some(vertex => occupied.has(vertex))) continue;
            chosen.push(edge);
            affected.forEach(vertex => occupied.add(vertex));
          }
          const tryCollapse = group => {
            const replacements = new Map(group.map(({ a, b }) => [b, a]));
            const next = [];
            for (let i = 0; i < indices.length; i += 3) {
              const face = indices.slice(i, i + 3).map(vertex => replacements.get(vertex) ?? vertex);
              if (new Set(face).size === 3) next.push(...face);
            }
            if (indices.length - next.length !== group.length * 6) return false;
            const issue = meshTopology({ idx: new Uint32Array(next) });
            if (issue.invalid || issue.winding) return false;
            indices = next;
            removed += group.length * 2;
            return true;
          };
          if (!chosen.length) break;
          if (!tryCollapse(chosen)) {
            let found = false;
            for (const candidate of candidates) if (tryCollapse([candidate])) { found = true; break; }
            if (!found) break;
          }
        }
        return { ...mesh, idx: new Uint32Array(indices), removed };
      };
      for (const style of ['loop', 'square', 'angled', 'bar', 'knob', 'recessed']) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { handle: style, labelMode: 'none', pullOut: 0 });
        applyDrawerAutoEdges(d);
        syncDrawerDepth(d);
        const model = await buildDrawerSystem(doc);
        for (const mesh of model.meshes.filter(m => m.role === 'handle')) {
          const start = performance.now(), candidate = collapse(mesh), elapsedMs = performance.now() - start;
          const original = drawerMeshToSolid(engine, mesh);
          const simplified = drawerMeshToSolid(engine, candidate);
          let missing, added;
          try {
            const originalStatus = original.status(), candidateStatus = simplified.status();
            const entry = { style, name: mesh.name, removed: candidate.removed, elapsedMs, originalStatus, candidateStatus,
              topology: meshTopology(candidate), originalVolume: original.volume(), candidateVolume: simplified.volume() };
            if (originalStatus === 'NoError' && candidateStatus === 'NoError') {
              missing = original.subtract(simplified);
              added = simplified.subtract(original);
              entry.differenceStatus = [missing.status(), added.status()];
              entry.differenceVolume = [missing.volume(), added.volume()];
            }
            results.push(entry);
          } finally {
            if (missing) missing.delete();
            if (added) added.delete();
            simplified.delete();
            original.delete();
          }
        }
      }
      return results;
    });
    t.eq([...new Set(results.map(result => result.style))], ['loop', 'square', 'angled', 'bar', 'knob', 'recessed'],
      'all six handle styles are evaluated');
    t.ok(results.some(result => result.removed > 0), 'the experiment collapses coincident edges');
    for (const result of results) {
      t.eq([result.originalStatus, result.candidateStatus, result.topology.invalid, result.topology.winding],
        ['NoError', 'NoError', 0, 0], `${result.name}: valid topology and solid status`);
      t.eq(result.differenceStatus, ['NoError', 'NoError'], `${result.name}: Boolean comparisons succeed`);
      t.near(result.candidateVolume, result.originalVolume, 1e-8, `${result.name}: unchanged volume`);
      t.ok(result.differenceVolume.every(volume => Math.abs(volume) < 1e-8), `${result.name}: no measurable Boolean difference`);
    }
    console.log('        EDGE_COLLAPSE_EXPERIMENT ' + JSON.stringify(results));
  }
};
