// ---------- shelves: drawer systems sized to a bookcase or cube shelf ----------
// Inside sizes in millimetres. `height` 0 means the shelves can be moved, so the housing decides the height.
const SHELVES = [
  { id: 'none', name: 'No shelf' },
  { id: 'kallax', name: 'IKEA KALLAX', width: 333, height: 333, depth: 390, side: 16, board: 16 },
  { id: 'billy40', name: 'IKEA BILLY, 40 cm wide', width: 360, height: 0, depth: 260, side: 20, board: 18, back: 3 },
  { id: 'billy80', name: 'IKEA BILLY, 80 cm wide', width: 760, height: 0, depth: 260, side: 20, board: 18, back: 3 },
  { id: 'billy40deep', name: 'IKEA BILLY, 40 cm wide, 39 cm deep', width: 360, height: 0, depth: 370, side: 20, board: 18, back: 3 },
  { id: 'billy80deep', name: 'IKEA BILLY, 80 cm wide, 39 cm deep', width: 760, height: 0, depth: 370, side: 20, board: 18, back: 3 },
  { id: 'custom', name: 'Custom shelf', side: 18, board: 18 },
];
const SHELF_CLEARANCE = 3;  // free width, and free height, around the whole housing
const DRAWER_GRID_MAX = 12, DRAWER_COUNT_MAX = 72;
// The chosen shelf with its inside sizes, or null.
function drawerShelf(d) {
  const shelf = SHELVES.find(s => s.id === d.shelf);
  if (!shelf || shelf.id === 'none') return null;
  return shelf.id === 'custom' ? { ...shelf, width: Number(d.shelfWidth), height: Number(d.shelfHeight), depth: Number(d.shelfDepth) } : shelf;
}
function validateDrawerShelf(d) {
  if (!SHELVES.some(s => s.id === d.shelf)) throw new Error('Choose a shelf from the list.');
  if (!['out', 'in'].includes(d.shelfHandles)) throw new Error('Choose handles that stick out or are recessed.');
  for (const [key, name] of [['shelfWidth', 'width'], ['shelfHeight', 'height'], ['shelfDepth', 'depth']])
    if (!Number.isFinite(Number(d[key])) || d[key] < 100 || d[key] > 2000) throw new Error(`Shelf ${name} must be between 100 and 2000 mm.`);
}
// How far the handles reach past the front of the housing.
const drawerHandleReach = d => { const m = drawerDepthMetrics(d); return m.assembly - m.housing; };
// Room between the shelf boards, in the 32 mm steps that a movable shelf allows.
function drawerShelfOpening(d, shelf = drawerShelf(d)) {
  if (shelf.height) return shelf.height;
  return Math.ceil((drawerDimensions(d).outsideH + SHELF_CLEARANCE + shelf.board) / 32) * 32 - shelf.board;
}
// The anti-tip guides reach over the drawer wall. A trimmed wall needs shorter ones, or they would touch the dividers.
function fitShelfGuides(d) {
  if (d.shelfGuide) { d.guideProjection = d.shelfGuide; d.shelfGuide = 0; }
  if (!d.shelfWall || !d.slotCount) return;
  const longest = r2(d.wall + 2 * d.clearance - d.slotDepth - 0.1);
  if (longest < d.guideProjection && longest > d.clearance + 0.5) { d.shelfGuide = d.guideProjection; d.guideProjection = longest; }
}
// Sizes the housing to the chosen shelf. `fill` uses as many drawers as fit; otherwise the chosen number is kept
// where it fits. Returns the settings it had to lower, for the message.
function fitDrawersToShelf(d, fill = false) {
  const shelf = drawerShelf(d);
  if (!shelf) {
    if (d.shelfWall) { d.wall = d.shelfWall; d.shelfWall = 0; }
    fitShelfGuides(d);
    return [];
  }
  const wanted = { columns: d.columns, rows: d.rows }, normal = d.shelfWall || d.wall;
  const most = (key, limit, room, size) => {
    const kept = d[key];
    let count = limit;
    while (count > 0) { d[key] = count; if (size(drawerDimensions(d)) <= room + 1e-6) break; count--; }
    d[key] = kept;
    return count;
  };
  const width = shelf.width - SHELF_CLEARANCE, across = () => most('columns', DRAWER_GRID_MAX, width, dims => dims.housingW);
  d.wall = normal;
  let columns = across();
  // Slightly thinner drawer walls can make room for one more drawer
  const thinnest = Math.max(2.8, d.slotCount ? d.slotDepth + 0.8 : 0);
  if (thinnest < normal) {
    d.wall = thinnest;
    if (across() > columns) { const target = across(); do { d.wall = r2(d.wall + 0.1); } while (d.wall < normal && across() >= target); d.wall = r2(d.wall - 0.1); columns = target; }
    else d.wall = normal;
  }
  d.shelfWall = d.wall === normal ? 0 : normal;
  fitShelfGuides(d);
  if (!columns) throw new Error('These drawers are too wide for this shelf.');
  const rows = shelf.height ? most('rows', DRAWER_GRID_MAX, shelf.height - SHELF_CLEARANCE, dims => dims.outsideH) : DRAWER_GRID_MAX;
  if (!rows) throw new Error('These drawers are too tall for this shelf.');
  d.columns = fill ? columns : Math.min(d.columns, columns);
  d.rows = fill && shelf.height ? rows : Math.min(d.rows, rows);
  const reach = drawerHandleReach(d), room = d.shelfHandles === 'in' ? shelf.depth - 1 - reach : shelf.depth;
  d.depthDriver = 'housing';
  d.housingDepth = r2(Math.min(room, drawerPrintableDepth(d, reach)));
  return ['columns', 'rows'].filter(key => !fill && d[key] < wanted[key]);
}
// The deepest housing whose parts fit the printer: the housing stands on its back and the drawers lie flat.
function drawerPrintableDepth(d, reach = drawerHandleReach(d)) {
  const drawer = d.printer.depth - 2 * d.printer.margin - reach + d.housingRearWall + d.clearance;
  return Math.floor(Math.min(d.printer.height, drawer) * 2) / 2;
}
function drawerShelfNote(d) {
  const shelf = drawerShelf(d), dims = drawerDimensions(d);
  const beside = r2(shelf.width - dims.housingW), notes = [`${d.columns * d.rows} drawers, ${r2(beside)} mm free beside them`];
  if (shelf.height) notes[0] += ` and ${r2(shelf.height - dims.outsideH)} mm above`;
  else notes.push(`Set the shelves at least ${r2(drawerShelfOpening(d, shelf))} mm apart`);
  if (d.housingDepth < (d.shelfHandles === 'in' ? shelf.depth - 1 - drawerHandleReach(d) : shelf.depth) - 0.5) notes.push('The depth is limited by the size of your printer');
  if (d.shelfWall) notes.push(`The drawer walls are ${r2(d.wall)} mm instead of ${r2(d.shelfWall)} mm so that ${d.columns} fit side by side`);
  return notes.join('. ') + '.';
}
// The boards around the drawers in the preview. They are never exported.
function drawerShelfMeshes(d) {
  const shelf = drawerShelf(d);
  if (!shelf) return [];
  const dims = drawerDimensions(d), height = drawerShelfOpening(d, shelf);
  const x0 = (dims.housingW - shelf.width) / 2, x1 = x0 + shelf.width, y0 = d.shelfHandles === 'in' ? -drawerHandleReach(d) - 1 : 0, y1 = y0 + shelf.depth;
  const z0 = d.gridfinityBottom ? -4.75 : 0, z1 = z0 + height, s = shelf.side, b = shelf.board;
  const boards = [[x0 - s, y0, z0 - b, x1 + s, y1, z0], [x0 - s, y0, z1, x1 + s, y1, z1 + b], [x0 - s, y0, z0, x0, y1, z1], [x1, y0, z0, x1 + s, y1, z1]];
  if (shelf.back) boards.push([x0 - s, y1, z0 - b, x1 + s, y1 + shelf.back, z1 + b]);
  return boards.map(box => Object.assign(drawerBox('preview-shelf', 'Shelf', 1, ...box), { role: 'shelf-preview' }));
}
