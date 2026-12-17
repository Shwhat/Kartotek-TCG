const PREVIEW_FIELDS = ["opening", "dividerDepth", "dividerLift", "cardDepth", "cardLift"];
const PREVIEW_MEASUREMENTS = new WeakMap();
function normalizePreviewSettings(value) {
  const input = value && typeof value === "object" ? value : {};
  const drawers = {};
  for (const [key, fields] of Object.entries(input.drawers || {})) {
    if (!/^[1-6]-[1-6]$/.test(key) || !fields || typeof fields !== "object") continue;
    drawers[key] = {};
    if (typeof fields.cardSnap === "boolean") drawers[key].cardSnap = fields.cardSnap;
    for (const field of PREVIEW_FIELDS) {
      const setting = fields[field];
      if (!setting || !Number.isFinite(setting.value)) continue;
      const unit = field === "dividerDepth" && setting.unit === "slot" ? "slot" : setting.unit === "mm" ? "mm" : "percent";
      drawers[key][field] = { unit, value: clamp(setting.value, 0, unit === "percent" ? 100 : 1e4) };
    }
  }
  return { selected: typeof input.selected === "string" ? input.selected : "", drawers };
}
function previewDrawerKey(d, index) {
  return `${Math.floor(index / d.columns) + 1}-${index % d.columns + 1}`;
}
function nearestPreviewSlot(slots, distance) {
  return slots.reduce((best, depth, index) =>
    Math.abs(depth - distance) < Math.abs(slots[best] - distance) ? index : best, 0);
}
function snapSavedPreviewSlots(settings, d) {
  const slots = drawerSlotPositions(d).sort((a, b) => a - b);
  if (!slots.length) return;
  for (const fields of Object.values(settings.drawers)) {
    const previous = fields.dividerDepth;
    if (previous && previous.unit !== "slot") {
      const distance = previous.unit === "mm" ? previous.value : previous.value * d.depth / 100;
      fields.dividerDepth = { unit: "slot", value: nearestPreviewSlot(slots, distance) };
    }
  }
}
function previewMeasurements(model, d, index) {
  if (!PREVIEW_MEASUREMENTS.has(model)) PREVIEW_MEASUREMENTS.set(model, new Map());
  const cache = PREVIEW_MEASUREMENTS.get(model);
  if (cache.has(index)) return cache.get(index);
  const dims = drawerDimensions(d);
  const front = d.frontOverlap || d.frontExtraWidth > 0 || d.frontExtraHeight > 0;
  const thickness = front ? d.frontThickness : 0;
  const recessed = d.frontOverlap && d.alignFront && d.recessFront;
  const y = d.frontOverlap ? (recessed ? thickness : 0) - d.pullOut : d.clearance - d.pullOut + thickness;
  const insideFront = y - dims.frontShift + d.wall;
  const divider = model.meshes.filter((mesh) => mesh.key.startsWith(`divider-${index + 1}-`));
  const card = (model.previewMeshes || []).filter((mesh) => mesh.key === `card-preview-${index + 1}`);
  const dividerBounds = divider.length ? meshBounds(divider) : null;
  const cardBounds = card.length ? meshBounds(card) : null;
  const measurements = {
    length: dims.trayD - dims.frontShift,
    depth: d.depth,
    dividerHeight: dividerBounds ? dividerBounds.z1 - dividerBounds.z0 : 0,
    dividerThickness: dividerBounds ? dividerBounds.y1 - dividerBounds.y0 : 0,
    cardThickness: cardBounds ? cardBounds.y1 - cardBounds.y0 : 0,
    cardHeight: cardBounds ? cardBounds.z1 - cardBounds.z0 : 0,
    dividerDepth: dividerBounds ? (dividerBounds.y0 + dividerBounds.y1) / 2 - insideFront : 0,
    cardDepth: cardBounds ? (cardBounds.y0 + cardBounds.y1) / 2 - insideFront : 0
  };
  cache.set(index, measurements);
  return measurements;
}
function previewPlacement(model, d, index, settings) {
  const defaults = previewMeasurements(model, d, index);
  const fields = settings?.drawers?.[previewDrawerKey(d, index)] || {};
  const lengths = {
    opening: d.stopEnabled ? drawerStopLayout(d).maxOpening : defaults.length,
    dividerDepth: defaults.depth,
    cardDepth: defaults.depth,
    dividerLift: defaults.dividerHeight,
    cardLift: defaults.cardHeight
  };
  const fallback = {
    opening: index === 0 ? defaults.length / 2 : 0,
    dividerDepth: defaults.dividerDepth,
    cardDepth: defaults.cardDepth,
    dividerLift: 0,
    cardLift: 0
  };
  const slots = drawerSlotPositions(d).sort((a, b) => a - b);
  const result = { defaults, lengths, slots, dividerSlot: -1 };
  for (const field of PREVIEW_FIELDS) {
    const setting = fields[field];
    const distance = setting ? setting.unit === "mm" ? setting.value : setting.value * lengths[field] / 100 : fallback[field];
    if (field === "dividerDepth" && slots.length) {
      result.dividerSlot = setting?.unit === "slot"
        ? clamp(Math.round(setting.value), 0, slots.length - 1)
        : nearestPreviewSlot(slots, distance);
      result[field] = slots[result.dividerSlot];
    } else result[field] = clamp(distance, 0, lengths[field]);
  }
  if (defaults.dividerHeight && (fields.cardSnap || !fields.cardDepth)) {
    const divider = fields.cardSnap ? result.dividerDepth : defaults.dividerDepth;
    const halfCard = defaults.cardThickness/2;
    result.cardDepth = clamp(divider - defaults.dividerThickness/2 - halfCard - 0.4,
      halfCard, Math.max(halfCard, d.depth - halfCard));
  }
  return result;
}
const PREVIEW_TRANSFORMS = new WeakMap();
function positionPreviewMesh(source, y, z) {
  const cached = PREVIEW_TRANSFORMS.get(source);
  if (cached && cached.y === y && cached.z === z) {
    cached.mesh.slot = source.slot;
    cached.mesh.key = source.key;
    cached.mesh.name = source.name;
    return cached.mesh;
  }
  const pos = new Float32Array(source.pos);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i + 1] += y;
    pos[i + 2] += z;
  }
  const mesh = { ...source, pos, previewSource: source, previewOffset: [0, y, z] };
  PREVIEW_TRANSFORMS.set(source, { y, z, mesh });
  return mesh;
}
function previewSelection() {
  if (!PROJECT || VIEW_DOC?.kind !== "drawers" || VIEW_MODEL?.kind !== "drawers") return null;
  const d = VIEW_DOC.drawers;
  const keys = Array.from({ length: d.columns * d.rows }, (_, index2) => previewDrawerKey(d, index2));
  const settings = PROJECT.preview;
  const key = keys.includes(settings.selected) ? settings.selected : keys[0];
  const index = keys.indexOf(key);
  return { d, keys, settings, key, index, placement: previewPlacement(VIEW_MODEL, d, index, settings) };
}
function previewPositionControls() {
  const selection = previewSelection();
  if (!selection) return "";
  const { d, keys, settings, key, placement } = selection;
  const fields = settings.drawers[key] || {};
  const control = (label, field) => {
    const unit = fields[field]?.unit || "percent";
    const length = placement.lengths[field];
    const value = unit === "mm" ? placement[field] : length ? placement[field] * 100 / length : 0;
    const maximum = unit === "mm" ? length : 100;
    return `<div class="preview-position"><label for="preview-${field}">${label}</label><div class="pair"><input id="preview-${field}" type="number" data-preview-field="${field}" min="0" max="${maximum}" step="0.1" value="${r2(value)}"><select data-preview-unit="${field}" aria-label="${label} units"><option value="percent" ${unit === "percent" ? "selected" : ""}>%</option><option value="mm" ${unit === "mm" ? "selected" : ""}>mm</option></select></div><input type="range" data-preview-field="${field}" aria-label="${label}" min="0" max="${maximum}" step="0.1" value="${value}"></div>`;
  };
  const slots = `<label class="prow">Divider slot<select data-preview-slot>${placement.slots.map((_, i) =>
    `<option value="${i}" ${i === placement.dividerSlot ? "selected" : ""}>Slot ${i + 1}</option>`).join("")}</select></label>`;
  const cardSnap = placement.defaults.dividerHeight
    ? `<label class="prow">Snap to divider front<input type="checkbox" data-preview-snap ${fields.cardSnap ? "checked" : ""}></label>` : "";
  return `<details id="preview-positions" ${$("#preview-positions")?.open === false ? "" : "open"}><summary>Preview positions</summary>${workViewKind() === "drawers" ? '<div class="note">Select Assembly to view the divider and example card positions.</div>' : ""}<label class="prow">Drawer<select data-preview-drawer>${keys.map((value) => `<option value="${value}" ${value === key ? "selected" : ""}>Drawer ${value}</option>`).join("")}</select></label>
    <details open data-tree-key="preview:drawer"><summary>Drawer</summary>${control("Drawer opening", "opening")}</details>
    <details open data-tree-key="preview:divider"><summary>Divider</summary>${placement.defaults.dividerHeight ? slots + control("Divider lift", "dividerLift") : '<div class="note">Enable divider slots to position a divider.</div>'}</details>
    <details open data-tree-key="preview:card"><summary>Example card</summary>${placement.defaults.cardHeight ? cardSnap + (fields.cardSnap && cardSnap ? "" : control("Card depth from front", "cardDepth")) + control("Card lift", "cardLift") : ""}</details>
    <button type="button" class="btn small" data-preview-reset>Reset this drawer</button>
    <div class="note">${d.stopEnabled?'Opening is limited by the retention stops.':'Opening uses the full tray length.'} Card depth uses the usable interior length. Slots are numbered from the front. Lift uses the displayed object's height.</div></details>`;
}
function refreshPreviewPlacement() {
  if (!PROJECT) return;
  if (MODEL?.kind === "drawers") MESHES = drawerPreviewMeshes(MODEL, L.drawers, PROJECT.preview);
  if (VIEW_MODEL?.kind !== "drawers") return;
  VIEW_MESHES = drawerPreviewMeshes(VIEW_MODEL, VIEW_DOC.drawers, PROJECT.preview);
  if (workViewKind() === "drawers") VIEW_MESHES = VIEW_MESHES.filter((mesh) => !mesh.key.startsWith("label-") && mesh.role !== "divider" && mesh.role !== "card-preview");
  draw2D();
  if (!V3.group) {
    draw3D();
    return;
  }
  const meshes = new Map(VIEW_MESHES.map((mesh) => [mesh.previewSource || mesh, mesh]));
  for (const child of V3.group.children) {
    const mesh = meshes.get(child.userData.previewSource);
    if (!mesh) continue;
    if (child.userData.previewShared) {
      const shared = sharedPreviewGeometry(mesh);
      if (!shared) {
        draw3D();
        return;
      }
      child.position.fromArray(shared.offset);
      continue;
    }
    const offset = mesh.previewOffset || [0, 0, 0];
    const original = child.userData.previewOffset;
    child.position.set(offset[0] - original[0], offset[1] - original[1], offset[2] - original[2]);
  }
  paint3D();
}
let previewFrame = 0;
function schedulePreviewPlacement() {
  const project = PROJECT;
  cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(() => {
    if (project === PROJECT) refreshPreviewPlacement();
  });
  projectChanged();
  scheduleAutosave();
}
let previewControlsUpdating = false;
function changePreviewPosition(input) {
  if (previewControlsUpdating) return;
  previewControlsUpdating = true;
  try {
    const selection = previewSelection();
    if (!selection) return;
    const { settings, key, placement } = selection;
    if (input.hasAttribute("data-preview-drawer")) {
      settings.selected = input.value;
      projectChanged();
      scheduleAutosave();
      renderPartToggles();
      return;
    }
    if (input.hasAttribute("data-preview-snap")) {
      const fields = settings.drawers[key] || (settings.drawers[key] = {});
      fields.cardSnap = input.checked;
      if (!input.checked && !fields.cardDepth) fields.cardDepth = { unit: "mm", value: placement.cardDepth };
      schedulePreviewPlacement();
      renderPartToggles();
      return;
    }
    if (input.hasAttribute("data-preview-slot")) {
      const fields = settings.drawers[key] || (settings.drawers[key] = {});
      fields.dividerDepth = { unit: "slot", value: Number(input.value) };
      schedulePreviewPlacement();
      return;
    }
    const field = input.dataset.previewField || input.dataset.previewUnit;
    if (!PREVIEW_FIELDS.includes(field)) return;
    if (input.dataset.previewField && (!input.value.trim() || !Number.isFinite(Number(input.value)))) {
      renderPartToggles();
      flash("Enter a finite preview position.");
      return;
    }
    const fields = settings.drawers[key] || (settings.drawers[key] = {});
    const unit = input.dataset.previewUnit ? input.value : fields[field]?.unit || "percent";
    const length = placement.lengths[field];
    const value = input.dataset.previewUnit ? unit === "mm" ? placement[field] : length ? placement[field] * 100 / length : 0 : Number(input.value);
    fields[field] = { unit, value: clamp(value, 0, unit === "mm" ? length : 100) };
    schedulePreviewPlacement();
    if (input.dataset.previewUnit) renderPartToggles();
    else for (const element of $$(`[data-preview-field="${field}"]`)) element.value = r2(fields[field].value);
  } finally {
    previewControlsUpdating = false;
  }
}
document.addEventListener("input", (event) => {
  if (event.target.matches('#preview-positions input[type="range"]')) changePreviewPosition(event.target);
});
document.addEventListener("change", (event) => {
  if (event.target.closest("#preview-positions")) changePreviewPosition(event.target);
});
document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-preview-reset]")) return;
  const selection = previewSelection();
  if (!selection) return;
  previewControlsUpdating = true;
  try {
    delete selection.settings.drawers[selection.key];
    schedulePreviewPlacement();
    renderPartToggles();
  } finally {
    previewControlsUpdating = false;
  }
});
