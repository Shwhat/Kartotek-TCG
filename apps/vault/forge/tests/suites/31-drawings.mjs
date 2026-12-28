export const tests = {
  "drawer and housing scopes isolate their geometry and show critical dimensions": async t => {
    await t.open(); await t.act("newDrawers"); await t.built();
    await t.page.click("#open-drawings");
    await t.page.waitForFunction(() => !drawingBusy && drawingPages.length > 0);
    for (const [scope, note] of [["drawer","Clear interior"],["housing","Opening width"],["label","Label base"],["divider","Tab width"]]) {
      await t.page.selectOption("#drawing-scope",scope);
      await t.page.waitForFunction(() => !drawingBusy);
      t.ok((await t.page.locator("#drawing-sheet").innerText()).includes(note));
      const roles = await t.eval(() => [...new Set(scopedDrawingMeshes(drawingData.components,drawingSettings()).map(mesh=>mesh.role))]);
      if (scope === "drawer") t.ok(roles.includes("tray") && !roles.includes("housing"));
      if (scope === "housing") t.eq(roles,["housing"]);
    }
  },
  "assembly captures preserve separate transparent pictures and export together": async t => {
    await t.open(); await t.act("newDrawers"); await t.built();
    const button = t.page.getByRole("button",{ name:"Add to drawing page" });
    const tree = t.page.locator("#drawing-properties");
    if (!(await tree.evaluate(details => details.open))) await tree.locator(":scope > summary").click();
    await button.click();
    await t.page.waitForFunction(() => PROJECT.drawings.packagePages.length === 1);
    t.eq(await t.page.locator("#drawing-package-pages [data-package-index]").count(), 1);
    t.ok(await t.page.locator("#drawing-package-pages [data-package-index]").first().isVisible());
    await t.eval(() => { V3.camera.position.x += 80; V3.camera.lookAt(V3.controls.target); paint3D(); });
    await button.click();
    await t.page.waitForFunction(() => PROJECT.drawings.packagePages.length === 2);
    t.eq(await t.page.getAttribute("#work","data-view"),"3d");
    await t.page.click("#open-drawings");
    await t.page.waitForFunction(() => !drawingBusy && drawingPages.length === 2);
    const images = await t.eval(async () => {
      const [first, second] = drawingPages.map(page => page.image.png);
      const image = new Image();
      image.src = first;
      await image.decode();
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image,0,0);
      return { distinct:first !== second, alpha:ctx.getImageData(0,0,1,1).data[3],
        saved:normalizeDrawingSettings(projectAutosave().drawings).packagePages.length,
        migrated:normalizeDrawingSettings({ scope: "assembly", captures: [{ title: "Legacy", png: first, aspect: 1 }] })
          .packagePages[0].capture.title };
    });
    t.eq(images,{ distinct:true, alpha:0, saved:2, migrated:"Legacy" });
    t.ok(await t.page.locator("#drawing-sheet svg image").isVisible());
    await t.page.selectOption('[data-drawing-setting="exportScope"]',"custom");
    const pdf = await t.download(() => t.page.click("[data-drawing-export]"));
    t.ok(pdf.bytes.toString().includes("/Count 2") && pdf.bytes.toString().includes("/Subtype /Image"));
    await t.page.selectOption('[data-drawing-setting="exportScope"]',"current");
    await t.page.selectOption('[data-drawing-setting="exportFormat"]',"svg");
    const svg = await t.download(() => t.page.click("[data-drawing-export]"));
    t.ok(svg.bytes.toString().includes('<image ') && svg.bytes.toString().includes('data:image/png;base64,'));
    await t.page.selectOption('[data-drawing-setting="exportFormat"]',"png");
    const png = await t.download(() => t.page.click("[data-drawing-export]"));
    t.eq(Array.from(png.bytes.subarray(0,4)),[137,80,78,71]);
    await t.page.locator('[data-package-action="delete"]').last().click();
    t.eq(await t.eval(() => drawingPages.length),1);
  },
  "drawing controls preserve the active drawer design": async (t) => {
    await t.open();
    await t.eval(() => switchDesign('drawers'));
    await t.built();
    await t.page.click('#open-drawings');
    await t.page.waitForSelector('#drawing-sheet svg');
    const before = await t.eval(() => JSON.stringify(L));
    await t.page.selectOption('[data-drawing-setting="paper"]', 'a4');
    t.eq(await t.eval(() => JSON.stringify(L)), before);
    t.eq(await t.eval(() => PROJECT.drawings.paper), 'a4');
  },
  "paper-sized pages, tree navigation, zoom and all export formats": async (t) => {
    await t.open();
    const view = await t.page.getAttribute("#work", "data-view");
    await t.page.click("#drawing-properties > summary");
    t.eq(await t.page.getAttribute("#work", "data-view"), view);
    await t.page.selectOption("#drawing-scope", "label");
    t.eq(await t.page.getAttribute("#work", "data-view"), view);
    await t.page.click("#open-drawings");
    await t.page.waitForSelector("#drawing-sheet svg");
    t.eq(await t.page.getAttribute("#work", "data-view"), "drawings");
    t.eq(await t.page.locator("#dlg").evaluate((dialog) => dialog.open), false);
    await t.page.selectOption("#drawing-scope", "label");
    await t.page.waitForFunction(() => !drawingBusy);
    const count = await t.eval(() => drawingPages.length);
    t.ok(count > 5, "separate view and schedule pages");
    t.eq(await t.eval(() => [drawingPages[0].width, drawingPages[0].height]), [279.4, 215.9]);
    await t.page.click('[data-drawing-page-button="2"]');
    t.ok((await t.page.locator("#drawing-sheet").innerText()).includes("Top"));
    await t.page.fill("#drawing-zoom", "200");
    await t.page.locator("#drawing-zoom").dispatchEvent("change");
    t.eq(await t.page.locator("#drawing-sheet").evaluate((sheet) => sheet.clientWidth), 559);
    await t.page.click("#drawing-fit");
    t.ok(await t.page.locator("#drawing-sheet").evaluate((sheet) => sheet.clientWidth <= document.querySelector("#drawing-viewport").clientWidth), "fitted page within viewport");
    for (const format of ["pdf", "svg", "dxf", "png"]) {
      await t.page.selectOption('[data-drawing-setting="exportFormat"]', format);
      const file = await t.download(() => t.page.click("[data-drawing-export]"));
      t.ok(file.name.endsWith("." + format));
      const head = file.bytes.subarray(0, 8).toString();
      t.ok(format === "png" ? file.bytes[0] === 137 : head.startsWith({ pdf: "%PDF-1.4", svg: "<svg", dxf: "0\nSECTIO" }[format]));
    }
    await t.page.selectOption('[data-drawing-setting="exportScope"]', "all");
    await t.page.selectOption('[data-drawing-setting="exportFormat"]', "pdf");
    const pdf = await t.download(() => t.page.click("[data-drawing-export]"));
    const automaticCount = Number(pdf.bytes.toString().match(/\/Count (\d+)/)[1]);
    t.ok(automaticCount > count, "All pages includes the full automatic schedule");
    for (const format of ["svg", "dxf", "png"]) {
      await t.page.selectOption('[data-drawing-setting="exportFormat"]', format);
      const zip = await t.download(() => t.page.click("[data-drawing-export]"));
      t.ok(zip.name.endsWith(".zip"));
      t.eq(Array.from(zip.bytes.subarray(0, 2)), [80, 75]);
      t.ok(zip.bytes.includes(Buffer.from("page " + automaticCount + "." + format)));
    }
    await t.page.selectOption("#drawing-scope", "selected");
    await t.page.waitForFunction(() => !drawingBusy);
    await t.page.locator("[data-drawing-part]").evaluateAll((inputs) => {
      window.drawingTestKeys = inputs.map((input) => input.dataset.partKey);
    });
    await t.eval(() => {
      for (const key of window.drawingTestKeys) {
        const input = [...document.querySelectorAll("[data-drawing-part]")].find((input2) => input2.dataset.partKey === key);
        input.checked = false;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    t.eq(await t.eval(() => drawingPages.length), 0);
    t.ok((await t.page.locator("#drawing-sheet").innerText()).includes("Select at least one component"));
  },
  "custom package preserves layouts, list order, duplicates and selected export": async t => {
    await t.open();
    await t.page.click("#open-drawings");
    await t.page.waitForSelector("#drawing-sheet svg");
    await t.page.selectOption("#drawing-scope", "label");
    await t.page.waitForFunction(() => !drawingBusy);
    await t.page.selectOption('[data-drawing-setting="paper"]', "a4");
    await t.page.click('[data-drawing-page-button="1"]');
    await t.page.click("[data-drawing-add-page]");
    await t.page.selectOption('[data-drawing-setting="paper"]', "letter");
    await t.page.click('[data-drawing-page-button="2"]');
    await t.page.click("[data-drawing-add-page]");
    const rows = t.page.locator("[data-package-index]");
    await rows.nth(1).locator('[data-package-action="up"]').click();
    await rows.nth(0).locator('[data-package-action="duplicate"]').click();
    await rows.nth(0).locator('[data-package-select]').check();
    await rows.nth(2).locator('[data-package-select]').check();
    await rows.nth(2).locator('[data-package-action="preview"]').click();
    await t.page.waitForFunction(() => drawingPackagePreview?.sheet.name === "Side");
    t.eq(await t.eval(() => drawingPackagePreview.sheet.width), 297);
    const saved = await t.eval(() => normalizeDrawingSettings(projectAutosave().drawings).packagePages);
    t.eq(saved.map(entry => [entry.name, entry.layout.paper, entry.selected]), [
      ["Top", "letter", true], ["Top", "letter", false], ["Side", "a4", true]
    ]);
    await t.act("view3d");
    await t.page.selectOption('[data-drawing-setting="exportScope"]', "selected");
    const selected = await t.download(() => t.page.click("[data-drawing-export]"));
    t.eq(await t.page.getAttribute("#work", "data-view"), "3d");
    const pdf = selected.bytes.toString();
    t.ok(pdf.includes("/Count 2"));
    t.ok(pdf.indexOf("(Top - dimensions in mm)") < pdf.indexOf("(Side - dimensions in mm)"));
    await t.page.selectOption('[data-drawing-setting="exportScope"]', "all");
    const all = await t.download(() => t.page.click("[data-drawing-export]"));
    const full = all.bytes.toString();
    t.ok(Number(full.match(/\/Count (\d+)/)[1]) > 3);
    t.eq(full.match(/\(Top - dimensions in mm\)/g)?.length, 3);
    await rows.nth(1).locator('[data-package-action="delete"]').click();
    t.eq(await rows.count(), 2);
  },
  "drawing settings persist in project files and older projects use defaults": async (t) => {
    await t.open();
    await t.page.click("#open-drawings");
    await t.page.waitForSelector("#drawing-sheet svg");
    await t.page.selectOption('[data-drawing-setting="paper"]', "tabloid");
    await t.page.selectOption('[data-drawing-setting="orientation"]', "portrait");
    await t.page.fill('[data-drawing-setting="margin"]', "15");
    await t.page.locator('[data-drawing-setting="margin"]').dispatchEvent("change");
    await t.page.selectOption("#drawing-scope", "divider");
    await t.page.waitForFunction(() => !drawingBusy);
    await t.page.click('[data-drawing-page-button="1"]');
    t.eq(await t.eval(() => [drawingPages[0].width, drawingPages[0].height]), [279.4, 431.8]);
    t.eq(await t.eval(() => PROJECT.drawings.page), 1, "selected page before save");
    await t.menu("export", "saveProject");
    await t.page.selectOption("#dlg [name=location]", "project");
    await t.confirm();
    await t.page.waitForFunction(() => SAVED.labels.some((item) => item.label.kind === "project" && item.label.drawings?.paper === "tabloid"));
    const persisted = await t.eval(() => SAVED.labels.find((item) => item.label.kind === "project").label.drawings);
    t.eq(persisted.page, 1);
    t.eq(persisted.margin, 15);
    const restored = await t.eval(() => {
      const snapshot = projectAutosave();
      openProject({ kind: "project", schema: 1, active: snapshot.active, tabs: snapshot.tabs, drawings: snapshot.drawings }, "");
      return PROJECT.drawings;
    });
    t.eq(restored.paper, "tabloid");
    t.eq(restored.orientation, "portrait");
    t.eq(restored.margin, 15);
    t.eq(restored.scope, "divider");
    t.eq(restored.page, 1, "restored page");
    await t.page.waitForFunction(() => drawingData?.project === PROJECT);
    await t.act("view3d");
    await t.page.click("#open-drawings");
    await t.page.waitForSelector("#drawing-sheet svg");
    t.eq(await t.eval(() => PROJECT.drawings.page), 1, "page after view switch");
    const defaults = await t.eval(() => {
      const snapshot = projectAutosave();
      delete snapshot.drawings;
      initProject(snapshot);
      return PROJECT.drawings;
    });
    t.eq(defaults.paper, "letter");
    t.eq(defaults.orientation, "landscape");
  },
  "all paper sizes paginate within margins and PDF has valid offsets": async (t) => {
    await t.open();
    const result = await t.eval(async () => {
      const geometry = new THREE.BoxGeometry(10, 20, 30), mesh = { pos: geometry.attributes.position.array, idx: geometry.index.array, name: "Box" };
      const notes = Array.from({ length: 160 }, (_, i) => "Feature " + i + " " + "dimension ".repeat(25));
      const counts = [];
      for (const paper of Object.keys(DRAWING_PAPERS)) for (const orientation of ["portrait", "landscape"]) {
        const settings2 = { ...normalizeDrawingSettings(), paper, orientation };
        const pages2 = engineeringPages([mesh], "Box", settings2, notes);
        counts.push(pages2.length);
        for (const page of pages2) {
          if (page.texts.some((text) => text.y > page.height - settings2.margin + 1e-3)) throw Error("Text below margin");
          if (page.lines.some((line) => line.some((v, i) => v < settings2.margin - 1e-3 || v > (i % 2 === 0 ? page.width : page.height) - settings2.margin + 1e-3))) throw Error("Geometry outside margins");
        }
      }
      const settings = normalizeDrawingSettings(), pages = engineeringPages([mesh], "Box", settings, notes), pdf = await drawingPDF(pages).text();
      const start = Number(pdf.match(/startxref\n(\d+)/)[1]);
      const offsets = pdf.slice(start).split("\n").slice(2, 2 + 4 + pages.length * 2);
      const validOffsets = offsets.slice(1).every((line, i) => pdf.slice(Number(line.slice(0, 10))).startsWith(i + 1 + " 0 obj"));
      const cut = drawingSection(mesh, 0, 0);
      return { counts, xref: pdf.slice(start, start + 4), validOffsets, cut: cut.length, plane: cut.filter((_, i) => i % 3 === 0).every((x) => x === 0), outside: drawingSection(mesh, 0, 100).length };
    });
    t.ok(result.counts.every((count) => count > 6));
    t.eq(result.xref, "xref");
    t.ok(result.validOffsets);
    t.ok(result.cut > 0);
    t.ok(result.plane);
    t.eq(result.outside, 0);
  }
};
