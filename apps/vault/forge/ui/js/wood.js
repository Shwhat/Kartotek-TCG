// ---------- wooden cabinet: flat boards for a laser cutter or a CNC router ----------
// Every board is a flat outline with a thickness, cut straight through. Boards meet in tabs and slots. The settings
// are part of the drawer design (drawers.wood) and use its card size, orientation and wall height.
// Coordinates: x to the right, y from the front to the back, z up. All in millimetres.
const WOOD_PLACES = [['free', 'Freestanding'], ['kallax', 'In an IKEA KALLAX cube']];
const WOOD_TOOLS = [['laser', 'Laser cutter'], ['router', 'CNC router']];
const WOOD_FRONTS = [['printed', 'Printed label holder and pull'], ['brass', 'Bought pull with two screws'], ['none', 'Plain front']];
const WOOD_MAX_DRAWERS = 120, WOOD_EDGE = 2, WOOD_REAR = 2, WOOD_COLORS = { flat: '#d9b57f', upright: '#c99b5f', back: '#b98a50', drawer: '#e6cb9d', drawerEnd: '#d8b885', front: '#cfa468', small: '#a97b45', metal: '#b88a2e', cards: '#f3f0e8' };
function woodDefaults() {
  return { place: 'free', columns: 4, rows: 3, cubes: 1, cubeWidth: 333, cubeHeight: 333, cubeDepth: 390, depth: 300,
    thickness: 6, jointGap: 0.1, tool: 'laser', bit: 3.175, areaWidth: 310, areaHeight: 250, spacing: 2,
    cardRoom: 1.5, above: 18, drawerGap: 1, strips: true, pegs: true, bolts: true, rod: false, rodDiameter: 6, holders: 3, holderGap: 2.4,
    front: 'printed', pullSpacing: 64, pullHole: 4, pullHeight: 40, numbers: true };
}
function normalizeWood(value) {
  const base = woodDefaults(), input = value && typeof value === 'object' ? value : {}, out = {};
  for (const [key, normal] of Object.entries(base)) out[key] = typeof input[key] === typeof normal && (typeof normal !== 'number' || Number.isFinite(input[key])) ? input[key] : normal;
  for (const [key, list] of [['place', WOOD_PLACES], ['tool', WOOD_TOOLS], ['front', WOOD_FRONTS]]) if (!list.some(([id]) => id === out[key])) out[key] = base[key];
  return out;
}
const WOOD_LIMITS = {
  columns: ['Drawers across', 1, 24], rows: ['Drawers high', 1, 24], cubes: ['Number of cubes', 1, 25],
  cubeWidth: ['Inside width of the cube', 100, 1000], cubeHeight: ['Inside height of the cube', 100, 1000], cubeDepth: ['Inside depth of the cube', 100, 1000],
  depth: ['Cabinet depth', 120, 900], thickness: ['Wood thickness', 2.5, 20], jointGap: ['Joint gap', 0, 1],
  bit: ['Bit diameter', 0.5, 12.7], areaWidth: ['Largest piece width', 100, 3000], areaHeight: ['Largest piece height', 100, 3000], spacing: ['Space between pieces', 0, 30],
  cardRoom: ['Space beside the card', 0, 20], above: ['Space above the card', 2, 100], drawerGap: ['Gap around the drawer', 0.3, 5],
  rodDiameter: ['Rod diameter', 3, 10], holders: ['Holders in each drawer', 0, 40], holderGap: ['Slot in the holder', 0.4, 8],
  pullSpacing: ['Distance between the screws', 10, 200], pullHole: ['Screw hole', 1, 12], pullHeight: ['Height of the screws', 5, 300] };
// The sizes that follow from the settings. Throws when the settings cannot be built.
function woodDimensions(d) {
  const w = d.wood, t = Number(w.thickness);
  for (const [key, [name, min, max]] of Object.entries(WOOD_LIMITS)) if (!Number.isFinite(Number(w[key])) || w[key] < min || w[key] > max) throw new Error(`${name}: enter ${min} to ${max}.`);
  const upright = d.orientation !== 'horizontal', cardW = Number(upright ? d.objectWidth : d.objectHeight), cardH = Number(upright ? d.objectHeight : d.objectWidth);
  const innerW = cardW + 2 * w.cardRoom, rodRoom = !w.rod ? 0 : w.rodDiameter + 7 <= t ? t : Math.max(w.rodDiameter + 7, t + 4), wallH = r2(cardH * (d.wallHeightRatio || 0.65) + rodRoom);
  const boxW = innerW + 2 * t, boxH = wallH + t, openW = boxW + 2 * w.drawerGap, openH = t + rodRoom + cardH + w.above;
  const boxD = w.depth - 2 * t - WOOD_REAR, innerD = boxD - 2 * t;
  if (w.rod && w.holders * (WOOD_HOLDER.plate + w.holderGap + WOOD_HOLDER.lip) > innerD / 2) throw new Error('These holders fill more than half of a drawer. Use fewer.');
  if (innerD < 40) throw new Error('The drawers would be too short. Make the cabinet deeper.');
  if (w.tool === 'router' && w.bit > t) throw new Error(`A ${r2(w.bit)} mm bit cannot cut slots for ${r2(t)} mm wood. Use a smaller bit or thicker wood.`);
  // the gap in the drawer floor lets the clips and the stop peg through
  const rodGap = Math.max(w.rodDiameter + 6, w.pegs ? t + 1.2 : 0), floorW = (innerW - 0.4 - rodGap) / 2;
  if (w.rod && floorW < Math.max(12, t + 4)) throw new Error('The drawer is too narrow for the rod and its floor. Use a thinner rod or thinner wood.');
  if (w.place === 'kallax' && w.depth > w.cubeDepth) throw new Error(`The cube is ${r2(w.cubeDepth)} mm deep. Choose a cabinet depth of ${r2(w.cubeDepth)} mm or less.`);
  const fits = (a, b) => { const W = w.areaWidth - 2 * WOOD_EDGE, H = w.areaHeight - 2 * WOOD_EDGE; return (a <= W + 1e-6 && b <= H + 1e-6) || (a <= H + 1e-6 && b <= W + 1e-6); };
  const across = n => n * openW + (n + 1) * t, high = m => m * openH + (m + 1) * t, D = Number(w.depth);
  if (!fits(across(1), D) || !fits(high(1), D) || !fits(across(1), high(1)) || !fits(boxD, boxH))
    throw new Error(`The boards do not fit the largest piece you can cut, ${r2(w.areaWidth)} x ${r2(w.areaHeight)} mm. The smallest cabinet unit needs boards of ${r2(across(1))} x ${r2(D)} mm and ${r2(high(1))} x ${r2(D)} mm. Make the cabinet less deep.`);
  // units of several drawers, as large as the machine allows, shared out evenly
  const share = (count, limit) => { const parts = Math.ceil(count / limit), out = []; for (let i = 0, left = count; i < parts; i++) { const n = Math.ceil(left / (parts - i)); out.push(n); left -= n; } return out; };
  const plan = (columns, rows) => {
    let n = 1; while (n < columns && fits(across(n + 1), D) && fits(across(n + 1), high(1))) n++;
    let m = 1; while (m < rows && fits(high(m + 1), D) && fits(across(n), high(m + 1))) m++;
    const cols = share(columns, n), rws = share(rows, m);
    return { cols, rows: rws, width: cols.reduce((s, c) => s + across(c), 0), height: rws.reduce((s, r) => s + high(r), 0) };
  };
  let columns = w.columns, rows = w.rows;
  if (w.place === 'kallax') {
    columns = 0; while (columns < 24 && plan(columns + 1, 1).width <= w.cubeWidth - SHELF_CLEARANCE + 1e-6) columns++;
    rows = 0; while (columns && rows < 24 && plan(columns, rows + 1).height <= w.cubeHeight - SHELF_CLEARANCE + 1e-6) rows++;
    if (!columns || !rows) throw new Error('These drawers are too large for the cube. Lower the space above or beside the card, or use smaller cards.');
  }
  const cubes = w.place === 'kallax' ? w.cubes : 1, drawers = columns * rows * cubes;
  if (drawers > WOOD_MAX_DRAWERS) throw new Error(`Choose ${WOOD_MAX_DRAWERS} drawers or fewer.`);
  const grid = plan(columns, rows);
  return { t, cardW, cardH, rodRoom, rodGap, floorW, rodZ: t + rodRoom - 3.6 - w.rodDiameter / 2, holderRoom: w.rod ? w.holders * (WOOD_HOLDER.plate + w.holderGap + WOOD_HOLDER.lip) : 0, rodLength: Math.floor(boxD + t + 7), innerW, innerD, wallH, boxW, boxH, boxD, openW, openH, D, columns, rows, cubes, drawers, grid, width: grid.width, height: grid.height,
    unitCount: grid.cols.length * grid.rows.length * cubes, frontW: openW - 2 * w.drawerGap, frontH: openH - 2 * w.drawerGap, across, high };
}
// an odd number of tabs along an edge, about three board thicknesses each
function woodTabs(from, to, t, least = 3) {
  const length = to - from; let n = Math.max(least, Math.round(length / Math.max(12, 3.3 * t))); if (n % 2 === 0) n--;
  if (n < least) n = least;
  return Array.from({ length: n }, (_, i) => [from + length * i / n, from + length * (i + 1) / n]);
}
const woodRect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ X: Math.round(x * GU), Y: Math.round(y * GU) }));
// Collects what is cut away from one board. `mirror` draws the board as seen from inside the cabinet or drawer.
function woodBoard(kind, name, w, h, frame, extra = {}) {
  return Object.assign({ kind, name, w, h, frame, cuts: [], holes: [], mirror: false }, extra);
}
// The tabs of two boards that share an edge: `first` keeps the even stretches and `second` the odd ones.
// put(board, a, b) adds the cut-out from a to b along the edge.
function woodEdge(tabs, gap, first, second) {
  tabs.forEach(([a, b], i) => {
    const from = i ? a - gap / 4 : a, to = i < tabs.length - 1 ? b + gap / 4 : b;
    (i % 2 ? first : second)(from, to);
  });
}
// Rounds the tool path out at inside corners, so that a square tab reaches the bottom of a slot cut with a round bit.
function woodRelief(paths, bit) {
  const r = bit / 2, circles = [];
  for (const { outer, holes } of gExPolys(paths)) for (const ring of [outer, ...holes]) {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[(i + ring.length - 1) % ring.length], v = ring[i], q = ring[(i + 1) % ring.length];
      const a = [p[0] - v[0], p[1] - v[1]], b = [q[0] - v[0], q[1] - v[1]], la = Math.hypot(...a), lb = Math.hypot(...b);
      if (Math.abs(a[0] * b[0] + a[1] * b[1]) > 1e-3 * la * lb || Math.min(la, lb) < 0.5) continue;
      // material lies to the left of the ring; a right turn is an inside corner
      if (-a[0] * b[1] + a[1] * b[0] >= 0) continue;
      circles.push(woodCircle(v[0] + (a[0] / la + b[0] / lb) * r / Math.SQRT2, v[1] + (a[1] / la + b[1] / lb) * r / Math.SQRT2, bit));
    }
  }
  return circles.length ? gDiff(paths, circles) : paths;
}
const woodCircle = (x, y, diameter) => Array.from({ length: 40 }, (_, i) => ({ X: Math.round((x + Math.cos(i * Math.PI / 20) * diameter / 2) * GU), Y: Math.round((y + Math.sin(i * Math.PI / 20) * diameter / 2) * GU) }));
function finishWoodBoard(board, w) {
  const place = x => board.mirror ? board.w - x : x;
  let paths = gDiff([woodRect(0, 0, board.w, board.h)], board.cuts.map(([x0, y0, x1, y1]) => woodRect(Math.min(place(x0), place(x1)), y0, Math.max(place(x0), place(x1)), y1)));
  if (w.tool === 'router') paths = woodRelief(paths, Number(w.bit));
  board.circles = board.holes.map(([x, y, diameter]) => ({ x: r2(place(x)), y: r2(y), d: diameter }));
  if (board.circles.length) paths = gDiff(paths, board.circles.map(c => woodCircle(c.x, c.y, c.d)));
  board.paths = paths;
  return board;
}
// The boards of one cabinet unit, `n` drawers wide and `m` high, at (x0, z0). `joins` says which sides touch another unit.
function woodUnitBoards(d, dims, n, m, x0, z0, joins) {
  const w = d.wood, { t, openW, openH, D, boxH } = dims, g = Number(w.jointGap), W = dims.across(n), H = dims.high(m), out = [];
  const wide = `${n} drawer${n === 1 ? '' : 's'} wide`, tall = m > 1 ? `, ${m} high` : '';
  const sideTabs = woodTabs(0, D - t, t), backTabs = woodTabs(t, W - t, t), backSides = woodTabs(t, H - t, t);
  const shelfTabs = woodTabs(0, D - t, t), dividerTabs = woodTabs(0, D - t, t, 5);
  const columnX = j => t + j * (openW + t), floorZ = r => t + r * (openH + t);
  const flat = k => {
    const outer = k === 0 || k === m, top = k === m, depth = outer ? D : D - t;
    const pinned = (k === 0 && joins.below) || (top && joins.above);
    const board = woodBoard(top ? 'top' : k ? 'shelf' : 'bottom', `${top ? 'Top' : k ? 'Shelf' : 'Bottom'}, ${wide}${pinned ? ', pin holes' : ''}`, W, depth,
      { o: [x0, 0, z0 + k * (openH + t)], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }, { group: 'flat', mirror: top });
    if (outer) {
      woodEdge(sideTabs, g, (a, b) => { board.cuts.push([-1, a, t, b], [W - t, a, W + 1, b]); }, () => {});
      woodEdge(backTabs, g, (a, b) => { board.cuts.push([a, D - t, b, D + 1]); }, () => {});
    } else woodEdge(shelfTabs, g, () => {}, (a, b) => { board.cuts.push([-1, a - (a ? 0 : 1), t, b], [W - t, a - (a ? 0 : 1), W + 1, b]); });
    for (let j = 1; j < n; j++) dividerTabs.forEach(([a, b], i) => {
      if ((i % 4 === 1 && k < m) || (i % 4 === 3 && k > 0)) board.cuts.push([columnX(j) - t - g / 2, a - g / 2, columnX(j) + g / 2, b + g / 2]);
    });
    if (w.pegs && k < m) for (let j = 0; j < n; j++) { const c = columnX(j) + openW / 2, y = woodPegY(dims), half = (t + g) / 2; board.cuts.push([c - half, y - half, c + half, y + half]); }
    if (pinned) for (const j of new Set([0, n - 1])) for (const y of woodPinY(dims)) { const c = columnX(j) + openW / 2, half = (t + g) / 2; board.cuts.push([c - half, y - half, c + half, y + half]); }
    return board;
  };
  for (let k = 0; k <= m; k++) out.push(flat(k));
  for (const right of [false, true]) {
    const bolted = w.bolts && (right ? joins.right : joins.left);
    const board = woodBoard('side', `${right ? 'Right' : 'Left'} side${tall}${bolted ? ', bolt holes' : ''}`, D, H, { o: [x0 + (right ? W - t : 0), 0, z0], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, { group: 'upright', mirror: right });
    for (const z of [0, H - t]) {
      const lo = z ? z : -1, hi = z ? H + 1 : t;
      woodEdge(sideTabs, g, () => {}, (a, b) => { board.cuts.push([a ? a : -1, lo, b, hi]); });
      board.cuts.push([D - t, lo, D + 1, hi]);
    }
    woodEdge(backSides, g, (a, b) => { board.cuts.push([D - t, a, D + 1, b]); }, () => {});
    for (let k = 1; k < m; k++) shelfTabs.forEach(([a, b], i) => { if (i % 2) board.cuts.push([a - g / 2, k * (openH + t) - g / 2, b + g / 2, k * (openH + t) + t + g / 2]); });
    if (bolted) for (let r = 0; r < m; r++) for (const y of woodBoltY(dims)) board.holes.push([y, floorZ(r) + woodBoltZ(dims, d.wood), 4.3]);
    out.push(board);
  }
  const back = woodBoard('back', `Back, ${wide}${tall}`, W, H, { o: [x0, D - t, z0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, { group: 'back' });
  for (const z of [0, H - t]) {
    const lo = z ? z : -1, hi = z ? H + 1 : t;
    back.cuts.push([-1, lo, t, hi], [W - t, lo, W + 1, hi]);
    woodEdge(backTabs, g, () => {}, (a, b) => { back.cuts.push([a, lo, b, hi]); });
  }
  woodEdge(backSides, g, () => {}, (a, b) => { back.cuts.push([-1, a, t, b], [W - t, a, W + 1, b]); });
  out.push(back);
  for (let r = 0; r < m; r++) for (let j = 1; j < n; j++) {
    const board = woodBoard('divider', 'Upright between drawers', D - t, openH + 2 * t, { o: [x0 + columnX(j) - t, 0, z0 + floorZ(r) - t], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, { group: 'upright' });
    dividerTabs.forEach(([a, b], i) => {
      const from = i ? a : -1, to = i < dividerTabs.length - 1 ? b : D;
      if (i % 4 !== 1) board.cuts.push([from, -1, to, t]);
      if (i % 4 !== 3) board.cuts.push([from, openH + t, to, openH + 2 * t + 1]);
    });
    out.push(board);
  }
  if (w.strips) for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) for (const right of [false, true]) {
    const s = woodStrip(d, dims);
    out.push(woodBoard('strip', 'Strip that stops tipping', s.length, s.width, { o: [x0 + columnX(c) + (right ? openW - s.width : 0), t + 2, z0 + floorZ(r) + boxH + 1], u: [0, 1, 0], v: [1, 0, 0], n: [0, 0, 1] }, { group: 'small', plain: true }));
  }
  if (w.pegs) for (let r = 0; r < m; r++) for (let c = 0; c < n; c++)
    out.push(woodBoard('peg', 'Stop peg', 3 * t, 2 * t - 1.5, { o: [x0 + columnX(c) + openW / 2 - t / 2, woodPegY(dims) - 1.5 * t, z0 + floorZ(r) - t + 0.5], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, { group: 'small', plain: true, cuts: [[-1, -1, t, t - 0.5], [2 * t, -1, 3 * t + 1, t - 0.5]] }));
  if (joins.above) for (const j of new Set([0, n - 1])) for (const y of woodPinY(dims))
    out.push(woodBoard('pin', 'Stacking pin', t, 2 * t - 1, { o: [x0 + columnX(j) + openW / 2 - t / 2, y - t / 2, z0 + H - t + 0.5], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, { group: 'small', plain: true }));
  return out;
}
// the peg has a head three board thicknesses long, which lies on the cabinet floor and runs in the slot of the drawer
const woodPegY = dims => 3.5 * dims.t + 9;
const woodPinY = dims => [dims.D * 0.4, dims.D - 5 * dims.t];
const woodBoltY = dims => [30, dims.D - dims.t - 30];
// between the anti-tip strip and the top of the opening, beside the cards
const woodBoltZ = (dims, w) => Math.max(dims.boxH + 1 + (w.strips ? dims.t : 0) + 8, dims.openH - 12);
const woodBoltsFit = (dims, w) => woodBoltZ(dims, w) + 6 <= dims.openH;
const woodStrip = (d, dims) => ({ width: Math.max(2, dims.t + d.wood.drawerGap - 2), length: dims.D - 2 * dims.t - 2 });
// how far a drawer opens before the peg stops it
function woodSlot(dims) {
  const peg = woodPegY(dims) - dims.t, from = peg - 1.5 * dims.t - 1, to = dims.boxD - Math.max(40, 5 * dims.t);
  return { from, to, travel: to - peg - 1.5 * dims.t };
}
function woodDrawerBoards(d, dims, x, z, pull = 0) {
  const w = d.wood, { t, boxW, boxH, boxD, frontW, frontH } = dims, g = Number(w.jointGap), y0 = t - pull, out = [];
  const lengthTabs = woodTabs(t, boxD - t, t), widthTabs = woodTabs(t, boxW - t, t), heightTabs = woodTabs(t, boxH, t);
  const bottom = woodBoard('drawer-bottom', 'Drawer bottom', boxW, boxD, { o: [x, y0, z], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }, { group: 'drawerEnd' });
  woodEdge(lengthTabs, g, (a, b) => { bottom.cuts.push([-1, a, t, b], [boxW - t, a, boxW + 1, b]); }, () => {});
  woodEdge(widthTabs, g, (a, b) => { bottom.cuts.push([a, -1, b, t], [a, boxD - t, b, boxD + 1]); }, () => {});
  if (w.pegs) { const s = woodSlot(dims), half = (t + 1) / 2; bottom.cuts.push([boxW / 2 - half, s.from, boxW / 2 + half, s.to]); }
  if (w.rod) {
    // the cards stand on a floor of two boards. The rod runs below its surface, in the gap between them.
    const under = dims.rodRoom - t, tabs = [0.2, 0.8].map(k => [dims.innerD * k - 1.6 * t, dims.innerD * k + 1.6 * t]);
    for (const side of [-1, 1]) {
      const cx = boxW / 2 + side * (dims.rodGap + dims.floorW) / 2;
      out.push(woodBoard('floor', 'Drawer floor, beside the rod', dims.floorW, dims.innerD - 0.4, { o: [x + cx - dims.floorW / 2, y0 + t + 0.2, z + t + under], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }, { group: 'drawer' }));
      if (!under) continue;
      const rail = woodBoard('rail', 'Rail under the drawer floor', dims.innerD, under + t - 0.5, { o: [x + cx - t / 2, y0 + t, z + 0.5], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, { group: 'drawerEnd' });
      let from = -1; for (const [a, b] of [...tabs, [dims.innerD + 1, 0]]) { rail.cuts.push([from, -1, a, t - 0.5]); from = b; }
      for (const [a, b] of tabs) bottom.cuts.push([cx - t / 2 - g / 2, t + a - g / 2, cx + t / 2 + g / 2, t + b + g / 2]);
      out.push(rail);
    }
  }
  out.push(bottom);
  for (const right of [false, true]) {
    const side = woodBoard('drawer-side', 'Drawer side', boxD, boxH, { o: [x + (right ? boxW - t : 0), y0, z], u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, { group: 'drawer', mirror: right });
    side.cuts.push([-1, -1, t, t], [boxD - t, -1, boxD + 1, t]);
    woodEdge(lengthTabs, g, () => {}, (a, b) => { side.cuts.push([a, -1, b, t]); });
    woodEdge(heightTabs, g, (a, b) => { side.cuts.push([-1, a, t, b], [boxD - t, a, boxD + 1, b]); }, () => {});
    out.push(side);
  }
  for (const rear of [false, true]) {
    const end = woodBoard('drawer-end', w.front === 'brass' ? rear ? 'Drawer back' : 'Drawer inner front' : 'Drawer inner front and back', boxW, boxH, { o: [x, y0 + (rear ? boxD - t : 0), z], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, { group: 'drawerEnd', mirror: !rear });
    end.cuts.push([-1, -1, t, t], [boxW - t, -1, boxW + 1, t]);
    woodEdge(widthTabs, g, () => {}, (a, b) => { end.cuts.push([a, -1, b, t]); });
    woodEdge(heightTabs, g, () => {}, (a, b) => { const top = b > boxH - 1e-6 ? b + 1 : b; end.cuts.push([-1, a, t, top], [boxW - t, a, boxW + 1, top]); });
    if (w.rod) end.holes.push([boxW / 2, dims.rodZ, w.rodDiameter + 0.3]);
    if (!rear && w.front === 'brass' && woodPullInBox(d, dims)) for (const hole of woodPullHoles(d, dims)) end.holes.push([hole.x, hole.z + w.drawerGap, w.pullHole]);
    out.push(end);
  }
  const front = woodBoard('front', 'Drawer front', frontW, frontH, { o: [x, y0 - t, z + w.drawerGap], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, { group: 'front', plain: true });
  if (w.front === 'brass') for (const hole of woodPullHoles(d, dims)) front.holes.push([hole.x, hole.z, w.pullHole]);
  if (w.rod) front.holes.push([frontW / 2, dims.rodZ - w.drawerGap, w.rodDiameter + 0.3]);
  out.push(front);
  return out;
}
const woodPullHoles = (d, dims) => [-1, 1].map(side => ({ x: dims.frontW / 2 + side * d.wood.pullSpacing / 2, z: d.wood.pullHeight }));
// the screws also pass through the inner front when they are below its rim and above the bottom
const woodPullInBox = (d, dims) => { const z = d.wood.pullHeight + d.wood.drawerGap, r = d.wood.pullHole / 2; return z - r > dims.t + 1 && z + r < dims.boxH - 2 && dims.frontW / 2 - d.wood.pullSpacing / 2 - r > dims.t + 1; };
// ---- the printed label holder with its pull, glued to a drawer front ----
function woodHolder(d, dims) {
  const labelW = d.labelWidth + 2 * d.labelClearX, labelH = d.labelHeight + d.labelClearY, rail = 2, back = 1.6, gap = 2.4, lip = 1.6, over = 3, pull = 6, reach = 16;
  const width = labelW + 2 * rail, height = pull + rail + labelH;
  const z = Math.max((dims.frontH - height) / 2, d.wood.rod ? woodKnob(d, dims).top + 1 : 0);
  return { labelW, labelH, rail, back, gap, lip, over, pull, reach, width, height, z, fits: width <= dims.frontW && z + height <= dims.frontH - 0.5 };
}
// in print position: the back on the bed, x to the right, y up the front of the drawer
async function woodHolderMesh(d, dims) {
  const h = woodHolder(d, dims), engine = await drawerManifold(), pieces = [], x = h.width / 2, deep = h.back + h.gap, base = h.pull;
  const box = (x0, y0, z0, x1, y1, z1) => { const cube = engine.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]); pieces.push(cube.translate([x0, y0, z0])); cube.delete(); };
  let solid;
  try {
    box(-x, 0, 0, x, h.height, h.back);
    for (const side of [-1, 1]) {
      const outer = side * x, inner = side * (x - h.rail), lip = side * (x - h.rail - h.over);
      box(Math.min(outer, inner), base, 0, Math.max(outer, inner), h.height, deep);
      box(Math.min(outer, lip), base, deep, Math.max(outer, lip), h.height, deep + h.lip);
    }
    box(-x, base, 0, x, base + h.rail, deep); box(-x, base, deep, x, base + h.rail + h.over, deep + h.lip);
    const half = Math.min(31.5, x); box(-half, 0, 0, half, h.pull, h.reach); box(-half, 0, h.reach - 3, half, h.pull + 4, h.reach);
    solid = engine.Manifold.union(pieces);
    if (solid.status() !== 'NoError') throw new Error('The label holder could not be built.');
    const mesh = solid.getMesh();
    return { key: 'wood-holder', name: 'Label holder and pull', slot: d.handleSlot, pos: new Float32Array(mesh.vertProperties), idx: new Uint32Array(mesh.triVerts) };
  } finally { pieces.forEach(p => p.delete()); if (solid) solid.delete(); }
}
// ---- printed parts for the rod: a knob on its front end, and holders that clip onto it from above ----
const woodKnob = (d, dims) => { const radius = Math.max(8, d.wood.rodDiameter / 2 + 4); return { radius, length: 14, depth: 8, top: dims.rodZ - d.wood.drawerGap + radius }; };
const WOOD_HOLDER = { plate: 2, base: 2, lip: 1.6, height: 35, lipHeight: 6, clip: 14, wall: 2.4 };
async function woodPrinted(key, name, slot, build) {
  const { Manifold } = await drawerManifold(), made = [], keep = part => { made.push(part); return part; };
  const box = (x0, y0, z0, x1, y1, z1) => keep(keep(Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
  const rod = (radius, z0, z1) => keep(keep(Manifold.cylinder(z1 - z0, radius, radius, 64)).translate([0, 0, z0]));
  try {
    const solid = build({ box, rod, union: parts => keep(Manifold.union(parts)), cut: (a, b) => keep(a.subtract(b)) });
    if (solid.status() !== 'NoError') throw new Error(`${name} could not be built.`);
    const mesh = solid.getMesh();
    return { key, name, slot, pos: new Float32Array(mesh.vertProperties), idx: new Uint32Array(mesh.triVerts) };
  } finally { made.forEach(part => part.delete()); }
}
const woodKnobMesh = (d, dims) => { const k = woodKnob(d, dims); return woodPrinted('wood-knob', 'Rod knob', d.handleSlot, ({ rod, cut }) => cut(rod(k.radius, 0, k.length), rod(d.wood.rodDiameter / 2 + 0.1, k.length - k.depth, k.length + 1))); };
// In print position: x across the drawer, y up from the middle of the rod, z along the rod. The slot for the card
// stands on the clip, and the clip is open at the bottom so that it snaps over the rod between the cards.
function woodClipMesh(d, dims) {
  const h = WOOD_HOLDER, r = d.wood.rodDiameter / 2, outer = r + h.wall, half = dims.cardW / 2 - 3, cards = dims.t + dims.rodRoom - dims.rodZ, y0 = cards + 0.4, deep = h.plate + d.wood.holderGap + h.lip;
  return woodPrinted('wood-clip', 'Clip-on holder', d.drawerSlot, ({ box, rod, union, cut }) => {
    const clip = cut(union([rod(outer, 0, h.clip), box(-outer, 0, 0, outer, cards - 0.2, h.clip)]), union([rod(r + 0.15, -1, h.clip + 1), box(-0.8 * r, -outer - 1, -1, 0.8 * r, 0, h.clip + 1)]));
    return union([clip, box(-outer, cards - 1, 0, outer, y0 + 1, deep), box(-half, y0, 0, half, y0 + h.base, deep), box(-half, y0, 0, half, y0 + h.height, h.plate), box(-half, y0, deep - h.lip, half, y0 + h.base + h.lipHeight, deep)]);
  });
}
// a printed part in place in the drawer: `o` is the middle of the rod at the front face of the part
function woodPlaced(mesh, o, into) {
  const start = into.pos.length / 3;
  for (let i = 0; i < mesh.pos.length; i += 3) into.pos.push(o[0] + mesh.pos[i], o[1] - mesh.pos[i + 2], o[2] + mesh.pos[i + 1]);
  for (const i of mesh.idx) into.idx.push(start + i);
}
// ---- the whole cabinet ----
function woodBoards(d, open = 0) {
  const w = d.wood, dims = woodDimensions(d), units = [], boards = [];
  let z = 0, drawer = 0;
  dims.grid.rows.forEach((m, r) => {
    let x = 0;
    dims.grid.cols.forEach((n, c) => {
      const joins = { below: r > 0, above: r < dims.grid.rows.length - 1, left: c > 0 && woodBoltsFit(dims, w), right: c < dims.grid.cols.length - 1 && woodBoltsFit(dims, w) };
      const unit = { x, z, n, m, w: dims.across(n), h: dims.high(m), boards: woodUnitBoards(d, dims, n, m, x, z, joins) };
      units.push(unit); boards.push(...unit.boards);
      for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
        // the drawer in the lower left corner is shown open
        boards.push(...woodDrawerBoards(d, dims, x + dims.t + j * (dims.openW + dims.t) + w.drawerGap, z + dims.t + i * (dims.openH + dims.t), drawer++ === 0 ? open : 0));
      }
      x += unit.w;
    });
    z += dims.high(m);
  });
  for (const board of boards) finishWoodBoard(board, w);
  return { dims, units, boards };
}
// Different boards with their numbers and how many of each to cut, over all cubes.
function woodPieces(built) {
  const pieces = new Map();
  for (const board of built.boards) {
    const key = board.name + '|' + JSON.stringify(gExPolys(board.paths).map(p => [p.outer, ...p.holes].map(ring => { const text = ring.map(q => q.map(v => v.toFixed(2)).join(',')), at = text.indexOf(text.slice().sort()[0]); return text.slice(at).concat(text.slice(0, at)).join(' '); }).sort()));
    if (!pieces.has(key)) pieces.set(key, { name: board.name, kind: board.kind, plain: board.plain, w: board.w, h: board.h, paths: board.paths, circles: board.circles, quantity: 0 });
    const piece = pieces.get(key); piece.quantity += built.dims.cubes; board.piece = piece;
  }
  const order = ['bottom', 'shelf', 'top', 'side', 'back', 'divider', 'strip', 'peg', 'pin', 'drawer-bottom', 'drawer-side', 'drawer-end', 'rail', 'floor', 'front'];
  const list = [...pieces.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || natCmp(a.name, b.name));
  list.forEach((piece, i) => { piece.number = i + 1; });
  return list;
}
// Units that are built from the same boards share a letter.
function woodUnitTypes(built) {
  const types = new Map();
  for (const unit of built.units) {
    const counts = new Map(); for (const board of unit.boards) counts.set(board.piece.number, (counts.get(board.piece.number) || 0) + 1);
    const key = JSON.stringify([...counts].sort((a, b) => a[0] - b[0]));
    if (!types.has(key)) types.set(key, { letter: '', counts: JSON.parse(key), n: unit.n, m: unit.m, quantity: 0, unit });
    const type = types.get(key); type.quantity += built.dims.cubes; unit.type = type;
  }
  [...types.values()].forEach((type, i) => { type.letter = i < 26 ? String.fromCharCode(65 + i) : 'A' + (i - 25); });
  return [...types.values()];
}
// ---- sheets: pieces packed onto the largest piece the machine can cut ----
function packWoodSheet(pieces, width, height, gap) {
  let free = [{ x: 0, y: 0, w: width + gap, h: height + gap }];
  const placed = [], left = new Map(pieces.map(p => [p, p.left]));
  for (const piece of pieces) while (left.get(piece) > 0) {
    let best = null;
    for (const f of free) for (const turn of piece.turns) {
      const w = (turn ? piece.h : piece.w) + gap, h = (turn ? piece.w : piece.h) + gap;
      if (w > f.w + 1e-6 || h > f.h + 1e-6) continue;
      const score = Math.min(f.w - w, f.h - h);
      if (!best || score < best.score - 1e-6) best = { x: f.x, y: f.y, w, h, turn, score };
    }
    if (!best) break;
    placed.push({ piece, x: best.x, y: best.y, turn: best.turn }); left.set(piece, left.get(piece) - 1);
    const next = [];
    for (const f of free) {
      if (best.x >= f.x + f.w - 1e-6 || best.x + best.w <= f.x + 1e-6 || best.y >= f.y + f.h - 1e-6 || best.y + best.h <= f.y + 1e-6) { next.push(f); continue; }
      if (best.x > f.x + 1e-6) next.push({ x: f.x, y: f.y, w: best.x - f.x, h: f.h });
      if (best.x + best.w < f.x + f.w - 1e-6) next.push({ x: best.x + best.w, y: f.y, w: f.x + f.w - best.x - best.w, h: f.h });
      if (best.y > f.y + 1e-6) next.push({ x: f.x, y: f.y, w: f.w, h: best.y - f.y });
      if (best.y + best.h < f.y + f.h - 1e-6) next.push({ x: f.x, y: best.y + best.h, w: f.w, h: f.y + f.h - best.y - best.h });
    }
    free = next.filter((a, i) => !next.some((b, j) => i !== j && a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6 && (j < i || a.w < b.w - 1e-6 || a.h < b.h - 1e-6)));
  }
  return placed;
}
function woodSheets(pieces, w) {
  const gap = woodSpacing(w), width = w.areaWidth - 2 * WOOD_EDGE, height = w.areaHeight - 2 * WOOD_EDGE, sheets = [];
  const list = pieces.map(piece => ({ piece, w: piece.w, h: piece.h, left: piece.quantity,
    // fronts all lie the same way, so that the grain matches
    turns: piece.kind !== 'front' ? [false, true] : [piece.h > height] })).sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
  while (list.some(p => p.left)) {
    const placed = packWoodSheet(list.filter(p => p.left), width, height, gap);
    if (!placed.length) throw new Error('A board does not fit the largest piece you can cut.');
    const used = new Map(); for (const p of placed) used.set(p.piece, (used.get(p.piece) || 0) + 1);
    // the same sheet again for as long as the pieces last
    const copies = Math.min(...[...used].map(([p, count]) => Math.floor(p.left / count)));
    for (const [p, count] of used) p.left -= count * copies;
    sheets.push({ copies, width: w.areaWidth, height: w.areaHeight, placed: placed.map(p => ({ piece: p.piece.piece, x: p.x + WOOD_EDGE, y: p.y + WOOD_EDGE, turn: p.turn })) });
  }
  return sheets;
}
const woodSpacing = w => w.tool === 'router' ? Math.max(Number(w.spacing), w.bit * 1.5) : Number(w.spacing);
// digits drawn with straight strokes, for engraving
const WOOD_DIGITS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const WOOD_STROKES = { a: [0, 2, 1, 2], b: [1, 1, 1, 2], c: [1, 0, 1, 1], d: [0, 0, 1, 0], e: [0, 0, 0, 1], f: [0, 1, 0, 2], g: [0, 1, 1, 1] };
function woodDigits(number, x, y, size = 6) {
  const s = size / 2;
  return [...String(number)].flatMap((digit, i) => [...WOOD_DIGITS[digit]].map(k => WOOD_STROKES[k]).map(([a, b, c, e]) => [[x + a * s + i * s * 1.7, y + b * s], [x + c * s + i * s * 1.7, y + e * s]]));
}
// a clear place on the board for its number
function woodNumberLines(piece) {
  if (piece.plain) return [];
  const size = 6, w = String(piece.number).length * size * 0.85 + 2, h = size + 2;
  for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.5], [0.5, 0.3], [0.7, 0.5], [0.5, 0.7], [0.25, 0.25], [0.75, 0.75], [0.2, 0.5], [0.85, 0.5]]) {
    const x = piece.w * fx - w / 2, y = piece.h * fy - h / 2;
    if (!gTotalArea(gDiff([woodRect(x - 1, y - 1, x + w + 1, y + h + 1)], piece.paths))) return woodDigits(piece.number, x + 1, y + 1, size);
  }
  return [];
}
// The cuts of one sheet in millimetres, y up: closed outlines, round holes and engraved lines.
function woodSheetCuts(sheet, numbers) {
  const outside = [], inside = [], circles = [], engrave = [];
  for (const { piece, x, y, turn } of sheet.placed) {
    const at = ([a, b]) => turn ? [x + piece.h - b, y + a] : [x + a, y + b];
    for (const poly of gExPolys(piece.paths)) {
      outside.push(poly.outer.map(at));
      for (const hole of poly.holes) {
        const round = piece.circles.find(c => hole.length > 20 && hole.every(([a, b]) => Math.abs(Math.hypot(a - c.x, b - c.y) - c.d / 2) < 0.02));
        if (round) circles.push({ at: at([round.x, round.y]), d: round.d }); else inside.push(hole.map(at));
      }
    }
    if (numbers) for (const line of woodNumberLines(piece)) engrave.push(line.map(at));
  }
  return { width: sheet.width, height: sheet.height, outside, inside, circles, engrave };
}
const WOOD_LAYERS = [['engrave', 'ENGRAVE', 5, '#0000ff'], ['inside', 'CUT_INSIDE', 1, '#ff0000'], ['outside', 'CUT_OUTSIDE', 3, '#00a000']];
function woodDXF(cuts) {
  const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', '3'];
  for (const [, name, color] of WOOD_LAYERS) o.push('0', 'LAYER', '2', name, '70', '0', '62', String(color), '6', 'CONTINUOUS');
  o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const ring = (points, layer) => { o.push('0', 'POLYLINE', '8', layer, '66', '1', '70', '1'); for (const [x, y] of points) o.push('0', 'VERTEX', '8', layer, '10', f6(x), '20', f6(y), '30', '0'); o.push('0', 'SEQEND', '8', layer); };
  for (const [[x, y], [x2, y2]] of cuts.engrave) o.push('0', 'LINE', '8', 'ENGRAVE', '10', f6(x), '20', f6(y), '11', f6(x2), '21', f6(y2));
  for (const c of cuts.circles) o.push('0', 'CIRCLE', '8', 'CUT_INSIDE', '10', f6(c.at[0]), '20', f6(c.at[1]), '40', f6(c.d / 2));
  for (const points of cuts.inside) ring(points, 'CUT_INSIDE');
  for (const points of cuts.outside) ring(points, 'CUT_OUTSIDE');
  o.push('0', 'ENDSEC', '0', 'EOF');
  return o.join('\n') + '\n';
}
function woodSVG(cuts) {
  const y = v => f6(cuts.height - v), ring = points => `<path d="M${points.map(p => `${f6(p[0])} ${y(p[1])}`).join('L')}Z"/>`;
  const layer = { engrave: cuts.engrave.map(([a, b]) => `<path d="M${f6(a[0])} ${y(a[1])}L${f6(b[0])} ${y(b[1])}"/>`),
    inside: cuts.circles.map(c => `<circle cx="${f6(c.at[0])}" cy="${y(c.at[1])}" r="${f6(c.d / 2)}"/>`).concat(cuts.inside.map(ring)), outside: cuts.outside.map(ring) };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f6(cuts.width)}mm" height="${f6(cuts.height)}mm" viewBox="0 0 ${f6(cuts.width)} ${f6(cuts.height)}">${WOOD_LAYERS.map(([key, name, , color]) => `<g id="${name}" fill="none" stroke="${color}" stroke-width="0.1">${layer[key].join('')}</g>`).join('')}</svg>\n`;
}
// Slots of rising width and a tab, to find the joint gap that suits the wood and the machine.
const WOOD_TEST_GAPS = [0, 0.1, 0.2, 0.3, 0.4];
function woodTestPiece(d) {
  const w = d.wood, t = Number(w.thickness), step = t + 12, W = WOOD_TEST_GAPS.length * step + 12, tab = 20;
  const plate = woodBoard('test', 'Test plate', W, tab + 28, null), tongue = woodBoard('test', 'Test tab', tab + 16, 30 + t, null, { plain: true });
  WOOD_TEST_GAPS.forEach((gap, i) => { const x = 12 + i * step; plate.cuts.push([x - gap / 2, 18 - gap / 2, x + t + gap / 2, 18 + tab + gap / 2]); });
  tongue.cuts.push([-1, 30, 8, 31 + t], [tab + 8, 30, tab + 17, 31 + t]);
  for (const board of [plate, tongue]) finishWoodBoard(board, w);
  const sheet = { width: Math.ceil(W + tab + 16 + 3 * WOOD_EDGE + woodSpacing(w)), height: Math.ceil(Math.max(plate.h, tongue.h) + 2 * WOOD_EDGE), placed: [{ piece: plate, x: WOOD_EDGE, y: WOOD_EDGE }, { piece: tongue, x: WOOD_EDGE + W + woodSpacing(w), y: WOOD_EDGE }] };
  const cuts = woodSheetCuts(sheet, false);
  WOOD_TEST_GAPS.forEach((_, i) => cuts.engrave.push(...woodDigits(i + 1, WOOD_EDGE + 12 + i * step + t / 2 - 1.5, WOOD_EDGE + 6)));
  return cuts;
}
// ---- 3D preview ----
function woodBoardMesh(board, into) {
  const { o, u, v, n } = board.frame, t = into.t, W = welder();
  slabSolid(W, { paths: board.paths, z0: 0, z1: t });
  const handed = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
  const flip = (handed < 0) !== board.mirror, start = into.pos.length / 3;
  for (let i = 0; i < W.pos.length; i += 3) {
    const x = board.mirror ? board.w - W.pos[i] : W.pos[i], y = W.pos[i + 1], z = W.pos[i + 2];
    for (let k = 0; k < 3; k++) into.pos.push(o[k] + u[k] * x + v[k] * y + n[k] * z);
  }
  for (let i = 0; i < W.idx.length; i += 3) into.idx.push(start + W.idx[i], start + W.idx[i + (flip ? 2 : 1)], start + W.idx[i + (flip ? 1 : 2)]);
}
const WOOD_GROUPS = { flat: 'Tops, bottoms and shelves', upright: 'Sides and uprights', back: 'Backs', drawer: 'Drawer sides', drawerEnd: 'Drawer bottoms and ends', front: 'Drawer fronts', small: 'Strips, pegs and pins' };
async function buildWoodCabinet(doc) {
  const d = doc.drawers, w = d.wood, open = w.pegs ? Math.min(140, woodSlot(woodDimensions(d)).travel) : 140;
  const built = woodBoards(d, open), { dims } = built, model = { kind: 'wood', parts: [], meshes: [], warnings: woodWarnings(d, dims), info: {}, built };
  const add = (key, name, color, pos, idx, role = 'wood') => { model.parts.push({ key, name, slot: 1, color, role }); model.meshes.push({ key, name, slot: 1, color, role, pos: Float32Array.from(pos), idx: Uint32Array.from(idx) }); };
  for (const [group, name] of Object.entries(WOOD_GROUPS)) {
    const into = { pos: [], idx: [], t: dims.t }; for (const board of built.boards) if (board.group === group) woodBoardMesh(board, into);
    if (into.idx.length) add('wood-' + group, name, WOOD_COLORS[group], into.pos, into.idx);
  }
  const fronts = built.boards.filter(board => board.kind === 'front');
  if (w.front === 'printed' && woodHolder(d, dims).fits) {
    const holder = await woodHolderMesh(d, dims), z0 = woodHolder(d, dims).z, pos = [], idx = [];
    for (const { frame: { o } } of fronts) {
      const start = pos.length / 3;
      for (let i = 0; i < holder.pos.length; i += 3) pos.push(o[0] + dims.frontW / 2 + holder.pos[i], o[1] - holder.pos[i + 2], o[2] + z0 + holder.pos[i + 1]);
      for (const i of holder.idx) idx.push(start + i);
    }
    add('wood-holder', 'Printed holders and pulls', slotColor(d.handleSlot), pos, idx);
    const h = woodHolder(d, dims), cards = { pos: [], idx: [] };
    for (const { frame: { o } } of fronts) { const m = drawerBox('', '', 1, o[0] + (dims.frontW - d.labelWidth) / 2, o[1] - h.back - h.gap + 0.4, o[2] + z0 + h.pull + h.rail, o[0] + (dims.frontW + d.labelWidth) / 2, o[1] - h.back - 0.3, o[2] + z0 + h.pull + h.rail + d.labelHeight), start = cards.pos.length / 3; cards.pos.push(...m.pos); for (const i of m.idx) cards.idx.push(start + i); }
    add('wood-label', 'Labels (example)', WOOD_COLORS.cards, cards.pos, cards.idx);
  } else if (w.front === 'brass') {
    const pos = [], idx = [], box = (...b) => { const m = drawerBox('', '', 1, ...b), start = pos.length / 3; pos.push(...m.pos); for (const i of m.idx) idx.push(start + i); };
    for (const { frame: { o } } of fronts) {
      const c = o[0] + dims.frontW / 2, z = o[2] + w.pullHeight, half = w.pullSpacing / 2;
      box(c - half - 4, o[1] - 2, z - 5, c + half + 4, o[1], z + 5); box(c - half, o[1] - 14, z - 5, c + half, o[1] - 11, z + 3); for (const s of [-1, 1]) box(c + s * half - 2, o[1] - 12, z - 4, c + s * half + 2, o[1] - 1, z + 2);
    }
    add('wood-pull', 'Bought pulls (example)', WOOD_COLORS.metal, pos, idx);
  }
  // a block of cards in the open drawer
  const x = dims.t + w.drawerGap + dims.t + w.cardRoom, y = 2 * dims.t - open, z = dims.t * 2 + dims.rodRoom, cards = { pos: [], idx: [] };
  const block = (...b) => { const m = drawerBox('', '', 1, ...b), start = cards.pos.length / 3; cards.pos.push(...m.pos); for (const i of m.idx) cards.idx.push(start + i); };
  if (!w.rod) block(x, y + 2, z, x + dims.cardW, y + dims.innerD * 0.8, z + dims.cardH);
  else {
    // the rod of every drawer, and holders with taller guide cards between the cards of the open one
    const rods = { pos: [], idx: [] }, knobs = { pos: [], idx: [] }, clips = { pos: [], idx: [] }, knob = await woodKnobMesh(d, dims), clip = await woodClipMesh(d, dims);
    const bar = await woodPrinted('', '', 1, ({ rod }) => rod(w.rodDiameter / 2, 0, dims.rodLength)), k = woodKnob(d, dims);
    for (const { frame: { o } } of fronts) {
      const middle = [o[0] + dims.frontW / 2, 0, o[2] + dims.rodZ - w.drawerGap];
      woodPlaced(bar, [middle[0], o[1] - k.depth + dims.rodLength, middle[2]], rods);
      // the knob is printed with its hole up, and the hole faces the drawer: turn it around
      const start = knobs.pos.length / 3;
      for (let i = 0; i < knob.pos.length; i += 3) knobs.pos.push(middle[0] + knob.pos[i], o[1] - k.length + knob.pos[i + 2], middle[2] + knob.pos[i + 1]);
      for (let i = 0; i < knob.idx.length; i += 3) knobs.idx.push(start + knob.idx[i], start + knob.idx[i + 2], start + knob.idx[i + 1]);
    }
    const shown = Math.min(w.holders, 4), step = dims.innerD * 0.8 / Math.max(1, shown), deep = WOOD_HOLDER.plate + w.holderGap + WOOD_HOLDER.lip;
    for (let i = 0; i < shown; i++) {
      const at = y + 2 + Math.max(0, WOOD_HOLDER.clip - deep) + i * step, top = z + 0.4 + WOOD_HOLDER.base;
      woodPlaced(clip, [x + dims.cardW / 2, at + deep, dims.t + dims.rodZ], clips);
      block(x, at + WOOD_HOLDER.lip + 0.2, top, x + dims.cardW, at + WOOD_HOLDER.lip + w.holderGap - 0.2, top + dims.cardH + Math.min(10, w.above - 4));
      block(x, at + deep + 0.5, z, x + dims.cardW, at + step - 1, z + dims.cardH);
    }
    if (!shown) block(x, y + 2, z, x + dims.cardW, y + dims.innerD * 0.8, z + dims.cardH);
    add('wood-rod', 'Metal rods', WOOD_COLORS.metal, rods.pos, rods.idx); add('wood-knob', 'Rod knobs', slotColor(d.handleSlot), knobs.pos, knobs.idx);
    if (shown) add('wood-clip', 'Clip-on holders', slotColor(d.drawerSlot), clips.pos, clips.idx);
  }
  add('wood-cards', 'Cards (example)', WOOD_COLORS.cards, cards.pos, cards.idx);
  if (w.place === 'kallax') {
    const X = (dims.width - w.cubeWidth) / 2, s = 16;
    for (const box of [[X - s, 0, -s, X + w.cubeWidth + s, w.cubeDepth, 0], [X - s, 0, w.cubeHeight, X + w.cubeWidth + s, w.cubeDepth, w.cubeHeight + s], [X - s, 0, 0, X, w.cubeDepth, w.cubeHeight], [X + w.cubeWidth, 0, 0, X + w.cubeWidth + s, w.cubeDepth, w.cubeHeight]])
      model.meshes.push(Object.assign(drawerBox('preview-shelf', 'Shelf', 1, ...box), { role: 'shelf-preview' }));
  }
  return model;
}
function woodWarnings(d, dims) {
  const w = d.wood, out = [];
  if (w.front === 'printed') { const h = woodHolder(d, dims); if (!h.fits) out.push(`The printed label holder is ${r2(h.width)} x ${r2(h.height)} mm, and the drawer front is ${r2(dims.frontW)} x ${r2(dims.frontH)} mm${w.rod ? ', with the rod knob below the holder' : ''}. Choose a smaller label under Drawers, Label holder${w.rod ? ', or add space above the card' : ''}.`); }
  if (w.front === 'brass') {
    const r = w.pullHole / 2;
    if (w.pullSpacing / 2 + r + 3 > dims.frontW / 2 || w.pullHeight + r + 3 > dims.frontH) out.push(`The screw holes do not fit the ${r2(dims.frontW)} x ${r2(dims.frontH)} mm drawer front.`);
    else if (!woodPullInBox(d, dims)) out.push('The screws only pass through the drawer front, not through the board behind it. Glue the front well, or change the height of the screws.');
  }
  if (w.rod && w.front === 'brass' && w.pullHeight < woodKnob(d, dims).top + 6) out.push(`The pull is too close to the knob of the rod. Set the height of the screws to ${Math.ceil(woodKnob(d, dims).top + 6)} mm or more.`);
  if (dims.grid.cols.length > 1 && w.bolts && !woodBoltsFit(dims, w)) out.push('There is no room for bolts between the units. Add space above the card, or clamp and glue the units together.');
  if (w.strips && woodStrip(d, dims).width > w.drawerGap + dims.t + w.cardRoom) out.push('The strips that stop tipping reach over the cards. Add space beside the card.');
  if (w.place === 'free' && dims.height > 2 * dims.D) out.push('This cabinet is tall for its depth. Fix it to the wall so that open drawers cannot tip it over.');
  return out;
}
function woodCapacity(dims) {
  const count = each => Math.floor((dims.innerD * 0.8 - dims.holderRoom) / each) * dims.drawers, round = n => Math.round(n / 50) * 50 || n;
  return dims.cardW >= 76 || dims.cardH >= 100 ? `${round(count(1.6)).toLocaleString('en-US')} toploaders or ${round(count(0.6)).toLocaleString('en-US')} sleeved cards` : `${round(count(0.6)).toLocaleString('en-US')} sleeved cards`;
}
// ---- settings ----
function woodSections() {
  const d = L.drawers, w = d.wood, unit = 'drawers.wood.', field = (label, key, type = 'num') => pIn(label, unit + key, type), select = (label, key, list) => pSel(label, unit + key, list);
  let dims = null, problem = '';
  try { dims = woodDimensions(d); } catch (e) { problem = e.message; }
  const kallax = w.place === 'kallax', router = w.tool === 'router';
  const layout = dims ? `${dims.drawers} drawers, ${r2(dims.width)} x ${r2(dims.height)} x ${r2(dims.D)} mm` : problem;
  const units = dims ? `${dims.unitCount} (${dims.grid.cols.join(' + ')} wide, ${dims.grid.rows.join(' + ')} high)` : '';
  return [
    { key: 'layout', name: 'Size and layout', sum: layout,
      body: `${select('Where it stands', 'place', WOOD_PLACES)}${kallax ? `${field('Number of cubes', 'cubes', 'int')}${field('Inside width of the cube (mm)', 'cubeWidth')}${field('Inside height of the cube (mm)', 'cubeHeight')}${field('Inside depth of the cube (mm)', 'cubeDepth')}` : `${field('Drawers across', 'columns', 'int')}${field('Drawers high', 'rows', 'int')}`}${field('Cabinet depth (mm)', 'depth')}
        ${dims ? `${readOnlyRow(kallax ? 'Drawers in each cube' : 'Drawers', kallax ? `${dims.columns} across, ${dims.rows} high` : dims.drawers)}${readOnlyRow(kallax ? 'Size in each cube' : 'Outside size', `${r2(dims.width)} wide, ${r2(dims.height)} high, ${r2(dims.D)} mm deep`)}${readOnlyRow('Units to build', units)}${readOnlyRow('Holds about', woodCapacity(dims))}${readOnlyRow('Card size', `${r2(dims.cardW)} x ${r2(dims.cardH)} mm`)}` : ''}
        <div class="note">Forge builds the cabinet from units that are as large as your machine can cut. The units stack and are bolted together.</div>
        <div class="note">The card size and orientation come from Drawers, Card fit. The number of cards leaves a fifth of each drawer empty for flipping.</div>
        ${kallax ? '<div class="note">Measure your cube before cutting. IKEA does not publish its inside size.</div>' : ''}` },
    { key: 'wood', name: 'Wood and machine', sum: `${r2(w.thickness)} mm wood, ${optName(WOOD_TOOLS, w.tool).toLowerCase()}, pieces up to ${r2(w.areaWidth)} x ${r2(w.areaHeight)} mm`,
      body: `${field('Measured wood thickness (mm)', 'thickness')}${field('Joint gap (mm)', 'jointGap')}${select('Machine', 'tool', WOOD_TOOLS)}${router ? field('Bit diameter (mm)', 'bit') : ''}${field('Largest piece, width (mm)', 'areaWidth')}${field('Largest piece, height (mm)', 'areaHeight')}
        <div class="btnrow"><button class="btn small" type="button" data-act="exportWoodTest">Export test piece</button></div>
        <div class="note">Measure the wood in several places. Plywood is usually thinner than its name, and every joint depends on it.</div>
        <div class="note">Cut the test piece first. Its slots are ${WOOD_TEST_GAPS.map((gap, i) => `${i + 1}: ${gap}`).join(', ')} mm wider than the wood. Enter the gap of the slot that the tab slides into without force.</div>
        <div class="note">${router ? 'Router files have small round cuts in the inside corners, so that square tabs close.' : 'The files hold the true sizes. Turn on the kerf offset in your laser software so that the width of the cut does not make the pieces smaller.'}</div>`,
      more: `${field('Space between pieces (mm)', 'spacing')}${field('Engrave piece numbers', 'numbers', 'bool')}` },
    { key: 'drawers', name: 'Drawer fit', sum: `${r2(w.above)} mm above the card, ${r2(w.drawerGap)} mm around the drawer`,
      body: `${field('Space above the card (mm)', 'above')}${field('Space beside the card, each side (mm)', 'cardRoom')}${field('Gap around the drawer (mm)', 'drawerGap')}${field('Strips that stop tipping', 'strips', 'bool')}${field('Stop pegs', 'pegs', 'bool')}
        ${dims ? readOnlyRow('Inside of a drawer', `${r2(dims.innerW)} wide, ${r2(dims.innerD)} deep, ${r2(dims.wallH)} mm high`) + (w.pegs ? readOnlyRow('Opens', `${r2(woodSlot(dims).travel)} mm`) : '') : ''}
        <div class="note">The space above the card leaves room for label cards that stand taller than the cards.</div>
        <div class="note">A stop peg goes through the slot in the bottom of the empty drawer into the cabinet. Take it out to remove the drawer.</div>`,
      more: field('Bolt holes between units', 'bolts', 'bool') },
    { key: 'rod', name: 'Rod and clip-on holders', sum: w.rod ? `${r2(w.rodDiameter)} mm rod, ${w.holders} holders in each drawer` : 'Off',
      body: `${field('Metal rod in each drawer', 'rod', 'bool')}${w.rod ? `${field('Rod diameter (mm)', 'rodDiameter')}${field('Holders in each drawer', 'holders', 'int')}${field('Slot in the holder (mm)', 'holderGap')}${dims ? readOnlyRow('Rod length (mm)', dims.rodLength) + readOnlyRow('Added to the height of each drawer (mm)', r2(dims.rodRoom)) : ''}` : ''}
        <div class="note">As in a library card catalog, a rod runs from the front to the back of each drawer. Here it runs below the drawer floor, so cards and toploaders stand on a flat floor and need no holes. The holders reach the rod through a gap in the middle of the floor.</div>
        <div class="note">Print the holders and clip them onto the rod from above. Each holds one guide card, label card or toploader upright, and slides along the rod to keep the cards together. The slot is a little wider than what you put in it: 2.4 mm for a toploader, about 1 mm for a sleeved card.</div>
        <div class="note">Pull the rod out by its knob at the front of the drawer. Take it out before you add or remove the stop peg.</div>` },
    { key: 'front', name: 'Drawer fronts', sum: optName(WOOD_FRONTS, w.front),
      body: `${select('Front', 'front', WOOD_FRONTS)}${w.front === 'brass' ? `${field('Distance between the screws (mm)', 'pullSpacing')}${field('Screw hole (mm)', 'pullHole')}${field('Height of the screws (mm)', 'pullHeight')}` : ''}${dims ? readOnlyRow('Front size', `${r2(dims.frontW)} x ${r2(dims.frontH)} mm`) : ''}
        ${w.front === 'printed' ? '<div class="note">Print one holder for each drawer and glue it to the front. It takes the label size set under Drawers, Label holder. The labels are the ones you design under Labels.</div>' : w.front === 'brass' ? '<div class="note">Measure the pull from the center of one screw to the center of the other. The height is from the bottom edge of the front.</div>' : ''}` },
    { key: 'files', name: 'Plans and cut files', sum: 'PDF plan, DXF and SVG',
      body: `<div class="btnrow"><button class="btn" type="button" data-act="exportWood">Export plans and cut files</button></div>
        <div class="note">One zip file holds a PDF plan with every piece measured, a DXF and an SVG file for each sheet${w.front === 'printed' || w.rod ? ', and the parts to print' : ''}. Each file name says how many times to cut that sheet.</div>
        <div class="note">Cut the ENGRAVE layer lightly, then CUT_INSIDE, then CUT_OUTSIDE. Set speed, power or cutting depth in the software of your machine.</div>` }];
}
// Applies one setting. The printed drawers do not change.
function changeWoodSetting(input) {
  const key = input.dataset.p.split('.')[2], type = input.dataset.t, value = type === 'bool' ? input.checked : type === 'str' ? input.value : Number(input.value);
  if (['num', 'int'].includes(type) && (!input.value.trim() || !Number.isFinite(value) || (type === 'int' && !Number.isInteger(value)))) { flash(type === 'int' ? 'Enter a whole number.' : 'Enter a number.'); renderProps(); return; }
  const candidate = clone(L.kind === 'drawers' ? L.drawers : projectDesign('drawers').drawers);
  candidate.wood[key] = value;
  try { woodDimensions(candidate); } catch (e) { flash(e.message); renderProps(); return; }
  if (['place', 'columns', 'rows', 'rod'].includes(key)) V3.fitted = '';
  updateDrawerDesign(doc => { doc.drawers.wood = candidate.wood; });
}
// ---- the plan as PDF pages ----
function woodPlanPages(d, built, pieces, sheets, types, title) {
  const w = d.wood, { dims } = built, paper = DRAWING_PAPERS[drawingSettings().paper] || DRAWING_PAPERS.letter, width = paper[2], height = paper[1], margin = 12, pages = [];
  const page = name => { const p = { name, width, height, lines: [], texts: [{ x: margin, y: margin + 3, value: title, size: 9 }, { x: margin, y: margin + 11, value: name, size: 14 }] }; pages.push(p); return p; };
  const text = (p, x, y, value, size = 8) => p.texts.push({ x, y, value: String(value), size }), line = (p, ...l) => p.lines.push(l);
  const box = (p, x, y, a, b) => { line(p, x, y, x + a, y); line(p, x + a, y, x + a, y + b); line(p, x + a, y + b, x, y + b); line(p, x, y + b, x, y); };
  const rings = (p, paths, map) => { for (const poly of gExPolys(paths)) for (const ring of [poly.outer, ...poly.holes]) ring.forEach((q, i) => line(p, ...map(q), ...map(ring[(i + 1) % ring.length]))); };
  // summary and parts
  const area = pieces.reduce((s, q) => s + q.quantity * q.w * q.h, 0) / 1e6, total = sheets.reduce((s, q) => s + q.copies, 0);
  let p = page('Overview and pieces'), y = margin + 20;
  const facts = [`${dims.drawers} drawers${dims.cubes > 1 ? ` in ${dims.cubes} cubes` : ''}. Outside size${dims.cubes > 1 ? ' in each cube' : ''}: ${r2(dims.width)} wide x ${r2(dims.height)} high x ${r2(dims.D)} mm deep. Holds about ${woodCapacity(dims)}.`,
    `Wood: ${r2(dims.t)} mm thick, ${area.toFixed(2)} square meters of pieces. Cut from ${total} sheet${total === 1 ? '' : 's'} of ${r2(w.areaWidth)} x ${r2(w.areaHeight)} mm.`,
    `Joint gap ${r2(w.jointGap)} mm. ${w.tool === 'router' ? `Inside corners are cleared for a ${r2(w.bit)} mm bit.` : 'Inside corners are square, for a laser.'} Pieces are drawn as seen from inside the cabinet or drawer.`,
    'Cut the test piece first. In every file, cut ENGRAVE lightly, then CUT_INSIDE, then CUT_OUTSIDE.'];
  for (const fact of facts) { text(p, margin, y, fact); y += 5; }
  y += 4;
  const head = () => { for (const [x, name] of [[0, 'No.'], [14, 'Piece'], [110, 'Size (mm)'], [160, 'Quantity']]) text(p, margin + x, y, name); line(p, margin, y + 1.5, width - margin, y + 1.5); y += 6; };
  head();
  for (const piece of pieces) {
    if (y > height - margin - 4) { p = page('Pieces, continued'); y = margin + 20; head(); }
    text(p, margin, y, piece.number); text(p, margin + 14, y, piece.name); text(p, margin + 110, y, `${r2(piece.w)} x ${r2(piece.h)}`); text(p, margin + 160, y, piece.quantity); y += 5;
  }
  const hardware = [];
  const seams = (dims.grid.cols.length - 1) * dims.grid.rows.reduce((s, m) => s + m, 0) * dims.cubes;
  if (w.bolts && seams && woodBoltsFit(dims, w)) hardware.push(`${seams * 2} M4 bolts, ${Math.ceil((2 * dims.t + 4) / 2) * 2} mm long, with low heads and nuts, to join units side by side.`);
  if (w.front === 'printed' && woodHolder(d, dims).fits) hardware.push(`${dims.drawers} printed label holders with a pull (the .3mf file), glued to the drawer fronts.`);
  if (w.front === 'brass') hardware.push(`${dims.drawers} pulls with two screws ${r2(w.pullSpacing)} mm apart. The screws pass through ${woodPullInBox(d, dims) ? r2(2 * dims.t) : r2(dims.t)} mm of wood.`);
  if (w.rod) hardware.push(`${dims.drawers} round metal rods, ${r2(w.rodDiameter)} mm thick and ${dims.rodLength} mm long, with smooth ends.`, `${dims.drawers} printed knobs${w.holders ? ` and ${dims.drawers * w.holders} printed clip-on holders` : ''} (the .3mf files). Print the holders lying on their back, with supports under the lip.`);
  hardware.push('Wood glue, and wax for the surfaces that slide.');
  if (y + 8 + hardware.length * 5 > height - margin) { p = page('Other materials'); y = margin + 16; }
  y += 4; text(p, margin, y, 'You also need', 10); y += 6; for (const item of hardware) { text(p, margin, y, item); y += 5; }
  // unit map
  p = page('Where each unit goes');
  { const s = Math.min((width - 2 * margin - 90) / dims.width, (height - 2 * margin - 26) / dims.height), x0 = margin, y1 = height - margin - 6;
    for (const unit of built.units) { const x = x0 + unit.x * s, top = y1 - (unit.z + unit.h) * s; box(p, x, top, unit.w * s, unit.h * s);
      for (let i = 0; i < unit.m; i++) for (let j = 0; j < unit.n; j++) box(p, x + (dims.t + j * (dims.openW + dims.t) + w.drawerGap) * s, y1 - (unit.z + dims.t + i * (dims.openH + dims.t) + w.drawerGap + dims.frontH) * s, dims.frontW * s, dims.frontH * s);
      text(p, x + unit.w * s / 2 - 1.5, top + unit.h * s / 2 + 2, unit.type.letter, 14); }
    const tx = x0 + dims.width * s + 10; let ty = margin + 22; text(p, tx, ty, 'Seen from the front. Pieces in each unit:'); ty += 7;
    for (const type of types) { text(p, tx, ty, `Unit ${type.letter}: build ${type.quantity}`, 10); ty += 5; let row = '';
      for (const [number, count] of type.counts) { const item = `${count} x no. ${number}`; if (row.length + item.length > 44) { text(p, tx + 3, ty, row); ty += 4.5; row = ''; } row += (row ? ', ' : '') + item; } text(p, tx + 3, ty, row); ty += 8; } }
  // every piece with its measurements
  let cell = null;
  const cells = { w: (width - 2 * margin - 6) / 2, h: height - 2 * margin - 16 }, small = pieces.filter(q => Math.max(q.w, q.h) < 40), large = pieces.filter(q => !small.includes(q));
  const measured = (piece, x, top, W, H) => {
    text(p, x, top, `${piece.number}. ${piece.name}: ${r2(piece.w)} x ${r2(piece.h)} mm, cut ${piece.quantity}`, 9);
    const s = Math.min(1, (W - 34) / piece.w, (H - 30) / piece.h), X = x + 18, Y = top + 13 + piece.h * s, map = ([a, b]) => [X + a * s, Y - b * s];
    rings(p, piece.paths, map);
    // distances from the lower left corner: the outline below and to the left, holes above and to the right
    const polys = gExPolys(piece.paths), corners = ring => ring.length < 200 ? ring : [];
    const round = ring => ring.length > 20 && piece.circles.some(c => Math.abs(Math.hypot(ring[0][0] - c.x, ring[0][1] - c.y) - c.d / 2) < 0.02);
    const values = (points, axis) => [...new Set(points.map(q => q[axis].toFixed(1)))].map(Number).sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 0.3);
    const scale = (points, near) => {
      const last = [-99, -99], top = Y - piece.h * s, right = X + piece.w * s; let lastY = 1e9;
      for (const v of values(points, 0)) { const at = X + v * s, row = last.findIndex(l => at - l > 8); if (row < 0) continue; last[row] = at; const y = near ? Y + 1 : top - 1, k = near ? 1 : -1; line(p, at, y, at, y + k * 2); text(p, at - 2, y + k * (3.5 + row * 3) + (near ? 1.2 : 0), r2(v), 6); }
      for (const v of values(points, 1)) { const at = Y - v * s; if (lastY - at < 2.6) continue; lastY = at; const x = near ? X - 1 : right + 1; line(p, x, at, x + (near ? -3 : 3), at); text(p, near ? X - 13 : right + 5, at + 0.8, r2(v), 6); }
    };
    scale(polys.flatMap(poly => corners(poly.outer)), true);
    scale(polys.flatMap(poly => poly.holes.filter(ring => !round(ring)).flatMap(corners)).concat(piece.circles.map(c => [c.x, c.y])), false);
    for (const c of piece.circles) text(p, X + c.x * s + 2, Y - c.y * s - 2, `${r2(c.d)} dia.`, 6);
  };
  large.forEach((piece, i) => { if (i % 2 === 0) p = page('Pieces with their measurements'); measured(piece, margin + (i % 2) * (cells.w + 6), margin + 20, cells.w, cells.h); });
  if (large.length) for (const q of pages) if (q.name === 'Pieces with their measurements') text(q, margin, margin + 15.5, 'Distances in mm from the lower left corner of the piece. Below and to the left: the outline. Above and to the right: slots and holes.', 7);
  small.forEach((piece, i) => { if (i % 6 === 0) p = page('Small pieces'); measured(piece, margin + (i % 3) * 85, margin + 20 + Math.floor(i / 3) % 2 * 80, 80, 70); });
  // sheets
  sheets.forEach((sheet, i) => {
    cell = i % 2; if (!cell) p = page('Sheets to cut');
    const s = Math.min(cells.w / sheet.width, (cells.h - 10) / sheet.height), X = margin + cell * (cells.w + 6), Y = margin + 26 + sheet.height * s;
    text(p, X, margin + 21, `Sheet ${i + 1}: cut ${sheet.copies === 1 ? 'once' : `${sheet.copies} times`}`, 10); box(p, X, Y - sheet.height * s, sheet.width * s, sheet.height * s);
    const cuts = woodSheetCuts(sheet, false);
    for (const ring of [...cuts.outside, ...cuts.inside]) ring.forEach((q, k) => { const r = ring[(k + 1) % ring.length]; line(p, X + q[0] * s, Y - q[1] * s, X + r[0] * s, Y - r[1] * s); });
    for (const q of sheet.placed) text(p, X + (q.x + (q.turn ? q.piece.h : q.piece.w) / 2) * s - 1.5, Y - (q.y + (q.turn ? q.piece.w : q.piece.h) * 0.62) * s + 1, q.piece.number, 7);
  });
  return pages;
}
// Pieces pulled apart, seen from the upper right front, for the assembly pages.
function woodExploded(boards, t, spread) {
  const center = [0, 1, 2].map(k => { const list = boards.map(b => woodCenter(b, t)[k]); return (Math.min(...list) + Math.max(...list)) / 2; });
  const shapes = boards.map(board => {
    const { o, u, v, n } = board.frame, c = woodCenter(board, t), move = c.map((x, k) => (x - center[k]) * spread[k]);
    const at = (x, y, z) => { const X = board.mirror ? board.w - x : x; return o.map((q, k) => q + u[k] * X + v[k] * y + n[k] * z + move[k]); };
    return { board, at, near: n.map(q => q > 0 ? 1 : 0), depth: (c[0] + move[0]) * 0.55 - (c[1] + move[1]) * 0.7 + (c[2] + move[2]) * 0.45 };
  }).sort((a, b) => a.depth - b.depth);
  const flat = ([x, y, z]) => [x * 0.86 + y * 0.5, -(z * 0.87 + y * 0.42 - x * 0.24)], all = [], out = [], marks = [];
  const point = q => { const f = flat(q); all.push(f); return f.map(k => k.toFixed(2)).join(' '); };
  for (const { board, at } of shapes) {
    const n = board.frame.n, side = n[1] ? 0 : t, color = WOOD_COLORS[board.group], back = side ? 0 : t;
    const draw = z => gExPolys(board.paths).flatMap(poly => [poly.outer, ...poly.holes]).map(ring => 'M' + ring.map(([x, y]) => point(at(x, y, z))).join('L') + 'Z').join('');
    out.push(`<path d="${draw(back)}" fill="#8d6a3c" fill-rule="evenodd"/>`);
    for (const poly of gExPolys(board.paths)) poly.outer.forEach((q, i) => { const r = poly.outer[(i + 1) % poly.outer.length]; if (Math.hypot(q[0] - r[0], q[1] - r[1]) > 0.5) out.push(`<path d="M${[at(...q, back), at(...r, back), at(...r, side), at(...q, side)].map(point).join('L')}Z" fill="#a67c47" stroke="#5b4326" stroke-width="0.3"/>`); });
    out.push(`<path d="${draw(side)}" fill="${color}" fill-rule="evenodd" stroke="#3f2f1b" stroke-width="0.6"/>`);
    const [x, y] = flat(at(board.w / 2, board.h * (board.kind.includes('bottom') || board.group === 'flat' ? 0.25 : 0.55), side));
    marks.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#fff" stroke="#3f2f1b" stroke-width="0.8"/><text x="${x.toFixed(1)}" y="${(y + 3.8).toFixed(1)}" font-size="11" font-family="sans-serif" text-anchor="middle">${board.piece.number}</text>`);
  }
  const xs = all.map(q => q[0]), ys = all.map(q => q[1]), x0 = Math.min(...xs) - 12, y0 = Math.min(...ys) - 12, W = Math.max(...xs) - x0 + 12, H = Math.max(...ys) - y0 + 12;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * 1500 / Math.max(W, H))}" height="${Math.round(H * 1500 / Math.max(W, H))}" viewBox="${x0} ${y0} ${W} ${H}"><rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="#fff"/>${out.join('')}${marks.join('')}</svg>`, aspect: W / H };
}
const woodCenter = (board, t) => board.frame.o.map((q, k) => q + board.frame.u[k] * board.w / 2 + board.frame.v[k] * board.h / 2 + board.frame.n[k] * t / 2);
function woodAssemblyPages(d, built, types, title) {
  const w = d.wood, { dims } = built, paper = DRAWING_PAPERS[drawingSettings().paper] || DRAWING_PAPERS.letter, width = paper[2], height = paper[1], margin = 12;
  const page = (name, steps, picture) => {
    const room = { w: width - 2 * margin - 92, h: height - 2 * margin - 18 }, wide = Math.min(room.w, room.h * picture.aspect);
    return { name, width, height, lines: [], image: { x: margin, y: margin + 17, w: wide, h: wide / picture.aspect, png: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(picture.svg) },
      texts: [{ x: margin, y: margin + 3, value: title, size: 9 }, { x: margin, y: margin + 11, value: name, size: 14 }, ...woodSteps(steps, 50).map((value, i) => ({ x: width - margin - 86, y: margin + 22 + i * 4.8, value, size: 8 }))] };
  };
  const unit = types[0].unit, boards = unit.boards.filter(b => !['peg', 'pin'].includes(b.kind));
  const number = kind => { const found = built.boards.find(b => b.kind === kind); return found ? found.piece.number : 0; };
  const drawer = woodDrawerBoards(d, dims, 0, 0).map(b => finishWoodBoard(b, w)); for (const b of drawer) b.piece = built.boards.find(q => q.kind === b.kind && q.name === b.name).piece;
  return [
    page(`Build a unit (unit ${types[0].letter})`, ['Sand the edges lightly and try everything without glue first.', ...(w.numbers ? ['Engraved numbers face the inside.'] : []),
      ...(w.strips ? [`Glue the strips (no. ${number('strip')}) to both walls of every opening, before the unit is closed. The space from the floor of the opening to the lower edge of the strip is ${r2(dims.boxH + 1)} mm. The strip starts ${r2(dims.t + 2)} mm behind the front edge.`] : []),
      `Glue the sides${dims.grid.cols[0] > 1 ? ', uprights' : ''}${dims.grid.rows[0] > 1 ? ' and shelves' : ''} into the bottom.`.replace('sides, uprights into', 'sides and uprights into'), 'Glue the back in place. It keeps the unit square.', 'Add the top, check that both diagonals are equal, and clamp until dry.',
      ...(built.units.length > 1 ? [`${number('pin') ? `Glue the pins (no. ${number('pin')}) into the square holes in the top of the lower units and stack the units on them` : 'Put the units side by side'}${dims.grid.cols.length > 1 && w.bolts && woodBoltsFit(dims, w) ? '. Bolt neighboring units together through the round holes' : ''}.`] : [])], woodExploded(boards, dims.t, [0.7, 0.6, dims.high(unit.m) < 200 ? 1.5 : 0.7])),
    page('Build a drawer', [...(w.rod && number('rail') ? [`Glue the two rails (no. ${number('rail')}) upright into the slots in the bottom.`] : []), 'Glue the two sides and the two ends to the bottom. Check that the box is square.',
      ...(w.rod ? [`Glue the two floor boards (no. ${number('floor')}) ${number('rail') ? 'onto the rails' : 'to the bottom'}, against the sides. The gap between them stays open for the rod.`] : []), `Glue the front (no. ${number('front')}) to the box. Its sides line up with the box, and its lower edge is ${r2(w.drawerGap)} mm above the bottom of the box.`,
      ...(w.front === 'printed' ? [`Glue the printed label holder to the front, centered, with its lower edge ${r2(woodHolder(d, dims).z)} mm above the lower edge of the front.`] : w.front === 'brass' ? ['Screw the pull to the front.'] : []),
      'Wax the bottom and the upper edges of the sides.', 'Slide the empty drawer in.',
      ...(w.pegs ? [`Put a stop peg (no. ${number('peg')}) through the slot in the drawer into the square hole below it. Its wide head stays in the slot. Do not glue it. The drawer now opens ${r2(woodSlot(dims).travel)} mm.`] : []),
      ...(w.rod ? ['Push the knob onto one end of the rod. Slide the rod through the hole in the front until it sits in the back.', ...(w.holders ? ['Clip the holders onto the rod from above, with the slot facing the front.'] : [])] : []),
      'Fill the drawer partly first, open it fully and check that it does not tip.'], woodExploded(drawer, dims.t, [0.7, 0.5, 0.6]))];
}
function woodSteps(steps, width) {
  return steps.flatMap((step, i) => { const lines = []; let row = `${i + 1}. `; for (const word of step.split(' ')) { if ((row + word).length > width) { lines.push(row.trimEnd()); row = '    '; } row += word + ' '; } return [...lines, row.trimEnd(), '']; });
}
// ---- export ----
async function woodPackage(doc) {
  const d = doc.drawers, w = d.wood, built = woodBoards(d), pieces = woodPieces(built), types = woodUnitTypes(built), sheets = woodSheets(pieces, w), title = labelTitle(doc) + ', wooden cabinet';
  const pages = woodPlanPages(d, built, pieces, sheets, types, title); pages.splice(1, 0, ...woodAssemblyPages(d, built, types, title));
  pages.forEach((page, i) => page.texts.push({ x: page.width - 42, y: page.height - 6, value: `Page ${i + 1} of ${pages.length}`, size: 7 }));
  const pictures = new Map(); for (const page of pages) if (page.image) pictures.set(page, await drawingPDFPicture(page));
  const files = [{ name: 'Plan.pdf', data: new Uint8Array(await drawingPDF(pages, pictures).arrayBuffer()) }], digits = String(sheets.length).length;
  sheets.forEach((sheet, i) => { const cuts = woodSheetCuts(sheet, w.numbers), name = `Sheet ${String(i + 1).padStart(digits, '0')} - cut ${sheet.copies} time${sheet.copies === 1 ? '' : 's'}`; files.push({ name: `DXF/${name}.dxf`, data: woodDXF(cuts) }, { name: `SVG/${name}.svg`, data: woodSVG(cuts) }); });
  const test = woodTestPiece(d); files.push({ name: 'DXF/Test piece - cut first.dxf', data: woodDXF(test) }, { name: 'SVG/Test piece - cut first.svg', data: woodSVG(test) });
  if (w.front === 'printed' && woodHolder(d, built.dims).fits) { const mesh = await woodHolderMesh(d, built.dims); validatePrintableMeshes([mesh]); files.push({ name: `Label holder and pull - print ${built.dims.drawers}.3mf`, data: new Uint8Array(await (await standardAssembly3MF([{ name: mesh.name, meshes: [mesh] }], { bed: PREFS.bed, name: mesh.name })).arrayBuffer()) }); }
  if (w.rod) for (const [mesh, count] of [[await woodKnobMesh(d, built.dims), built.dims.drawers], ...(w.holders ? [[await woodClipMesh(d, built.dims), built.dims.drawers * w.holders]] : [])]) {
    validatePrintableMeshes([mesh]);
    files.push({ name: `${mesh.name} - print ${count}.3mf`, data: new Uint8Array(await (await standardAssembly3MF([{ name: mesh.name, meshes: [mesh] }], { bed: PREFS.bed, name: mesh.name })).arrayBuffer()) });
  }
  return { files, built, pieces, sheets, types, pages };
}
async function exportWood() {
  const doc = clone(projectDesign('drawers')); flash('Preparing the plans...'); await drawingYield();
  const { files, sheets } = await woodPackage(doc), name = safeFile(labelTitle(doc)) + ' - wooden cabinet.zip';
  download(name, await makeZip(files)); flash(`Exported ${name}, ${sheets.reduce((s, q) => s + q.copies, 0)} sheets to cut`);
}
async function exportWoodTest() {
  const cuts = woodTestPiece(projectDesign('drawers').drawers);
  download('Joint test piece.zip', await makeZip([{ name: 'Joint test piece.dxf', data: woodDXF(cuts) }, { name: 'Joint test piece.svg', data: woodSVG(cuts) }])); flash('Exported the test piece');
}
// the entry in Preview options for the shelf around the cabinet
function woodPreviewControls() {
  return VIEW_DOC.drawers.wood.place !== 'kallax' ? '' : `<details open data-tree-key="preview:shelf"><summary>Shelf</summary><div class="part-control"><label><input type="checkbox" data-layer="preview-shelf" ${layerVisible('preview-shelf') ? 'checked' : ''}>Show in the cube</label><label>Opacity <input type="range" min="0" max="100" step="1" data-opacity="preview-shelf" value="${Math.round((LAYER_OPACITY.get('preview-shelf') ?? 0.35) * 100)}" aria-label="Shelf opacity"></label></div></details>`;
}
