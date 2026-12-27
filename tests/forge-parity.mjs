// Run in the disposable build after shared contracts and build:html.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require = createRequire(resolve('apps/vault/forge/package.json'));
const {build} = require('esbuild');
const {chromium} = require('playwright');
process.chdir('apps/vault/forge');

const editorHTML = JSON.parse(readFileSync('build/workspace/editor.json','utf8'));
// Exports name the version that made them, and the workspace has the Kartotek one. Give the baseline the same version.
const versionLine = /const APP_VERSION = '[^']+'/;
const html = readFileSync('build/toplabel.html','utf8').replace(versionLine,editorHTML.match(versionLine)[0]);
const {outputFiles} = await build({entryPoints:[resolve('workspace.ts')],bundle:true,write:false,globalName:'Forge'});
const browser = await chromium.launch();
try {
  // The 3MF ZIP writer stamps every entry with the wall clock. Fix only Date
  // in both realms so byte equality remains strict and performance.now advances.
  const stamp = new Date('2026-01-01T12:00:00Z');
  const page = await browser.newPage();
  await page.clock.setFixedTime(stamp);
  page.on('pageerror',e=>console.error(e.message));
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto('http://localhost/');
  await page.context().setOffline(true);
  await page.addScriptTag({content:outputFiles[0].text});
  await page.addScriptTag({path:'tests/memory-server.js'});
  await page.evaluate(async editorHTML=>{
    const root = document.querySelector('main');
    const host = Forge.createHostedHost(memoryServer());
    const controller = new AbortController();
    window.setup = {root,host,signal:controller.signal,navigate(){},editorHTML};
    window.editor = await Forge.mountForge(setup);
  },editorHTML);
  const frame = () => page.frames()[1];
  const baseline = await browser.newPage();
  await baseline.clock.setFixedTime(stamp);
  await baseline.context().setOffline(true);
  await baseline.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}));
  await baseline.goto('http://localhost/baseline');
  await baseline.waitForFunction(()=>window.TL_READY);
  async function trial(target,kind,report=false) {
    return target.evaluate(async ({kind,report})=>{
      const doc = kind==='label'?newLabel():kind==='divider'?newDivider():drawerDefaults();
      if (kind==='label') Object.assign(doc.size,{w:81,h:100,t:2,r:2});
      if (kind==='drawers') {
        // Same single-housing case as 19-drawers independent walls fixture.
        const d = doc.drawers;
        Object.assign(d,{columns:1,rows:1,housing:'single',housingWall:3,objectSizing:false,autoEdges:false,
          outsideRadius:0,insideRadius:0,frontEdge:'square',frontCornerRadius:0,handle:'none',labelMode:'none',
          magnetCount:0,recessFront:false,recessFrame:false,frameWidth:1,frontGap:.2});
        d.perforation.floor='solid'; d.perforation.sides='solid'; syncDrawerDepth(d);
      }
      const t0 = performance.now();
      const meshes = kind==='drawers'?(await buildDrawerSystem(doc)).meshes:partMeshes(await buildLabel(doc));
      const t1 = performance.now();
      const stl = stlBinary(meshes,kind);
      const zip = await standard3MF(meshes,{bed:'h2d',name:kind});
      const t2 = performance.now();
      const sheets = engineeringPages(meshes,kind,normalizeDrawingSettings());
      const pdf = drawingPDF(sheets), svg=sheets.map(drawingSVG), dxf=sheets.map(drawingDXF);
      const t3 = performance.now();
      const times = [t1-t0,t2-t1,t3-t2,t3-t0];
      if (!report) return {times};
      if (!sheets.length || !svg.every(s=>s.includes('mm"')) || !dxf.every(s=>s.includes('$INSUNITS\n70\n4\n'))) throw Error('Invalid drawing dimensions');
      const raw = await pdf.text();
      if (!raw.startsWith('%PDF') || raw.slice(Number(raw.match(/startxref\n(\d+)/)[1]),Number(raw.match(/startxref\n(\d+)/)[1])+4)!=='xref') throw Error('Invalid PDF');
      if (new DataView(stl.buffer).getUint32(80,true)*50+84!==stl.length) throw Error('STL size');
      const encode = async bytes=>new Promise((resolve,reject)=>{
        const r = new FileReader();r.onerror=reject;r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(new Blob([bytes]));
      });
      const parts = meshes.map(m=>({name:m.name,slot:m.slot,color:palette()[m.slot-1]?.color,triangles:m.idx.length/3,bounds:meshBounds([m]),...meshTopology(m)}));
      return {times,parts,pages:sheets.length,files:{
        stl:await encode(stl),threeMF:await encode(zip),pdf:await encode(pdf),
        svg:await encode(svg.join('')),dxf:await encode(dxf.join(''))}};
    },{kind,report});
  }
  const {createHash} = await import('node:crypto');
  const os = await import('node:os');
  console.log(browser.version(),os.platform(),os.cpus()[0].model);
  for (const kind of ['label','divider','drawers']) {
    const samples = [[],[]];
    const targets = [baseline,frame()];
    const results = [];
    for (const target of targets) {
      const {parts,pages,files}=await trial(target,kind,true);
      for (const p of parts) {
        assert.ok(p.color && p.triangles>0,p.name);
        assert.equal(p.invalid,0,p.name);
        assert.equal(p.winding,0,p.name);
      }
      const outputs={};
      for (const [key,v] of Object.entries(files)) {
        const bytes=Buffer.from(v,'base64');
        assert.ok(bytes.length>0);
        outputs[key]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
      }
      results.push({parts,pages,outputs});
    }
    assert.deepEqual(...results);
    for (let i=0;i<20;i++) for (const j of [i%2,1-i%2]) samples[j].push((await trial(targets[j],kind)).times);
    const stats = rows => Object.fromEntries(['geometry','manufacturing','drawing','total'].map((name,k)=>{
      const ms = rows.map(row=>row[k]).sort((a,b)=>a-b);
      return [name,{median:+((ms[9]+ms[10])/2).toFixed(2),p95:+ms[18].toFixed(2)}];
    }));
    console.log(kind,JSON.stringify({...results[0],n:20,baselineMs:stats(samples[0]),mountedMs:stats(samples[1])}));
  }
} finally {await browser.close();}
