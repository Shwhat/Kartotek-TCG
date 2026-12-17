import fs from 'fs';
import path from 'path';

export const tests = process.env.FORGE_STL_EXPERIMENT ? {
  'evaluate quantized drawer solid conversion': async t => {
    await t.open();
    const report = await t.eval(async () => {
      const engine = await drawerManifold(), results = [];
      window.STL_SOLID_CANDIDATES = {};
      window.STL_DIRECT_CANDIDATES = {};
      const zeroCount = mesh => {
        let zero=0; const p=mesh.pos;
        for(let i=0;i<mesh.idx.length;i+=3) {
          const [a,b,c]=mesh.idx.slice(i,i+3), u=[0,1,2].map(j=>p[3*b+j]-p[3*a+j]), v=[0,1,2].map(j=>p[3*c+j]-p[3*a+j]);
          if(u[1]*v[2]-u[2]*v[1]===0&&u[2]*v[0]-u[0]*v[2]===0&&u[0]*v[1]-u[1]*v[0]===0) zero++;
        }
        return zero;
      };
      const planeDifference = (source, candidate) => {
        const bits = new DataView(new ArrayBuffer(4));
        const parts = value => {
          bits.setFloat32(0, value);
          const raw = bits.getUint32(0), exponent = (raw >>> 23) & 255;
          const mantissa = (raw & 0x7fffff) + (exponent ? 0x800000 : 0);
          return [BigInt(raw >>> 31 ? -mantissa : mantissa), exponent ? exponent - 150 : -149];
        };
        let minExponent = Infinity;
        for (const mesh of [source,candidate]) for (const value of mesh.pos) {
          if (value !== 0) minExponent = Math.min(minExponent, parts(value)[1]);
        }
        const abs = n => n < 0n ? -n : n;
        const gcd = (a,b) => { a=abs(a); b=abs(b); while(b) [a,b]=[b,a%b]; return a; };
        const planes = mesh => {
          const coordinates = Array.from(mesh.pos, value => {
            const [m,e]=parts(value);
            return m === 0n ? 0n : m << BigInt(e-minExponent);
          });
          const result = new Map();
          for (let i=0;i<mesh.idx.length;i+=3) {
            const [a,b,c]=mesh.idx.slice(i,i+3);
            const u=[0,1,2].map(j=>coordinates[3*b+j]-coordinates[3*a+j]);
            const v=[0,1,2].map(j=>coordinates[3*c+j]-coordinates[3*a+j]);
            const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
            const axis=cross.findIndex(n=>n!==0n);
            if(axis<0)continue;
            const divisor=gcd(gcd(cross[0],cross[1]),cross[2]);
            let normal=cross.map(n=>n/divisor);
            if(normal[axis]<0n)normal=normal.map(n=>-n);
            const offset=normal.reduce((sum,n,j)=>sum+n*coordinates[3*a+j],0n);
            const key=[...normal,offset].join(',');
            result.set(key,(result.get(key)||0n)+cross[axis]);
          }
          return result;
        };
        const before=planes(source), after=planes(candidate);
        const keys=new Set([...before.keys(),...after.keys()]);
        return {sourcePlanes:before.size,candidatePlanes:after.size,
          unequalPlanes:[...keys].filter(key=>(before.get(key)||0n)!==(after.get(key)||0n)).length};
      };
      const square = {pos:new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0]),
        idx:new Uint32Array([0,1,2, 0,2,3])};
      const retriangulated = {pos:square.pos, idx:new Uint32Array([0,1,3, 1,2,3])};
      const changed = {pos:new Float32Array([0,0,0, 1,0,0, 1,1,0.125, 0,1,0]), idx:square.idx};
      if (planeDifference(square,retriangulated).unequalPlanes ||
          !planeDifference(square,changed).unequalPlanes)
        throw new Error('Exact surface-plane comparison controls failed.');
      const cases = ['loop','square','angled','bar','knob','recessed'].map(style => ({style, magnets:0}));
      cases.push({style:'loop',magnets:2}, {style:'loop',magnets:2,columns:2,rows:2},
        {style:'bar',magnets:2}, {style:'loop',magnets:0,stops:true},
        {style:'loop',magnets:0,labelMode:'holder',slotCount:3});
      for (const {style, magnets, columns=1, rows=1, stops=false, labelMode='none', slotCount=0} of cases) {
        const output=[], directOutput=[];
        const doc = drawerDefaults(), d = doc.drawers;
        Object.assign(d, {columns, rows, handle:style, labelMode, slotCount, pullOut:0, magnetCount:magnets, stopEnabled:stops});
        applyDrawerAutoEdges(d); syncDrawerDepth(d);
        const model = await buildDrawerSystem(doc), groups = await Promise.all(drawerExportGroups(model).map(drawerFuseGroup));
        const objects = groups.map(group => ({ name:group.name, meshes:group.meshes.map(m => repairExactDegeneracies(drawerPrintMesh(m))) }));
        const bed = {w:d.printer.width, h:d.printer.depth};
        const placements = packPlates(objects.map(o => { const b=meshBounds(o.meshes); return {w:b.x1-b.x0,h:b.y1-b.y0}; }), bed, 2, d.printer.margin);
        objects.forEach((o, i) => Object.assign(o, placements[i]));
      for (const object of objects) {
        const bounds=meshBounds(object.meshes), dx=object.x-(bounds.x0+bounds.x1)/2+object.plate*bed.w*1.2;
        const dy=object.y-(bounds.y0+bounds.y1)/2, dz=-bounds.z0;
        for (const m of object.meshes) {
          const pos = new Float32Array(m.pos);
          for(let i=0;i<pos.length;i+=3){pos[i]+=dx;pos[i+1]+=dy;pos[i+2]+=dz;}
          let directRepair;
          try {
            const quantized = {pos,idx:m.idx,name:m.name};
            const repaired = repairExactDegeneracies(quantized);
            directRepair = {status:'ok', zero:zeroCount(repaired), topology:meshTopology(repaired),
              planeDifference:style==='loop' && m.name.startsWith('Curved pull handle') ?
                planeDifference(quantized,repaired) : null};
            directOutput.push(repaired);
          } catch (error) {
            directRepair = {status:'rejected',error:error.message};
          }
          const original = new engine.Mesh({numProp:3,vertProperties:pos,triVerts:m.idx.slice()});
          const merged = typeof original.merge === 'function' ? original.merge() : 'unavailable';
          const solid = new engine.Manifold(original);
          try {
            const produced = solid.getMesh(), candidate={pos:produced.vertProperties,idx:produced.triVerts};
            const topology=meshTopology(candidate);
            const links=new Map(), parent=new Map();
            const find=v=>{if(!parent.has(v))parent.set(v,v);let r=v;while(parent.get(r)!==r)r=parent.get(r);return r;};
            for(let i=0;i<candidate.idx.length;i+=3) {
              const [a,b,c]=candidate.idx.slice(i,i+3);
              for(const [vertex,x,y] of [[a,b,c],[b,c,a],[c,a,b]]) {
                if(!links.has(vertex))links.set(vertex,[]);
                links.get(vertex).push([x,y]); parent.set(find(x),find(vertex)); parent.set(find(y),find(vertex));
              }
            }
            let badLinks=0;
            for(const edges of links.values()) {
              const neighbors=new Map();
              for(const [a,b] of edges){if(!neighbors.has(a))neighbors.set(a,[]);if(!neighbors.has(b))neighbors.set(b,[]);neighbors.get(a).push(b);neighbors.get(b).push(a);}
              const seen=new Set(), stack=[neighbors.keys().next().value];
              while(stack.length){const v=stack.pop();if(seen.has(v))continue;seen.add(v);stack.push(...neighbors.get(v));}
              if(seen.size!==neighbors.size||[...neighbors.values()].some(n=>n.length!==2))badLinks++;
            }
            const coordinates=p=>{const out=new Set();for(let i=0;i<p.length;i+=3)out.add(`${p[i]},${p[i+1]},${p[i+2]}`);return out;};
            const oldCoords=coordinates(pos), newCoords=coordinates(candidate.pos);
            const faces = mesh => {
              const out=new Map(), p=mesh.pos;
              for(let i=0;i<mesh.idx.length;i+=3) {
                const vertices=Array.from(mesh.idx.slice(i,i+3),v=>[p[3*v],p[3*v+1],p[3*v+2]]);
                const u=vertices[1].map((v,j)=>v-vertices[0][j]),v=vertices[2].map((v,j)=>v-vertices[0][j]);
                const area=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
                if(area)out.set(vertices.map(v=>v.join(',')).sort().join(';'),area);
              }
              return out;
            };
            const oldFaces=faces({pos,idx:m.idx}), newFaces=faces(candidate);
            const diffFaces = (a,b) => [...a].filter(([key])=>!b.has(key)).reduce((acc,[,area])=>({count:acc.count+1,area:acc.area+area}),{count:0,area:0});
            let postRepair = 'not needed', exportCandidate = candidate;
            if (zeroCount(candidate)) {
              try {
                const repaired = repairExactDegeneracies(candidate);
                const repairedSolid = drawerMeshToSolid(engine, repaired);
                const missing = solid.subtract(repairedSolid), added = repairedSolid.subtract(solid);
                try {
                  postRepair = {zero:zeroCount(repaired), topology:meshTopology(repaired),
                    status:[repairedSolid.status(),missing.status(),added.status()],
                    difference:[missing.volume(),added.volume()]};
                } finally { missing.delete(); added.delete(); repairedSolid.delete(); }
                exportCandidate = repaired;
              } catch (error) {
                postRepair = {error:error.message};
              }
            }
            output.push(exportCandidate);
            const reference=drawerMeshToSolid(engine,m), placed=reference.translate([dx,dy,dz]);
            const missing=placed.subtract(solid), added=solid.subtract(placed);
            try {
              const before=meshBounds([{pos:Float64Array.from(m.pos,(v,i)=>v+[dx,dy,dz][i%3]),idx:m.idx}]);
              const after=meshBounds([candidate]);
              results.push({style,magnets,columns,rows,stops,labelMode,name:m.name, merged, status:[solid.status(),reference.status(),missing.status(),added.status()],
                volume:[placed.volume(),solid.volume()], difference:[missing.volume(),added.volume()], before, after,
                triangles:[m.idx.length/3,candidate.idx.length/3], zero:[zeroCount({pos,idx:m.idx}),zeroCount(candidate)], topology, badLinks,
                components:new Set([...parent.keys()].map(find)).size,
                duplicates:candidate.pos.length/3-newCoords.size, introduced:[...newCoords].filter(p=>!oldCoords.has(p)).length,
                faceDifference:[diffFaces(oldFaces,newFaces),diffFaces(newFaces,oldFaces)],postRepair,directRepair,
                planeDifference:style==='loop' && m.name.startsWith('Curved pull handle') ?
                  planeDifference({pos,idx:m.idx},exportCandidate) : null});
            } finally { missing.delete(); added.delete(); placed.delete(); reference.delete(); }
          } finally { solid.delete(); }
        }
      }
      if(style==='loop' && columns===1 && rows===1 && !stops && labelMode==='none') {
        window.STL_SOLID_CANDIDATES[magnets] = output;
        window.STL_DIRECT_CANDIDATES[magnets] = directOutput;
      }
      if(style==='loop' && columns===2 && rows===2 && magnets===2) {
        window.STL_SOLID_CANDIDATES['2x2'] = output;
        window.STL_DIRECT_CANDIDATES['2x2'] = directOutput;
      }
      }
      return results;
    });
    console.log('        QUANTIZED_SOLID ' + JSON.stringify(report));
    t.ok(report.some(item => item.zero[0] > 0), 'fixtures include quantization degeneracies');
    t.ok(report.some(item => item.zero[1] > 0), 'a sampled candidate still has degenerate triangles');
    t.ok(report.some(item => item.planeDifference && item.planeDifference.unequalPlanes > 0),
      'sampled candidate changes the exact oriented planar surface');
    for (const item of report) {
      t.eq(item.directRepair.status, 'ok', item.name + ': direct guarded cleanup succeeds');
      t.eq([item.directRepair.zero,item.directRepair.topology.invalid,item.directRepair.topology.winding],
        [0,0,0], item.name + ': direct cleanup removes zero faces without indexed errors');
      if (item.directRepair.planeDifference)
        t.eq(item.directRepair.planeDifference.unequalPlanes, 0, item.name + ': direct cleanup preserves planar area signatures');
      t.eq(item.status, ['NoError', 'NoError', 'NoError', 'NoError'], item.name + ': conversions and comparisons succeed');
      t.eq([item.topology.invalid, item.topology.winding, item.badLinks, item.duplicates, item.introduced],
        [0,0,0,0,0], item.name + ': candidate uses existing quantized positions with closed vertex links');
      if (item.zero[1]) {
        t.eq(item.postRepair.error, undefined, item.name + ': second cleanup succeeds');
        t.eq([item.postRepair.zero, item.postRepair.topology.invalid, item.postRepair.topology.winding],
          [0,0,0], item.name + ': second cleanup removes remaining exact zero faces');
        t.eq(item.postRepair.status, ['NoError','NoError','NoError'], item.name + ': second cleanup solid comparisons succeed');
      }
    }
    if (process.env.FORGE_STL_CAPTURE) for (const key of [0,2,'2x2']) {
      for (const [prefix,variable] of [['solid','STL_SOLID_CANDIDATES'],['direct','STL_DIRECT_CANDIDATES']]) {
        const file=await t.download(() => t.eval(({key,prefix,variable}) => {
          download(`${prefix}-${key}.stl`, new Blob([stlBinary(window[variable][key])], {type:'model/stl'}));
        }, {key,prefix,variable}));
        fs.writeFileSync(path.join(process.env.FORGE_STL_CAPTURE, file.name), file.bytes, {flag:'wx'});
      }
    }
  },
  'evaluate direct cleanup on actual drawer defaults': async t => {
    await t.open();
    await t.act('newDrawers');
    await t.prop('drawers.columns', 1);
    await t.prop('drawers.labelMode', 'none');
    for (const [magnets,pullOut] of [[0,0],[0,8],[2,8]]) {
      await t.prop('drawers.magnetCount', magnets);
      await t.eval(async value => { L.drawers.pullOut=value; await runBuild(); }, pullOut);
      const report = await t.eval(async () => {
        const comparison=drawerDefaults(), d=comparison.drawers;
        Object.assign(d,{columns:1,rows:1,handle:'loop',labelMode:'none',slotCount:0,pullOut:0,magnetCount:L.drawers.magnetCount,stopEnabled:false});
        applyDrawerAutoEdges(d);syncDrawerDepth(d);
        const differences=Object.keys(d).filter(key=>JSON.stringify(d[key])!==JSON.stringify(L.drawers[key]))
          .map(key=>({key,experiment:d[key],actual:L.drawers[key]}));
        const groups=await Promise.all(drawerExportGroups(MODEL).map(drawerFuseGroup));
        const objects=groups.map(group=>({name:group.name,meshes:group.meshes.map(m=>repairExactDegeneracies(drawerPrintMesh(m)))}));
        const bed={w:L.drawers.printer.width,h:L.drawers.printer.depth};
        const placements=packPlates(objects.map(o=>{const b=meshBounds(o.meshes);return {w:b.x1-b.x0,h:b.y1-b.y0};}),bed,2,L.drawers.printer.margin);
        objects.forEach((o,i)=>Object.assign(o,placements[i]));
        const output=[], results=[];
        for(const object of objects) {
          const b=meshBounds(object.meshes), dx=object.x-(b.x0+b.x1)/2+object.plate*bed.w*1.2;
          const dy=object.y-(b.y0+b.y1)/2,dz=-b.z0;
          for(const mesh of object.meshes) {
            const bounds=meshBounds([mesh]);
            const dimensions=[bounds.x1-bounds.x0,bounds.y1-bounds.y0,bounds.z1-bounds.z0];
            const pos=new Float32Array(mesh.pos);
            for(let i=0;i<pos.length;i+=3){pos[i]+=dx;pos[i+1]+=dy;pos[i+2]+=dz;}
            try {
              const repaired=repairExactDegeneracies(Object.assign({},mesh,{pos}));
              output.push(repaired);
              results.push({name:mesh.name,dimensions,status:'ok',topology:meshTopology(repaired)});
            } catch(error) {
              const probes=[];
              for (const [offsetX,offsetY] of [[-0.01,0],[0.01,0],[0,-0.01],[0,0.01],[-0.1,0],[0.1,0],[0,-0.1],[0,0.1]]) {
                const shifted=new Float32Array(mesh.pos);
                for(let i=0;i<shifted.length;i+=3){shifted[i]+=dx+offsetX;shifted[i+1]+=dy+offsetY;shifted[i+2]+=dz;}
                try {
                  const repaired=repairExactDegeneracies(Object.assign({},mesh,{pos:shifted}));
                  probes.push({offsetX,offsetY,status:'ok',topology:meshTopology(repaired)});
                } catch(probeError) {
                  probes.push({offsetX,offsetY,status:'rejected',error:probeError.message});
                }
              }
              results.push({name:mesh.name,dimensions,status:'rejected',error:error.message,probes});
            }
          }
        }
        window.STL_UI_DIRECT=output;
        return {differences,results};
      });
      console.log('        UI_DIRECT ' + JSON.stringify({magnets,pullOut,report}));
      if (pullOut===0) t.ok(report.results.every(item=>item.status==='ok'),
        'sampled zero pull-out meshes pass direct cleanup');
      if (pullOut===8) {
        const handle=report.results.find(item=>item.name.startsWith('Curved pull handle'));
        t.ok(handle, 'actual default includes the loop handle');
        const error=handle.name+' has degenerate geometry that cannot be safely repaired for export.';
        t.eq([handle.status,handle.error], ['rejected',error], 'direct cleanup rejects the default handle');
        t.eq(handle.probes.map(probe=>[probe.status,probe.error]), Array(8).fill(['rejected',error]),
          'offset probes are rejected by the same safety guard');
      }
      if (process.env.FORGE_STL_CAPTURE && report.results.every(item=>item.status==='ok')) {
        const file=await t.download(() => t.eval(({magnets,pullOut}) => {
          download(`ui-direct-${magnets}-${pullOut}.stl`,new Blob([stlBinary(window.STL_UI_DIRECT)],{type:'model/stl'}));
        }, {magnets,pullOut}));
        fs.writeFileSync(path.join(process.env.FORGE_STL_CAPTURE,file.name),file.bytes,{flag:'wx'});
      }
    }
  }
} : {};
