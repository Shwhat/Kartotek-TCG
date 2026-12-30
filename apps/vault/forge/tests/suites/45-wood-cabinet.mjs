// The wooden cabinet: boards that close, sheets that fit the machine, and the files that are exported.
import zlib from 'node:zlib';
const begin = async t => { await t.open(); await t.act('newProject'); await t.act('workWood'); };
// how much any two boards overlap, and how much of the cabinet's own joints stays empty
const check = (t, change) => t.eval(async change => {
  const d = clone(projectDesign('drawers').drawers); Object.assign(d, change.card || {}); Object.assign(d.wood, change.wood || {});
  const built = woodBoards(d), engine = await drawerManifold(), { Manifold, Mesh } = engine, solids = [], box = [];
  for (const board of built.boards) {
    const into = { pos: [], idx: [], t: built.dims.t }; woodBoardMesh(board, into);
    const solid = Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: Float32Array.from(into.pos), triVerts: Uint32Array.from(into.idx) }));
    if (solid.status() !== 'NoError' || solid.volume() <= 0) throw new Error(`${board.name} is not a solid: ${solid.status()} ${solid.volume()}`);
    solids.push(solid); box.push(solid.boundingBox());
  }
  const overlaps = [];
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
    if ([0, 1, 2].some(k => box[i].max[k] <= box[j].min[k] + 0.01 || box[j].max[k] <= box[i].min[k] + 0.01)) continue;
    const both = solids[i].intersect(solids[j]), v = both.volume(); both.delete();
    if (v > 0.5) overlaps.push(`${built.boards[i].name} / ${built.boards[j].name}: ${v.toFixed(1)}`);
  }
  // with every hole filled, a unit must be a closed box: compare the walls with the space they should take
  const { dims } = built, unit = built.units[0], shell = unit.boards.filter(b => !['strip', 'peg', 'pin'].includes(b.kind)).reduce((s, b) => s + solids[built.boards.indexOf(b)].volume(), 0);
  const t = dims.t, W = unit.w, H = unit.h, solid = W * H * dims.D - unit.n * unit.m * dims.openW * dims.openH * (dims.D - t);
  solids.forEach(s => s.delete());
  const pieces = woodPieces(built), sheets = woodSheets(pieces, d.wood), problems = [];
  const cut = new Map();
  for (const sheet of sheets) {
    sheet.placed.forEach((a, i) => {
      cut.set(a.piece.number, (cut.get(a.piece.number) || 0) + sheet.copies);
      const size = p => [p.turn ? p.piece.h : p.piece.w, p.turn ? p.piece.w : p.piece.h], [w, h] = size(a);
      if (a.x < 1.99 || a.y < 1.99 || a.x + w > sheet.width - 1.99 || a.y + h > sheet.height - 1.99) problems.push('off the sheet: ' + a.piece.name);
      for (const b of sheet.placed.slice(i + 1)) { const [w2, h2] = size(b); if (a.x < b.x + w2 + d.wood.spacing - 0.01 && b.x < a.x + w + d.wood.spacing - 0.01 && a.y < b.y + h2 + d.wood.spacing - 0.01 && b.y < a.y + h + d.wood.spacing - 0.01) problems.push('pieces touch: ' + a.piece.name + ' / ' + b.piece.name); }
    });
  }
  for (const p of pieces) { if (cut.get(p.number) !== p.quantity) problems.push(`${p.name}: ${cut.get(p.number)} of ${p.quantity}`); const n = gExPolys(p.paths).length; if (n !== 1) problems.push(`${p.name} falls into ${n} parts`);
    for (const poly of gExPolys(p.paths)) for (const ring of [poly.outer, ...poly.holes]) ring.forEach((q, i) => { const r = ring[(i + 1) % ring.length]; if (Math.hypot(q[0] - r[0], q[1] - r[1]) < 0.02) problems.push('a tiny step in ' + p.name); }); }
  return { overlaps, problems: [...new Set(problems)], empty: solid - shell, drawers: dims.drawers, size: [dims.width, dims.height, dims.D].map(r2), units: dims.unitCount, sheets: sheets.reduce((s, q) => s + q.copies, 0), fronts: pieces.filter(p => p.kind === 'front').reduce((s, p) => s + p.quantity, 0) };
}, change);
const unzip = data => {
  const files = {}; let at = data.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  while (at >= 0 && data.readUInt32LE(at) === 0x02014b50) {
    const method = data.readUInt16LE(at + 10), size = data.readUInt32LE(at + 20), n = data.readUInt16LE(at + 28), skip = n + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32), start = data.readUInt32LE(at + 42);
    const from = start + 30 + data.readUInt16LE(start + 26) + data.readUInt16LE(start + 28), raw = data.subarray(from, from + size);
    files[data.subarray(at + 46, at + 46 + n).toString()] = method ? zlib.inflateRawSync(raw) : raw; at += 46 + skip;
  }
  return files;
};
export const tests = {
  'boards of every size close without overlapping': async t => {
    await begin(t);
    const cases = {
      'twelve drawers': [{}, 12], 'one drawer': [{ wood: { columns: 1, rows: 1 } }, 1],
      'a rod in each drawer': [{ wood: { columns: 2, rows: 1, rod: true } }, 2], 'a rod in a KALLAX, for a router': [{ wood: { place: 'kallax', rod: true, tool: 'router', bit: 3 } }, 6], 'a thick rod in thick wood': [{ wood: { rod: true, rodDiameter: 10, thickness: 18, columns: 1, rows: 1, areaWidth: 900, areaHeight: 600 } }, 1],
      'KALLAX': [{ wood: { place: 'kallax', cubes: 2 } }, 12],
      'a large machine with shelves': [{ wood: { columns: 4, rows: 3, areaWidth: 800, areaHeight: 600, thickness: 9 } }, 12],
      'a router': [{ wood: { tool: 'router', bit: 3.175, columns: 3, rows: 2, areaWidth: 600, areaHeight: 600 } }, 6],
      'thin wood and sideways cards': [{ card: { orientation: 'horizontal' }, wood: { thickness: 3, columns: 2, rows: 3, areaWidth: 600 } }, 6],
      'thick wood': [{ wood: { thickness: 18, columns: 2, rows: 2, depth: 400, areaWidth: 1200, areaHeight: 1200 } }, 4],
    };
    for (const [name, [change, drawers]] of Object.entries(cases)) {
      const r = await check(t, change);
      t.eq([r.overlaps, r.problems, r.drawers, r.fronts], [[], [], drawers, drawers], name);
      const tight = await check(t, { ...change, wood: { ...change.wood, jointGap: 0, tool: 'laser', pegs: false, bolts: false } });
      if (tight.units === 1) t.near(tight.empty, 0, 60, name + ': the joints are filled');
    }
  },
  'a drawer slides out under the strips until the peg stops it': async t => {
    await begin(t);
    const hits = await t.eval(async () => {
      const d = clone(projectDesign('drawers').drawers); Object.assign(d.wood, { columns: 1, rows: 1 });
      const { Manifold, Mesh } = await drawerManifold(), dims = woodDimensions(d), travel = woodSlot(dims).travel;
      const solid = board => { const into = { pos: [], idx: [], t: dims.t }; woodBoardMesh(finishWoodBoard(board, d.wood), into); return Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: Float32Array.from(into.pos), triVerts: Uint32Array.from(into.idx) })); };
      const cabinet = woodUnitBoards(d, dims, 1, 1, 0, 0, {}).map(b => [b.kind, solid(b)]), out = [];
      for (const pull of [0, travel / 2, travel - 0.1, travel + 3]) {
        const drawer = woodDrawerBoards(d, dims, dims.t + d.wood.drawerGap, dims.t, pull).map(b => [b.kind, solid(b)]);
        out.push(cabinet.flatMap(([a, x]) => drawer.filter(([, y]) => x.intersect(y).volume() > 0.5).map(([b]) => a + '/' + b)));
      }
      return out;
    });
    t.eq(hits, [[], [], [], ['peg/drawer-bottom']]);
  },
  'settings change the cabinet, can be undone and are saved': async t => {
    await begin(t);
    t.eq(await t.eval(() => [VIEW_MODEL.kind, VIEW_MODEL.built.dims.drawers]), ['wood', 12]);
    await t.eval(() => openProperties('wood', 'layout')); await t.built();
    const set = async (key, value) => { const field = t.page.locator(`#props [data-p="drawers.wood.${key}"]`); if (await field.evaluate(e => e.tagName) === 'SELECT') await field.selectOption(value); else { await field.fill(String(value)); await field.press('Tab'); } await t.built(); };
    const state = () => t.eval(() => [VIEW_MODEL.built.dims.columns, VIEW_MODEL.built.dims.rows, VIEW_MODEL.built.dims.drawers, L.drawers.columns, BUILD_ERR + VIEW_ERR]);
    await set('columns', 5); t.eq(await state(), [5, 3, 15, 1, '']);
    await t.act('undo'); t.eq(await state(), [4, 3, 12, 1, '']);
    await set('columns', 500); t.eq(await state(), [4, 3, 12, 1, ''], 'too many drawers are refused');
    await set('depth', 420); t.eq((await state())[2], 12, 'a depth the machine cannot cut is refused');
    await set('place', 'kallax'); t.eq(await state(), [3, 2, 6, 1, '']);
    t.ok(await t.eval(() => VIEW_MESHES.some(m => m.role === 'shelf-preview')), 'the cube is drawn');
    t.eq(await t.eval(() => { const kept = normalizeDrawerSystem(JSON.parse(JSON.stringify(L))), old = JSON.parse(JSON.stringify(L)); delete old.drawers.wood; return [kept.drawers.wood.place, normalizeDrawerSystem(old).drawers.wood.columns, normalizeDrawerSystem({ ...old, drawers: { ...old.drawers, wood: { columns: 'x', tool: 'saw', rows: 2 } } }).drawers.wood.rows]; }), ['kallax', 4, 2]);
    await t.act('workAssembly'); t.eq(await t.eval(() => VIEW_MODEL.kind), 'drawers');
  },
  'the export holds the plan, every sheet at true size, the test piece and the holder': async t => {
    await begin(t);
    await t.eval(() => updateDrawerDesign(doc => Object.assign(doc.drawers.wood, { columns: 2, rows: 1 }))); await t.built();
    const file = await t.download(() => t.eval(() => runAction('exportDlg'))), files = unzip(Buffer.from(file.bytes));
    const names = Object.keys(files), dxf = names.filter(n => /^DXF.Sheet/.test(n)), svg = names.filter(n => /^SVG.Sheet/.test(n));
    t.ok(dxf.length > 3 && dxf.length === svg.length, 'one of each for every sheet');
    t.eq(names.filter(n => /Test piece|Plan.pdf|3mf/.test(n)).length, 4);
    t.ok(files['Plan.pdf'].toString('latin1').startsWith('%PDF-1.4') && files['Plan.pdf'].toString('latin1').includes('(Build a drawer)'), 'the plan is a PDF');
    let outlines = 0;
    for (const name of dxf) {
      const text = files[name].toString(), copies = Number(name.match(/cut (\d+)/)[1]);
      t.ok(/\$INSUNITS\n70\n4/.test(text) && text.endsWith('EOF\n'), 'millimetres');
      outlines += copies * (text.match(/POLYLINE\n8\nCUT_OUTSIDE/g) || []).length;
      const at = [...text.matchAll(/VERTEX\n8\n\w+\n10\n([-\d.]+)\n20\n([-\d.]+)/g)];
      t.ok(at.every(m => m[1] >= 1.9 && m[1] <= 308.1 && m[2] >= 1.9 && m[2] <= 248.1), 'inside the area');
      t.ok(files[name.replaceAll('DXF', 'SVG').replace('.dxf', '.svg')].toString().includes('width="310mm" height="250mm" viewBox="0 0 310 250"'), 'SVG in millimetres');
    }
    t.eq(outlines, await t.eval(() => woodPieces(woodBoards(projectDesign('drawers').drawers)).reduce((s, p) => s + p.quantity, 0)), 'every piece is cut');
  },
  'a printed holder is one closed part that fits the front': async t => {
    await begin(t);
    const r = await t.eval(async () => { const d = projectDesign('drawers').drawers, m = await woodHolderMesh(d, woodDimensions(d)), b = meshBounds([m]); validatePrintableMeshes([m]); return [woodHolder(d, woodDimensions(d)).fits, b.z0, b.x1 - b.x0 < 91, b.y1 - b.y0 < 122]; });
    t.eq(r, [true, 0, true, true]);
  },
  'pulls, large labels and tall cabinets give a warning when they do not fit': async t => {
    await begin(t);
    const warn = change => t.eval(change => { const d = clone(projectDesign('drawers').drawers); Object.assign(d, change.card || {}); Object.assign(d.wood, change.wood || {}); return woodWarnings(d, woodDimensions(d)).join(' '); }, change);
    t.eq(await warn({}), '');
    t.ok((await warn({ card: { labelWidth: 110 } })).includes('smaller label'));
    t.ok((await warn({ wood: { front: 'brass', pullSpacing: 96 } })).includes('screw holes do not fit'));
    t.ok((await warn({ wood: { front: 'brass', pullHeight: 90 } })).includes('only pass through the drawer front'));
    t.ok((await warn({ wood: { columns: 1, rows: 6 } })).includes('Fix it to the wall'));
  },
  'the rod, its knob and the holders clear the boards and the cards': async t => {
    await begin(t);
    for (const wood of [{}, { rodDiameter: 10, holderGap: 1 }, { rodDiameter: 5, thickness: 18, areaWidth: 900, areaHeight: 600 }, { rodDiameter: 3, thickness: 9, areaWidth: 600, areaHeight: 600 }]) {
      await t.eval(wood => updateDrawerDesign(doc => { doc.drawers.wood = { ...woodDefaults(), columns: 1, rows: 1, rod: true, ...wood }; }), wood); await t.built();
      const r = await t.eval(async () => {
        const { Manifold, Mesh } = await drawerManifold(), d = projectDesign('drawers').drawers, dims = VIEW_MODEL.built.dims;
        const solids = VIEW_MODEL.meshes.map(m => [m.key, Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: m.pos, triVerts: m.idx }))]), hits = [];
        const printed = ['wood-rod', 'wood-knob', 'wood-clip', 'wood-holder', 'wood-cards'];
        for (const [a, x] of solids) if (printed.includes(a)) for (const [b, y] of solids) if (a !== b && x.intersect(y).volume() > 0.5) hits.push(a + '/' + b);
        const clip = await woodClipMesh(d, dims), knob = await woodKnobMesh(d, dims); validatePrintableMeshes([clip]); validatePrintableMeshes([knob]);
        const b = meshBounds([clip]), rod = meshBounds(VIEW_MODEL.meshes.filter(m => m.key === 'wood-rod')), floor = VIEW_MODEL.built.boards.find(b => b.kind === 'floor').frame.o[2] + dims.t;
        if (rod.z1 > floor - 3) hits.push('the rod is not below the floor');
        return { error: BUILD_ERR + VIEW_ERR, warnings: VIEW_MODEL.warnings, keys: printed.filter(k => !solids.some(([key]) => key === k)), hits, flat: b.z0, fits: b.x1 - b.x0 <= dims.cardW, parts: [clip, knob].map(m => Manifold.ofMesh(new Mesh({ numProp: 3, vertProperties: m.pos, triVerts: m.idx })).decompose().length) };
      });
      t.eq(r, { error: '', warnings: [], keys: [], hits: [], flat: 0, fits: true, parts: [1, 1] }, JSON.stringify(wood));
    }
    const names = Object.keys(unzip(Buffer.from((await t.download(() => t.eval(() => exportWood()))).bytes)));
    t.ok(names.includes('Rod knob - print 1.3mf') && names.includes('Clip-on holder - print 3.3mf'), names.join());
    t.ok((await t.eval(() => { const d = clone(projectDesign('drawers').drawers); Object.assign(d.wood, { front: 'brass', pullHeight: 15 }); return woodWarnings(d, woodDimensions(d)).join(' '); })).includes('too close to the knob'));
  },
};
