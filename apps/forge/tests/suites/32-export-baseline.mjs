import fs from 'fs';
import path from 'path';

export const tests = process.env.FORGE_EXPORT_CAPTURE ? {
  'capture fresh export baseline': async t => {
    await t.open(); await t.pickSet('NEO');
    const report = await t.eval(async () => {
      const start = performance.now(), model = await buildLabel(clone(L));
      const generationMs = performance.now() - start;
      const meshes = partMeshes(model);
      const stats = meshes.map(m => ({ name:m.name, slot:m.slot, vertices:m.pos.length / 3,
        triangles:m.idx.length / 3, bounds:meshBounds([m]), topology:meshTopology(m) }));
      const standardStart = performance.now(), standard = await standard3MF(meshes, { bed:'h2d', name:'baseline' });
      const standardMs = performance.now() - standardStart;
      const groupedStart = performance.now(), grouped = await standardAssembly3MF([{name:'baseline', meshes}], { bed:'h2d', name:'baseline' });
      const groupedMs = performance.now() - groupedStart;
      const bambuStart = performance.now(), bambu = await bambu3MF(meshes, { bed:'h2d', name:'baseline', colors:true });
      return { generationMs, stats, standardMs, standardBytes:standard.size,
        groupedMs, groupedBytes:grouped.size, bambuMs:performance.now() - bambuStart, bambuBytes:bambu.size };
    });
    for (const fmt of ['3mf', '3mfasm', 'bambu']) {
      const file = await t.download(() => t.eval(fmt => exportLabel(fmt), fmt));
      fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, fmt + '.3mf'), file.bytes, { flag:'wx' });
    }
    const withoutColors = await t.download(() => t.eval(async () => {
      const previous=PREFS.colors3mf;
      try { PREFS.colors3mf=false; await exportLabel('bambu'); }
      finally { PREFS.colors3mf=previous; }
    }));
    fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'bambu-no-project-colors.3mf'), withoutColors.bytes, { flag:'wx' });
    for (const fmt of ['obj', 'amf']) {
      const file = await t.download(() => t.eval(fmt => exportLabel(fmt), fmt));
      fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'label-' + fmt + (fmt === 'obj' ? '.zip' : '.amf')), file.bytes, { flag:'wx' });
    }
    for (const fmt of ['stl', 'stlcolors']) {
      const file = await t.download(() => t.eval(fmt => exportLabel(fmt), fmt));
      fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'label-' + fmt + (fmt === 'stl' ? '.stl' : '.zip')), file.bytes, { flag:'wx' });
    }
    const candidate = await t.download(() => t.eval(async () => {
      const meshes = MESHES, B = meshBounds(meshes);
      const cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2;
      const slots = [...new Set(meshes.map(m => m.slot))];
      const mats = slots.map(s => `<base name="${xmlEsc(slotName(s))}" displaycolor="${slotColor(s).toUpperCase()}FF"/>`).join('');
      const objs = meshes.map((m, i) => `<object id="${i + 2}" type="model" name="${xmlEsc(m.name)}" pid="1" pindex="${slots.indexOf(m.slot)}">${meshXML(m, -cx, -cy, -B.z0)}</object>`).join('');
      const assemblyId = meshes.length + 2;
      const components = meshes.map((m, i) => `<component objectid="${i + 2}"/>`).join('');
      const model = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><basematerials id="1">${mats}</basematerials>${objs}<object id="${assemblyId}" type="model" name="baseline"><components>${components}</components></object></resources><build><item objectid="${assemblyId}" transform="1 0 0 0 1 0 0 0 1 175 160 0"/></build></model>`;
      const rels = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
      download('assembly.3mf', await makeZip([{ name:'[Content_Types].xml', data:CT_XML }, { name:'_rels/.rels', data:rels }, { name:'3D/3dmodel.model', data:model }], 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml'));
    }));
    fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'assembly.3mf'), candidate.bytes, { flag:'wx' });
    console.log('        EXPORT_BASELINE ' + JSON.stringify(report));
    t.ok(report.stats.length > 0, 'sample contains printable parts');
  },
  'measure drawer export baselines': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const reports = [];
      for (const magnets of [0, 2]) {
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, { columns:1, rows:1, magnetCount:magnets });
        syncDrawerDepth(d);
        const started = performance.now(), model = await buildDrawerSystem(doc);
        const generationMs = performance.now() - started, prepStart = performance.now();
        const groups = await Promise.all(drawerExportGroups(model).map(drawerFuseGroup));
        const objects = groups.map(o => Object.assign({}, o, { meshes:o.meshes.map(drawerPrintMesh) }));
        const prepMs = performance.now() - prepStart;
        const meshes = objects.flatMap(o => o.meshes);
        const stats = meshes.map(m => {
          let zero = 0;
          const positions = new Map(), remap = [];
          for (let i=0; i<m.pos.length; i+=3) {
            const key = `${m.pos[i]},${m.pos[i+1]},${m.pos[i+2]}`;
            if (!positions.has(key)) positions.set(key, i/3);
            remap.push(positions.get(key));
          }
          const candidate = [];
          for (let i = 0; i < m.idx.length; i += 3) {
            const a = m.idx[i] * 3, b = m.idx[i + 1] * 3, c = m.idx[i + 2] * 3, p = m.pos;
            const ux=p[b]-p[a], uy=p[b+1]-p[a+1], uz=p[b+2]-p[a+2];
            const vx=p[c]-p[a], vy=p[c+1]-p[a+1], vz=p[c+2]-p[a+2];
            if (uy*vz-uz*vy === 0 && uz*vx-ux*vz === 0 && ux*vy-uy*vx === 0) zero++;
            else candidate.push(remap[m.idx[i]], remap[m.idx[i+1]], remap[m.idx[i+2]]);
          }
          return { name:m.name, role:m.role, triangles:m.idx.length/3, vertices:m.pos.length/3,
            topology:meshTopology(m), zero, candidateTopology:meshTopology({pos:m.pos,idx:candidate}),
            uniquePositions:positions.size, bounds:meshBounds([m]) };
        });
        const exportStart = performance.now();
        const blob = await bambuProject(objects, { bedSize:{w:d.printer.width,h:d.printer.depth}, colors:true });
        const exportMs = performance.now()-exportStart, groupedStart = performance.now();
        const grouped = await standardAssembly3MF(objects, { bedSize:{w:d.printer.width,h:d.printer.depth} });
        reports.push({ magnets, generationMs, prepMs, exportMs, bytes:blob.size,
          groupedMs:performance.now()-groupedStart, groupedBytes:grouped.size, stats });
      }
      return reports;
    });
    console.log('        DRAWER_EXPORT_BASELINE ' + JSON.stringify(report));
    t.eq(report.length, 2);
    await t.act('newDrawers');
    await t.prop('drawers.columns', 1);
    await t.prop('drawers.labelMode', 'none');
    const precision = await t.eval(async () => {
      const groups = await Promise.all(drawerExportGroups(MODEL).map(drawerFuseGroup));
      const zero = (m, shift, convert) => {
        const p = Array.from(m.pos, (v, i) => convert(v + shift[i % 3]));
        let count = 0;
        for (let i = 0; i < m.idx.length; i += 3) {
          const a=m.idx[i]*3, b=m.idx[i+1]*3, c=m.idx[i+2]*3;
          const ux=p[b]-p[a], uy=p[b+1]-p[a+1], uz=p[b+2]-p[a+2];
          const vx=p[c]-p[a], vy=p[c+1]-p[a+1], vz=p[c+2]-p[a+2];
          if (uy*vz-uz*vy === 0 && uz*vx-ux*vz === 0 && ux*vy-uy*vx === 0) count++;
        }
        return count;
      };
      return groups.flatMap(group => {
        const meshes = group.meshes.map(drawerPrintMesh), b = meshBounds(meshes);
        const shift = [-(b.x0+b.x1)/2, -(b.y0+b.y1)/2, -b.z0];
        return meshes.map(m => ({ name:m.name, source:zero(m,[0,0,0],v=>v),
          sixDecimals:zero(m,shift,v=>Number(f6(v))), exactText:zero(m,shift,v=>v),
          exactTextFloat32:zero(m,shift,Math.fround) }));
      });
    });
    console.log('        EXPORT_PRECISION ' + JSON.stringify(precision));
    for (const fmt of ['3mfasm', 'bambu']) {
      const file = await t.download(() => t.eval(fmt => exportDrawers(fmt), fmt));
      fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'drawer-' + fmt + '.3mf'), file.bytes, { flag:'wx' });
    }
    const withoutColors = await t.download(() => t.eval(async () => {
      const previous=PREFS.colors3mf;
      try { PREFS.colors3mf=false; await exportDrawers('bambu'); }
      finally { PREFS.colors3mf=previous; }
    }));
    fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'drawer-bambu-no-project-colors.3mf'), withoutColors.bytes, { flag:'wx' });
    for (const fmt of ['obj', 'amf']) {
      const file = await t.download(() => t.eval(fmt => exportDrawers(fmt), fmt));
      fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'drawer-' + fmt + (fmt === 'obj' ? '.zip' : '.amf')), file.bytes, { flag:'wx' });
    }
    for (const fmt of ['stl', 'stlcolors']) {
      const file = await t.download(() => t.eval(fmt => exportDrawers(fmt), fmt));
      fs.writeFileSync(path.join(process.env.FORGE_EXPORT_CAPTURE, 'drawer-' + fmt + (fmt === 'stl' ? '.stl' : '.zip')), file.bytes, { flag:'wx' });
    }
  },
} : {};
