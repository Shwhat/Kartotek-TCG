// ---------- the 3D camera and the orientation cube ----------
// V3.camera always is the perspective camera and holds the pose. Its distance to the target also sets the scale of the
// orthographic view, so zooming, fitting and turning work the same in both. V3.roll turns the view around the line of
// sight, which OrbitControls has no notion of.
const VIEW_FACES = [
  // id, name, direction, and what is right and up on the face
  ['front', 'Front', [0,-1,0], [1,0,0], [0,0,1]], ['back', 'Back', [0,1,0], [-1,0,0], [0,0,1]],
  ['left', 'Left', [-1,0,0], [0,-1,0], [0,0,1]], ['right', 'Right', [1,0,0], [0,1,0], [0,0,1]],
  ['top', 'Top', [0,0,1], [1,0,0], [0,1,0]], ['bottom', 'Bottom', [0,0,-1], [1,0,0], [0,-1,0]]
];
const CUBE_SIZES = { small: 42, medium: 58, large: 80 };
const POLE = 1e-5; // straight views from above and below keep this angle, so left and right stay defined
const vec = values => new THREE.Vector3(...values);
const viewDistance = () => V3.camera.position.distanceTo(V3.controls.target);
const halfAngle = () => V3.camera.fov * Math.PI / 360;

// "front-right-top" for a direction such as [1,-1,1]
function viewName([x, y, z]) {
  return [y < 0 ? 'front' : y > 0 ? 'back' : '', x < 0 ? 'left' : x > 0 ? 'right' : '', z > 0 ? 'top' : z < 0 ? 'bottom' : ''].filter(Boolean).join('-');
}
const VIEW_DIRECTIONS = new Map();
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) VIEW_DIRECTIONS.set(viewName([x, y, z]), [x, y, z]);

// the upright orientation that looks at the model from a direction
function levelView(direction) {
  const z = vec(direction).normalize(), up = Math.abs(z.z) > 0.999999 ? vec([0, Math.sign(z.z), 0]) : vec([0, 0, 1]);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(z, new THREE.Vector3(), up));
}
function homeView() {
  const saved = PREFS.homeView;
  return Array.isArray(saved) && saved.length === 4 && saved.every(Number.isFinite) && Math.hypot(...saved) > 0.5
    ? new THREE.Quaternion(...saved).normalize() : levelView(VIEW_MODEL?.kind === 'wood' ? [0.5, -1, 0.45] : [0.12, -0.58, 0.8]);
}

function cameraControls(camera, canvas) {
  const controls = new THREE.OrbitControls(camera, canvas), level = controls.update;
  controls.enableDamping = false;
  controls.enableRotate = false; // turned below, where a rolled view is known
  controls.update = () => { level(); camera.rotateZ(V3.roll); paint3D(); };
  controls.addEventListener('start', () => { stopTurn(); V3.moved = true; });
  let last = null;
  canvas.addEventListener('pointerdown', e => {
    last = e.isPrimary && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  });
  canvas.addEventListener('pointermove', e => {
    if (!last || e.pointerId !== last.id) return;
    const scale = 2 * Math.PI / canvas.clientHeight;
    orbit((e.clientX - last.x) * scale, (e.clientY - last.y) * scale);
    last.x = e.clientX; last.y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { if (last && e.pointerId === last.id) last = null; });
  return controls;
}
// Moves the camera around the target. The model follows a drag to the right (turn) and down (tilt).
function placeOrbit(turn, tilt) {
  const { camera, controls } = V3, cos = Math.cos(V3.roll), sin = Math.sin(V3.roll);
  const offset = camera.position.clone().sub(controls.target), distance = offset.length();
  const around = Math.atan2(offset.y, offset.x) - (sin * tilt + cos * turn);
  const down = clamp(Math.acos(clamp(offset.z / distance, -1, 1)) - (cos * tilt - sin * turn), POLE, Math.PI - POLE);
  camera.position.set(Math.sin(down) * Math.cos(around), Math.sin(down) * Math.sin(around), Math.cos(down)).multiplyScalar(distance).add(controls.target);
}
function orbit(turn, tilt) {
  if (!turn && !tilt) return;
  stopTurn(); V3.moved = true; placeOrbit(turn, tilt); V3.controls.update();
}
// Looks at the target with any orientation.
function setPose(orientation, target, distance) {
  const { camera, controls } = V3, z = vec([0, 0, 1]).applyQuaternion(orientation), away = z.clone();
  if (Math.abs(z.z) > 1 - POLE * POLE / 2) away.addScaledVector(vec([0, 1, 0]).applyQuaternion(orientation), -Math.sign(z.z) * POLE);
  controls.target.copy(target);
  camera.position.copy(away.normalize().multiplyScalar(distance)).add(target);
  camera.up.set(0, 0, 1); camera.lookAt(target);
  const rest = camera.quaternion.clone().invert().multiply(orientation);
  V3.roll = 2 * Math.atan2(rest.z, rest.w);
  if (Math.abs(Math.sin(V3.roll / 2)) < 1e-6) V3.roll = 0;
  controls.update();
}
function stopTurn() { cancelAnimationFrame(V3.turning); V3.turning = 0; }
// Turns to an orientation in a short movement, or at once when the computer asks for less motion.
function turnTo(orientation, target = V3.controls.target, distance = viewDistance()) {
  stopTurn();
  V3.turnGoal = orientation.clone();
  const to = { q: orientation.clone(), target: target.clone(), distance };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setPose(to.q, to.target, to.distance); return; }
  const from = { q: V3.camera.quaternion.clone(), target: V3.controls.target.clone(), distance: viewDistance() }, began = performance.now();
  const step = now => {
    const t = clamp((now - began) / 320, 0, 1), k = t * t * (3 - 2 * t);
    setPose(t === 1 ? to.q : from.q.clone().slerp(to.q, k), from.target.clone().lerp(to.target, k), from.distance + (to.distance - from.distance) * k);
    V3.turning = t < 1 ? requestAnimationFrame(step) : 0;
  };
  V3.turning = requestAnimationFrame(step);
}
// the middle of the model and the distance that shows all of it
function fittedPose() {
  if (!V3.camera || !VIEW_DOC || !VIEW_MESHES.length) return null;
  const bounds = VIEW_DOC.kind === 'drawers' ? modelBounds() : null;
  const w = bounds ? bounds.x1-bounds.x0 : num(VIEW_DOC.size.w,76), h = bounds ? bounds.y1-bounds.y0 : num(VIEW_DOC.size.h,100);
  const r = Math.hypot(w,h,bounds ? bounds.z1-bounds.z0 : 0)/2+2;
  const vf = halfAngle(), hf = Math.atan(Math.tan(vf) * V3.camera.aspect);
  return { distance: r / Math.sin(Math.min(vf, hf)) * 1.05,
    target: bounds ? vec([(bounds.x0+bounds.x1)/2,(bounds.y0+bounds.y1)/2,(bounds.z0+bounds.z1)/2]) : new THREE.Vector3() };
}
const modelBounds = () => meshBounds(VIEW_MESHES.filter(m => m.role !== 'shelf-preview' || layerVisible('preview-shelf')));
// Fit keeps the orientation. Home goes back to the home view and fits it.
function fit3D(orientation = V3.camera?.quaternion.clone()) {
  const pose = fittedPose(); if (!pose) return;
  stopTurn(); setPose(orientation, pose.target, pose.distance); V3.moved = false;
}
const home3D = () => fit3D(homeView());
function glideTo(orientation) {
  const pose = fittedPose(); if (!pose) return;
  turnTo(orientation, pose.target, pose.distance); V3.moved = false;
}

// ---------- perspective and orthographic ----------
const PROJECTIONS = { perspective: 'Perspective', orthographic: 'Orthographic', faces: 'Perspective with orthographic faces' };
const projection = () => Object.hasOwn(PROJECTIONS, PREFS.projection) ? PREFS.projection : 'perspective';
// the face that is seen straight on, with its sides level
function facingView() {
  if (!V3.camera) return null;
  const square = v => { const at = vec(v).applyQuaternion(V3.camera.quaternion); return Math.max(Math.abs(at.x), Math.abs(at.y), Math.abs(at.z)) > 1 - 1e-7 ? at : null; };
  const z = square([0, 0, 1]);
  return z && square([0, 1, 0]) ? viewName(z.toArray().map(Math.round)) : null;
}
const isFlat = () => projection() === 'orthographic' || (projection() === 'faces' && !V3.mouseMoving && !!facingView());
// the camera to draw, pick and export with
function viewCamera() {
  const { camera } = V3;
  camera.updateMatrixWorld();
  if (!isFlat()) return camera;
  const flat = V3.flat || (V3.flat = new THREE.OrthographicCamera()), back = 3000, distance = viewDistance();
  flat.top = distance * Math.tan(halfAngle()); flat.right = flat.top * camera.aspect; flat.bottom = -flat.top; flat.left = -flat.right;
  flat.near = 0.1; flat.far = distance + back * 2;
  flat.quaternion.copy(camera.quaternion);
  flat.position.copy(camera.position).add(vec([0, 0, back]).applyQuaternion(camera.quaternion));
  flat.updateProjectionMatrix(); flat.updateMatrixWorld();
  return flat;
}
function setProjection(kind) { PREFS.projection = kind; savePrefs(); paint3D(); }

// ---------- the cube ----------
const TURN_ARROWS = [['up', 'Turn to the face above', [1,0,0], -1], ['down', 'Turn to the face below', [1,0,0], 1],
  ['left', 'Turn to the face on the left', [0,1,0], -1], ['right', 'Turn to the face on the right', [0,1,0], 1]];
function addViewCube(host) {
  const nav = document.createElement('div');
  nav.className = 'view-cube-nav';
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '3D orientation');
  const zone = (name, n, u, v, across, up) => {
    const id = viewName(n.map((value, i) => value + across * u[i] + up * v[i]));
    return !across && !up ? `<button type="button" class="cube-middle" data-cube-view="${id}">${name}</button>`
      : `<span data-cube-view="${id}" title="${esc(id.replaceAll('-', ', ').replace(/^./, c => c.toUpperCase()))}" aria-hidden="true"></span>`;
  };
  nav.innerHTML = `<div class="view-cube-stage"><svg class="view-axes" aria-hidden="true">${['x', 'y', 'z'].map(axis =>
    `<g class="axis-${axis}"><line/><text>${axis.toUpperCase()}</text></g>`).join('')}</svg><div class="view-cube">${VIEW_FACES.map(([id, name, n, u, v]) =>
    `<div class="cube-face" data-face="${id}">${[1, 0, -1].map(up => [-1, 0, 1].map(across => zone(name, n, u, v, across, up)).join('')).join('')}</div>`).join('')}</div>${
    TURN_ARROWS.map(([id, name]) => `<button type="button" class="cube-turn" data-cube-turn="${id}" title="${name}" aria-label="${name}"><svg viewBox="0 0 10 10"><path d="M5 2L9 8H1Z"/></svg></button>`).join('')}
    <button type="button" class="cube-roll" data-cube-roll="1" title="Rotate the view left" aria-label="Rotate the view left"><svg viewBox="0 0 16 16"><path d="M13 12A6 6 0 0 0 4 5M4 1.5V5.5H8"/></svg></button>
    <button type="button" class="cube-roll" data-cube-roll="-1" title="Rotate the view right" aria-label="Rotate the view right"><svg viewBox="0 0 16 16"><path d="M3 12A6 6 0 0 1 12 5M12 1.5V5.5H8"/></svg></button></div>
  <div class="view-cube-actions">
    <button type="button" class="btn small" data-cube-view="home" title="Home view, showing the whole model">Home</button>
    <button type="button" class="btn small" data-cube-view="iso" aria-label="Isometric" title="Isometric view">Iso</button>
    <button type="button" class="btn small" data-cube-view="fit" title="Show the whole model from this side">Fit</button>
    <button type="button" class="btn small" data-cube-menu aria-label="View options" title="View options">&#9662;</button>
  </div>`;
  host.appendChild(nav);
  V3.nav = nav; V3.cube = nav.querySelector('.view-cube');
  sizeCube();
  const mark = id => { for (const el of V3.cube.querySelectorAll('[data-cube-view]')) el.classList.toggle('hot', el.dataset.cubeView === id); };
  V3.cube.addEventListener('pointerover', e => mark(e.target.dataset.cubeView));
  V3.cube.addEventListener('pointerleave', () => mark(''));
  // Dragging the cube turns the model. A short press stays a click.
  let drag = null, dragged = false;
  V3.cube.addEventListener('pointerdown', e => { if (e.button === 0) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; dragged = false; } });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = e.clientX - drag.x, y = e.clientY - drag.y;
    if (!dragged && Math.hypot(x, y) < 4) return;
    if (!dragged) { dragged = true; V3.cube.setPointerCapture(e.pointerId); }
    const scale = 1.6 / cubeSize();
    orbit(x * scale, y * scale);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    if (dragged && e.type === 'pointerup') settleView();
    // the click of this drag comes right after it
    setTimeout(() => { dragged = false; }, 0);
  };
  window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  nav.addEventListener('click', event => {
    if (dragged) return;
    const button = event.target.closest('[data-cube-view],[data-cube-turn],[data-cube-roll],[data-cube-menu]'); if (!button) return;
    const { cubeView: view, cubeTurn: turn, cubeRoll: roll } = button.dataset;
    if (view === 'fit') glideTo(V3.camera.quaternion);
    else if (view === 'home') glideTo(homeView());
    else if (view) { V3.moved = true; turnTo(levelView(view === 'iso' ? [1, -1, 1] : VIEW_DIRECTIONS.get(view))); }
    else if (turn) { const [, , axis, way] = TURN_ARROWS.find(([id]) => id === turn); turnBy(axis, way * Math.PI / 2); }
    else if (roll) turnBy([0, 0, 1], -Number(roll) * Math.PI / 2);
    else { const box = button.getBoundingClientRect(); openCubeMenu(box.right, box.bottom + 2); }
  });
  nav.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); openCubeMenu(e.clientX, e.clientY); });
  nav.addEventListener('keydown', e => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); orbit(step[0] * Math.PI / 12, step[1] * Math.PI / 12);
  });
}
// a turn around one of the screen's own axes, starting where a turn that is still running would end
function turnBy(axis, angle) {
  V3.moved = true;
  const base = V3.turning ? V3.turnGoal : V3.camera.quaternion;
  turnTo(base.clone().multiply(new THREE.Quaternion().setFromAxisAngle(vec(axis), angle)));
}
// after dragging the cube close to one of its views, finish on it
function settleView() {
  const from = vec([0, 0, 1]).applyQuaternion(V3.camera.quaternion);
  let best = null, angle = 0.12;
  for (const direction of VIEW_DIRECTIONS.values()) { const a = from.angleTo(vec(direction)); if (a < angle) { best = direction; angle = a; } }
  if (!best) return;
  const goal = levelView(best);
  if (V3.camera.quaternion.angleTo(goal) < 0.2) turnTo(goal);
}
const cubeSize = () => CUBE_SIZES[PREFS.cubeSize] || CUBE_SIZES.medium;
function sizeCube() { V3.nav.style.setProperty('--cube', cubeSize() + 'px'); }
function updateViewCube() {
  // The cube uses screen-aligned CSS axes, with its front facing world -Y.
  const { camera, nav, cube } = V3, flat = isFlat(), inverse = camera.matrixWorldInverse;
  const local = axis => vec(axis).transformDirection(inverse);
  const columns = [[1,0,0], [0,0,-1], [0,-1,0]].flatMap(axis => { const at = local(axis); return [at.x, -at.y, at.z, 0]; });
  cube.style.transform = `matrix3d(${[...columns, 0, 0, 0, 1].join(',')})`;
  nav.classList.toggle('flat', flat);
  nav.classList.toggle('facing', !!facingView());
  // X, Y and Z start at the corner in front, on the left and below
  const half = cubeSize() / 2, depth = cubeSize() * 6, corner = [-1.2, -1.2, -1.2], svg = nav.querySelector('.view-axes');
  const place = point => { const at = vec(point).multiplyScalar(half).applyQuaternion(camera.quaternion.clone().invert()), k = flat ? 1 : depth / (depth - at.z); return [at.x * k, -at.y * k, at.z]; };
  const start = place(corner);
  svg.style.zIndex = start[2] > 0 ? 1 : 0;
  ['x', 'y', 'z'].forEach((axis, i) => {
    const reach = length => place(corner.map((value, j) => value + (i === j ? length : 0))), end = reach(2.3), name = reach(2.65);
    const group = svg.querySelector('.axis-' + axis), line = group.firstElementChild, text = group.lastElementChild;
    line.setAttribute('x1', start[0]); line.setAttribute('y1', start[1]); line.setAttribute('x2', end[0]); line.setAttribute('y2', end[1]);
    text.setAttribute('x', name[0]); text.setAttribute('y', name[1]);
  });
}
function openCubeMenu(x, y) {
  closeMenus();
  const dd = $('#dropdown'), row = (act, label, on) => menuRow(label, `data-cube-act="${act}"`, '', on), line = '<div class="ddsep"></div>';
  dd.innerHTML = row('home', 'Home') + row('fit', 'Fit') + line +
    Object.entries(PROJECTIONS).map(([id, name]) => row('projection:' + id, name, projection() === id)).join('') + line +
    row('sethome', 'Set current view as Home') + row('resethome', 'Reset Home') + line +
    Object.keys(CUBE_SIZES).map(id => row('size:' + id, id[0].toUpperCase() + id.slice(1) + ' cube', cubeSize() === CUBE_SIZES[id])).join('') +
    (mouse3d.send ? line + row('mouse', '3D mouse...') : '');
  dd.dataset.partKey = ''; dd.classList.remove('hidden');
  dd.style.left = Math.max(4, Math.min(x, window.innerWidth - dd.offsetWidth - 4)) + 'px'; dd.style.top = Math.max(4, Math.min(y, window.innerHeight - dd.offsetHeight - 4)) + 'px';
}
$('#dropdown').addEventListener('click', e => {
  const item = e.target.closest('[data-cube-act]'); if (!item) return;
  const [act, value] = item.dataset.cubeAct.split(':');
  closeMenus();
  if (act === 'home') glideTo(homeView());
  else if (act === 'fit') glideTo(V3.camera.quaternion);
  else if (act === 'projection') setProjection(value);
  else if (act === 'sethome') { PREFS.homeView = V3.camera.quaternion.toArray(); savePrefs(); flash('Home view set'); }
  else if (act === 'resethome') { PREFS.homeView = null; savePrefs(); flash('Home view reset'); glideTo(homeView()); }
  else if (act === 'size') { PREFS.cubeSize = value; savePrefs(); sizeCube(); paint3D(); }
  else if (act === 'mouse') showMouseSettings();
});
// turns the view square to the face of the model that was right-clicked
function lookAtFace({ point, normal }) { V3.moved = true; turnTo(levelView(normal.toArray()), point); }
