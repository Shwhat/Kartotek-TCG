// The 3D mouse for the editor, whose sandbox has no access to devices or to this computer. Two ways lead to a mouse:
// the 3Dconnexion software, which serves web pages on this computer and moves the camera itself, and the mouse
// directly, through WebHID or as a game controller.
const HOST = '127.51.68.120';
const RPC = `wss://${HOST}/3dconnexion#`, RESOURCE = `wss://${HOST}/3dconnexion`;
const KEY = 'kartotek-3d-mouse';
const READS = new Set(['view.affine','view.perspective','view.fov','view.frustum','view.extents','view.rotatable','model.extents',
  'model.unitsToMeters','selection.empty','coordinateSystem','views.front','hit.lookat']);
const WRITES = new Set(['motion','view.affine','view.extents','hit.lookfrom','hit.direction']);
const GAMEPAD = /3dconnexion|space ?(mouse|navigator|pilot|explorer)|256f|046d.{0,12}c6[0-9a-f]{2}/i;
/** The most a 3Dconnexion mouse reports for one direction. */
const FULL = 350;

type State = 'off' | 'connecting' | 'driver' | 'direct' | 'again' | 'missing';
type Settings = {speed:number;upright:boolean;reverse:boolean};
type Value = null | boolean | number | number[];
const isValue = (value:unknown):value is Value => value === null || typeof value === 'boolean' || Number.isFinite(value) ||
  (Array.isArray(value) && value.length <= 16 && value.every(Number.isFinite));

type HidDevice = EventTarget & {opened:boolean;vendorId:number;collections:{usagePage?:number;usage?:number}[];open():Promise<void>;close():Promise<void>};
type Hid = EventTarget & {getDevices():Promise<HidDevice[]>;requestDevice(options:{filters:object[]}):Promise<HidDevice[]>};
const hid = () => (navigator as unknown as {hid?:Hid}).hid;

function load():{on:boolean;settings:Settings} {
  let saved:any = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* Start with the defaults. */ }
  return {on:saved?.on === true, settings:parseSettings(saved?.settings)};
}
const parseSettings = (value:any):Settings => ({speed:Number.isFinite(value?.speed) ? Math.min(3,Math.max(0.2,value.speed)) : 1,
  upright:value?.upright !== false, reverse:value?.reverse === true});

/** `post` sends to the editor. `active` tells whether the person is using the editor right now. */
export function connectSpaceMouse(post:(message:object)=>void, active:()=>boolean) {
  const saved = load();
  let state:State = 'off', session:AbortController | null = null, serial = 0, disposed = false;
  const reads = new Map<string,(value:Value|undefined)=>void>();
  const store = () => { try { localStorage.setItem(KEY,JSON.stringify(saved)); } catch { /* Kept until the page closes. */ } };
  const show = (next:State) => { state = next; post({state,secure:isSecureContext,settings:saved.settings}); };

  /** Resolves once the 3Dconnexion software has a controller for this page. `lost` runs if the connection ends later. */
  async function driver(signal:AbortSignal, lost:()=>void) {
    let port = 8181;
    try {
      const reply = await fetch(`https://${HOST}:8181/3dconnexion/nlproxy`,{signal,credentials:'omit',cache:'no-store'});
      const told = Number((await reply.json()).port);
      if (Number.isInteger(told) && told > 0 && told < 65536) port = told;
    } catch { signal.throwIfAborted(); /* The connection below may still be accepted on the usual port. */ }
    const socket = new WebSocket(`wss://${HOST}:${port}`,'wamp');
    const calls = new Map<string,{resolve:(value:any)=>void;reject:(reason:Error)=>void}>();
    const send = (message:unknown[]) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
    const call = (uri:string,...args:unknown[]) => new Promise<any>((resolve,reject)=>{
      const id = `k${++serial}`;
      calls.set(id,{resolve,reject});
      send([2,id,uri,...args]);
    });
    let topic = '';
    function event([type,id,uri,,name,value]:any[]) {
      if (type !== 2 || typeof id !== 'string') return;
      if (uri === 'self:read' && READS.has(name)) {
        const key = `r${++serial}`;
        reads.set(key,answer=>{
          reads.delete(key);
          send(answer === undefined ? [4,id,uri+'#generic',name+' unknown property'] : [3,id,answer]);
        });
        post({read:name,id:key});
      } else if (uri === 'self:update') {
        if (WRITES.has(name) && isValue(value)) post({write:name,value});
        send([3,id,null]);
      } else send([4,id,uri+'#generic',name+' unknown property']);
    }
    const abort = () => socket.close();
    signal.addEventListener('abort',abort,{once:true});
    let focus = 0, timer = 0;
    // Counted from the connection on, because the browser may first ask the person for permission.
    socket.onopen = () => { timer = window.setTimeout(abort,10000); };
    try {
      const welcome = new Promise<void>((resolve,reject)=>{
        socket.onmessage = ({data}) => {
          let message:any;
          try { message = JSON.parse(data); } catch { return; }
          if (!Array.isArray(message)) return;
          const [type,id,value] = message;
          if (type === 0) resolve();
          else if (type === 3) { calls.get(id)?.resolve(value); calls.delete(id); }
          else if (type === 4) { calls.get(id)?.reject(new Error('Refused')); calls.delete(id); }
          else if (type === 8 && topic && String(id).endsWith(topic) && Array.isArray(value)) event(value);
        };
        socket.onclose = socket.onerror = () => {
          reject(new Error('No connection'));
          calls.forEach(({reject})=>reject(new Error('No connection')));
          calls.clear();
        };
      });
      await welcome;
      send([1,'3dx_rpc',RPC]);
      send([1,'3dconnexion',RESOURCE]);
      send([1,'self',location.origin + '/']);
      const {connexion} = await call('3dx_rpc:create','3dconnexion:3dmouse','0.7.0');
      const {instance} = await call('3dx_rpc:create','3dconnexion:3dcontroller',connexion,{version:0.7,name:'Kartotek Forge',rowMajorOrder:false});
      topic = `3dcontroller/${instance}`;
      clearTimeout(timer);
      signal.throwIfAborted();
      send([5,'3dconnexion:'+topic]);
      // The software sends the movement to the page that says it is in use. A click inside the editor's frame takes the
      // focus events along, so look instead of listening.
      let focused = false;
      const check = () => {
        if (active() === focused) return;
        focused = !focused;
        void call('3dx_rpc:update','3dconnexion:'+topic,{focus:focused}).catch(()=>undefined);
      };
      check();
      focus = window.setInterval(check,200);
      socket.onclose = () => {
        clearInterval(focus);
        signal.removeEventListener('abort',abort);
        calls.clear();
        if (!signal.aborted) lost();
      };
    } catch (error) {
      clearTimeout(timer);
      clearInterval(focus);
      signal.removeEventListener('abort',abort);
      socket.close();
      throw error;
    }
  }

  function direct(motion:number[]) {
    if (state !== 'direct') show('direct');
    if (active()) post({motion:motion.map(value=>Math.min(1,Math.max(-1,value)))});
  }
  let pressed = 0;
  function buttons(now:number) {
    for (const button of [0,1]) if (now & ~pressed & (1<<button) && active()) post({button});
    pressed = now;
  }
  const isMouse = (device:HidDevice) => (device.vendorId === 0x256f || device.vendorId === 0x046d) &&
    device.collections.some(({usagePage,usage})=>usagePage === 1 && usage === 8);
  async function openHid(devices:HidDevice[], signal:AbortSignal) {
    let opened = false;
    for (const device of devices.filter(isMouse)) {
      const axes = [0,0,0,0,0,0];
      device.addEventListener('inputreport',event=>{
        const {reportId,data} = event as Event & {reportId:number;data:DataView};
        if (reportId === 3) { let now = 0; for (let i=0;i<Math.min(4,data.byteLength);i++) now |= data.getUint8(i)<<(8*i); buttons(now); return; }
        if (reportId !== 1 && reportId !== 2) return;
        // Older mice send the turns in a report of their own.
        const first = reportId === 2 ? 3 : 0;
        for (let i=0;first+i<6 && i*2+1<data.byteLength;i++) axes[first+i] = data.getInt16(i*2,true)/FULL;
        direct(axes);
      },{signal});
      try {
        if (!device.opened) await device.open();
        signal.addEventListener('abort',()=>void device.close().catch(()=>undefined),{once:true});
        opened = true;
      } catch { /* In use by another program. */ }
    }
    if (opened && !signal.aborted) show('direct');
    return opened;
  }
  /** Browsers that count the mouse as a game controller show it after a button is pressed or it is moved. */
  function watchGamepads(signal:AbortSignal) {
    let still = true;
    const timer = window.setInterval(()=>{
      let pads:(Gamepad|null)[];
      try { pads = navigator.getGamepads?.() ?? []; } catch { return; }
      const pad = pads.find(pad=>pad && pad.axes.length >= 6 && GAMEPAD.test(pad.id));
      if (!pad) return;
      if (state !== 'direct') show('direct');
      const axes = pad.axes.slice(0,6), rest = axes.every(value=>Math.abs(value)<0.01);
      if (!rest || !still) direct(axes);
      still = rest;
      buttons(pad.buttons.reduce((mask,button,i)=>i<8 && button.pressed ? mask | 1<<i : mask,0));
    },16);
    signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  }

  async function connect(asked:boolean, wait=0) {
    const choose = asked && state === 'again';
    session?.abort();
    const mine = session = new AbortController(), {signal} = mine;
    if (!wait) show('connecting');
    // The list of devices only opens right after a click, so it cannot follow the search for the software.
    if (choose) {
      try { if (await openHid(await hid()!.requestDevice({filters:[{vendorId:0x256f},{vendorId:0x046d,usagePage:1,usage:8}]}),signal)) return; }
      catch { /* Closed without a choice. */ }
      if (signal.aborted) return;
    }
    try {
      await driver(signal,()=>{ if (session === mine) { show('connecting'); void connect(false,1000); } });
      if (!signal.aborted) show('driver');
      return;
    } catch { if (signal.aborted) return; }
    if (wait && wait < 60000) {
      // The software restarts after an update or when the computer wakes up.
      const timer = setTimeout(()=>void connect(false,wait*2),wait);
      signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
      return;
    }
    try { if (hid() && await openHid(await hid()!.getDevices(),signal)) return; } catch { /* Not allowed here. */ }
    if (signal.aborted) return;
    show(asked && hid() && !choose ? 'again' : 'missing');
    watchGamepads(signal);
  }

  return {
    /** A message from the editor. */
    receive(message:any) {
      if (disposed || !message) return;
      if (message.ready) { if (saved.on) void connect(false); else show('off'); }
      else if (message.connect) { saved.on = true; store(); void connect(true); }
      else if (message.disconnect) { saved.on = false; store(); session?.abort(); session = null; show('off'); }
      else if (message.settings) { saved.settings = parseSettings(message.settings); store(); }
      else if (typeof message.id === 'string') reads.get(message.id)?.(isValue(message.value) ? message.value : undefined);
    },
    dispose() { disposed = true; session?.abort(); reads.clear(); }
  };
}
