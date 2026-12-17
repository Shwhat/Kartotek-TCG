// Run in the disposable target-standalone build after shared contracts and build:html.
import assert from 'node:assert/strict';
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
  await page.evaluate(async editorHTML=>{
    const root = document.querySelector('main');
    const host = Forge.createLocalHost();
    const controller = new AbortController();
    window.setup = {root,host,mode:'standalone',signal:controller.signal,navigate(){},editorHTML};
    window.editor = await Forge.mountForge(setup);
  },editorHTML);
  const frame = () => page.frames()[1];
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
  await baseline.evaluate(()=>{ L.size.w=81; L.name='Fresh'; render(); });
  await frame().evaluate(()=>{ L.size.w=81; L.name='Fresh'; render(); });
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
  assert.equal(await frame().evaluate(()=>L.size.w),81);
  assert.deepEqual(await geometry(),before);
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
    window.editor = await Forge.mountForge({...setup,mode:'hosted',host,designId:saved.id,signal:ctrl.signal});
  });
  await frame().evaluate(()=>{ L.size.w=82; });
  page.on('dialog',d=>d.accept());
  assert.equal(await page.evaluate(async ()=>{
    try { await editor.canLeave(); } catch(e) { return e.status===409 && editor.isDirty(); }
  }),true);
  await page.evaluate(()=>cancel.abort());
  assert.equal(page.frames().length,1);
  console.log('Local reopen, geometry and 3MF parity, remount, hosted revision failure and teardown passed',JSON.stringify(before));
} finally { await browser.close(); }
