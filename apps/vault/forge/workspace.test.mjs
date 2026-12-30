// Run in the disposable build after shared contracts and build:html.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const html = readFileSync('build/toplabel.html','utf8');
const bridge = readFileSync('bridge.js','utf8');
const editorHTML = html.replace(/\nstart\(\);\s*<\/script>\s*<\/body>/,()=> '\n'+bridge+'\n</script></body>');
assert.notEqual(editorHTML,html);
const {outputFiles} = await build({entryPoints:['workspace.ts'],bundle:true,write:false,globalName:'Forge'});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto('http://localhost/');
  await page.context().setOffline(true);
  await page.addScriptTag({content:outputFiles[0].text});
  await page.addScriptTag({path:'tests/memory-server.js'});
  // The fallback for plain HTTP must match the platform digest at every padding boundary.
  const sizes = [0,1,3,55,56,57,63,64,65,119,120,1000,100003];
  const sample = size => Array.from({length:size},(_,i)=>i*31%256);
  assert.deepEqual(await page.evaluate(inputs=>inputs.map(bytes=>
    Array.from(Forge.sha256Bytes(new Uint8Array(bytes)),b=>b.toString(16).padStart(2,'0')).join('')),sizes.map(sample)),
    sizes.map(size=>createHash('sha256').update(Buffer.from(sample(size))).digest('hex')));
  await page.evaluate(async editorHTML=>{
    const root = document.querySelector('main');
    const host = Forge.createHostedHost(memoryServer());
    const controller = new AbortController();
    window.setup = {root,host,signal:controller.signal,navigate(){},editorHTML};
    window.editor = await Forge.mountForge(setup);
  },editorHTML);
  const frame = () => page.frames()[1];
  await frame().waitForFunction(()=>MODEL && !building && !pendingBuild);
  assert.equal(await page.evaluate(()=>editor.canLeave(()=>{ throw Error('Asked about an unchanged project'); })),'clean');
  const geometry = async (target=frame()) => target.evaluate(async ()=>{
    const meshes = partMeshes(await buildLabel(clone(L)));
    const output = await standard3MF(meshes,{bed:'h2d',name:'baseline'});
    return {parts:meshes.map(m=>[m.name,m.slot,m.idx.length/3,meshBounds([m]),meshTopology(m)]),bytes:output.size??output.length};
  });
  const baseline = await browser.newPage();
  await baseline.context().setOffline(true);
  await baseline.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}));
  await baseline.goto('http://localhost/baseline');
  await baseline.waitForFunction(()=>window.TL_READY);
  await baseline.evaluate(()=>{ startProject(); L.size.r=3; L.name='Fresh'; render(); });
  await frame().evaluate(()=>{ L.size.r=3; L.name='Fresh'; render(); });
  const before = await geometry();
  assert.deepEqual(await geometry(baseline),before);
  await baseline.close();
  assert.ok(before.parts.length);
  assert.ok(before.bytes);
  await page.evaluate(async ()=>{
    editor.setTheme('dark');
    const saved = await editor.save();
    await editor.dispose();
    await editor.dispose();
    window.editor = await Forge.mountForge({...setup,designId:saved.id});
    window.saved = saved;
  });
  assert.equal(await frame().evaluate(()=>L.size.r),3);
  assert.deepEqual(await geometry(),before);
  // The real editor must retain existing rows and dimensions.
  const oldRows = await frame().evaluate(()=>structuredClone(L.arr.rows));
  await page.evaluate(async ()=>{
    const proposal=Forge.suggestStorageText({snapshotId:'snap-1',locations:[],
      rows:[{rowId:'r1',name:'Sage',classCode:'530',setCode:'SYN',quantity:12}]},'r1',true);
    if(proposal.text!=='530 / Sage / SYN / 12') throw Error('Bad suggestion');
    const shelved=Forge.suggestStorageText({snapshotId:'snap-1',locations:[],
      rows:[{rowId:'r1',name:'Sage',classCode:'530',callNumber:'530 SAG SYN 7',setCode:'SYN',quantity:12}]},'r1',true);
    if(shelved.text!=='530 SAG SYN 7 / Sage / 12') throw Error('Bad call number suggestion');
    await editor.appendStorageText('label','Sage');
    try { await editor.exportStorage('stl'); } catch { return; }
    throw Error('Unsaved export accepted');
  });
  assert.deepEqual(await frame().evaluate(()=>L.arr.rows.slice(0,-1)),oldRows);
  assert.equal(await frame().evaluate(()=>L.size.r),3);
  await page.evaluate(async ()=>{
    window.saved=await editor.save();
    for(const format of ['stl','3mf']){
      const {blob,metadata,parts}=await editor.exportStorage(format);
      const bytes=await blob.arrayBuffer();
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      if(!metadata.engine || metadata.options.format!==format || metadata.partManifest.length!==parts.length || metadata.sha256!==hex || metadata.designRevision!==saved.revision ||
         metadata.byteLength!==bytes.byteLength || !parts.length || metadata.units!=='mm') throw Error('Export mismatch');
      if(format==='3mf' && new Uint8Array(bytes)[0]!==80) throw Error('Missing 3MF archive');
      if(format==='stl' && new DataView(bytes).getUint32(80,true)*50+84!==bytes.byteLength) throw Error('Bad STL');
    }
    await editor.dispose();
    window.editor=await Forge.mountForge({...setup,designId:saved.id});
  });
  assert.equal(await frame().evaluate(()=>L.arr.rows.at(-1).items[0].lines[0].text),'Sage');
  // Force a real edit while the native exporter is in flight.
  await frame().evaluate(()=>{
    const original=exportFile;
    exportFile=async (...args)=>{
      const file=await original(...args);
      L.name='Edited during export';
      exportFile=original;
      return file;
    };
  });
  assert.equal(await page.evaluate(async()=>{
    try { await editor.exportStorage('stl'); return false; } catch { return true; }
  }),true);
  assert.equal(await frame().evaluate(()=>L.name),'Edited during export');
  await frame().evaluate(()=>{
    L.arr.rows.push(row({...symItem(),src:'upload',up:'deleted-svg'}));
  });
  await page.evaluate(()=>editor.save());
  assert.equal(await page.evaluate(async()=>{
    try { await editor.exportStorage('3mf'); return false; } catch { return true; }
  }),true);
  // Text goes to the chosen design and shows it, whatever was open.
  await frame().evaluate(()=>{switchDesign('drawers');setWorkView('assembly');});
  await page.evaluate(()=>editor.appendStorageText('divider','Box B'));
  assert.deepEqual(await frame().evaluate(()=>[PROJECT.active,workViewKind()]),['divider','divider']);
  assert.equal(await frame().evaluate(()=>L.arr.rows.at(-1).items[0].lines[0].text),'Box B');
  await page.evaluate(async ()=>{
    await editor.dispose();
    const requests = [];
    const host = Forge.createHostedHost(async (path,init)=>{
      requests.push([path,init.method]);
      if (init.method==='PATCH') return new Response(null,{status:409});
      return Response.json(saved);
    });
    const ctrl = new AbortController();
    window.cancel = ctrl;
    window.editor = await Forge.mountForge({...setup,host,designId:saved.id,signal:ctrl.signal});
  });
  await frame().evaluate(()=>{ L.size.r=4; });
  assert.equal(await page.evaluate(async ()=>{
    try { await editor.canLeave(async()=>'save'); } catch(e) { return e.status===409 && editor.isDirty(); }
  }),true);
  await page.evaluate(()=>cancel.abort());
  assert.equal(page.frames().length,1);
  console.log('Reopen, geometry and 3MF parity, remount, revision failure and teardown passed',JSON.stringify(before));
} finally { await browser.close(); }
