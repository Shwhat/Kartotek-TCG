export const tests = {
  'adaptive text subdivision reports bounded curve error and mesh differences': async t => {
    await t.open();
    const results = await t.eval(async () => {
      const original = flattenCommands;
      let tolerance = 0.01;
      const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const distance = (p, a, b) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
        const t = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length)) : 0;
        return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
      };
      const sampledBoundaryDistance = (paths, reference) => {
        const segments = reference.flatMap(path => path.map((p, i) => {
          const next = path[(i + 1) % path.length];
          return [[p.X / GU, p.Y / GU], [next.X / GU, next.Y / GU]];
        }));
        let maximum = 0;
        for (const path of paths) for (let i = 0; i < path.length; i += 4) {
          const p = path[i], q = path[(i + 1) % path.length];
          for (const point of [[p.X / GU, p.Y / GU], [(p.X + q.X) / (2 * GU), (p.Y + q.Y) / (2 * GU)]]) {
            let nearest = Infinity;
            for (const [a, b] of segments) nearest = Math.min(nearest, distance(point, a, b));
            maximum = Math.max(maximum, nearest);
          }
        }
        return maximum;
      };
      let maxBound = 0;
      const adaptive = (commands, scale) => {
        const rings = [];
        let current = null, point = [0, 0];
        const push = p => current.push({ X: Math.round(p[0] * scale), Y: Math.round(-p[1] * scale) });
        const curve = (points, depth) => {
          const end = points[points.length - 1];
          const bound = Math.max(...points.slice(1, -1).map(p => distance(p, points[0], end)));
          if (bound <= tolerance) { maxBound = Math.max(maxBound, bound); push(end); return; }
          if (depth >= 20) throw new Error('Adaptive curve subdivision exceeded its depth limit.');
          const levels = [points];
          while (levels[levels.length - 1].length > 1) {
            const last = levels[levels.length - 1];
            levels.push(last.slice(1).map((p, i) => midpoint(last[i], p)));
          }
          curve(levels.map(level => level[0]), depth + 1);
          curve(levels.map(level => level[level.length - 1]).reverse(), depth + 1);
        };
        for (const command of commands) {
          if (command.type === 'M') {
            if (current && current.length > 2) rings.push(current);
            current = []; point = [command.x, command.y]; push(point);
          } else if (command.type === 'L') {
            point = [command.x, command.y]; push(point);
          } else if (command.type === 'Q' || command.type === 'C') {
            const end = [command.x, command.y], controls = [[command.x1, command.y1]];
            if (command.type === 'C') controls.push([command.x2, command.y2]);
            curve([point, ...controls, end], 0);
            point = end;
          } else if (command.type === 'Z') {
            if (current && current.length > 2) rings.push(current);
            current = null;
          }
        }
        if (current && current.length > 2) rings.push(current);
        return rings;
      };
      const results = [];
      try {
        const samples = [
          { font: 'comic-neue', size: 7, scale: 100, italic: false },
          { font: 'comic-neue', size: 20, scale: 100, italic: false },
          { font: 'patrick-hand', size: 7, scale: 250, italic: true },
          { font: 'cinzel-decorative', size: 0.5, scale: 1000, italic: false },
          { font: 'patrick-hand', size: 7, scale: 250, italic: true, bold: true, rotation: 23 }
        ];
        for (const { font, size, scale, italic, bold = false, rotation = 0 } of samples) {
          if (!LIB.fonts.some(item => item.id === font)) throw new Error(`Missing experimental font ${font}.`);
          const label = newLabel();
          Object.assign(label.size, { w: 200, h: 60 });
          Object.assign(label.text, { font, size, italic, bold });
          label.arr.rows = [row({ t: 'text', lines: [{ src: 'custom', text: 'Example label 2026' }], slot: 2, scale, rot:rotation })];
          flattenCommands = original;
          const baseline = await buildLabel(label), baselineMeshes = partMeshes(baseline);
          flattenCommands = adaptive;
          tolerance = 0.01;
          maxBound = 0;
          const candidate = await buildLabel(label), candidateMeshes = partMeshes(candidate);
          const baselinePaths = baseline.parts.find(part => part.key === 'text').paths;
          const candidatePaths = candidate.parts.find(part => part.key === 'text').paths;
          const fixedBound = maxBound;
          const scaleFactor = scale / 100 * (italic ? 1.105 : 1);
          tolerance = 0.01 / scaleFactor - Math.SQRT2 / (2 * GU);
          if (tolerance <= 0) throw new Error('Polygon resolution cannot support the requested scaled bound.');
          maxBound = 0;
          textBlockCache.clear();
          const scaled = await buildLabel(label), scaledMeshes = partMeshes(scaled);
          const scaledPaths = scaled.parts.find(part => part.key === 'text').paths;
          const scaledBound = maxBound;
          tolerance = 0.0001 / scaleFactor;
          textBlockCache.clear();
          const reference = await buildLabel(label);
          const referencePaths = reference.parts.find(part => part.key === 'text').paths;
          const exportError = (() => {
            try { validatePrintableMeshes(baselineMeshes); return ''; }
            catch (error) { return error.message; }
          })();
          results.push({ font, fontKey:fontKey(fontInfo(font), bold, italic), size, scale, italic, bold, rotation, maxBound:scaledBound,
            baselineTriangles: meshStats(baselineMeshes).tris, candidateTriangles: meshStats(candidateMeshes).tris,
            differenceArea: gTotalArea(gDiff(baselinePaths, candidatePaths)) + gTotalArea(gDiff(candidatePaths, baselinePaths)),
            baselineTopology: baselineMeshes.map(mesh => ({ key: mesh.key, ...meshTopology(mesh) })),
            topology: candidateMeshes.map(mesh => ({ key: mesh.key, ...meshTopology(mesh) })),
            fixedBound, scaledTolerance: 0.01 / scaleFactor - Math.SQRT2 / (2 * GU),
            initialQuantizationBound: (scaledBound + Math.SQRT2 / (2 * GU)) * scaleFactor,
            scaledTriangles: meshStats(scaledMeshes).tris,
            scaledDifferenceArea: gTotalArea(gDiff(baselinePaths, scaledPaths)) + gTotalArea(gDiff(scaledPaths, baselinePaths)),
            referenceDifferenceArea: gTotalArea(gDiff(referencePaths, scaledPaths)) + gTotalArea(gDiff(scaledPaths, referencePaths)),
            sampledBoundaryDistance: Math.max(sampledBoundaryDistance(referencePaths, scaledPaths),
              sampledBoundaryDistance(scaledPaths, referencePaths)),
            exportError,
            scaledTopology: scaledMeshes.map(mesh => ({ key: mesh.key, ...meshTopology(mesh) })) });
        }
      } finally {
        flattenCommands = original;
      }
      return results;
    });
    t.ok(results.every(result => result.fixedBound <= 0.01 && result.initialQuantizationBound <= 0.01 + 1e-12),
      'subdivided curves meet their pre-transform and initial-quantization bounds');
    t.ok(results.every(result => Number.isFinite(result.sampledBoundaryDistance)),
      'each final-outline comparison has measurable boundaries');
    console.log('        ADAPTIVE_TEXT_EXPERIMENT ' + JSON.stringify(results));
  },
  'profile the existing rotated bold text topology failure': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const label=newLabel();
      Object.assign(label.size,{w:200,h:60});
      Object.assign(label.text,{font:'patrick-hand',size:7,italic:true,bold:true});
      label.arr.rows=[row({t:'text',lines:[{src:'custom',text:'Example label 2026'}],slot:2,scale:250,rot:23})];
      const model=await buildLabel(label), original=baseSolid;
      let fallback=false, meshes;
      baseSolid=(...args)=>{ const result=original(...args); fallback=!result; return result; };
      try { meshes=partMeshes(model); } finally { baseSolid=original; }
      const mesh=meshes.find(part=>part.key==='base'), edges=new Map();
      for(let i=0;i<mesh.idx.length;i+=3) for(let j=0;j<3;j++) {
        const a=mesh.idx[i+j], b=mesh.idx[i+(j+1)%3], key=a<b?`${a}:${b}`:`${b}:${a}`;
        if(!edges.has(key)) edges.set(key,[]);
        edges.get(key).push(i/3);
      }
      const coordinates=index=>Array.from(mesh.pos.slice(index*3,index*3+3));
      const invalid=[...edges].filter(([,faces])=>faces.length!==2).map(([key,faces])=>({
        vertices:key.split(':').map(Number).map(coordinates),
        faces:faces.map(face=>Array.from(mesh.idx.slice(face*3,face*3+3)).map(coordinates))
      }));
      const base=model.parts.find(part=>part.key==='base'), slabs=base.slabs;
      const textPart=model.parts.find(part=>part.key==='text');
      const cleanedPaths=paths=>{
        const cleaned=[];
        const visit=outer=>{
          cleaned.push(outer.ring.map(([x,y])=>({X:Math.round(x*GU),Y:Math.round(y*GU)})));
          for(const hole of outer.holes) {
            cleaned.push(hole.ring.map(([x,y])=>({X:Math.round(x*GU),Y:Math.round(y*GU)})));
            hole.outers.forEach(visit);
          }
        };
        ringTree(paths).forEach(visit);
        return cleaned;
      };
      const slabIntersections=[];
      if(textPart) for(const a of slabs) for(const b of textPart.slabs) {
        const height=Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0);
        if(height>0) slabIntersections.push({z0:Math.max(a.z0,b.z0),z1:Math.min(a.z1,b.z1),
          originalArea:gTotalArea(gInter(a.paths,b.paths)),
          cleanedArea:gTotalArea(gInter(cleanedPaths(a.paths),cleanedPaths(b.paths)))});
      }
      const cleaningVariants=[];
      for(const variant of ['unchanged','no-clean','no-collinear-drop','neither']) {
        const clean=CL.Clipper.CleanPolygons, drop=dropCollinear;
        if(variant==='no-clean' || variant==='neither') CL.Clipper.CleanPolygons=paths=>paths;
        if(variant==='no-collinear-drop' || variant==='neither') dropCollinear=ring=>ring;
        let pieces, textPiece;
        try {
          const makeMesh=partSlabs=>{
            const builder=welder();
            partSlabs.forEach(slab=>slabSolid(builder,slab));
            const result={pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
            return {mesh:result,topology:meshTopology(result,true)};
          };
          pieces=slabs.map(slab=>makeMesh([slab]));
          textPiece=makeMesh(textPart.slabs);
        } finally { CL.Clipper.CleanPolygons=clean; dropCollinear=drop; }
        const result={variant,topology:pieces.map(piece=>piece.topology),textTopology:textPiece.topology};
        if([...pieces,textPiece].every(piece=>!piece.topology.invalid && !piece.topology.winding)) {
          const engine=await drawerManifold(), solids=pieces.map(piece=>drawerMeshToSolid(engine,piece.mesh));
          const textSolid=drawerMeshToSolid(engine,textPiece.mesh), combined=engine.Manifold.union(solids);
          const overlap=combined.intersect(textSolid);
          try { result.fit={status:[...solids.map(solid=>solid.status()),combined.status(),textSolid.status(),overlap.status()],
            overlap:overlap.volume(),textVolume:textSolid.volume(),baseVolume:combined.volume()}; }
          finally { overlap.delete(); combined.delete(); textSolid.delete(); solids.forEach(solid=>solid.delete()); }
        }
        cleaningVariants.push(result);
      }
      const clean=CL.Clipper.CleanPolygons, separate=separateOutlineContacts, drop=dropCollinear;
      try {
        CL.Clipper.CleanPolygons=paths=>paths;
        separateOutlineContacts=(paths,cache)=>separate(clean(paths,2),cache);
        dropCollinear=ring=>ring;
        const precleaned=await buildLabel(label), preBase=precleaned.parts.find(part=>part.key==='base');
        const preText=precleaned.parts.find(part=>part.key==='text');
        const makeMesh=partSlabs=>{
          const builder=welder(); partSlabs.forEach(slab=>slabSolid(builder,slab));
          const mesh={pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
          return {mesh,topology:meshTopology(mesh,true)};
        };
        const pieces=preBase.slabs.map(slab=>makeMesh([slab])), textPiece=makeMesh(preText.slabs);
        const result={variant:'pre-clean-before-build',topology:pieces.map(piece=>piece.topology),textTopology:textPiece.topology};
        if([...pieces,textPiece].every(piece=>!piece.topology.invalid && !piece.topology.winding)) {
          const engine=await drawerManifold(), solids=pieces.map(piece=>drawerMeshToSolid(engine,piece.mesh));
          const combined=engine.Manifold.union(solids), textSolid=drawerMeshToSolid(engine,textPiece.mesh);
          const overlap=combined.intersect(textSolid);
          try { result.fit={status:[...solids.map(solid=>solid.status()),combined.status(),textSolid.status(),overlap.status()],
            overlap:overlap.volume(),textVolume:textSolid.volume(),baseVolume:combined.volume()}; }
          finally { overlap.delete(); textSolid.delete(); combined.delete(); solids.forEach(solid=>solid.delete()); }
        }
        cleaningVariants.push(result);
      } finally { CL.Clipper.CleanPolygons=clean; separateOutlineContacts=separate; dropCollinear=drop; }
      const inner=gOffset(base.solid.outline,-0.05,CL.JoinType.jtMiter);
      const outsideSafeInset=base.solid.pockets.map(pocket=>gTotalArea(gDiff(pocket.paths,inner)));
      const originalOffset=gOffset;
      let permissive;
      gOffset=(paths,mm,...args)=>paths===base.solid.outline && mm===-0.05 ? paths : originalOffset(paths,mm,...args);
      try { permissive=baseSolid(base.solid); } finally { gOffset=originalOffset; }
      const permissiveMesh=permissive && {pos:new Float32Array(permissive.pos),idx:new Uint32Array(permissive.idx)};
      const permissiveTopology=permissiveMesh && meshTopology(permissiveMesh,true);
      let permissiveStatus='not attempted: invalid topology', permissiveVolume=null, solidDifference=null, unionProbe=null;
      if(permissiveTopology && !permissiveTopology.invalid && !permissiveTopology.winding) {
        const engine=await drawerManifold(), solid=drawerMeshToSolid(engine,permissiveMesh);
        try {
          permissiveStatus=solid.status(); permissiveVolume=permissiveStatus==='NoError' ? solid.volume() : null;
          const pieces=slabs.map(slab=>{
            const builder=welder(); slabSolid(builder,slab);
            return {pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
          });
          const topology=pieces.map(piece=>meshTopology(piece,true));
          if(topology.every(issue=>!issue.invalid && !issue.winding)) {
            const started=performance.now();
            const solids=pieces.map(piece=>drawerMeshToSolid(engine,piece));
            const expected=engine.Manifold.union(solids);
            const expectedMesh={}; drawerSolidToMesh(expectedMesh,expected);
            unionProbe={ms:performance.now()-started,status:expected.status(),volume:expected.volume(),
              topology:meshTopology(expectedMesh),triangles:expectedMesh.idx.length/3};
            const textMesh=meshes.find(part=>part.key==='text');
            if(textMesh) {
              const textTopology=meshTopology(textMesh);
              unionProbe.textTopology=textTopology;
              if(!textTopology.invalid && !textTopology.winding) {
                const textSolid=drawerMeshToSolid(engine,textMesh), overlap=expected.intersect(textSolid);
                try {
                  unionProbe.textFit={status:[textSolid.status(),overlap.status()],
                    textVolume:textSolid.volume(),overlapVolume:overlap.volume()};
                } finally { overlap.delete(); textSolid.delete(); }
              }
            }
            const missing=expected.subtract(solid), added=solid.subtract(expected);
            try { solidDifference={status:[expected.status(),missing.status(),added.status()],missing:missing.volume(),added:added.volume()}; }
            finally { missing.delete(); added.delete(); expected.delete(); solids.forEach(item=>item.delete()); }
          } else solidDifference={topology};
        }
        finally { solid.delete(); }
      }
      const W=welder();
      const draw=(paths, action)=>{
        const walk=outer=>{
          action({outer:outer.ring,holes:outer.holes.map(hole=>hole.ring)});
          outer.holes.forEach(hole=>hole.outers.forEach(walk));
        };
        ringTree(paths).forEach(walk);
      };
      slabs.forEach((slab,i)=>{
        draw(slab.paths,ex=>wallsOf(W,ex,slab.z0,slab.z1,true));
        const previous=slabs[i-1], next=slabs[i+1];
        const bottom=previous && previous.z1===slab.z0 ? gDiff(slab.paths,previous.paths) : slab.paths;
        const top=next && next.z0===slab.z1 ? gDiff(slab.paths,next.paths) : slab.paths;
        draw(bottom,ex=>faceAt(W,ex,slab.z0,false));
        draw(top,ex=>faceAt(W,ex,slab.z1,true));
      });
      const candidate={pos:new Float32Array(W.pos),idx:new Uint32Array(W.idx)};
      const candidateTopology=meshTopology(candidate,true);
      const candidateEdges=new Map();
      for(let i=0;i<candidate.idx.length;i+=3) for(let j=0;j<3;j++) {
        const a=candidate.idx[i+j], b=candidate.idx[i+(j+1)%3], key=a<b?`${a}:${b}`:`${b}:${a}`;
        candidateEdges.set(key,(candidateEdges.get(key)||0)+1);
      }
      const unmatched=[...candidateEdges].filter(([,count])=>count!==2);
      const unmatchedCounts=unmatched.reduce((counts,[,count])=>{counts[count]=(counts[count]||0)+1;return counts;},{});
      const unmatchedExamples=unmatched.slice(0,6).map(([key,count])=>({count,
        vertices:key.split(':').map(Number).map(index=>Array.from(candidate.pos.slice(index*3,index*3+3)))}));
      let candidateStatus='not attempted: invalid topology', candidateVolume=null;
      if(!candidateTopology.invalid && !candidateTopology.winding) {
        const engine=await drawerManifold(), solid=drawerMeshToSolid(engine,candidate);
        try { candidateStatus=solid.status(); candidateVolume=candidateStatus==='NoError' ? solid.volume() : null; }
        finally { solid.delete(); }
      }
      return {invalid,warnings:model.warnings,fallback,
        slabs:slabs.map(slab=>({z0:slab.z0,z1:slab.z1,area:gTotalArea(slab.paths)})),
        commonArea:gTotalArea(gInter(slabs[0].paths,slabs[1].paths)),
        outsideSafeInset,slabIntersections,cleaningVariants,permissiveTopology,permissiveStatus,permissiveVolume,solidDifference,unionProbe,
        candidateTopology,unmatchedCounts,unmatchedExamples,candidateStatus,candidateVolume,
        expectedVolume:slabs.reduce((sum,slab)=>sum+gTotalArea(slab.paths)*(slab.z1-slab.z0),0)};
    });
    t.ok(report.invalid.length>0,'the baseline topology failure is reproducible');
    t.ok(report.fallback && report.commonArea>0,'fallback independently extrudes overlapping adjacent slab faces');
    t.ok(report.slabIntersections.some(sample=>sample.originalArea===0 && sample.cleanedArea>0.01),
      'independent cleanup introduces overlap in originally disjoint slab outlines');
    t.ok(report.cleaningVariants.every(sample=>sample.fit && sample.fit.status.every(status=>status==='NoError')),
      'each cleanup variant produces valid solids for this sample');
    t.ok(report.cleaningVariants[0].fit.overlap>0.01 && report.cleaningVariants[3].fit.overlap<0.00001,
      'disabling both cleanup operations substantially reduces this sample overlap');
    console.log('        ROTATED_TEXT_TOPOLOGY_PROFILE '+JSON.stringify(report));
  },
  'profile two-tone export with experimental cleanup variants': async t => {
    await t.open(); await t.pickSet('NEO'); await t.prop('symbol.rarity', 'R');
    await t.prop('symbol.style', 'twotone'); await t.prop('depth.id', 'inlay');
    const report=await t.eval(async () => {
      const clean=CL.Clipper.CleanPolygons, separate=separateOutlineContacts, drop=dropCollinear, results=[];
      try {
        for(const variant of ['original','zero-distance','no-clean','pre-clean','pre-clean-no-drop']) {
          CL.Clipper.CleanPolygons=variant==='original' ? clean :
            variant==='zero-distance' ? paths=>clean(paths,0) : paths=>paths;
          separateOutlineContacts=variant.startsWith('pre-clean') ? (paths,cache)=>separate(clean(paths,2),cache) : separate;
          dropCollinear=variant==='pre-clean-no-drop' ? ring=>ring : drop;
          const model=await buildLabel(clone(L)), meshes=partMeshes(model);
          const base=meshes.find(mesh=>mesh.key==='base'), issue=meshTopology(base);
          const direct=!!baseSolid(model.parts.find(part=>part.key==='base').solid);
          const edges=new Map();
          for(let i=0;i<base.idx.length;i+=3) for(let j=0;j<3;j++) {
            const a=base.idx[i+j], b=base.idx[i+(j+1)%3], key=a<b?`${a}:${b}`:`${b}:${a}`;
            edges.set(key,(edges.get(key)||0)+1);
          }
          const examples=[...edges].filter(([,count])=>count!==2).slice(0,5).map(([key,count])=>({
            count,vertices:key.split(':').map(Number).map(index=>Array.from(base.pos.slice(index*3,index*3+3)))
          }));
          const topology=meshes.map(mesh=>({key:mesh.key,...meshTopology(mesh)}));
          const result={variant,direct,issue,examples,warnings:model.warnings,topology,
            triangles:meshes.map(mesh=>({key:mesh.key,count:mesh.idx.length/3}))};
          if(topology.every(item=>!item.invalid && !item.winding)) {
            const engine=await drawerManifold(), solids=meshes.map(mesh=>drawerMeshToSolid(engine,mesh));
            const overlaps=[];
            try {
              for(let i=1;i<solids.length;i++) {
                const overlap=solids[0].intersect(solids[i]);
                try { overlaps.push({key:meshes[i].key,status:overlap.status(),volume:overlap.volume()}); }
                finally { overlap.delete(); }
              }
              result.fit={status:solids.map(solid=>solid.status()),overlaps};
            } finally { solids.forEach(solid=>solid.delete()); }
          }
          results.push(result);
        }
      } finally { CL.Clipper.CleanPolygons=clean; separateOutlineContacts=separate; dropCollinear=drop; }
      return results;
    });
    t.eq([report[0].issue.invalid,report[0].issue.winding],[0,0],'original two-tone base is valid');
    t.ok(report.slice(1,3).every(result=>result.issue.invalid>0),
      'both experimental cleanup variants produce invalid two-tone base topology');
    console.log('        TWO_TONE_CLEANUP_PROFILE '+JSON.stringify(report));
  },
  'profile slab-union candidates across label variants': async t => {
    await t.open();
    const report=await t.eval(async () => {
      const engine=await drawerManifold(), results=[];
      for(const variant of ['rotated','corner','small','divider-back','chamfer']) {
        const label=variant==='divider-back'?newDivider():newLabel();
        Object.assign(label.size,{w:variant==='small'?40:200,h:variant==='small'?20:60});
        Object.assign(label.text,{font:'patrick-hand',size:7,italic:true,bold:true});
        label.arr.rows=[row({t:'text',lines:[{src:'custom',text:'Example label 2026'}],slot:2,
          scale:250,rot:variant==='corner'?45:23})];
        if(variant==='divider-back') Object.assign(label.div.back,{mode:'flush',sink:0.5});
        if(variant==='chamfer') Object.assign(label.size,{edge:'chamfer',edgeR:1});
        const model=await buildLabel(label), base=model.parts.find(part=>part.key==='base');
        const direct=!!baseSolid(base.solid), pieces=base.slabs.map(slab=>{
          const builder=welder(); slabSolid(builder,slab);
          const mesh={pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
          return {mesh,topology:meshTopology(mesh,true)};
        });
        const result={variant,direct,slabs:pieces.length,topology:pieces.map(piece=>piece.topology)};
        if(pieces.every(piece=>!piece.topology.invalid && !piece.topology.winding)) {
          const started=performance.now(), solids=pieces.map(piece=>drawerMeshToSolid(engine,piece.mesh));
          const combined=engine.Manifold.union(solids), mesh={};
          try {
            drawerSolidToMesh(mesh,combined);
            result.union={ms:performance.now()-started,status:combined.status(),volume:combined.volume(),
              inputVolume:solids.reduce((sum,solid)=>sum+solid.volume(),0),
              topology:meshTopology(mesh),triangles:mesh.idx.length/3};
          } finally { combined.delete(); solids.forEach(solid=>solid.delete()); }
        }
        const clean=CL.Clipper.CleanPolygons, drop=dropCollinear;
        let rawPieces, rawText;
        try {
          CL.Clipper.CleanPolygons=paths=>paths; dropCollinear=ring=>ring;
          const makeMesh=partSlabs=>{
            const builder=welder(); partSlabs.forEach(slab=>slabSolid(builder,slab));
            const mesh={pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
            return {mesh,topology:meshTopology(mesh,true)};
          };
          rawPieces=base.slabs.map(slab=>makeMesh([slab]));
          const text=model.parts.find(part=>part.key==='text');
          rawText=text ? makeMesh(text.slabs) : null;
        } finally { CL.Clipper.CleanPolygons=clean; dropCollinear=drop; }
        result.raw={topology:rawPieces.map(piece=>piece.topology),textTopology:rawText?.topology};
        if(rawText && [...rawPieces,rawText].every(piece=>!piece.topology.invalid && !piece.topology.winding)) {
          const started=performance.now(), solids=rawPieces.map(piece=>drawerMeshToSolid(engine,piece.mesh));
          const combined=engine.Manifold.union(solids), textSolid=drawerMeshToSolid(engine,rawText.mesh);
          const overlap=combined.intersect(textSolid), mesh={};
          try {
            drawerSolidToMesh(mesh,combined);
            result.raw.union={ms:performance.now()-started,status:[...solids.map(solid=>solid.status()),
              combined.status(),textSolid.status(),overlap.status()],overlap:overlap.volume(),
              topology:meshTopology(mesh),triangles:mesh.idx.length/3};
          } finally { overlap.delete(); textSolid.delete(); combined.delete(); solids.forEach(solid=>solid.delete()); }
        }
        results.push(result);
      }
      return results;
    });
    t.ok(report.every(sample=>sample.slabs>0),'each variant generated slabs to inspect');
    console.log('        SLAB_UNION_VARIANT_PROFILE '+JSON.stringify(report));
  },
  'slab union worker matches local geometry and permits cancellation': async t => {
    await t.open();
    const report=await t.eval(async () => {
      const label=newLabel();
      Object.assign(label.size,{w:200,h:60,edge:'chamfer',edgeR:1});
      Object.assign(label.text,{font:'patrick-hand',size:7,italic:true,bold:true});
      label.arr.rows=[row({t:'text',lines:[{src:'custom',text:'Example label 2026'}],slot:2,scale:250,rot:23})];
      const model=await buildLabel(label), base=model.parts.find(part=>part.key==='base');
      const meshes=base.slabs.map(slab=>{
        const builder=welder(); slabSolid(builder,slab);
        const mesh={pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
        const issue=meshTopology(mesh,true);
        if(issue.invalid || issue.winding) throw new Error('Experimental slab is not closed.');
        return mesh;
      });
      const helpers={drawerMeshToSolid,drawerSolidToMesh};
      const operation=async ({meshes})=>{
        const engine=await drawerManifold(), solids=meshes.map(mesh=>drawerMeshToSolid(engine,mesh));
        let combined;
        try {
          if(solids.some(solid=>solid.status()!=='NoError')) throw new Error('Invalid slab solid.');
          combined=engine.Manifold.union(solids);
          if(combined.status()!=='NoError') throw new Error('Slab union failed.');
          const result={}; drawerSolidToMesh(result,combined); return result;
        } finally { if(combined) combined.delete(); solids.forEach(solid=>solid.delete()); }
      };
      const local=await operation({meshes}), started=performance.now();
      let done=false;
      const timer=new Promise(resolve=>setTimeout(()=>resolve({ms:performance.now()-started,pending:!done}),10));
      const remote=await drawerGeometryWorker(helpers,operation,{meshes}); done=true;
      const timerResult=await timer, workerMs=performance.now()-started;
      validatePrintableMeshes([remote]);
      const localStl=stlBinary([local]), remoteStl=stlBinary([remote]);
      const equal=localStl.length===remoteStl.length && localStl.every((value,i)=>value===remoteStl[i]);
      const controller=new AbortController();
      const pending=drawerGeometryWorker(helpers,operation,{meshes},controller.signal).then(()=>'',error=>error.name);
      controller.abort();
      return {equal,timerResult,workerMs,cancelled:await pending,topology:meshTopology(remote),triangles:remote.idx.length/3};
    });
    t.ok(report.equal,'worker and local STL bytes match');
    t.ok(report.timerResult.pending,'the main thread remains available while the worker is running');
    t.eq(report.cancelled,'AbortError','obsolete slab union is cancelled');
    t.eq([report.topology.invalid,report.topology.winding],[0,0],'worker output has valid indexed topology');
    console.log('        SLAB_UNION_WORKER_PROFILE '+JSON.stringify(report));
  }
};
