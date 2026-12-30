// ---------- 3D mouse ----------
// The page around the editor talks to the mouse (see space-mouse.ts). It either sends the raw movement, or passes on
// what the 3Dconnexion software reads from and writes to the camera.
const mouse3d = { send: null, state: 'off', secure: true, settings: { speed: 1, upright: true, reverse: false }, vector: null, at: 0, last: 0, frame: 0, look: {} };
function openMouse(send) { mouse3d.send = send; send({ ready: true }); }
function receiveMouse(message) {
  if (message.state) {
    Object.assign(mouse3d, { state: message.state, secure: message.secure, settings: message.settings });
    renderPartToggles();
  } else if (message.motion) moveMouse(message.motion);
  else if (message.button === 0) glideTo(homeView());
  else if (message.button === 1) glideTo(V3.camera.quaternion);
  else if (message.read) {
    const value = V3.renderer && VIEW_DOC ? MOUSE_READS[message.read]?.() : undefined;
    mouse3d.send({ id: message.id, value });
  } else if (message.write && V3.renderer) MOUSE_WRITES[message.write]?.(message.value);
}

// Raw movement: x right, y towards you, z down, then the turns around them, each from -1 to 1.
function moveMouse(motion) {
  const now = performance.now(), ease = v => Math.abs(v) < 0.03 ? 0 : v * Math.abs(v);
  mouse3d.vector = motion.map(ease); mouse3d.at = now;
  if (mouse3d.frame || !V3.renderer || PREFS.view === '2d' || PREFS.view === 'drawings' || !mouse3d.vector.some(Boolean)) return;
  mouse3d.last = now;
  mouse3d.frame = requestAnimationFrame(stepMouse);
}
function stepMouse(now) {
  const { vector, settings } = mouse3d, seconds = clamp((now - mouse3d.last) / 1000, 0, 0.05);
  // a mouse that stops reporting has been let go or unplugged
  if (performance.now() - mouse3d.at > 250 || !vector.some(Boolean)) { mouse3d.frame = 0; V3.mouseMoving = false; paint3D(); return; }
  mouse3d.last = now;
  stopTurn(); V3.moved = true; V3.mouseMoving = true;
  const k = seconds * settings.speed * (settings.reverse ? -1 : 1), [x, y, z, rx, ry, rz] = vector.map(v => v * k);
  const { camera, controls } = V3, height = viewDistance() * Math.tan(halfAngle()) * 2;
  // the model follows the hand, so the camera and its target go the other way
  const slide = vec([-x * height, z * height, 0]).applyQuaternion(camera.quaternion), zoom = Math.exp(-1.6 * y);
  if (settings.upright) {
    placeOrbit(-rz * 2.4, rx * 2.4);
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(clamp(offset.length() * zoom, 1, 20000));
    controls.target.add(slide); camera.position.copy(controls.target).add(offset);
    controls.update();
  } else {
    const spin = vec([rx, -rz, ry]).multiplyScalar(-2.4), angle = spin.length();
    const turned = camera.quaternion.clone();
    if (angle) turned.multiply(new THREE.Quaternion().setFromAxisAngle(spin.divideScalar(angle), angle));
    setPose(turned.normalize(), controls.target.clone().add(slide), clamp(viewDistance() * zoom, 1, 20000));
  }
  mouse3d.frame = requestAnimationFrame(stepMouse);
}

// What the 3Dconnexion software can ask for. Matrices list the camera's right, up, back and position, in world units.
const boundsList = b => [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1];
const MOUSE_READS = {
  'view.affine': () => { V3.camera.updateMatrixWorld(); return V3.camera.matrixWorld.toArray(); },
  'view.perspective': () => !isFlat(),
  'view.fov': () => 2 * Math.atan(Math.tan(halfAngle()) * Math.hypot(1, V3.camera.aspect)),
  'view.frustum': () => { const c = V3.camera, h = c.near * Math.tan(halfAngle()), w = h * c.aspect; return [-w, w, -h, h, c.near, c.far]; },
  'view.extents': () => { const d = viewDistance(), h = d * Math.tan(halfAngle()), w = h * V3.camera.aspect; return [-w, -h, -20000, w, h, 20000]; },
  'view.rotatable': () => true,
  'model.extents': () => VIEW_MESHES.length ? boundsList(modelBounds()) : undefined,
  'model.unitsToMeters': () => 0.001,
  'selection.empty': () => true,
  // the software counts Y as up; here that is Z
  'coordinateSystem': () => [1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1],
  'views.front': () => [1,0,0,0, 0,0,1,0, 0,-1,0,0, 0,0,0,1],
  'hit.lookat': () => {
    const { from, direction } = mouse3d.look; if (!from || !direction) return undefined;
    const hit = nearestHit(new THREE.Raycaster(vec(from), vec(direction).normalize()));
    return hit ? hit.point.toArray() : null;
  }
};
const MOUSE_WRITES = {
  'motion': on => { V3.mouseMoving = on === true; if (on) { stopTurn(); V3.moved = true; } else paint3D(); },
  'hit.lookfrom': value => { mouse3d.look.from = value; },
  'hit.direction': value => { mouse3d.look.direction = value; },
  'view.affine': value => {
    if (!Array.isArray(value) || value.length !== 16) return;
    const position = new THREE.Vector3(), orientation = new THREE.Quaternion();
    new THREE.Matrix4().fromArray(value).decompose(position, orientation, new THREE.Vector3());
    const back = vec([0, 0, 1]).applyQuaternion(orientation);
    // a zoom moves the camera in perspective, and changes the extents otherwise
    const distance = isFlat() ? viewDistance() : Math.max(1, position.clone().sub(V3.controls.target).dot(back));
    stopTurn(); V3.moved = true;
    setPose(orientation, position.addScaledVector(back, -distance), distance);
  },
  'view.extents': value => {
    if (!Array.isArray(value) || value.length !== 6 || !isFlat() || !(value[4] > value[1])) return;
    setPose(V3.camera.quaternion.clone(), V3.controls.target.clone(), clamp((value[4] - value[1]) / 2 / Math.tan(halfAngle()), 1, 20000));
  }
};

// ---------- the 3D mouse group in Preview options ----------
const MOUSE_STATES = {
  off: 'Use a 3Dconnexion mouse to move the 3D preview.',
  connecting: 'Connecting. If your browser asks for access to apps or devices on this computer, allow it.',
  driver: 'Connected through the 3Dconnexion software. Its settings hold the speed, directions and buttons.',
  direct: 'Connected directly. The first button goes to the Home view and the second fits the model.',
  again: 'The 3Dconnexion software was not found. Press Connect again to choose the mouse yourself.',
  missing: 'No 3D mouse found. Check that it is plugged in and that the 3Dconnexion software (3DxWare) is installed and running, then try again. You can also press a button on the mouse.'
};
function mouseControls() {
  if (!mouse3d.send) return '';
  const { state, settings } = mouse3d, connected = state === 'driver' || state === 'direct';
  const check = (name, label) => `<div class="part-control"><label><input type="checkbox" id="mouse-${name}" data-mouse="${name}" ${settings[name] ? 'checked' : ''}>${label}</label></div>`;
  return `<details open id="mouse-group" data-tree-key="preview:mouse"><summary>3D mouse</summary><p class="note" role="status">${MOUSE_STATES[state]}</p>${
    state === 'missing' && !mouse3d.secure ? '<p class="note">Kartotek is open at an address that starts with http. Many browsers only allow this connection when the address starts with https.</p>' : ''}${
    state === 'direct' ? `<div class="part-control"><label>Speed <input type="range" id="mouse-speed" data-mouse="speed" min="0.2" max="3" step="0.1" value="${settings.speed}"></label></div>${check('upright', 'Keep the model upright')}${check('reverse', 'Move the camera instead of the model')}` : ''
  }<div class="btnrow"><button class="btn small" type="button" id="mouse-connect" data-mouse-act="${connected || state === 'connecting' ? 'disconnect' : 'connect'}">${connected ? 'Disconnect' : state === 'connecting' ? 'Cancel' : 'Connect 3D mouse'}</button></div></details>`;
}
$('#parttoggles').addEventListener('click', e => { const button = e.target.closest('[data-mouse-act]'); if (button) mouse3d.send({ [button.dataset.mouseAct]: true }); });
$('#parttoggles').addEventListener('change', e => {
  const name = e.target.dataset.mouse; if (!name) return;
  mouse3d.settings[name] = name === 'speed' ? Number(e.target.value) : e.target.checked;
  mouse3d.send({ settings: mouse3d.settings });
});
function showMouseSettings() {
  showPreviewOptions(true);
  showPanel('preview', () => requestAnimationFrame(() => {
    const group = $('#mouse-group');
    if (group) { group.open = true; group.scrollIntoView({ block: 'nearest' }); }
  }));
}
