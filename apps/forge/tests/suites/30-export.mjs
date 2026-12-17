// Exports: Bambu 3MF, standard 3MF, STL, STL per color. Files are unpacked and checked with Python.
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const topologyCheck = `
def topology(tris):
    edges = collections.defaultdict(list)
    links = collections.defaultdict(list)
    adjacent = collections.defaultdict(set)
    for a, b, c in tris:
        for x, y in ((a, b), (b, c), (c, a)):
            edges[tuple(sorted((x, y)))].append(x < y)
            adjacent[x].add(y); adjacent[y].add(x)
        for vertex, x, y in ((a, b, c), (b, c, a), (c, a, b)):
            links[vertex].append((x, y))
    components, seen = 0, set()
    for vertex in adjacent:
        if vertex in seen: continue
        components += 1
        todo = [vertex]
        while todo:
            vertex = todo.pop()
            if vertex in seen: continue
            seen.add(vertex); todo.extend(adjacent[vertex] - seen)
    invalid_links = 0
    for pairs in links.values():
        neighbors = collections.defaultdict(list)
        for a, b in pairs:
            neighbors[a].append(b); neighbors[b].append(a)
        seen, todo = set(), [next(iter(neighbors))]
        while todo:
            vertex = todo.pop()
            if vertex in seen: continue
            seen.add(vertex); todo.extend(neighbors[vertex])
        invalid_links += len(seen) != len(neighbors) or any(len(n) != 2 for n in neighbors.values())
    return {'open_edges': sum(len(e) != 2 for e in edges.values()),
        'winding': sum(len(e) == 2 and e[0] == e[1] for e in edges.values()),
        'invalid_links': invalid_links, 'components': components}
`;
const check = `
import sys, zipfile, json, struct, collections, hashlib
import xml.etree.ElementTree as ET
${topologyCheck}
p = sys.argv[1]; out = {}
if p.endswith('.stl'):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[80:84])[0]; out = {'tris': n, 'size_ok': len(b) == 84 + 50 * n}
else:
    z = zipfile.ZipFile(p); out['files'] = sorted(z.namelist())
    NS = '{http://schemas.microsoft.com/3dmanufacturing/core/2015/02}'
    objs = []
    for n in z.namelist():
        if n.endswith('.model'):
            r = ET.fromstring(z.read(n))
            out.setdefault('modelMetadata', {})[n] = [[m.get('name'), m.text] for m in r.findall(NS + 'metadata')]
            for m in r.findall(NS + 'metadata'):
                if m.get('name') in ('CreationDate', 'ModificationDate'): r.remove(m)
            out.setdefault('modelHashes', {})[n] = hashlib.sha256(ET.tostring(r)).hexdigest()
            if n == '3D/3dmodel.model':
                out['unit'] = r.get('unit')
                out['materials'] = [[b.get('name'), b.get('displaycolor')] for b in r.iter(NS + 'base')]
                out['items'] = [[i.get('objectid'), i.get('transform')] for i in r.iter(NS + 'item')]
                out['assemblies'] = [[o.get('id'), o.get('name'), [c.get('objectid') for c in o.find(NS + 'components')]]
                    for o in r.iter(NS + 'object') if o.find(NS + 'components') is not None]
            for o in r.iter(NS + 'object'):
                m = o.find(NS + 'mesh')
                if m is None: continue
                tris = [(int(t.get('v1')), int(t.get('v2')), int(t.get('v3'))) for t in m.find(NS + 'triangles')]
                verts = [tuple(float(v.get(axis)) for axis in ('x', 'y', 'z')) for v in m.find(NS + 'vertices')]
                zs = [v[2] for v in verts]
                volume = sum((verts[a][0] * (verts[b][1] * verts[c][2] - verts[b][2] * verts[c][1]) +
                    verts[a][1] * (verts[b][2] * verts[c][0] - verts[b][0] * verts[c][2]) +
                    verts[a][2] * (verts[b][0] * verts[c][1] - verts[b][1] * verts[c][0])) / 6 for a, b, c in tris)
                bounds = [[min(v[i] for v in verts), max(v[i] for v in verts)] for i in range(3)]
                zero = 0
                for a, b, c in tris:
                    u = [verts[b][i] - verts[a][i] for i in range(3)]
                    v = [verts[c][i] - verts[a][i] for i in range(3)]
                    if (u[1]*v[2] == u[2]*v[1] and u[2]*v[0] == u[0]*v[2] and u[0]*v[1] == u[1]*v[0]): zero += 1
                objs.append({'id': o.get('id'), 'name': o.get('name'), 'tris': len(tris), 'vertices': len(verts),
                    **topology(tris), 'zmin': round(min(zs), 3), 'zmax': round(max(zs), 3),
                    'bounds': bounds, 'volume': volume, 'pid': o.get('pindex'), 'zero': zero})
        elif n.endswith('.stl'):
            b = z.read(n); out.setdefault('stl', []).append([n, struct.unpack('<I', b[80:84])[0]])
        elif n.endswith('.config') or n.endswith('.rels') or n.endswith('.xml'):
            if 'project_settings' in n: out['project'] = json.loads(z.read(n))
            else: ET.fromstring(z.read(n))
    out['objects'] = objs
    if 'Metadata/model_settings.config' in z.namelist():
        r = ET.fromstring(z.read('Metadata/model_settings.config'))
        out['parts'] = [[x.find("metadata[@key='name']").get('value'), x.find("metadata[@key='extruder']").get('value')] for x in r.iter('part')]
        out['item'] = ET.fromstring(z.read('3D/3dmodel.model')).find(NS + 'build').find(NS + 'item').get('transform')
print(json.dumps(out))
`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-exp-'));
fs.writeFileSync(path.join(tmp, 'check.py'), check);
const inspect = (t, d) => { const f = path.join(tmp, d.name); fs.writeFileSync(f, d.bytes); return JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', [path.join(tmp, 'check.py'), f]).toString()); };
const otherCheck = `
import collections, json, sys, zipfile, xml.etree.ElementTree as ET
${topologyCheck}
p = sys.argv[1]
meshes = []
if p.endswith('.amf'):
    for obj in ET.parse(p).getroot().findall('object'):
        mesh = obj.find('mesh')
        vertices = [tuple(float(v.find('coordinates/' + axis).text) for axis in ('x', 'y', 'z')) for v in mesh.find('vertices')]
        volume = mesh.find('volume')
        faces = [tuple(int(t.find(k).text) for k in ('v1', 'v2', 'v3')) for t in volume.findall('triangle')]
        meshes.append((obj.find('metadata').text, volume.get('materialid'), vertices, faces))
else:
    with zipfile.ZipFile(p) as z:
        lines = z.read(next(n for n in z.namelist() if n.endswith('.obj'))).decode().splitlines()
    vertices = []
    for line in lines:
        fields = line.split()
        if not fields: continue
        if fields[0] == 'v': vertices.append(tuple(map(float, fields[1:4])))
        elif fields[0] == 'o': meshes.append((fields[1], None, vertices, []))
        elif fields[0] == 'usemtl':
            name, _, verts, faces = meshes[-1]; meshes[-1] = (name, fields[1][5:], verts, faces)
        elif fields[0] == 'f': meshes[-1][3].append(tuple(int(f.split('/')[0])-1 for f in fields[1:]))
out = []
for name, slot, vertices, faces in meshes:
    used = {i for face in faces for i in face}
    bounds = [[min(vertices[i][axis] for i in used), max(vertices[i][axis] for i in used)] for axis in range(3)]
    zero = 0
    volume = 0
    for a,b,c in faces:
        u = [vertices[b][i]-vertices[a][i] for i in range(3)]
        v = [vertices[c][i]-vertices[a][i] for i in range(3)]
        zero += u[1]*v[2]==u[2]*v[1] and u[2]*v[0]==u[0]*v[2] and u[0]*v[1]==u[1]*v[0]
        volume += (vertices[a][0]*(vertices[b][1]*vertices[c][2]-vertices[b][2]*vertices[c][1]) +
            vertices[a][1]*(vertices[b][2]*vertices[c][0]-vertices[b][0]*vertices[c][2]) +
            vertices[a][2]*(vertices[b][0]*vertices[c][1]-vertices[b][1]*vertices[c][0]))/6
    out.append({'name':name, 'slot':slot, 'zero':zero, 'bounds':bounds, 'volume':volume, **topology(faces)})
print(json.dumps(out))
`;
fs.writeFileSync(path.join(tmp, 'check-formats.py'), otherCheck);
const inspectOther = (d) => { const f = path.join(tmp, d.name); fs.writeFileSync(f, d.bytes); return JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', [path.join(tmp, 'check-formats.py'), f]).toString()); };
const featureCheck = `
import json, sys, zipfile, xml.etree.ElementTree as ET
ns = {'c': 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02'}
with zipfile.ZipFile(sys.argv[1]) as z: root = ET.fromstring(z.read('3D/3dmodel.model'))
out = []
for obj in root.findall('.//c:object', ns):
    mesh = obj.find('c:mesh', ns)
    if mesh is None: continue
    vertices = [tuple(float(v.get(a)) for a in ('x', 'y', 'z')) for v in mesh.findall('c:vertices/c:vertex', ns)]
    top = max(v[2] for v in vertices)
    faces = [tuple(vertices[int(t.get(a))] for a in ('v1', 'v2', 'v3')) for t in mesh.findall('c:triangles/c:triangle', ns)]
    def covers(x, y, tri):
        if any(v[2] != top for v in tri): return False
        cross = [(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]) for a,b in zip(tri, tri[1:]+tri[:1])]
        return all(c >= 0 for c in cross) or all(c <= 0 for c in cross)
    count = int(obj.get('name').split()[-1])
    corners = {(-30, -20), (-30, 20), (30, -20), (30, 20)}
    for x in (-15, 0, 15)[:count]:
        corners.update((x + dx, dy) for dx in (-2.5, 2.5) for dy in (-2.5, 2.5))
    expected = {(x, y, z) for x, y in corners for z in (0, 2)}
    out.append({'coverage':[any(covers(x, 0, face) for face in faces) for x in (-15, 0, 15)],
        'coordinates_preserved':set(vertices) == expected})
print(json.dumps(out))
`;
fs.writeFileSync(path.join(tmp, 'check-features.py'), featureCheck);
const curveCheck = `
import collections, json, math, sys, zipfile, xml.etree.ElementTree as ET
ns = {'c': 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02'}
with zipfile.ZipFile(sys.argv[1]) as z: root = ET.fromstring(z.read('3D/3dmodel.model'))
out = []
for obj in root.findall('.//c:object', ns):
    mesh = obj.find('c:mesh', ns)
    if mesh is None: continue
    r = float(obj.get('name').split()[-1])
    vertices = [tuple(float(v.get(a)) for a in ('x', 'y', 'z')) for v in mesh.findall('c:vertices/c:vertex', ns)]
    top = max(p[2] for p in vertices)
    edges = collections.Counter()
    for tri in mesh.findall('c:triangles/c:triangle', ns):
        ids = tuple(int(tri.get(a)) for a in ('v1', 'v2', 'v3'))
        if all(vertices[i][2] == top for i in ids):
            for a,b in zip(ids,ids[1:]+ids[:1]): edges[tuple(sorted((a,b)))] += 1
    deviation, arc_edges = 0, 0
    for (ia,ib),count in edges.items():
        if count != 1: continue
        a,b = vertices[ia],vertices[ib]
        sx,sy = 1 if a[0]>0 else -1, 1 if a[1]>0 else -1
        if b[0]*sx<=0 or b[1]*sy<=0 or min(abs(a[0]),abs(a[1]),abs(b[0]),abs(b[1]))<5: continue
        u = [a[0]-sx*5,a[1]-sy*5]
        v = [b[0]-a[0],b[1]-a[1]]
        t = max(0,min(1,-sum(x*y for x,y in zip(u,v))/sum(x*x for x in v)))
        minimum = math.hypot(*(x+t*y for x,y in zip(u,v)))
        maximum = max(math.hypot(*u),math.hypot(b[0]-sx*5,b[1]-sy*5))
        deviation = max(deviation,abs(r-minimum),abs(r-maximum))
        arc_edges += 1
    out.append({'radius':r,'deviation':deviation,'arcEdges':arc_edges})
print(json.dumps(out))
`;
fs.writeFileSync(path.join(tmp, 'check-curves.py'), curveCheck);

export const tests = {
  'Bambu 3MF: parts on their filament slots, closed meshes, placed on the bed': async t => {
    await t.open(); await t.pickSet('TLA');
    await t.menu('export', 'exportDlg'); await t.page.selectOption('#dlg select[name=fmt]','bambu');
    const d = await t.download(() => t.page.click('#dlgbtns .primary'));
    t.eq(d.name, 'TLA - Avatar - The Last Airbender.3mf'.replace(' - The', ': The').replace(':', ''), 'file name');
    const r = inspect(t, d);
    t.eq(r.files, ['3D/3dmodel.model', '3D/Objects/object_1.model', '3D/_rels/3dmodel.model.rels', 'Metadata/model_settings.config', 'Metadata/plate_1.png', 'Metadata/project_settings.config', '[Content_Types].xml', '_rels/.rels']);
    t.eq(r.parts, [['Base', '1'], ['Symbol', '2'], ['Text', '2']]);
    t.ok(r.modelMetadata['3D/3dmodel.model'].some(([key, value]) => key === 'Application' && value.startsWith('ManaWorks Forge')),
      'project identifies its actual creator');
    t.ok(Object.values(r.modelMetadata).every(entries => entries.every(([key]) => key !== 'BambuStudio:3mfVersion')),
      'project does not claim a native Bambu file version');
    t.eq(r.objects.map(o => o.open_edges), [0, 0, 0], 'closed meshes');
    t.eq(r.item, '1 0 0 0 1 0 0 0 1 175 160 1.5', 'centred on the H2D bed, resting on it');
    t.eq(r.objects.map(o => [o.zmin, o.zmax]), [[-1.5, 0.5], [0, 1.5], [0, 1.5]]);
    t.eq(r.project.filament_colour.slice(0, 3), ['#161616', '#FFFFFF', '#C12E1F']);
  },
  'Export dialog: format, bed, colors, file name pattern are used and remembered': async t => {
    await t.open(); await t.pickSet('NEO');
    await t.key('Control+e');
    await t.page.selectOption('#dlg select[name=fmt]', 'bambu');
    await t.page.selectOption('#dlg select[name=bed]', 'a1mini');
    await t.page.uncheck('#dlg input[name=colors]');
    await t.page.fill('#dlg input[name=pattern]', '{name} {rarity}');
    const d = await t.download(() => t.page.click('#dlgbtns .primary'));
    t.eq(d.name, 'Kamigawa Neon Dynasty Common.3mf');
    const r = inspect(t, d);
    t.ok(!r.files.includes('Metadata/project_settings.config'), 'no filament colors');
    t.eq(r.parts, [['Base', '1'], ['Symbol', '2'], ['Text', '2']], 'part slots remain when project colors are disabled');
    t.ok(r.item.includes(' 90 90 '), 'centred on the A1 mini bed');
    t.eq(await t.eval(() => [PREFS.exportFmt, PREFS.bed, PREFS.colors3mf, PREFS.namePattern]), ['bambu', 'a1mini', false, '{name} {rarity}']);
  },
  'label and drawer export dialogs disclose project filament types': async t => {
    await t.open();
    for (const kind of ['label', 'drawer']) {
      if (kind === 'drawer') await t.act('newDrawers');
      await t.menu('export', 'exportDlg');
      const text = await t.page.locator('#dlg').innerText();
      t.ok(text.includes('With Bambu 3MF colors enabled, the project includes PLA filament types.'), kind + ' warns about PLA metadata');
      t.ok(text.includes('split assemblies or move raised parts onto the bed'), kind + ' warns about changed placement');
      t.ok(text.includes('part alignment, including height'), kind + ' requests slicer verification');
      await t.page.locator('#dlgbtns').getByText('Cancel').click();
    }
  },
  'drawer STL formats show their mesh limitation before export': async t => {
    await t.open(); await t.act('newDrawers');
    await t.eval(() => { PREFS.exportFmt = 'stl'; });
    await t.menu('export', 'exportDlg');
    const warning = t.page.locator('#drawer-stl-warning');
    t.ok(await warning.isVisible(), 'warning is visible for a remembered STL choice');
    for (const [fmt, visible] of [['3mfasm', false], ['stl', true], ['stlcolors', true], ['obj', false]]) {
      await t.page.selectOption('#dlg select[name=fmt]', fmt);
      t.eq(await warning.isVisible(), visible, fmt + ' warning visibility');
    }
    t.ok((await warning.textContent()).includes('can contain zero-area triangles'), 'warning explains the limitation');
  },
  'default grouped 3MF preserves label geometry and core material assignments': async t => {
    await t.open(); await t.pickSet('BLB'); await t.prop('symbol.slot', 5);
    t.eq(await t.eval(() => PREFS_DEFAULT.exportFmt), '3mfasm');
    const grouped = inspect(t, await t.download(() => t.eval(() => exportLabel('3mfasm'))));
    const parts = inspect(t, await t.download(() => t.eval(() => exportLabel('3mf'))));
    t.eq(grouped.files, ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels']);
    t.eq(grouped.unit, 'millimeter');
    t.eq(grouped.materials, parts.materials);
    t.eq(grouped.objects, parts.objects, 'same mesh positions, dimensions, volume and materials');
    t.eq(grouped.assemblies.length, 1);
    t.eq(grouped.assemblies[0][2], grouped.objects.map(o => o.id), 'all named parts belong to the assembly');
    t.eq(grouped.items, [[grouped.assemblies[0][0], '1 0 0 0 1 0 0 0 1 175 160 0']]);
  },
  '3MF serialization preserves distinct closely spaced mesh vertices': async t => {
    await t.open();
    const expected = await t.eval(() => new Float32Array([0.0000001])[0]);
    for (const fmt of ['standard', 'bambu']) {
      const file = await t.download(() => t.eval(async fmt => {
        const mesh = { name:'Precision', slot:1, pos:new Float32Array([0,0,0, 0.0000001,0,0, 0,1,0, 0,0,1]),
          idx:new Uint32Array([0,2,1, 0,1,3, 0,3,2, 1,2,3]) };
        const blob = fmt === 'standard' ? await standardAssembly3MF([{name:'Precision', meshes:[mesh]}], {bed:'h2d'}) :
          await bambu3MF([mesh], {bed:'h2d', colors:false});
        download('precision-' + fmt + '.3mf', blob);
      }, fmt));
      const mesh = inspect(t, file).objects[0];
      t.near(mesh.bounds[0][1] - mesh.bounds[0][0], expected, 1e-14, fmt + ' preserves the original extent');
      t.ok(Math.abs(mesh.volume) > 0, fmt + ' preserves a nonzero solid');
    }
  },
  'OBJ and AMF preserve distinct closely spaced mesh vertices': async t => {
    await t.open();
    const result = await t.eval(() => {
      const mesh = { name:'Precision', slot:1, pos:new Float32Array([0,0,0, 0.0000001,0,0, 0,1,0, 0,0,1]),
        idx:new Uint32Array([0,2,1, 0,1,3, 0,3,2, 1,2,3]) };
      const vertices = objFiles([mesh], 'precision')[0].data.split('\n').filter(line => line.startsWith('v '));
      const amf = new DOMParser().parseFromString(amfXML([mesh], 'precision'), 'application/xml');
      return { expected:mesh.pos[3], obj:Number(vertices[1].split(' ')[1]),
        amf:Number(amf.querySelectorAll('vertex coordinates x')[1].textContent) };
    });
    t.eq(result.obj, result.expected, 'OBJ retains the Float32 coordinate');
    t.eq(result.amf, result.expected, 'AMF retains the Float32 coordinate');
  },
  'rectangular through-holes retain feature-scaled triangle budgets': async t => {
    await t.open();
    const file = await t.download(() => t.eval(async () => {
      const groups = [0, 1, 3].map(count => {
        const holes = [-15, 0, 15].slice(0, count).flatMap(x => gRect(5, 5, 0, x, 0));
        const paths = holes.length ? gDiff(gRect(60, 40), holes) : gRect(60, 40);
        const builder = welder();
        slabSolid(builder, { paths, z0:0, z1:2 });
        const mesh = { name:'Holes ' + count, slot:1, pos:new Float32Array(builder.pos), idx:new Uint32Array(builder.idx) };
        return { name:mesh.name, meshes:[mesh] };
      });
      download('feature-budgets.3mf', await standardAssembly3MF(groups, { bed:'h2d' }));
    }));
    const result = inspect(t, file);
    t.eq(result.unit, 'millimeter');
    const coverage = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3',
      [path.join(tmp, 'check-features.py'), path.join(tmp, file.name)]).toString());
    t.eq(coverage.map(item => item.coverage), [[true, true, true], [false, true, true], [false, false, false]],
      'each through-hole remains open at its intended position');
    t.ok(coverage.every(item => item.coordinates_preserved), 'all original slab and hole vertices are preserved');
    [0, 1, 3].forEach((holes, i) => {
      const mesh = result.objects[i];
      t.eq([mesh.zero, mesh.open_edges, mesh.winding, mesh.invalid_links, mesh.components], [0, 0, 0, 0, 1],
        holes + ' through-holes retain one closed solid');
      t.ok(mesh.tris <= 12 + 20 * holes, holes + ' through-holes stay within the planar-feature triangle budget');
      t.near(mesh.volume, 4800 - 50 * holes, 0.00001, holes + ' through-holes preserve volume');
      t.eq(mesh.bounds.map(([lo, hi]) => hi - lo), [60, 40, 2], holes + ' through-holes preserve dimensions');
    });
  },
  'rounded slabs retain sampled curve accuracy and feature-scaled budgets': async t => {
    await t.open();
    const report = await t.eval(() => {
      const results=[];
      window.CURVE_BUDGET_GROUPS=[0.5,2,10,50].map(radius=>{
        const side=2*radius+10, paths=gRect(side,side,radius);
        const outer=ringTree(paths)[0].ring;
        let deviation=0, arcEdges=0;
        for(let i=0;i<outer.length;i++) {
          const a=outer[i],b=outer[(i+1)%outer.length];
          const sx=Math.sign(a[0]),sy=Math.sign(a[1]);
          if(!sx || !sy || Math.sign(b[0])!==sx || Math.sign(b[1])!==sy ||
             Math.abs(a[0])<5 || Math.abs(a[1])<5 || Math.abs(b[0])<5 || Math.abs(b[1])<5) continue;
          const c=[sx*5,sy*5], u=[a[0]-c[0],a[1]-c[1]], v=[b[0]-a[0],b[1]-a[1]];
          const t=Math.max(0,Math.min(1,-(u[0]*v[0]+u[1]*v[1])/(v[0]*v[0]+v[1]*v[1])));
          const minimum=Math.hypot(u[0]+t*v[0],u[1]+t*v[1]);
          const maximum=Math.max(Math.hypot(...u),Math.hypot(b[0]-c[0],b[1]-c[1]));
          deviation=Math.max(deviation,Math.abs(radius-minimum),Math.abs(radius-maximum));
          arcEdges++;
        }
        const builder=welder(); slabSolid(builder,{paths,z0:0,z1:2});
        const mesh={name:'Radius '+radius,slot:1,pos:new Float32Array(builder.pos),idx:new Uint32Array(builder.idx)};
        results.push({radius,side,deviation,arcEdges,sourceSegments:Math.max(6,Math.ceil(radius*3))});
        return {name:mesh.name,meshes:[mesh]};
      });
      return results;
    });
    const file=await t.download(()=>t.eval(async()=>{
      download('rounded-budgets.3mf',await standardAssembly3MF(window.CURVE_BUDGET_GROUPS,{bed:'h2d'}));
    }));
    const result=inspect(t,file);
    const serialized=JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',
      [path.join(tmp,'check-curves.py'),path.join(tmp,file.name)]).toString());
    for (let i=0;i<report.length;i++) {
      const sample=report[i], mesh=result.objects[i];
      t.ok(sample.arcEdges>0, sample.radius+' mm radius retains arc edges');
      t.ok(sample.deviation<=0.02, sample.radius+' mm radius stays within 0.02 mm radial deviation');
      t.eq(serialized[i].arcEdges,sample.arcEdges,sample.radius+' mm radius keeps each arc edge in the export');
      t.ok(serialized[i].deviation<=0.02,sample.radius+' mm radius stays within 0.02 mm after export');
      t.eq([mesh.zero,mesh.open_edges,mesh.winding,mesh.invalid_links,mesh.components],[0,0,0,0,1],
        sample.radius+' mm radius exports as one closed solid');
      t.ok(mesh.tris<=16*sample.sourceSegments+12, sample.radius+' mm radius meets its segment-derived triangle budget');
      t.eq(mesh.bounds.map(([lo,hi])=>hi-lo),[sample.side,sample.side,2], sample.radius+' mm radius preserves bounds');
    }
    console.log('        ROUNDED_BUDGETS '+JSON.stringify({source:report,serialized,triangles:result.objects.map(m=>m.tris)}));
  },
  'degenerate mesh repair rejects unsafe geometry instead of exporting it': async t => {
    await t.open();
    const result = await t.eval(() => {
      const mesh = { name:'Unsafe', pos:new Float32Array([0,0,0, 1,0,0, 2,0,0]),
        idx:new Uint32Array([0,1,2]) };
      try { repairExactDegeneracies(mesh); return 'unexpected success'; }
      catch (error) { return error.message; }
    });
    t.eq(result, 'Unsafe has degenerate geometry that cannot be safely repaired for export.');
  },
  'failed triangulation remains visible but cannot be exported': async t => {
    await t.open();
    const result = await t.eval(() => {
      const shape = THREE.ShapeUtils.triangulateShape;
      const part = { key:'unsafe', name:'Unsafe', slot:1, slabs:[{paths:gRect(10, 10), z0:0, z1:2}] };
      const builder = welder(); slabSolid(builder, part.slabs[0]);
      const closed = { name:'Unsafe', pos:new Float32Array(builder.pos), idx:new Uint32Array(builder.idx), triangulationInvalid:true };
      try {
        THREE.ShapeUtils.triangulateShape = () => [[0, 0, 1]];
        const first = {parts:[part], warnings:[]}, cached = {parts:[part], warnings:[]};
        const preview = partMeshes(first, true), again = partMeshes(cached, true);
        let error = '';
        try { validatePrintableMeshes([closed]); } catch (e) { error = e.message; }
        return { count:preview.length, flags:[preview[0].triangulationInvalid, again[0].triangulationInvalid],
          warnings:[first.warnings, cached.warnings], error };
      } finally { THREE.ShapeUtils.triangulateShape = shape; clearPreviewPartMeshCache(); }
    });
    t.eq(result.count, 1, 'unsafe preview remains visible');
    t.eq(result.flags, [true, true], 'failure survives the preview cache');
    t.ok(result.warnings.every(w => w.includes('Unsafe has invalid mesh topology and needs repair before printing.')),
      'both builds warn about the unsafe preview');
    t.eq(result.error, 'Unsafe has invalid mesh topology or winding and cannot be exported for printing. Change the design or symbol.');
  },
  'grouped drawer 3MF retains assemblies, printable shapes and material slots': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.slotCount', 1); await t.prop('drawers.magnetCount', 2);
    const expected = await t.eval(async () => {
      const groups = await Promise.all(drawerExportGroups(MODEL).map(drawerFuseGroup));
      return groups.map(g => ({ name:g.name, parts:g.meshes.map(m => {
        const p = drawerPrintMesh(m), b = meshBounds([p]);
        const adjacent = new Map(), seen = new Set();
        for (let k = 0; k < p.idx.length; k += 3) {
          const [a, b, c] = p.idx.slice(k, k + 3);
          for (const [x, y] of [[a, b], [b, c], [c, a]]) {
            if (!adjacent.has(x)) adjacent.set(x, []);
            if (!adjacent.has(y)) adjacent.set(y, []);
            adjacent.get(x).push(y); adjacent.get(y).push(x);
          }
        }
        let components = 0;
        for (const vertex of adjacent.keys()) {
          if (seen.has(vertex)) continue;
          components++;
          const todo = [vertex];
          while (todo.length) {
            const next = todo.pop();
            if (seen.has(next)) continue;
            seen.add(next); todo.push(...adjacent.get(next));
          }
        }
        let volume = 0;
        for (let k = 0; k < p.idx.length; k += 3) {
          const a = p.idx[k]*3, b = p.idx[k+1]*3, c = p.idx[k+2]*3, v = p.pos;
          volume += (v[a]*(v[b+1]*v[c+2]-v[b+2]*v[c+1]) +
            v[a+1]*(v[b+2]*v[c]-v[b]*v[c+2]) + v[a+2]*(v[b]*v[c+1]-v[b+1]*v[c])) / 6;
        }
        return { name:p.name, slot:String(p.slot), components, triangles:p.idx.length / 3, extents:[b.x1-b.x0,b.y1-b.y0,b.z1-b.z0],
          volume, material:[slotName(p.slot),slotColor(p.slot).toUpperCase()+'FF'] };
      }) }));
    });
    const r = inspect(t, await t.download(() => t.eval(() => exportDrawers('3mfasm'))));
    t.eq(r.files, ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels']);
    t.eq(r.unit, 'millimeter');
    t.eq(r.assemblies.length, expected.length);
    t.eq(r.items.map(i => i[0]), r.assemblies.map(a => a[0]));
    expected.forEach((g, i) => {
      const a = r.assemblies[i];
      t.eq(a[1], g.name);
      t.eq(a[2].length, g.parts.length);
      g.parts.forEach((p, j) => {
        const o = r.objects.find(x => x.id === a[2][j]);
        t.ok(!!o, 'component references a mesh');
        t.eq([o.name, r.materials[Number(o.pid)]], [p.name, p.material]);
        t.eq(o.zero, 0, p.name + ' has no exact zero-area faces');
        t.eq([o.open_edges, o.winding, o.invalid_links, o.components], [0, 0, 0, p.components],
          p.name + ' retains closed, consistently wound vertex-manifold components');
        for (let axis = 0; axis < 3; axis++)
          t.near(o.bounds[axis][1] - o.bounds[axis][0], p.extents[axis], 0.00005, p.name + ' extent');
        t.near(o.volume, p.volume, 0.1, p.name + ' volume');
      });
    });
    const bambu = inspect(t, await t.download(() => t.eval(() => exportDrawers('bambu'))));
    t.eq(bambu.objects.map(o => o.zero), bambu.objects.map(() => 0), 'Bambu project has no exact zero-area faces');
    t.eq(bambu.objects.map(o => [o.open_edges, o.winding, o.invalid_links, o.components]),
      expected.flatMap(group => group.parts.map(p => [0, 0, 0, p.components])), 'Bambu drawer parts retain valid indexed topology');
    const withoutColors = inspect(t, await t.download(() => t.eval(async () => {
      const previous = PREFS.colors3mf;
      try { PREFS.colors3mf = false; await exportDrawers('bambu'); }
      finally { PREFS.colors3mf = previous; }
    })));
    t.ok(!withoutColors.files.includes('Metadata/project_settings.config'), 'drawer omits project settings when colors are disabled');
    t.eq(withoutColors.parts, bambu.parts, 'drawer part names and slots remain when project colors are disabled');
    t.eq(withoutColors.modelHashes, bambu.modelHashes, 'drawer geometry and transforms remain unchanged when project colors are disabled');
    for (const fmt of ['obj', 'amf']) {
      const exported = inspectOther(await t.download(() => t.eval(fmt => exportDrawers(fmt), fmt)));
      const parts = expected.flatMap(group => group.parts);
      t.eq(exported.length, parts.length, fmt + ' part count');
      parts.forEach((part, i) => {
        const mesh = exported[i];
        t.eq(mesh.name, fmt === 'obj' ? part.name.replace(/\s+/g, '_') : part.name, fmt + ' part name');
        t.eq(mesh.slot, part.slot, fmt + ' filament slot');
        t.eq(mesh.zero, 0, fmt + ' has no exact zero-area faces');
        t.eq([mesh.open_edges, mesh.winding, mesh.invalid_links, mesh.components], [0, 0, 0, part.components],
          fmt + ' retains closed, consistently wound vertex-manifold components');
        for (let axis = 0; axis < 3; axis++)
          t.near(mesh.bounds[axis][1] - mesh.bounds[axis][0], part.extents[axis], 0.00005, fmt + ' extent');
        t.near(mesh.volume, part.volume, 0.1, fmt + ' volume');
      });
    }
  },
  'batch defaults to core assemblies without slicer project settings': async t => {
    await t.open(); await t.pickSet('NEO');
    await t.eval(() => { delete PREFS.batchMode; });
    await t.act('batchDlg');
    t.eq(await t.page.inputValue('#dlg select[name=mode]'), 'standard');
    await t.page.check('#bxlist input[value="set:BLB"]');
    const r = inspect(t, await t.download(() => t.page.click('#dlgbtns .primary')));
    t.eq(r.files, ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels']);
    t.eq(r.assemblies.map(a => a[1]), ['BLB Bloomburrow', 'NEO Kamigawa: Neon Dynasty']);
    t.eq(r.items.map(i => i[0]), r.assemblies.map(a => a[0]));
    t.ok(r.assemblies.every(a => a[2].length > 1), 'each item retains its parts');
    t.ok(r.items[0][1] !== r.items[1][1], 'each item has its own placement');
    await t.act('batchDlg');
    await t.page.selectOption('#dlg select[name=plates]', 'plates');
    for (const code of ['BLB', 'LTR']) await t.page.check(`#bxlist input[value="set:${code}"]`);
    const multiple = inspect(t, await t.download(() => t.page.click('#dlgbtns .primary')));
    t.eq(multiple.items.map(item => item[1]), [
      '1 0 0 0 1 0 0 0 1 175 160 0', '1 0 0 0 1 0 0 0 1 595 160 0',
      '1 0 0 0 1 0 0 0 1 175 -224 0'
    ], 'bed positions remain distinct without slicer plate metadata');
  },
  'standard 3MF: one colored object per part': async t => {
    await t.open(); await t.pickSet('BLB'); await t.prop('symbol.slot', 5);
    const d = await t.download(() => t.eval(() => exportLabel('3mf')));
    const r = inspect(t, d);
    t.eq(r.objects.map(o => [o.pid, o.open_edges, o.zmin]), [['0', 0, 0], ['1', 0, 1.5], ['2', 0, 1.5]]);
  },
  'label 3MF, OBJ and AMF preserve printable meshes and materials': async t => {
    await t.open(); await t.pickSet('NEO');
    const source = await t.eval(() => {
      const bounds = meshBounds(MESHES);
      return MESHES.map(m => {
        let volume = 0;
        const p = m.pos, I = m.idx;
        for (let i = 0; i < I.length; i += 3) {
          const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
          volume += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
            p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
            p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
        }
        const box = meshBounds([m]);
        return { name:m.name, vertices:p.length / 3, triangles:I.length / 3, volume,
          bounds:[[box.x0, box.x1], [box.y0, box.y1], [box.z0 - bounds.z0, box.z1 - bounds.z0]],
          slot:m.slot, color:slotColor(m.slot).toUpperCase() + 'FF', slotName:slotName(m.slot) };
      });
    });
    const r = inspect(t, await t.download(() => t.eval(() => exportLabel('3mf'))));
    t.eq(r.files, ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'], 'no slicer project metadata');
    t.eq(r.unit, 'millimeter');
    t.eq(r.objects.length, source.length);
    t.eq(r.items.length, source.length);
    t.eq(r.objects.map(o => [o.zero, o.open_edges, o.winding, o.invalid_links, o.components]),
      [[0, 0, 0, 0, 1], [0, 0, 0, 0, 2], [0, 0, 0, 0, 22]],
      'label meshes retain their distinct closed components');
    source.forEach((s, i) => {
      const o = r.objects[i];
      t.eq([o.name, o.vertices, o.tris, o.open_edges], [s.name, s.vertices, s.triangles, 0], s.name);
      for (let axis = 0; axis < 3; axis++) {
        t.near(o.bounds[axis][1] - o.bounds[axis][0], s.bounds[axis][1] - s.bounds[axis][0], 0.00001, s.name + ' extent');
      }
      t.near(o.bounds[2][0], s.bounds[2][0], 0.00001, s.name + ' height placement');
      t.near(o.volume, s.volume, 0.01, s.name + ' volume');
      t.eq(r.materials[Number(o.pid)], [s.slotName, s.color], s.name + ' material');
      t.eq(r.items[i], [o.id, '1 0 0 0 1 0 0 0 1 175 160 0'], s.name + ' build transform');
    });
    for (const fmt of ['obj', 'amf']) {
      const exported = inspectOther(await t.download(() => t.eval(fmt => exportLabel(fmt), fmt)));
      t.eq(exported.length, source.length, fmt + ' label part count');
      source.forEach((s, i) => {
        const o = exported[i];
        t.eq([o.name, o.slot], [fmt === 'obj' ? s.name.replace(/\s+/g, '_') : s.name, String(s.slot)], fmt + ' part identity');
        t.eq([o.zero, o.open_edges, o.winding, o.invalid_links, o.components], [0, 0, 0, 0, r.objects[i].components],
          fmt + ' label mesh retains valid indexed components');
        for (let axis = 0; axis < 3; axis++)
          t.near(o.bounds[axis][1] - o.bounds[axis][0], s.bounds[axis][1] - s.bounds[axis][0], 0.00001, fmt + ' extent');
        t.near(o.volume, s.volume, 0.01, fmt + ' volume');
      });
    }
  },
  'standard drawer 3MF preserves printable housing and magnet-cavity meshes': async t => {
    await t.open(); await t.act('newDrawers');
    await t.prop('drawers.slotCount', 1); await t.prop('drawers.magnetCount', 2);
    const source = await t.eval(async () => {
      const groups = await Promise.all(drawerExportGroups(MODEL).map(drawerFuseGroup));
      return groups.flatMap(group => group.meshes.map(m => {
        const mesh = drawerPrintMesh(m), b = meshBounds([mesh]);
        let volume = 0;
        const p = mesh.pos, I = mesh.idx;
        for (let i = 0; i < I.length; i += 3) {
          const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
          volume += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
            p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
            p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
        }
        return { name:mesh.name, role:mesh.role, vertices:p.length / 3, triangles:I.length / 3, volume,
          extents:[b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], color:slotColor(mesh.slot).toUpperCase() + 'FF',
          slotName:slotName(mesh.slot) };
      }));
    });
    const r = inspect(t, await t.download(() => t.eval(() => exportDrawers('3mf'))));
    const grouped = inspect(t, await t.download(() => t.eval(() => exportDrawers('3mfasm'))));
    t.ok(source.some(m => m.role === 'housing') && source.some(m => m.role === 'tray'), 'housing and drawer are present');
    t.eq(r.files, ['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels'], 'no slicer project metadata');
    t.eq(r.unit, 'millimeter');
    t.eq(r.objects.length, source.length);
    t.eq(r.items.length, source.length);
    source.forEach((s, i) => {
      const o = r.objects[i];
      t.eq([o.name, o.open_edges], [s.name, 0], s.name);
      t.eq(o.zero, 0, s.name + ' has no exact zero-area faces');
      t.eq([o.winding, o.invalid_links, o.components], [0, 0, grouped.objects[i].components],
        s.name + ' retains consistently wound vertex-manifold components');
      for (let axis = 0; axis < 3; axis++)
        t.near(o.bounds[axis][1] - o.bounds[axis][0], s.extents[axis], 0.00005, s.name + ' extent');
      t.near(o.volume, s.volume, 0.1, s.name + ' volume');
      t.eq(r.materials[Number(o.pid)], [s.slotName, s.color], s.name + ' material');
      t.eq(r.items[i][0], o.id, s.name + ' build reference');
    });
  },
  'standard divider 3MF retains part dimensions and materials': async t => {
    await t.open(); await t.pickSet('NEO'); await t.act('newDivider');
    const source = await t.eval(() => MESHES.map(m => {
      const b = meshBounds([m]);
      return { name:m.name, vertices:m.pos.length / 3, triangles:m.idx.length / 3,
        extents:[b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], color:slotColor(m.slot).toUpperCase() + 'FF',
        slotName:slotName(m.slot) };
    }));
    const r = inspect(t, await t.download(() => t.eval(() => exportLabel('3mf'))));
    t.eq(r.unit, 'millimeter');
    t.eq(r.objects.length, source.length);
    t.eq(r.items.length, source.length);
    source.forEach((s, i) => {
      const o = r.objects[i];
      t.eq([o.name, o.vertices, o.tris, o.open_edges], [s.name, s.vertices, s.triangles, 0], s.name);
      t.eq([o.zero, o.winding, o.invalid_links], [0, 0, 0], s.name + ' has valid serialized topology');
      for (let axis = 0; axis < 3; axis++)
        t.near(o.bounds[axis][1] - o.bounds[axis][0], s.extents[axis], 0.00001, s.name + ' extent');
      t.eq(r.materials[Number(o.pid)], [s.slotName, s.color], s.name + ' material');
      t.eq(r.items[i][0], o.id, s.name + ' build reference');
    });
  },
  'STL combined and STL per color': async t => {
    await t.open(); await t.pickSet('FDN'); await t.page.selectOption('#rows .lrow2:nth-child(3) [data-if="slot"]', '3'); await t.built();
    const tris = await t.eval(() => MESHES.reduce((s, m) => s + m.idx.length / 3, 0));
    await t.menu('export', 'exportDlg'); await t.page.selectOption('#dlg select[name=fmt]','stl');
    const d = await t.download(() => t.page.click('#dlgbtns .primary'));
    t.eq(inspect(t, d), { tris, size_ok: true });
    const z = await t.download(() => t.eval(() => exportLabel('stlcolors')));
    t.eq(z.name, 'FDN - Foundations (STL per color).zip');
    t.eq(inspect(t, z).stl.map(s => s[0]), ['FDN - Foundations - slot 1 Black.stl', 'FDN - Foundations - slot 2 White.stl', 'FDN - Foundations - slot 3 Red.stl']);
  },
  'two-tone inlay exports four closed parts': async t => {
    await t.open(); await t.pickSet('NEO'); await t.prop('symbol.rarity', 'R'); await t.prop('symbol.style', 'twotone'); await t.prop('depth.id', 'inlay');
    const r = inspect(t, await t.download(() => t.eval(() => exportLabel('bambu'))));
    t.eq(r.parts.map(p => p[0]), ['Base', 'Symbol outline', 'Symbol fill', 'Text']);
    t.eq(r.objects.map(o => o.open_edges), [0, 0, 0, 0]);
  },
};
