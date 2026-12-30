// The orientation cube, the orthographic view and the 3D mouse in the editor.
const settled = t => t.page.waitForFunction(() => !V3.turning);
const pose = t => t.eval(() => {
  const axis = values => new THREE.Vector3(...values).applyQuaternion(V3.camera.quaternion).toArray().map(value => Math.round(value * 1000) / 1000 + 0);
  return { from: axis([0, 0, 1]), up: axis([0, 1, 0]) };
});
const look = async (t, direction) => { await t.eval(direction => { stopTurn(); setPose(levelView(direction), V3.controls.target.clone(), viewDistance()); }, direction); };
const click = async (t, selector) => { await t.page.click(selector); await settled(t); };
export const tests = {
  'every face, edge and corner of the cube turns to its own view': async t => {
    await t.open();
    t.eq(await t.eval(() => VIEW_DIRECTIONS.size), 26);
    for (const [id, direction] of await t.eval(() => [...VIEW_DIRECTIONS])) {
      // from a little beside the view, so the part is in sight and the view has to change
      await look(t, direction.map((value, i) => value + [0.31, -0.17, 0.23][i]));
      const point = await t.eval(id => {
        for (const part of document.querySelectorAll(`.view-cube [data-cube-view="${id}"]`)) {
          const box = part.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
          if (document.elementFromPoint(x, y) === part) return [x, y];
        }
        return null;
      }, id);
      t.ok(point, id + ' can be clicked');
      await t.page.mouse.click(...point);
      await settled(t);
      const length = Math.hypot(...direction);
      t.eq((await pose(t)).from, direction.map(value => Math.round(value / length * 1000) / 1000 + 0), id);
      t.near(await t.eval(() => V3.roll), 0, 1e-5, id + ' is level');
    }
  },
  'the arrows go to the neighboring faces and rotate the view': async t => {
    await t.open();
    await look(t, [0, -1, 0]);
    await click(t, '[data-cube-turn="right"]');
    t.eq(await pose(t), { from: [1, 0, 0], up: [0, 0, 1] });
    await click(t, '[data-cube-turn="up"]');
    t.eq(await pose(t), { from: [0, 0, 1], up: [-1, 0, 0] });
    await click(t, '[data-cube-turn="down"]'); await click(t, '[data-cube-turn="left"]');
    t.eq(await pose(t), { from: [0, -1, 0], up: [0, 0, 1] });
    await click(t, '[data-cube-roll="1"]');
    t.eq(await pose(t), { from: [0, -1, 0], up: [1, 0, 0] });
    // the drag follows the screen when the view is on its side
    const canvas = await t.page.locator('#view3d canvas').boundingBox(), x = canvas.x + 60, y = canvas.y + canvas.height - 60;
    await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x + 40, y); await t.page.mouse.up();
    const turned = await pose(t);
    t.ok(turned.from[2] > 0.1 || turned.from[2] < -0.1, 'a sideways drag turns around the upright axis of the screen');
    t.near(turned.from[0], 0, 0.002);
    await look(t, [1, -1, 1]);
    t.eq(await t.eval(() => getComputedStyle($('[data-cube-turn="up"]')).visibility), 'hidden');
  },
  'dragging the cube turns the model without clicking a face, and settles on a near view': async t => {
    await t.open();
    await look(t, [0.4, -1, 0.5]);
    const before = await pose(t), box = await t.page.locator('.view-cube [data-face="front"] button').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x - 12, y, { steps: 3 }); await t.page.mouse.up();
    await settled(t);
    const after = await pose(t);
    t.ok(after.from[0] > before.from[0] + 0.1, 'the right side comes forward');
    t.near(after.from[2], before.from[2], 0.002);
    await look(t, [0.05, -1, 0.04]);
    await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x + 5, y); await t.page.mouse.move(x, y); await t.page.mouse.up();
    await settled(t);
    t.eq((await pose(t)).from, [0, -1, 0]);
  },
  'Fit keeps the side in view and Home can be changed': async t => {
    await t.open();
    const home = await pose(t);
    await click(t, '.view-cube [data-cube-view="front"].cube-middle');
    await t.eval(() => { V3.controls.target.x += 500; V3.camera.position.x += 500; V3.controls.update(); });
    await click(t, '[data-cube-view="fit"]');
    t.eq((await pose(t)).from, [0, -1, 0]);
    t.near(await t.eval(() => V3.controls.target.x), 0, 1e-6);
    const choose = async act => { await t.page.click('[data-cube-menu]'); await t.page.click(`[data-cube-act="${act}"]`); await settled(t); };
    await choose('sethome');
    await look(t, [1, 1, 1]);
    await click(t, '[data-cube-view="home"]');
    t.eq((await pose(t)).from, [0, -1, 0]);
    await choose('resethome');
    t.eq(await pose(t), home);
    await choose('size:large');
    t.near((await t.page.locator('.view-cube').evaluate(el => el.offsetWidth)), 80, 0.5);
  },
  'the orthographic view has the same scale, and picking and exports follow it': async t => {
    await t.open(); await t.plainDrawers();
    await look(t, [0, -1, 0]);
    t.ok(await t.eval(() => viewCamera().isPerspectiveCamera));
    await t.eval(() => setProjection('faces'));
    t.ok(await t.eval(() => viewCamera().isOrthographicCamera), 'straight on a face');
    const result = await t.eval(() => {
      const target = V3.controls.target, half = viewDistance() * Math.tan(halfAngle());
      const edge = target.clone().add(new THREE.Vector3(0, 0, half)).project(viewCamera());
      const r = V3.renderer.domElement.getBoundingClientRect();
      return { edge: edge.y, picked: pickPart3D(r.x + r.width / 2, r.y + r.height / 2), lines: drawerViewLines().length };
    });
    t.near(result.edge, 1, 1e-6);
    t.ok(result.picked, 'a part is picked'); t.ok(result.lines > 100, 'the drawing has lines');
    await look(t, [1, -1, 1]);
    t.ok(await t.eval(() => viewCamera().isPerspectiveCamera), 'perspective from an angle');
    await t.eval(() => setProjection('orthographic'));
    t.ok(await t.eval(() => viewCamera().isOrthographicCamera));
  },
  'Look at this face turns square to the clicked side': async t => {
    await t.open(); await t.plainDrawers();
    await look(t, [0.6, -1, 0.5]);
    const at = await t.eval(() => {
      const r = V3.renderer.domElement.getBoundingClientRect();
      for (let y = r.y + 60; y < r.bottom - 20; y += 9) for (let x = r.x + 40; x < r.right - 200; x += 9) {
        const hit = pick3D(x, y);
        if (hit && hit.face.normal.x > 0.999) return { x, y };
      }
      return null;
    });
    await t.page.mouse.click(at.x, at.y, { button: 'right' });
    await t.page.click('[data-part-act="face"]');
    await settled(t);
    t.eq(await pose(t), { from: [1, 0, 0], up: [0, 0, 1] });
  },
  'raw 3D mouse movement moves the model with the hand': async t => {
    await t.open();
    await t.eval(() => { window.sent = []; openMouse(message => sent.push(message)); receiveMouse({ state: 'direct', secure: true, settings: { speed: 1, upright: true, reverse: false } }); });
    const move = async (motion, settings = {}) => {
      await look(t, [0, -1, 0]);
      return t.eval(async ([motion, settings]) => {
        Object.assign(mouse3d.settings, { upright: true, reverse: false }, settings);
        const before = { target: V3.controls.target.clone(), distance: viewDistance() }, point = before.target.clone();
        for (let i = 0; i < 12; i++) { receiveMouse({ motion }); await new Promise(requestAnimationFrame); }
        receiveMouse({ motion: [0, 0, 0, 0, 0, 0] });
        await new Promise(done => setTimeout(done, 60));
        const from = new THREE.Vector3(0, 0, 1).applyQuaternion(V3.camera.quaternion), seen = point.project(V3.camera);
        return { x: seen.x, y: seen.y, zoom: viewDistance() / before.distance, from: from.toArray(), roll: V3.roll, idle: mouse3d.frame === 0 && !V3.mouseMoving };
      }, [motion, settings]);
    };
    const right = await move([1, 0, 0, 0, 0, 0]);
    t.ok(right.x > 0.02 && right.idle, 'pushed right, the model goes right');
    t.ok((await move([0, 0, 1, 0, 0, 0])).y < -0.02, 'pushed down, it goes down');
    t.ok((await move([0, 1, 0, 0, 0, 0])).zoom < 0.98, 'pulled closer, it comes closer');
    t.ok((await move([0, 0, 0, 1, 0, 0])).from[2] > 0.02, 'tilted towards you, its top comes into view');
    t.ok((await move([0, 0, 0, 0, 0, -1])).from[0] < -0.02, 'turned, its left side comes into view');
    t.near((await move([0, 0, 0, 0, 1, 0])).roll, 0, 1e-9, 'upright');
    t.ok(Math.abs((await move([0, 0, 0, 0, 1, 0], { upright: false })).roll) > 0.02, 'free');
    t.ok((await move([1, 0, 0, 0, 0, 0], { reverse: true })).x < -0.02, 'reversed');
  },
  'the 3Dconnexion software reads the camera and moves it': async t => {
    await t.open(); await t.plainDrawers();
    const result = await t.eval(() => {
      const answers = {}; openMouse(message => { if (message.id) answers[message.id] = message.value; });
      const read = name => { receiveMouse({ read: name, id: name }); return answers[name]; };
      const goal = new THREE.Object3D(), target = V3.controls.target.clone();
      goal.up.set(0, 0, 1); goal.position.copy(target).add(new THREE.Vector3(200, -300, 150)); goal.lookAt(target);
      // an Object3D looks along +Z where a camera looks along -Z
      goal.rotateY(Math.PI); goal.rotateZ(0.3); goal.updateMatrixWorld();
      receiveMouse({ write: 'motion', value: true });
      receiveMouse({ write: 'view.affine', value: goal.matrixWorld.toArray() });
      const affine = read('view.affine'), extents = read('model.extents');
      receiveMouse({ write: 'motion', value: false });
      receiveMouse({ write: 'hit.lookfrom', value: V3.camera.position.toArray() });
      receiveMouse({ write: 'hit.direction', value: target.clone().sub(V3.camera.position).toArray() });
      const kept = V3.camera.quaternion.clone(); V3.controls.update();
      return { off: Math.max(...affine.map((value, i) => Math.abs(value - goal.matrixWorld.elements[i]))), aim: V3.controls.target.distanceTo(target),
        extents: extents.length, hit: read('hit.lookat').length, unknown: read('pointer.position') === undefined, still: kept.angleTo(V3.camera.quaternion) };
    });
    t.near(result.off, 0, 1e-3, 'the camera is where the software put it');
    t.near(result.aim, 0, 1e-3, 'the center to turn around stays on the model');
    t.eq([result.extents, result.hit, result.unknown], [6, 3, true]);
    t.near(result.still, 0, 1e-6, 'a mouse drag afterwards continues from there');
    const scale = await t.eval(() => { setProjection('orthographic'); const e = MOUSE_READS['view.extents'](); receiveMouse({ write: 'view.extents', value: e.map(v => v / 2) }); return MOUSE_READS['view.extents']()[4] / e[4]; });
    t.near(scale, 0.5, 1e-6);
  },
  'the wooden cabinet works with the cube, face views and the 3D mouse': async t => {
    await t.open(); await t.act('newProject'); await t.act('workWood');
    const wood = await pose(t);
    t.near(wood.from[1], -0.834, 0.05, 'the cabinet starts from its own angle, at the front');
    await click(t, '.view-cube [data-cube-view="front"].cube-middle');
    t.eq((await pose(t)).from, [0, -1, 0]);
    await click(t, '[data-cube-view="fit"]');
    t.eq((await pose(t)).from, [0, -1, 0]);
    await click(t, '[data-cube-view="home"]');
    t.eq(await pose(t), wood);
    const at = await t.eval(() => {
      const r = V3.renderer.domElement.getBoundingClientRect();
      for (let y = r.y + 60; y < r.bottom - 20; y += 9) for (let x = r.x + 40; x < r.right - 200; x += 9) {
        const hit = pick3D(x, y);
        if (hit && hit.face.normal.x > 0.999) return { x, y };
      }
      return null;
    });
    t.ok(at, 'a side of the cabinet is in sight');
    await t.page.mouse.click(at.x, at.y, { button: 'right' });
    await t.page.click('[data-part-act="face"]');
    await settled(t);
    t.eq(await pose(t), { from: [1, 0, 0], up: [0, 0, 1] });
    const mouse = await t.eval(async () => {
      const answers = {}; openMouse(message => { if (message.id) answers[message.id] = message.value; });
      receiveMouse({ read: 'model.extents', id: 'size' });
      receiveMouse({ state: 'direct', secure: true, settings: { speed: 1, upright: true, reverse: false } });
      const before = V3.camera.position.clone();
      for (let i = 0; i < 12; i++) { receiveMouse({ motion: [0, 0, 0, 0, 0, -1] }); await new Promise(requestAnimationFrame); }
      receiveMouse({ motion: [0, 0, 0, 0, 0, 0] });
      const b = VIEW_MODEL.built.dims, e = answers.size;
      return { moved: before.distanceTo(V3.camera.position) > 1, wide: e[3] - e[0] >= b.width - 1, high: e[5] - e[2] >= b.height - 1 };
    });
    t.eq(mouse, { moved: true, wide: true, high: true });
    // the largest cabinet stays in front of the camera's far limit
    await t.eval(() => updateDrawerDesign(doc => Object.assign(doc.drawers.wood, { columns: 5, rows: 24 }))); await t.built();
    t.ok(await t.eval(() => { home3D(); const e = modelBounds(); return BUILD_ERR + VIEW_ERR === '' && viewDistance() + Math.hypot(e.x1 - e.x0, e.y1 - e.y0, e.z1 - e.z0) < V3.camera.far; }), 'a tall cabinet is drawn whole');
    await t.act('workAssembly');
    t.ok((await pose(t)).from[2] > 0.7, 'the drawers start from their own angle again');
  }
};
