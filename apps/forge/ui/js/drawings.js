// Engineering sheets use model coordinates in millimeters throughout.
const DRAWING_GEOMETRY = new WeakMap();
function drawingGeometry(mesh) {
  if (!DRAWING_GEOMETRY.has(mesh)) DRAWING_GEOMETRY.set(mesh, { projections: new Map() });
  return DRAWING_GEOMETRY.get(mesh);
}
function drawingEdges(mesh) {
  const cached = drawingGeometry(mesh);
  if (cached.edges) return cached.edges;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(mesh.pos, 3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.idx, 1));
  const edges = new THREE.EdgesGeometry(geometry, 20);
  const points = Array.from(edges.attributes.position.array);
  edges.dispose(); geometry.dispose();
  cached.edges = points;
  return points;
}
function drawingSection(mesh, axis, offset) {
  const lines = [];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const triangle = Array.from(mesh.idx.slice(i, i + 3), index => Array.from(mesh.pos.slice(index * 3, index * 3 + 3)));
    const hits = [];
    for (let j = 0; j < 3; j++) {
      const a = triangle[j], b = triangle[(j + 1) % 3];
      if ((a[axis] < offset) === (b[axis] < offset)) continue;
      const t = (offset - a[axis]) / (b[axis] - a[axis]);
      hits.push(a.map((v, k) => v + t * (b[k] - v)));
    }
    if (hits.length === 2) lines.push(...hits.flat());
  }
  return lines;
}
function drawingProjection(mesh, view, axis, offset) {
  const cached = drawingGeometry(mesh);
  const key = view === 4 ? `section/${axis}/${offset}` : view;
  if (cached.projections.has(key)) return cached.projections.get(key);
  const source = view === 4 ? drawingSection(mesh, axis, offset) : drawingEdges(mesh);
  const points = new Float64Array(source.length / 3 * 2);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0, j = 0; i < source.length; i += 3, j += 2) {
    const x = source[i], y = source[i + 1], z = source[i + 2];
    let u, v;
    switch (view) {
      case 0: u = x; v = -z; break;
      case 1: u = y; v = -z; break;
      case 2: u = x; v = -y; break;
      case 3: u = (x - y) * .7071; v = (x + y) * .4082 - z * .8165; break;
      case 4: u = source[i + (axis + 1) % 3]; v = -source[i + (axis + 2) % 3]; break;
    }
    points[j] = u; points[j + 1] = v;
    x0 = Math.min(x0, u); y0 = Math.min(y0, v);
    x1 = Math.max(x1, u); y1 = Math.max(y1, v);
  }
  if (view === 4 && cached.sectionKey) cached.projections.delete(cached.sectionKey);
  if (view === 4) cached.sectionKey = key;
  const result = { points, x0, y0, x1, y1 };
  cached.projections.set(key, result);
  return result;
}
const DRAWING_PAPERS = {
  letter: ["Letter (8.5 x 11 in)", 215.9, 279.4],
  legal: ["Legal (8.5 x 14 in)", 215.9, 355.6],
  tabloid: ["Tabloid (11 x 17 in)", 279.4, 431.8],
  a4: ["A4", 210, 297],
  a3: ["A3", 297, 420]
};
const DRAWING_VIEWS = ["Front", "Side", "Top", "Isometric", "Section"];
const DRAWING_SCOPES = [
  ["drawer", "Drawer"], ["label", "Label"], ["housing", "Housing"], ["divider", "Divider"],
  ["assembly", "Assembly views"], ["all", "Complete project"], ["drawers", "Drawer system"], ["selected", "Selected components"]
];
function validDrawingCapture(capture) {
  return typeof capture?.title === "string" && typeof capture.png === "string" &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(capture.png) &&
    Number.isFinite(capture.aspect) && capture.aspect > 0;
}
function normalizeDrawingSettings(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  const layout = normalizeDrawingLayout(input);
  const entries = Array.isArray(input.packagePages) ? input.packagePages :
    (Array.isArray(input.captures) ? input.captures.map(capture => ({ capture, layout })) : []);
  return {
    ...layout,
    packagePages: entries.flatMap(entry => {
      if (validDrawingCapture(entry?.capture)) {
        return [{ capture: entry.capture, layout: normalizeDrawingLayout(entry.layout), selected: entry.selected === true }];
      }
      if (!entry?.layout || typeof entry.name !== "string") return [];
      return [{ layout: normalizeDrawingLayout(entry.layout), name: entry.name,
        occurrence: Number.isInteger(entry.occurrence) && entry.occurrence >= 0 ? entry.occurrence : 0,
        selected: entry.selected === true }];
    }),
    exportFormat: ["svg", "dxf", "png", "pdf"].includes(input.exportFormat) ? input.exportFormat : "pdf",
    exportScope: ["all", "custom", "selected"].includes(input.exportScope) ? input.exportScope : "current"
  };
}
function normalizeDrawingLayout(value) {
  const input = value && typeof value === "object" ? value : {};
  const finite = (key, fallback, min, max) => Number.isFinite(Number(input[key])) ? clamp(Number(input[key]), min, max) : fallback;
  return {
    paper: Object.hasOwn(DRAWING_PAPERS, input.paper) ? input.paper : "letter",
    orientation: input.orientation === "portrait" ? "portrait" : "landscape",
    margin: finite("margin", 10, 5, 40),
    scale: ["auto", "1", "0.5", "0.25", "0.1"].includes(input.scale) ? input.scale : "auto",
    scope: DRAWING_SCOPES.some(([key]) => key === input.scope) ? input.scope : "all",
    excluded: Array.isArray(input.excluded) ? input.excluded.filter((key) => typeof key === "string") : [],
    views: Array.isArray(input.views) ? DRAWING_VIEWS.filter((name) => input.views.includes(name)) : [...DRAWING_VIEWS],
    axis: Math.round(finite("axis", 0, 0, 2)),
    offset: finite("offset", 0, -1e4, 1e4),
    dimensions: input.dimensions !== false,
    precision: Math.round(finite("precision", 2, 0, 4)),
    schedule: input.schedule !== false,
    page: Math.round(finite("page", 0, 0, 1e4))
  };
}
function engineeringPages(meshes, title, settings, notes = [], captures = [], firstCaptureNumber = 1) {
  const paper = DRAWING_PAPERS[settings.paper];
  const [width, height] = settings.orientation === "landscape" ? [paper[2], paper[1]] : [paper[1], paper[2]];
  const margin = settings.margin, pages = [];
  const deferredViews = [];
  const measure = (value) => Number(value.toFixed(settings.precision)).toString();
  const newPage = (name) => {
    const page = { name, width, height, lines: [], texts: [{ x: margin, y: margin + 4, value: title }, { x: margin, y: margin + 11, value: name }] };
    pages.push(page);
    return page;
  };
  DRAWING_VIEWS.forEach((name, index) => {
    if (!settings.views.includes(name)) return;
    const page = newPage(name);
    if (settings.lazyViews) { deferredViews.push({ page, name }); return; }
    page.texts[1].value += " - dimensions in mm";
    const critical = settings.dimensions ? (settings.critical || []) : [];
    critical.forEach((note, row) => page.texts.push({ x: margin, y: margin + 18 + row * 4, value: note.replace(/-?\d+\.\d+/g, value => measure(Number(value))) }));
    const projections = meshes.map(mesh => drawingProjection(mesh, index, settings.axis, settings.offset));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const bounds of projections) {
      x0 = Math.min(x0, bounds.x0); y0 = Math.min(y0, bounds.y0);
      x1 = Math.max(x1, bounds.x1); y1 = Math.max(y1, bounds.y1);
    }
    if (x0 === Infinity) {
      page.texts.push({ x: margin, y: margin + 25, value: "No intersections at this section position." });
      return;
    }
    const w = x1 - x0, h = y1 - y0, availableW = width - 2 * margin - 22, availableH = height - 2 * margin - 50 - critical.length * 4;
    const fit = Math.min(availableW / (w || 1), availableH / (h || 1));
    const scale = settings.scale === "auto" ? fit : Number(settings.scale);
    if (scale > fit + 1e-6) throw new Error(name + " exceeds the printable area at the selected scale. Choose a smaller scale, larger paper, or automatic fit.");
    const ox = margin + (availableW - w * scale) / 2, oy = margin + 25 + critical.length * 4 + (availableH - h * scale) / 2;
    for (const { points } of projections) {
      for (let i = 0; i < points.length; i += 4) {
        page.lines.push([ox + (points[i] - x0) * scale, oy + (points[i + 1] - y0) * scale,
          ox + (points[i + 2] - x0) * scale, oy + (points[i + 3] - y0) * scale]);
      }
    }
    page.texts.push({ x: margin, y: height - margin - 8, value: "Scale " + measure(scale) + ":1" + (index === 4 ? "   Section " + "XYZ"[settings.axis] + " = " + measure(settings.offset) + " mm" : "") });
    if (settings.dimensions && index < 3) {
      const bottom = oy + h * scale + 8, right = ox + w * scale + 8;
      page.lines.push([ox, bottom, ox + w * scale, bottom], [right, oy, right, oy + h * scale]);
      for (const x of [ox, ox + w * scale]) page.lines.push([x, bottom - 2, x, bottom + 2]);
      for (const y of [oy, oy + h * scale]) page.lines.push([right - 2, y, right + 2, y]);
      page.texts.push({ x: ox + w * scale / 2, y: bottom - 2, value: measure(w) }, { x: right + 2, y: oy + h * scale / 2, value: measure(h) });
    }
  });
  if (settings.schedule && meshes.length) {
    const rows = meshes.map((mesh) => {
      const b = meshBounds([mesh]);
      return (mesh.name || mesh.key) + ": size " + [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0].map(measure).join(" x ") + " mm; origin " + [b.x0, b.y0, b.z0].map(measure).join(", ") + " mm";
    }).concat(notes.map((note) => note.replace(/-?\d+\.\d+/g, (value) => measure(Number(value)))));
    let page, y = height;
    const maxCharacters = Math.max(20, Math.floor((width - 2 * margin) / 1.9));
    for (const row of rows) {
      const words = String(row).split(/\s+/);
      let line = "";
      const wrapped = [];
      for (const word of words) {
        if (line.length + word.length + 1 > maxCharacters && line) {
          wrapped.push(line);
          line = "";
        }
        let remainder = word;
        while (remainder.length > maxCharacters) {
          if (line) {
            wrapped.push(line);
            line = "";
          }
          wrapped.push(remainder.slice(0, maxCharacters));
          remainder = remainder.slice(maxCharacters);
        }
        line += (line ? " " : "") + remainder;
      }
      if (line) wrapped.push(line);
      for (const value of wrapped) {
        if (y > height - margin - 16) {
          page = newPage("Dimension schedule");
          y = margin + 23;
        }
        page.texts.push({ x: margin, y, value });
        y += 6;
      }
    }
  }
  captures.forEach((capture, index) => {
    const page = newPage("Assembly view " + (index + firstCaptureNumber));
    page.texts[0].value = capture.title;
    const availableH = height - 2 * margin - 26;
    const w = Math.min(width - 2 * margin, availableH * capture.aspect), h = w / capture.aspect;
    page.image = { png: capture.png, x: (width - w) / 2, y: margin + 16 + (availableH - h) / 2, w, h };
  });
  pages.forEach((page, i) => page.texts.push({ x: margin, y: height - margin, value: BRAND.name + " | Page " + (i + 1) + " of " + pages.length }));
  for (const { page, name } of deferredViews) {
    const footer = page.texts[page.texts.length - 1];
    let rendered;
    const content = () => {
      if (!rendered) {
        rendered = engineeringPages(meshes, title, { ...settings, views: [name], schedule: false, lazyViews: false })[0];
        rendered.texts[rendered.texts.length - 1] = footer;
      }
      return rendered;
    };
    Object.defineProperties(page, {
      lines: { get: () => content().lines },
      texts: { get: () => content().texts }
    });
  }
  return pages;
}
function engineeringSheet(meshes, title, axis = 0, offset = 0, notes = []) {
  return engineeringPages(meshes, title, { ...normalizeDrawingSettings(), axis, offset }, notes)[0];
}
const DRAWING_SVG = new WeakMap();
function drawingSVG(sheet) {
  if (DRAWING_SVG.has(sheet)) return DRAWING_SVG.get(sheet);
  const path = sheet.lines.map(([x, y, x2, y2]) => `M${f6(x)} ${f6(y)}L${f6(x2)} ${f6(y2)}`).join('');
  const image = sheet.image;
  const picture = image ? `<image x="${image.x}" y="${image.y}" width="${image.w}" height="${image.h}" href="${image.png}"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}mm" height="${sheet.height}mm" viewBox="0 0 ${sheet.width} ${sheet.height}"><rect width="100%" height="100%" fill="white"/>${picture}<path fill="none" stroke="black" stroke-width=".2" d="${path}"/><g fill="black" font-family="sans-serif" font-size="3">${sheet.texts.map(t => `<text x="${t.x}" y="${t.y}">${xmlEsc(t.value)}</text>`).join('')}</g></svg>`;
  DRAWING_SVG.set(sheet, svg);
  return svg;
}
function drawingDXF(sheet) {
  const out = ['0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES'];
  for (const [x,y,x2,y2] of sheet.lines) out.push('0','LINE','8','DRAWING','10',x,'20',-y,'11',x2,'21',-y2);
  for (const t of sheet.texts) out.push('0','TEXT','8','DIMENSIONS','10',t.x,'20',-t.y,'40','3','1',t.value.replace(/[\r\n]/g,' '));
  return out.concat('0','ENDSEC','0','EOF').join('\n');
}
function drawingPDF(sheets, pictures = new Map()) {
  const pages = Array.isArray(sheets) ? sheets : [sheets];
  const objects = ["", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const ids = [], scale = 72 / 25.4;
  for (const page of pages) {
    const picture = pictures.get(page);
    let imageResource = "", imageCommand = "";
    if (picture) {
      const { x, y, w, h } = page.image;
      imageResource = ` /XObject << /Photo ${objects.length + 1} 0 R >>`;
      imageCommand = `q ${w * scale} 0 0 ${h * scale} ${x * scale} ${(page.height - y - h) * scale} cm /Photo Do Q`;
      objects.push(`<< /Type /XObject /Subtype /Image /Width ${picture.width} /Height ${picture.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${picture.hex.length} >>\nstream\n${picture.hex}\nendstream`);
    }
    const id = objects.length + 1, contentId = id + 1;
    ids.push(id);
    const height = page.height * scale;
    const content = ["0.5 w", imageCommand, ...page.lines.map(([x, y, x2, y2]) => `${x * scale} ${height - y * scale} m ${x2 * scale} ${height - y2 * scale} l S`), ...page.texts.map((t) => `BT /F1 8 Tf ${t.x * scale} ${height - t.y * scale} Td (${t.value.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&")}) Tj ET`)].join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width * scale} ${height}] /Resources << /Font << /F1 3 0 R >>${imageResource} >> /Contents ${contentId} 0 R >>`, `<< /Length ${content.length} >>
stream
${content}
endstream`);
  }
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${ids.map((id) => id + " 0 R").join(" ")}] /Count ${pages.length} >>`;
  const info = objects.push(`<< /Creator (${BRAND.name}) >>`);
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((object, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj
${object}
endobj
`;
  });
  const start = pdf.length;
  pdf += `xref
0 ${objects.length + 1}
${"0000000000 65535 f "}
${offsets.map((offset) => String(offset).padStart(10, "0") + " 00000 n \n").join("")}trailer
<< /Size ${objects.length + 1} /Root 1 0 R /Info ${info} 0 R >>
startxref
${start}
%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}
let drawingBuildSequence = 0;
let drawingZoom = 100;
let drawingFit = true;
function resizeDrawingSheet() {
  const svg = $('#drawing-sheet svg');
  if (!svg) return;
  const width = Number(svg.getAttribute('viewBox').split(' ')[2]);
  const viewport = $('#drawing-viewport');
  const availableWidth = Math.max(100, viewport.clientWidth - 32);
  const height = Number(svg.getAttribute('viewBox').split(' ')[3]);
  const scale = drawingFit ? Math.min(availableWidth / width, Math.max(100, viewport.clientHeight - 32) / height) : drawingZoom / 100;
  $('#drawing-sheet').style.width = width * scale + 'px';
  if ($('#drawing-zoom')) $('#drawing-zoom').value = Math.round(scale * 100);
}
function fitDrawingSheet() {
  drawingFit = true;
  resizeDrawingSheet();
}
new ResizeObserver(() => { if (PREFS.view === 'drawings') resizeDrawingSheet(); }).observe($('#drawing-viewport'));
let drawingData = null;
let drawingPages = [];
let drawingPackagePreview = null;
let drawingPageError = "";
function drawingSettings() {
  return PROJECT ? PROJECT.drawings : normalizeDrawingSettings();
}
function drawingPartKey(mesh) {
  return mesh.drawingGroup + "/" + mesh.key;
}
function scopedDrawingMeshes(components, settings) {
  return components.filter(mesh => {
    switch (settings.scope) {
      case "all": return true;
      case "selected": return !settings.excluded.includes(drawingPartKey(mesh));
      case "drawer": return mesh.drawingGroup === "drawers" && ["tray", "front", "handle", "holder", "stop-peg"].includes(mesh.role) && drawerPartIndex(mesh.key) === "1";
      case "housing": return mesh.drawingGroup === "drawers" && mesh.role === "housing";
      default: return mesh.drawingGroup === settings.scope;
    }
  });
}
function drawingCriticalDimensions(scope, designs) {
  const [drawer, label, divider] = designs;
  const d = drawer.drawers;
  const triple = (w, h, depth) => [w, h, depth].map(f6).join(" x ") + " mm (W x H x D)";
  switch (scope) {
    case "drawer": return [
      "Clear interior " + triple(d.width, d.height, d.depth),
      `Tray wall ${f6(d.wall)} mm, rear wall ${f6(d.drawerRearWall)} mm, floor ${f6(d.floor)} mm`,
      ...(d.slotCount ? [`Divider slots ${d.slotCount}, width ${f6(d.slotWidth)} mm, depth ${f6(d.slotDepth)} mm, height ${f6(d.slotHeight)} mm`] : []),
      ...(d.handle === "purchased" ? [`Knob through-hole diameter ${f6(d.knobHoleDiameter)} mm`,
        ...(d.knobSinkDepth ? [`Screw seat diameter ${f6(d.knobSinkDiameter)} mm, depth ${f6(d.knobSinkDepth)} mm`] : [])] : [])
    ];
    case "housing": {
      const dims = drawerDimensions(d);
      return [
        `Opening width ${f6(dims.openW)} mm, height ${f6(dims.openH)} mm`,
        `Wall ${f6(d.housingWall)} mm, rear wall ${f6(d.housingRearWall)} mm`,
        `Drawer clearance ${f6(d.clearance)} mm per side`
      ];
    }
    case "label": return [
      "Label base " + triple(label.size.w, label.size.h, label.size.t),
      `Corner radius ${f6(label.size.r)} mm`
    ];
    case "divider": return [
      "Divider blank " + triple(divider.size.w, divider.size.h, divider.size.t),
      `Tab width ${f6(divider.size.w - 2 * divider.div.tabInset)} mm, height ${f6(divider.div.tabH)} mm`
    ];
    default: return [];
  }
}
function drawingPageOptions() {
  return drawingPages.map((page, i) => `<option value="${i}" ${drawingSettings().page === i ? "selected" : ""}>${i + 1}. ${esc(page.name)}</option>`).join("");
}
function showDrawingPage() {
  const settings = drawingSettings();
  settings.page = clamp(settings.page, 0, Math.max(0, drawingPages.length - 1));
  const page = drawingPackagePreview?.sheet || drawingPages[settings.page];
  try {
    $("#drawing-sheet").innerHTML = page ? drawingSVG(page) : esc(drawingPageError || "Select at least one component and one view or dimension schedule.");
  } catch (error) {
    $("#drawing-sheet").textContent = error.message;
  }
  $$("[data-drawing-page]").forEach((select) => {
    select.innerHTML = (drawingPackagePreview ? '<option value="" selected>Custom package preview</option>' : "") + drawingPageOptions();
    if (drawingPackagePreview) select.value = "";
  });
  $$("[data-drawing-page-button]").forEach((button) => button.classList.toggle("on", Number(button.dataset.drawingPageButton) === settings.page));
  $("[data-drawing-add-page]")?.toggleAttribute("disabled", !page || !!drawingPackagePreview || drawingBusy);
  resizeDrawingSheet();
}
function drawingSnapshotMatches(data = drawingData) {
  return data?.project === PROJECT &&
    data.designs.every(doc => JSON.stringify(projectDesign(doc.kind)) === JSON.stringify(doc)) &&
    JSON.stringify(projectLabelDocs(data.designs[0])) === JSON.stringify(data.labels);
}
function packageDrawingSheet(entry, data, captureNumber = 1) {
  if (entry.capture) return engineeringPages([], entry.capture.title, {
    ...entry.layout, views: [], schedule: false
  }, [], [entry.capture], captureNumber)[0];
  const sheet = generateDrawingPages(entry.layout, data).filter(page => page.name === entry.name)[entry.occurrence];
  if (!sheet) throw new Error("Saved page is unavailable for the current design: " + entry.name);
  return sheet;
}
let packagePreviewRequest = 0;
async function previewDrawingPackagePage(entry) {
  const request = ++packagePreviewRequest, project = PROJECT;
  if (PREFS.view !== "drawings") {
    if (!$("#aboutview").classList.contains("hidden")) closeAbout();
    setView("drawings");
  }
  while (drawingBusy) await drawingBuildTask;
  rememberDesign();
  const current = () => project === PROJECT && PREFS.view === "drawings" && request === packagePreviewRequest &&
    project.drawings.packagePages.includes(entry);
  const data = entry.capture ? null : await buildDrawingData(project, [entry.layout], current);
  if (!current()) return;
  if (data && !drawingSnapshotMatches(data)) throw new Error("The design changed. Try again.");
  drawingPackagePreview = { sheet: packageDrawingSheet(entry, data), data };
  showDrawingPage();
}
function invalidateDrawingData(message) {
  drawingData=null;drawingPages=[];drawingPackagePreview=null;drawingPageError=message;showDrawingPage();
}
function generateDrawingPages(settings, data) {
  const { components, notes, designs, title } = data;
  const meshes = scopedDrawingMeshes(components, settings);
  if (!meshes.length) return [];
  const groups = new Set(meshes.map(mesh => mesh.drawingGroup));
  const critical = drawingCriticalDimensions(settings.scope, designs);
  const schedule = settings.scope === "housing" ? critical : [
    ...critical, ...notes.flatMap((list, i) => groups.has(designs[i].kind) ? list : [])
  ];
  const sheetTitle = {
    drawer: labelTitle(designs[0]) + " / Drawer 1-1",
    housing: labelTitle(designs[0]) + " / Housing",
    label: labelTitle(designs[1]) + " / Label",
    divider: labelTitle(designs[2]) + " / Divider",
  }[settings.scope] || title;
  return engineeringPages(meshes, sheetTitle, {
    ...settings, lazyViews: true, critical
  }, schedule);
}
function refreshDrawingPages(updateProperties = true) {
  if(!drawingSnapshotMatches()) {invalidateDrawingData(drawingPageError||'The design changed. Open Drawings to regenerate.');return;}
  const settings = drawingSettings();
  const captures = settings.packagePages.filter(entry => entry.capture);
  drawingPackagePreview = null;
  drawingPages = [];
  drawingPageError = "";
  try {
    drawingPages = settings.scope === "assembly" ?
      captures.map((entry, index) => packageDrawingSheet(entry, null, index + 1)) : generateDrawingPages(settings, drawingData);
    if (!drawingPages.length && settings.scope === "assembly") drawingPageError = "Use Add to drawing page in the 3D assembly view to capture a page.";
  } catch (e) {
    drawingPageError = e.message;
  }
  $("#drawing-controls").innerHTML = `<label>Page <select data-drawing-page aria-label="Drawing page"></select></label><label>Zoom (%) <input id="drawing-zoom" type="number" min="10" max="800" step="10" value="100"></label><button type="button" class="btn" id="drawing-fit">Fit page</button><button type="button" class="btn" data-drawing-add-page>Add this page to drawing list</button>`;
  $("#drawing-fit").onclick = fitDrawingSheet;
  $("#drawing-zoom").onchange = (e) => {
    drawingZoom = clamp(num(e.target.value, 100), 10, 800);
    drawingFit = false;
    resizeDrawingSheet();
  };
  if (updateProperties) renderDrawingProperties($("#props"));
  else {
    const tree = $("#drawing-page-tree");
    if (tree) {
      drawingPages.forEach((page, i) => {
        let button = tree.children[i];
        if (!button) {
          button = document.createElement("button");
          button.type = "button";
          button.className = "btn small";
          button.dataset.drawingPageButton = i;
          tree.appendChild(button);
        }
        button.textContent = i + 1 + ". " + page.name;
      });
      while (tree.children.length > drawingPages.length) tree.lastElementChild.remove();
    }
  }
  showDrawingPage();
}
function renderDrawingProperties(container) {
  if (!PROJECT) return;
  const settings = drawingSettings();
  const existing = container.querySelector("#drawing-properties");
  if(existing) rememberPropertyDetails(container);
  const root = document.createElement("details");
  root.id = "drawing-properties";
  root.className = "pgrp property-group";
  root.dataset.group = "Drawings";
  root.open = existing ? existing.open : PROPERTY_OPEN.get("Drawings") || PREFS.view === "drawings";
  const select = (label, key, options, id = "") => `<div class="prow"><label>${label}</label><select ${id ? `id="${id}"` : ""} data-drawing-setting="${key}">${options.map(([value, name]) => `<option value="${value}" ${String(settings[key]) === String(value) ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></div>`;
  const number = (label, key, min, max, step) => `<div class="prow"><label>${label}</label><input type="number" min="${min}" max="${max}" step="${step}" data-drawing-setting="${key}" value="${settings[key]}"></div>`;
  const checkbox = (label, key) => `<div class="prow"><label>${label}</label><input type="checkbox" data-drawing-setting="${key}" ${settings[key] ? "checked" : ""}></div>`;
  const components = drawingData?.project === PROJECT ? drawingData.components : [];
  root.innerHTML = `<summary>Drawings</summary>
    <details open><summary>Page setup</summary>${select("Paper size", "paper", Object.entries(DRAWING_PAPERS).map(([key, paper]) => [key, paper[0]]))}${select("Orientation", "orientation", [["landscape", "Landscape"], ["portrait", "Portrait"]])}${number("Margins (mm)", "margin", 5, 40, 1)}</details>
    <details open><summary>Drawing scale</summary>${select("Scale", "scale", [["auto", "Automatic fit"], ["1", "1:1"], ["0.5", "1:2"], ["0.25", "1:4"], ["0.1", "1:10"]])}</details>
    <details open><summary>Contents</summary>${select("Scope", "scope", DRAWING_SCOPES, "drawing-scope")}
    <details><summary>Components</summary>${components.map((mesh, i) => `<label class="drawing-choice"><input type="checkbox" data-drawing-part="${i}" data-part-key="${esc(drawingPartKey(mesh))}" ${settings.excluded.includes(drawingPartKey(mesh)) ? "" : "checked"}>${esc(mesh.drawingGroup + " / " + mesh.name)}</label>`).join("")}</details>
    ${DRAWING_VIEWS.map((name) => `<label class="drawing-choice"><input type="checkbox" data-drawing-view="${name}" ${settings.views.includes(name) ? "checked" : ""}>${name}</label>`).join("")}
    ${select("Section axis", "axis", [[0, "X"], [1, "Y"], [2, "Z"]], "drawing-axis")}${number("Section position (mm)", "offset", -1e4, 1e4, 0.1)}${checkbox("Dimension schedule", "schedule")}</details>
    <details open><summary>Pages</summary><div id="drawing-page-tree">${drawingPages.map((page, i) => `<button type="button" class="btn small" data-drawing-page-button="${i}">${i + 1}. ${esc(page.name)}</button>`).join("")}</div><div id="drawing-package-pages"></div></details>
    <details open><summary>Dimensions</summary>${checkbox("Show dimensions", "dimensions")}${number("Decimal places", "precision", 0, 4, 1)}</details>
    <details open><summary>Export</summary>${select("Format", "exportFormat", [["pdf", "PDF"], ["svg", "SVG"], ["dxf", "DXF"], ["png", "PNG"]])}${select("Pages", "exportScope", [["current", "Current page"], ["custom", "Custom package"], ["selected", "Selected pages"], ["all", "All pages"]])}<button type="button" class="btn" data-drawing-export>Export drawing</button></details>`;
  if (existing) existing.replaceWith(root);
  else container.appendChild(root);
  renderDrawingPackage();
  syncPropertyTree(container);
}
function renderDrawingPackage() {
  const list = $("#drawing-package-pages");
  if (!list) return;
  const entries = drawingSettings().packagePages;
  list.innerHTML = entries.length ? '<h4>Custom drawing package</h4>' + entries.map((entry, index) => {
    const scope = DRAWING_SCOPES.find(([key]) => key === entry.layout.scope)[1];
    const name = entry.capture ? "Assembly view / " + entry.capture.title :
      scope + " / " + entry.name + (entry.occurrence ? " " + (entry.occurrence + 1) : "");
    return `<div class="drawing-package-row" data-package-index="${index}">
      <div class="drawing-package-title"><label class="drawing-choice"><input type="checkbox" data-package-select ${entry.selected ? "checked" : ""}>${index + 1}. ${esc(name)}</label>
      <button type="button" class="btn small" data-package-action="preview">View</button></div>
      <div class="drawing-package-actions"><button type="button" class="btn small" aria-label="Move page up" data-package-action="up" ${index === 0 ? "disabled" : ""}>Up</button>
      <button type="button" class="btn small" aria-label="Move page down" data-package-action="down" ${index === entries.length - 1 ? "disabled" : ""}>Down</button>
      <button type="button" class="btn small" data-package-action="duplicate">Duplicate</button>
      <button type="button" class="btn small" data-package-action="delete">Delete</button></div>
    </div>`;
  }).join("") : "";
}
function saveDrawingSettings() {
  projectChanged();
  scheduleAutosave();
}
async function addAssemblyDrawingPage(button) {
  if (pendingBuild || building || VIEW_ERR || VIEW_DOC?.kind !== "drawers" || workViewKind() !== "assembly" || !V3.renderer) {
    flash("Wait for the 3D assembly preview to finish preparing.");
    return;
  }
  const project = PROJECT, title = labelTitle(VIEW_DOC);
  button.disabled = true;
  try {
    const blob = await previewPNG(true);
    if (!blob || blob.type !== "image/png") throw new Error("PNG encoding failed.");
    const bitmap = await createImageBitmap(blob);
    const aspect = bitmap.width / bitmap.height;
    bitmap.close();
    const png = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (PROJECT !== project) return;
    const settings = drawingSettings();
    settings.scope = "assembly";
    settings.packagePages.push({ capture: { title, png, aspect }, layout: normalizeDrawingLayout(settings), selected: false });
    const captures = settings.packagePages.filter(entry => entry.capture).length;
    settings.page = captures - 1;
    saveDrawingSettings();
    renderDrawingProperties($("#props"));
    flash("Added assembly view " + captures + " to the drawing list.");
  } finally {
    button.disabled = false;
  }
}
document.addEventListener("change", (e) => {
  const input = e.target;
  if (input.matches("[data-package-select]")) {
    drawingSettings().packagePages[Number(input.closest("[data-package-index]").dataset.packageIndex)].selected = input.checked;
    saveDrawingSettings();
    return;
  }
  if (input.matches("[data-drawing-page]")) {
    packagePreviewRequest++;
    drawingPackagePreview = null;
    drawingSettings().page = Number(input.value);
    showDrawingPage();
    saveDrawingSettings();
    return;
  }
  if (!input.matches("[data-drawing-setting],[data-drawing-part],[data-drawing-view]")) return;
  const settings = drawingSettings();
  if (input.dataset.drawingSetting) {
    const key = input.dataset.drawingSetting;
    settings[key] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(input.value) : input.value;
    PROJECT.drawings = normalizeDrawingSettings(settings);
    if (input.type === "number") input.value = PROJECT.drawings[key];
  } else if (input.dataset.partKey) {
    settings.excluded = settings.excluded.filter((key) => key !== input.dataset.partKey);
    if (!input.checked) settings.excluded.push(input.dataset.partKey);
  } else {
    settings.views = settings.views.filter((name) => name !== input.dataset.drawingView);
    if (input.checked) settings.views.push(input.dataset.drawingView);
  }
  saveDrawingSettings();
  if (["exportFormat", "exportScope"].includes(input.dataset.drawingSetting)) return;
  packagePreviewRequest++;
  if (PREFS.view !== "drawings") {
    if (input.dataset.drawingSetting === "scope" || drawingBusy) openEngineeringDrawings(true);
    else if (drawingSnapshotMatches()) refreshDrawingPages(false);
    return;
  }
  if (input.dataset.drawingSetting === "scope" || drawingBusy) openEngineeringDrawings();
  else refreshDrawingPages(false);
});
document.addEventListener("click", (e) => {
  const capture = e.target.closest("[data-drawing-capture]");
  if (capture) addAssemblyDrawingPage(capture).catch(error => flash("Drawing capture failed: " + error.message));
  if (e.target.closest("[data-drawing-add-page]")) {
    const settings = drawingSettings();
    const page = drawingPages[settings.page];
    if (!page || !drawingSnapshotMatches() || drawingBusy) return;
    const layout = normalizeDrawingLayout(settings);
    const occurrence = drawingPages.slice(0, settings.page).filter(other => other.name === page.name).length;
    const capture = page.image ? settings.packagePages.filter(entry => entry.capture)[settings.page] : null;
    settings.packagePages.push(capture ? { ...capture, selected: false } :
      { layout, name: page.name, occurrence, selected: false });
    saveDrawingSettings();
    if (capture) refreshDrawingPages(false);
    renderDrawingPackage();
    flash("Added " + page.name + " to the drawing list.");
  }
  const action = e.target.closest("[data-package-action]");
  if (action) {
    const index = Number(action.closest("[data-package-index]").dataset.packageIndex);
    const entries = drawingSettings().packagePages;
    const entry = entries[index];
    switch (action.dataset.packageAction) {
      case "preview":
        previewDrawingPackagePage(entry).catch(error => flash("Drawing preview failed: " + error.message));
        return;
      case "duplicate": entries.splice(index + 1, 0, { ...entry, selected: false }); break;
      case "delete": entries.splice(index, 1); break;
      case "up": case "down": {
        const target = index + (action.dataset.packageAction === "up" ? -1 : 1);
        [entries[index], entries[target]] = [entries[target], entries[index]];
        break;
      }
    }
    saveDrawingSettings();
    if (PREFS.view === "drawings") {
      if (drawingBusy) openEngineeringDrawings();
      else refreshDrawingPages(false);
    }
    renderDrawingPackage();
  }
  const page = e.target.closest("[data-drawing-page-button]");
  if (page) {
    packagePreviewRequest++;
    drawingPackagePreview = null;
    drawingSettings().page = Number(page.dataset.drawingPageButton);
    if (PREFS.view !== "drawings") setView("drawings");
    showDrawingPage();
    saveDrawingSettings();
  }
  const exportButton = e.target.closest("[data-drawing-export]");
  if (exportButton) {
    exportButton.disabled = true;
    exportDrawingPages().catch(error => flash("Drawing export failed: " + error.message))
      .finally(() => { exportButton.disabled = false; });
  }
});
async function drawingPageBlob(page, format) {
  if (format === "pdf") return drawingPDF(page);
  if (format === "dxf") return new Blob([drawingDXF(page)], { type: "application/dxf" });
  const svg = new Blob([drawingSVG(page)], { type: "image/svg+xml" });
  if (format === "svg") return svg;
  const url = URL.createObjectURL(svg);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(page.width * 4);
    canvas.height = Math.round(page.height * 4);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("PNG encoding failed");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function drawingPDFPicture(page) {
  const image = new Image();
  image.src = page.image.png;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0);
  const jpg = canvas.toDataURL("image/jpeg", .94);
  const hex = Array.from(atob(jpg.split(",")[1]), char => char.charCodeAt(0).toString(16).padStart(2, "0")).join("") + ">";
  return { width: canvas.width, height: canvas.height, hex };
}
async function exportDrawingPages() {
  const project = PROJECT;
  while (drawingBusy) await drawingBuildTask;
  if (PROJECT !== project) return;
  const settings = clone(drawingSettings()), format = settings.exportFormat;
  let pages;
  if (settings.exportScope === "current") {
    if (PREFS.view !== "drawings") {
      await openEngineeringDrawings(true);
      if (PROJECT !== project) return;
    }
    if (!drawingSnapshotMatches() || (drawingPackagePreview?.data && !drawingSnapshotMatches(drawingPackagePreview.data))) {
      invalidateDrawingData(drawingPageError || "The design changed. Open Drawings to regenerate.");
      flash(drawingPageError);
      return;
    }
    pages = [drawingPackagePreview?.sheet || drawingPages[drawingSettings().page]].filter(Boolean);
  } else {
    const entries = settings.exportScope === "selected" ?
      settings.packagePages.filter(entry => entry.selected) : settings.packagePages;
    const automatic = settings.exportScope === "all" ?
      { ...settings, scope: "all", views: [...DRAWING_VIEWS], schedule: true } : null;
    const layouts = entries.filter(entry => !entry.capture).map(entry => entry.layout);
    if (automatic) layouts.push(automatic);
    rememberDesign();
    const data = await buildDrawingData(project, layouts, () => PROJECT === project);
    if (PROJECT !== project) return;
    if (!drawingSnapshotMatches(data)) throw new Error("The design changed. Try again.");
    pages = automatic ? generateDrawingPages(automatic, data) : [];
    pages.push(...entries.map(entry => packageDrawingSheet(entry, data)));
  }
  if (!pages.length) {
    flash(settings.exportScope === "selected" ? "Select at least one custom drawing page to export." :
      "No drawing pages to export.");
    return;
  }
  const name = safeFile(labelTitle(L)) + " drawings";
  if (format === "dxf" && pages.some(page => page.image)) throw new Error("Use PDF, SVG or PNG for assembly capture pages.");
  if (settings.exportScope !== "current") {
    const numbered = [];
    for (const [index, page] of pages.entries()) {
      const sheet = { ...page, texts: page.texts.slice(0, -1) };
      sheet.texts.push({ ...page.texts.at(-1), value: BRAND.name + " | Page " + (index + 1) + " of " + pages.length });
      numbered.push(sheet);
      await drawingYield();
    }
    pages = numbered;
  }
  if (format === "pdf") {
    // Materialize deferred views between tasks before assembling the PDF.
    const pictures = new Map();
    for (const page of pages) {
      if (page.image) pictures.set(page, await drawingPDFPicture(page));
      else { void page.lines; await drawingYield(); }
    }
    download(name + ".pdf", drawingPDF(pages, pictures));
    return;
  }
  if (settings.exportScope === "current") {
    const pageName = drawingPackagePreview ? safeFile(pages[0].name) : "page " + (drawingSettings().page + 1);
    download(name + " - " + pageName + "." + format, await drawingPageBlob(pages[0], format));
    return;
  }
  const files = [];
  for (let i = 0; i < pages.length; i++) files.push({ name: name + " - page " + (i + 1) + "." + format, data: new Uint8Array(await (await drawingPageBlob(pages[i], format)).arrayBuffer()) });
  download(name + ".zip", await makeZip(files));
}
const DRAWING_MODELS = new WeakMap();
let drawingBuildTask = null;
let drawingBusy = false;
function drawingYield() {
  return new Promise(resolve => setTimeout(resolve, 0));
}
function drawingModel(project, doc, labels, divider) {
  if (!DRAWING_MODELS.has(project)) DRAWING_MODELS.set(project, new Map());
  const cache = DRAWING_MODELS.get(project);
  const key = JSON.stringify([doc, labels, divider, LIB.meta, UPLOADS]);
  if (cache.get(doc.kind)?.key === key) return cache.get(doc.kind).task;
  const entry = { key };
  entry.task = (async () => {
    await drawingYield();
    let model;
    // Current preview geometry can also supply a drawing when its build has finished.
    if (!pendingBuild && !building && L.kind === doc.kind && JSON.stringify(L) === JSON.stringify(doc)) model = MODEL;
    if (!model && !pendingBuild && !building && VIEW_MODEL && JSON.stringify(VIEW_DOC) === JSON.stringify(doc)) model = VIEW_MODEL;
    if (!model) model = doc.kind === 'drawers' ? await buildDrawerSystem(doc, labels, divider) : await buildLabel(doc);
    const meshes = doc.kind === 'drawers' ? model.meshes : partMeshes(model);
    const components = meshes.map(mesh => {
      if (doc.kind === 'drawers') return { ...mesh, drawingGroup: doc.kind };
      // Present the designed face upright in the front view, with thickness along depth.
      const pos = mesh.pos.slice();
      for (let i = 0; i < pos.length; i += 3) {
        pos[i + 1] = -mesh.pos[i + 2];
        pos[i + 2] = mesh.pos[i + 1];
      }
      return { ...mesh, pos, drawingGroup: doc.kind };
    });
    return { model, components };
  })().catch(error => {
    if (cache.get(doc.kind) === entry) cache.delete(doc.kind);
    throw error;
  });
  cache.set(doc.kind, entry);
  return entry.task;
}
async function prepareDrawingGeometry(components, settings, current) {
  let deadline = performance.now() + 8;
  const pageName = DRAWING_VIEWS.filter(name => settings.views.includes(name))[settings.page];
  for (const mesh of components) {
    for (let view = 0; view < DRAWING_VIEWS.length; view++) {
      if (!current()) return;
      if (DRAWING_VIEWS[view] === pageName) drawingProjection(mesh, view, settings.axis, settings.offset);
      if (performance.now() >= deadline) {
        await drawingYield();
        deadline = performance.now() + 8;
      }
    }
  }
}
function openEngineeringDrawings(background = false) {
  drawingBuildTask = loadEngineeringDrawings(background);
  return drawingBuildTask;
}
function drawingScopeIncludesDesign(scope, kind) {
  return ["all", "selected", kind].includes(scope) ||
    (kind === "drawers" && ["drawer", "housing"].includes(scope));
}
async function buildDrawingData(project, layouts, current) {
  const designs = ["drawers", "label", "divider"].map(kind => clone(projectDesign(kind)));
  const title = labelTitle(L), labels = projectLabelDocs(designs[0]);
  const models = [], components = [];
  for (const doc of designs) {
    if (!current()) return null;
    if (!layouts.some(layout => drawingScopeIncludesDesign(layout.scope, doc.kind))) {
      models.push(null);
      continue;
    }
    const { model, components: meshes } = await drawingModel(project, doc,
      doc.kind === "drawers" ? labels : null, doc.kind === "drawers" ? designs[2] : null);
    models.push(model);
    components.push(...meshes);
  }
  const notes = designs.map((doc, index) => {
    const result = [];
    const model = models[index];
    if (!model) return result;
    if (model.info?.pattern) result.push(`${doc.kind} pattern quantity ${model.info.pattern.holes} places`);
    for (const part of model.parts || []) for (const pocket of part.solid?.pockets || []) {
      const b = gBounds(pocket.paths);
      if (!b) continue;
      result.push(`${doc.kind} pocket ${pocket.side}: bounds ${f6(b.w)} x ${f6(b.h)} mm, origin ${f6(b.x0)}, ${f6(b.y0)} mm, floor Z ${f6(pocket.z)} mm`);
    }
    const dimensions = (obj, prefix) => {
      for (const [key,value] of Object.entries(obj)) {
        if (typeof value === 'number' && Number.isFinite(value)) result.push(`${prefix} ${key.replace(/([A-Z])/g,' $1').toLowerCase()} = ${f6(value)}`);
        else if (value && typeof value === 'object' && !Array.isArray(value)) dimensions(value, prefix+' '+key);
      }
    };
    dimensions(doc.kind === 'drawers' ? doc.drawers : { size: doc.size, depth: doc.depth, divider: doc.div || {} }, doc.kind);
    result.unshift('Design parameters below use millimeters for lengths, degrees for angles, and counts for quantities.');
    if (doc.kind === 'drawers') {
      const positions = drawerSlotPositions(doc.drawers);
      result.push(`Divider slots ${positions.length} places, centers from front (mm): ${positions.map(f6).join(', ')}`);
      if (positions.length > 1) result.push('Slot center spacing (mm): '+positions.slice(1).map((v,i)=>f6(v-positions[i])).join(', '));
    }
    return result;
  });
  return { project, title, components, notes, designs, labels };
}
async function loadEngineeringDrawings(background) {
  const sequence = ++drawingBuildSequence;
  const project = PROJECT;
  const settings = normalizeDrawingLayout(drawingSettings());
  drawingBusy = true;
  $("[data-drawing-add-page]")?.setAttribute("disabled", "");
  $('#drawing-status').textContent = 'Preparing drawings...';
  if (PREFS.view === 'drawings') $('#drawing-properties')?.setAttribute('open','');
  try {
    rememberDesign();
    const current = () => sequence === drawingBuildSequence && PROJECT === project && (background || PREFS.view === 'drawings');
    const data = await buildDrawingData(project, [settings], current);
    if (!current()) return;
    await prepareDrawingGeometry(scopedDrawingMeshes(data.components, settings), settings, current);
    if (!current()) return;
    drawingData = data;
    refreshDrawingPages();
  } catch (e) {
    if (sequence !== drawingBuildSequence) return;
    invalidateDrawingData('Could not build drawings: '+e.message);
    console.error(e); flash(drawingPageError);
  } finally {
    if (sequence === drawingBuildSequence) {
      drawingBusy = false;
      $("[data-drawing-add-page]")?.toggleAttribute("disabled", !drawingPages.length || !!drawingPackagePreview);
      $('#drawing-status').textContent = '';
    }
  }
}
$('#drawing-viewport').addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  const current = Number($('#drawing-zoom')?.value || 100);
  drawingZoom = clamp(current * Math.exp(-e.deltaY * .002), 10, 800);
  drawingFit = false;
  resizeDrawingSheet();
}, { passive: false });
