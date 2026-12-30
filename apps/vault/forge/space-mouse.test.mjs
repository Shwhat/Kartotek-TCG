// Run in the disposable build after shared contracts and build:html. Stands in for the 3Dconnexion software, a
// WebHID device and a game controller.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const html = readFileSync('build/toplabel.html','utf8'), bridge = readFileSync('bridge.js','utf8');
const editorHTML = html.replace(/\nstart\(\);\s*<\/script>\s*<\/body>/,()=> '\n'+bridge+'\n</script></body>');
const {outputFiles} = await build({entryPoints:['workspace.ts'],bundle:true,write:false,globalName:'Forge'});
const browser = await chromium.launch();
const PROXY = 'https://127.51.68.120:8181/3dconnexion/nlproxy';

/** Opens an editor. `software` handles the sockets of the 3Dconnexion software; without it there is none. */
async function open({software,init,address='http://localhost/'}={}) {
  const context = await browser.newContext(), page = await context.newPage();
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.request().url() === PROXY
    ? software ? route.fulfill({json:{port:8182,version:'1.4'},headers:{'access-control-allow-origin':'*'}}) : route.abort()
    : route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.routeWebSocket(/127\.51\.68\.120/,socket=>software ? software(socket) : socket.close());
  if (init) await page.addInitScript(init);
  await page.goto(address);
  await page.addScriptTag({content:outputFiles[0].text});
  await page.addScriptTag({path:'tests/memory-server.js'});
  const mount = () => page.evaluate(async editorHTML=>{
    const root = document.querySelector('main');
    root.style.cssText = 'display:block;height:600px';
    window.editor = await Forge.mountForge({root,host:Forge.createHostedHost(memoryServer()),signal:new AbortController().signal,navigate(){},editorHTML});
  },editorHTML);
  await mount();
  const frame = () => page.frames()[1];
  await frame().waitForFunction(()=>MODEL && !building && !pendingBuild);
  await frame().evaluate(()=>showPreviewOptions(true));
  const connect = () => frame().click('#mouse-connect');
  const state = value => frame().waitForFunction(value=>mouse3d.state === value,value,{timeout:10000});
  return {page,context,frame,mount,connect,state,errors};
}
/** The conversation of the 3Dconnexion software with a page. */
function fakeSoftware() {
  const log = {created:[],focus:[],sockets:0,answers:new Map()};
  let current, topic, serial = 0;
  const software = socket => {
    current = socket; log.sockets++;
    log.url = socket.url();
    const prefixes = {}, full = uri => uri.replace(/^(\w+):/,(_,name)=>prefixes[name]);
    socket.onMessage(text=>{
      const [type,id,...rest] = JSON.parse(text);
      if (type === 1) prefixes[id] = rest[0];
      else if (type === 2) {
        const [uri,...args] = rest;
        if (full(uri) === 'wss://127.51.68.120/3dconnexion#create') {
          log.created.push(args[0]);
          socket.send(JSON.stringify([3,id,args[0] === '3dconnexion:3dmouse' ? {connexion:'mouse0'} : {instance:'c7'}]));
          if (args[0] === '3dconnexion:3dcontroller') log.name = args[2].name;
        } else {
          assert.equal(full(uri),'wss://127.51.68.120/3dconnexion#update');
          assert.equal(full(args[0]),'wss://127.51.68.120/3dconnexion3dcontroller/c7');
          log.focus.push(args[1].focus);
          socket.send(JSON.stringify([3,id,null]));
        }
      } else if (type === 5) { topic = full(id); log.subscribed = topic; }
      else if (type === 3 || type === 4) log.answers.get(id)?.({error:type === 4,value:rest[0]});
    });
    socket.send(JSON.stringify([0,'session',1,'Nl-Proxy']));
  };
  const ask = (...call) => new Promise(resolve=>{
    const id = 'q'+(++serial);
    log.answers.set(id,resolve);
    current.send(JSON.stringify([8,topic,[2,id,...call]]));
  });
  return {software,log,read:name=>ask('self:read','',name),update:(name,value)=>ask('self:update','',name,value),drop:()=>current.close()};
}
const until = async (test,what) => {
  for (let i=0;i<100;i++) { if (await test()) return; await new Promise(done=>setTimeout(done,50)); }
  assert.fail('Timed out: '+what);
};

async function softwareTest() {
  const fake = fakeSoftware();
  const {page,frame,mount,connect,state,errors} = await open(fake);
  await state('off');
  assert.equal(fake.log.sockets,0,'nothing is contacted before the person asks');
  await connect();
  await state('driver');
  assert.match(fake.log.url,/:8182/);
  assert.deepEqual(fake.log.created,['3dconnexion:3dmouse','3dconnexion:3dcontroller']);
  assert.equal(fake.log.name,'Kartotek Forge');
  await until(()=>fake.log.focus.at(-1) === true,'focus');
  const before = await fake.read('view.affine');
  assert.equal(before.value.length,16);
  assert.equal((await fake.read('view.perspective')).value,true);
  assert.equal((await fake.read('model.extents')).value.length,6);
  assert.equal((await fake.read('pointer.position')).error,true,'an unknown property is refused, not left waiting');
  await fake.update('motion',true);
  const moved = [...before.value]; moved[12] += 40;
  await fake.update('view.affine',moved);
  await fake.update('motion',false);
  const after = await fake.read('view.affine');
  after.value.forEach((value,i)=>assert.ok(Math.abs(value-moved[i])<1e-3,'camera value '+i));
  await fake.update('view.affine',['x']);
  await fake.update('view.affine',Array(17).fill(1));
  assert.deepEqual((await fake.read('view.affine')).value,after.value,'invalid values are ignored');
  // another tab of Vault is shown
  await page.evaluate(()=>{ document.querySelector('main').inert = true; });
  await until(()=>fake.log.focus.at(-1) === false,'focus lost');
  await page.evaluate(()=>{ document.querySelector('main').inert = false; });
  // the software restarts
  fake.drop();
  await until(()=>fake.log.sockets === 2,'reconnected');
  await state('driver');
  // the next visit connects by itself, until the person disconnects
  await page.evaluate(()=>editor.dispose());
  await mount();
  await state('driver');
  assert.equal(fake.log.sockets,3);
  await frame().evaluate(()=>showPreviewOptions(true));
  await connect();
  await state('off');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('kartotek-3d-mouse')).on),false);
  assert.deepEqual(errors,[]);
}

async function hidTest() {
  const {page,frame,connect,state,errors} = await open({init:()=>{
    class Device extends EventTarget {
      vendorId = 0x256f; opened = false; collections = [{usagePage:1,usage:8}];
      async open() { this.opened = true; } async close() { this.opened = false; }
      report(reportId,values,bytes=false) {
        const data = new DataView(new ArrayBuffer(bytes ? values.length : values.length*2));
        values.forEach((value,i)=>bytes ? data.setUint8(i,value) : data.setInt16(i*2,value,true));
        this.dispatchEvent(Object.assign(new Event('inputreport'),{reportId,data}));
      }
    }
    window.device = new Device();
    Object.defineProperty(navigator,'hid',{value:{async getDevices() { return []; },
      async requestDevice({filters}) { window.active = navigator.userActivation.isActive; window.filters = filters; return [device]; }}});
  }});
  await connect(); await state('again');
  await connect(); await state('direct');
  assert.equal(await page.evaluate(()=>active),true,'the list of devices opens inside a click in the editor');
  const vector = () => frame().evaluate(()=>mouse3d.vector);
  await page.evaluate(()=>device.report(1,[350,0,-175]));
  await until(async()=>(await vector())?.[0] === 1,'movement');
  assert.deepEqual(await vector(),[1,0,-0.25,0,0,0]);
  await page.evaluate(()=>device.report(2,[0,0,350]));
  await until(async()=>(await vector())[5] === 1,'turn in its own report');
  await page.evaluate(()=>device.report(1,[0,0,0,350,0,0]));
  await until(async()=>(await vector())[3] === 1,'one report for all');
  assert.deepEqual(await vector(),[0,0,0,1,0,0]);
  await page.evaluate(()=>device.report(1,[0,0,0,0,0,0]));
  await frame().evaluate(()=>{ stopTurn(); setPose(levelView([1,1,1]),V3.controls.target.clone(),viewDistance()); });
  await page.evaluate(()=>device.report(3,[1,0],true));
  await frame().waitForFunction(()=>!V3.turning && V3.camera.quaternion.angleTo(homeView())<1e-3);
  // settings stay on this device
  await frame().evaluate(()=>{ const speed = document.querySelector('#mouse-speed'); speed.value = 2; speed.dispatchEvent(new Event('change',{bubbles:true})); });
  await until(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kartotek-3d-mouse')).settings.speed === 2),'speed saved');
  await connect(); await state('off');
  assert.equal(await page.evaluate(()=>device.opened),false);
  assert.deepEqual(errors,[]);
}

async function gamepadTest() {
  // a plain http address, where WebHID does not exist
  const {page,frame,connect,state,errors} = await open({address:'http://kartotek.example/',init:()=>{
    window.pads = [];
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pads});
  }});
  assert.equal(await page.evaluate(()=>isSecureContext),false);
  await connect(); await state('missing');
  assert.match(await frame().locator('#mouse-group').innerText(),/starts with https/);
  await page.evaluate(()=>{ pads = [{id:'Xbox controller',axes:[1,1,1,1,1,1],buttons:[]}]; });
  await page.waitForTimeout(100);
  assert.equal(await frame().evaluate(()=>mouse3d.state),'missing','other controllers are left alone');
  await page.evaluate(()=>{ pads = [null,{id:'SpaceMouse Wireless (Vendor: 256f Product: c62f)',axes:[0,1,0,0,0,0],buttons:[]}]; });
  await state('direct');
  await until(async()=>(await frame().evaluate(()=>mouse3d.vector))?.[1] === 1,'movement');
  assert.deepEqual(errors,[]);
}

try {
  await Promise.all([softwareTest(),hidTest(),gamepadTest()]);
  console.log('3D mouse checks passed');
} finally { await browser.close(); }
