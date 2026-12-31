import * as c from '../../../packages/shared-contracts/dist/index.js';
import {connectSpaceMouse} from './space-mouse';

// Browsers offer crypto.randomUUID and crypto.subtle only on HTTPS and localhost.
// Kartotek also runs over plain HTTP on a home network, so both need a fallback.
export function randomUuid():string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return hex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-');
}
const hex = (bytes:Uint8Array) => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');

export async function sha256(bytes:Uint8Array<ArrayBuffer>):Promise<string> {
  return hex(crypto.subtle ? new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)) : sha256Bytes(bytes));
}
/** FIPS 180-4 SHA-256. The constants are the fractional roots of the first 64 primes. */
export function sha256Bytes(input:Uint8Array):Uint8Array {
  const primes:number[] = [];
  for (let n=2; primes.length<64; n++) if (primes.every(p=>n%p)) primes.push(n);
  const fraction = (n:number) => (n-Math.floor(n))*2**32|0;
  const k = Int32Array.from(primes,p=>fraction(Math.cbrt(p)));
  const state = Int32Array.from(primes.slice(0,8),p=>fraction(Math.sqrt(p)));
  const padded = new Uint8Array(Math.ceil((input.length+9)/64)*64);
  padded.set(input);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length-8,Math.floor(input.length/2**29));
  view.setUint32(padded.length-4,input.length*8);
  const w = new Int32Array(64);
  const rotate = (x:number,n:number) => x>>>n | x<<(32-n);
  for (let offset=0; offset<padded.length; offset+=64) {
    for (let i=0; i<64; i++) {
      if (i<16) { w[i] = view.getInt32(offset+i*4); continue; }
      const x = w[i-15]!, y = w[i-2]!;
      w[i] = w[i-16]! + (rotate(x,7)^rotate(x,18)^x>>>3) + w[i-7]! + (rotate(y,17)^rotate(y,19)^y>>>10);
    }
    let [a,b,c0,d,e,f,g,h] = state as unknown as [number,number,number,number,number,number,number,number];
    for (let i=0; i<64; i++) {
      const t1 = h + (rotate(e,6)^rotate(e,11)^rotate(e,25)) + (e&f^~e&g) + k[i]! + w[i]! | 0;
      const t2 = (rotate(a,2)^rotate(a,13)^rotate(a,22)) + (a&b^a&c0^b&c0) | 0;
      h = g; g = f; f = e; e = d+t1|0; d = c0; c0 = b; b = a; a = t1+t2|0;
    }
    [a,b,c0,d,e,f,g,h].forEach((value,i)=>{ state[i] = state[i]!+value; });
  }
  const output = new Uint8Array(32);
  state.forEach((value,i)=>new DataView(output.buffer).setInt32(i*4,value));
  return output;
}

// The Vault caller supplies an authorized projection. Never send the inventory to the iframe.
export function suggestStorageText(page:c.StorageSnapshot,rowId:string,includeQuantity=false,locationId?:string) {
  const row=page.rows.find(r=>r.rowId===rowId);
  if (!row) throw new c.ContractError('NOT_FOUND');
  const location=locationId===undefined?undefined:page.locations.find(l=>l.id===locationId);
  if (locationId!==undefined && !location) throw new c.ContractError('NOT_FOUND');
  // A call number already ends with the set and collector number.
  const text=[row.callNumber??row.classCode,row.name??row.printingId,row.callNumber?null:row.setCode,location?.label,
    includeQuantity?String(row.quantity):null].filter(Boolean).join(' / ');
  return Object.freeze({...c.parseLabelProposal({text,snapshotId:page.snapshotId}),rowId:row.rowId});
}

function object(value: unknown): value is c.JsonObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
// Check persisted millimetre dimensions and the native projectAutosave graph.
// Forge retains the detailed fit, joint and manufacturing checks at export.
function valid(kind: string, doc: c.JsonObject): boolean {
  if (kind === "project") {
    const {active, tabs, lists, library} = doc;
    const kinds = ["label","divider","drawers"];
    const tab = (k:string, t:unknown) => kinds.includes(k) && object(t) && object(t.doc) && valid(k,t.doc);
    return doc.schema === 1 && typeof active === "string" && object(tabs) && Object.hasOwn(tabs,active)
      && Object.entries(tabs).every(([k,t]) => tab(k,t))
      && object(lists) && Object.entries(lists).every(([k,a]) => ["label","divider"].includes(k) && Array.isArray(a) && a.every(t => tab(k,t)))
      && (library === undefined || (object(library) && Object.entries(library).every(([k,v]) =>
        ["labels","arrangements"].includes(k) ? Array.isArray(v) : ["presets","settings"].includes(k) && object(v))));
  }
  const size = kind === "drawers" ? doc.drawers : doc.size;
  const fields = kind === "drawers" ? ["width","depth","height","wall","columns","rows"] : ["w","h","t"];
  return doc.kind === kind && object(size) && fields.every(key => {
    const n = size[key];
    return typeof n === "number" && Number.isFinite(n) && n > 0;
  });
}

const documentOf = (value: unknown) => c.parseDesignDocument(value, valid);

// The format name stays as it was, so files of earlier versions open too.
const PROJECT_FILE = 'TopLabel project', SETTINGS_FILE = 'TopLabel settings';
/** Reads a file chosen on the computer. Settings files hold one design's settings and belong in an open project. */
export function readProjectFile(text:string):{kind:'settings'}|{kind:'project';name:string|null;parameters:c.JsonObject} {
  const file = JSON.parse(text);
  if (object(file) && file.format === SETTINGS_FILE) return {kind:'settings'};
  if (!object(file) || file.format !== PROJECT_FILE || !object(file.project)) throw new c.ContractError('INVALID_INPUT');
  const {kind,...project} = file.project;
  if (kind !== 'project') throw new c.ContractError('INVALID_INPUT');
  const name = typeof file.name === 'string' && file.name.trim() ? file.name.trim().slice(0,160) : null;
  const parameters:c.JsonObject = {lists:{},...project};
  if (!valid('project',parameters)) throw new c.ContractError('INVALID_INPUT');
  return {kind:'project',name,parameters};
}

export function createHostedHost(transport: typeof fetch = fetch): c.ForgeHost {
  async function call(path:string, signal?:AbortSignal, method='GET', body?:unknown) {
    const response = await transport(c.API_ROOT + path, {
      method, signal, credentials:'same-origin', cache:'no-store', redirect:'error',
      headers: body === undefined ? {} : {'content-type':'application/json','x-mana-vault':'1'},
      body: JSON.stringify(body)
    });
    signal?.throwIfAborted();
    if (!response.ok) {
      const reason = ({401:'UNAUTHENTICATED',403:'FORBIDDEN',404:'NOT_FOUND',409:'REVISION_CONFLICT'} as Record<number,c.ErrorCode>)[response.status];
      throw Object.assign(new c.ContractError(reason ?? c.parseApiError(await response.json()).code), {status:response.status});
    }
    return response.status === 204 ? undefined : response.json();
  }
  return {
    async getDesign(id,s) {
      const doc = documentOf(await call('/designs/'+c.parseDesignId(id),s));
      if (doc.id !== id) throw new c.ContractError('INVALID_INPUT');
      return doc;
    },
    async listDesigns(input,s) {
      const {limit,cursor} = c.parseDesignListRequest(input);
      return c.parseDesignPage(await call('/designs?limit='+limit+(cursor?'&cursor='+encodeURIComponent(cursor):''),s));
    },
    async saveDesign(input,s) {
      const op = c.parseSaveDesign(input,valid);
      const doc = documentOf(await (op.operation === 'create' ? call('/designs',s,'POST',op) : call('/designs/'+op.id,s,'PATCH',op)));
      if (op.operation === 'update' && doc.id !== op.id) throw new c.ContractError('INVALID_INPUT');
      return doc;
    },
    async deleteDesign(input,s) {
      const op = c.parseDeleteDesign(input);
      await call('/designs/'+op.id,s,'DELETE',op);
    },
    async getPreferences(s) { return c.parseWorkspacePreferences(await call('/prefs/forge',s)); },
    async savePreferences(input,s) { return c.parseWorkspacePreferences(await call('/prefs/forge',s,'PATCH',c.parsePreferencePatch(input))); },
    async getAsset(id,s) {
      const raw = await call('/assets/'+c.parseAssetId(id),s);
      const metadata = c.parseAssetMetadata(raw.metadata);
      const bytes = Uint8Array.from(atob(raw.base64),x=>x.charCodeAt(0));
      if (metadata.id !== id || bytes.length !== metadata.size || await sha256(bytes) !== metadata.sha256)
        throw new c.ContractError('INVALID_INPUT');
      return {metadata,bytes};
    }
  };
}

export type EditorMenuItem = '-' | {id:string;label:string;key:string;on:boolean;disabled:boolean};
export type EditorInterface = {
  menus:{id:string;items:EditorMenuItem[]}[];
  /** The window or list that is open in the editor. */
  over:(Box & {modal:boolean}) | null;
  undo:boolean; redo:boolean;
  status:string[]; warnings:string;
};
// Labels come from the sandboxed editor. Keep only bounded plain text and flags.
function parseInterface(value:any):EditorInterface {
  const text = (v:unknown) => {
    if (typeof v !== 'string' || v.length > 200) throw new c.ContractError('INVALID_INPUT');
    return v;
  };
  const list = (v:unknown):any[] => {
    if (!Array.isArray(v) || v.length > 200) throw new c.ContractError('INVALID_INPUT');
    return v;
  };
  return {
    menus:list(value.menus).map(menu=>({id:text(menu.id),items:list(menu.items).map(item=>item==='-'?'-':
      {id:text(item.id),label:text(item.label),key:text(item.key),on:item.on===true,disabled:item.disabled===true})})),
    over:value.over ? {left:Number(value.over.left),top:Number(value.over.top),width:Number(value.over.width),height:Number(value.over.height),modal:value.over.modal===true} : null,
    undo:value.undo===true, redo:value.redo===true,
    status:list(value.status).map(text), warnings:text(value.warnings)
  };
}

const PANELS = ['sets','properties','saved','preview'] as const;
type Box = {left:number;top:number;width:number;height:number};

type EditorContext = c.MountContext & {
  /** Vault draws the menus from this. */
  onInterface?:(state:EditorInterface)=>void;
  /** Vault has one list of shortcuts, opened here when F1 is pressed in the editor. */
  onShortcuts?:()=>void;
  /** The editor wants one of its panels shown, or closed. */
  onPanel?:(panel:typeof PANELS[number],close:boolean)=>void;
  /** The editor wants a card for its 3D preview. The page answers with previewCard. */
  onChooseCard?:()=>void;
  /** The picture of a card as a data URL, or null when it cannot be had. */
  cardPicture?:(id:string)=>Promise<string|null>;
  designId?:string|null; name?:string;
  /** The contents of a project file to open, when there is no designId. */
  project?:c.JsonObject|null; theme?:c.DisplayTheme;
  /** The project is a label set: only labels and dividers, saved by the page. */
  labelSet?:boolean;
  /** What an empty label set starts with. */
  start?:'label'|'divider';
  /** Save was chosen in the editor of a label set. */
  onSaveSet?:()=>void;
  onSave?:(doc:c.DesignDocument)=>void;
  editorHTML?:string;
  library?: {
    sets: {code:string;name:string;type:string;date:string;svg:string|null}[];
    uploads: c.AssetMetadata[];
  };
};

export async function mountForge(ctx:EditorContext) {
  ctx.signal.throwIfAborted();
  const controller = new AbortController();
  const {signal} = controller;
  const frame = document.createElement('iframe');
  frame.title = 'Forge project editor';
  frame.sandbox.add('allow-scripts','allow-downloads','allow-modals');
  frame.style.cssText = 'display:block;border:0;width:100%;height:100%';
  const {port1:port,port2} = new MessageChannel();
  let serial = 0, dirty = false, baseline = '', changes = 0;
  const pending = new Map<number,(value?:unknown)=>void>();
  const mouse = connectSpaceMouse(message=>{ if (!signal.aborted) port.postMessage({mouse:message}); },
    ()=>document.hasFocus() && !document.hidden && !ctx.root.closest('[inert]'));
  function dispose() {
    if (signal.aborted) return Promise.resolve();
    controller.abort();
    mouse.dispose();
    ctx.signal.removeEventListener('abort',dispose);
    pending.forEach(done=>done());
    port.postMessage({action:'dispose'});
    port.close();
    port2.close();
    frame.remove();
    return Promise.resolve();
  }
  ctx.signal.addEventListener('abort',dispose,{once:true});
  function ask(action:string, params:Record<string,unknown>={}):Promise<string> {
    return request(action,params).then(value=>{
      if(typeof value!=='string') throw new Error('Invalid editor response.');
      return value;
    });
  }
  function request(action:string,params:Record<string,unknown>,wait=30000) {
    signal.throwIfAborted();
    return new Promise<unknown>((resolve,reject)=>{
      const id = ++serial;
      const timer = setTimeout(()=>pending.get(id)?.(),wait);
      pending.set(id,value=>{
        pending.delete(id);
        clearTimeout(timer);
        if (value) resolve(value);
        else reject(signal.reason ?? new Error('Could not open or read the Forge project.'));
      });
      port.postMessage({id,action,...params});
    });
  }
  const permitted = new Set(ctx.library?.uploads.map(asset=>asset.id));
  const requests = new Set<string>();
  port.onmessage = ({data}) => {
    if (data.asset && permitted.has(data.asset)) {
      const id = c.parseAssetId(data.asset);
      if (requests.has(id)) return;
      requests.add(id);
      void ctx.host.getAsset(id,signal).then(asset=>{
        if (asset.metadata.contentType!=='image/svg+xml') throw new Error('Unsupported asset');
        if (!signal.aborted) port.postMessage({asset:id,svg:new TextDecoder().decode(asset.bytes)});
      }).catch(()=>{ if (!signal.aborted) port.postMessage({asset:id,error:true}); })
        .finally(()=>requests.delete(id));
      return;
    }
    if (typeof data.card === 'string' && /^[\w-]{1,100}$/.test(data.card)) {
      const card = data.card;
      void (ctx.cardPicture?.(card) ?? Promise.resolve(null)).catch(()=>null)
        .then(picture=>{ if (!signal.aborted) port.postMessage({card,picture}); });
      return;
    }
    if (data.mouse) mouse.receive(data.mouse);
    else if (data.interface) {
      try { ctx.onInterface?.(parseInterface(data.interface)); } catch { /* Keep the last valid menus. */ }
    }
    else if (data.chooseCard) ctx.onChooseCard?.();
    else if (data.save) ctx.onSaveSet?.();
    else if (data.shortcuts) ctx.onShortcuts?.();
    else if (data.panel) {
      const panel = PANELS.find(name=>name===data.panel);
      if (panel) ctx.onPanel?.(panel,data.close===true);
    }
    else if (data.changed) { dirty = true; changes++; }
    else pending.get(data.id)?.(data.value);
  };
  try {
    let doc = ctx.designId ? await ctx.host.getDesign(c.parseDesignId(ctx.designId),signal) : null;
    signal.throwIfAborted();
    if (doc && doc.kind !== 'project') throw new Error('Open a Forge project to edit this design.');
    let html = ctx.editorHTML;
    if (!html) {
      const r = await fetch('/forge/editor.json',{signal,credentials:'same-origin',redirect:'error'});
      if (!r.ok) throw new Error('Forge editor unavailable.');
      html = await r.json();
    }
    signal.throwIfAborted();
    // Never inject user content into HTML. Only the initial, data-free
    // handshake targets the sandbox's opaque origin. No global listener.
    if (typeof html !== 'string' || !html.includes('<head>') || !html.includes('kartotek-editor')) throw new Error('Invalid editor build.');
    const nonce = randomUuid();
    frame.srcdoc = html.replace('<head>',`<head><meta name="kartotek-handshake" content="${nonce}"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' 'unsafe-eval' blob:; style-src 'unsafe-inline'; font-src data: blob:; img-src data: blob:; worker-src blob:; connect-src data: blob:; form-action 'none'; base-uri 'none'">`);
    frame.addEventListener('load',()=>frame.contentWindow?.postMessage('kartotek-editor','*',[port2]),{once:true});
    ctx.root.append(frame);
    if (await ask('hello') !== nonce) throw new Error('Could not verify editor.');
    baseline = await ask('init',{project:doc?.parameters??ctx.project??undefined,theme:ctx.theme??'light',library:ctx.library,labelSet:ctx.labelSet===true,start:ctx.start});
    signal.throwIfAborted();
    let retry: {key:c.IdempotencyKey; body:string}|undefined;
    let saving:Promise<c.DesignDocument>|undefined;
    async function persist(name?:string) {
      const value = await ask('snapshot');
      signal.throwIfAborted();
      const version = changes;
      dirty = true;
      const design = c.parseDesignPayload({kind:'project',schemaVersion:1,units:'mm',
        name:name??ctx.name??doc?.name??'Untitled project',parameters:JSON.parse(value)},valid);
      const body = JSON.stringify(design);
      if (retry?.body !== body) retry = {key:c.parseIdempotencyKey(randomUuid()),body};
      const idempotencyKey = retry.key;
      const result = await ctx.host.saveDesign(doc?
        {operation:'update',id:doc.id,expectedRevision:doc.revision,idempotencyKey,design}:
        {operation:'create',idempotencyKey,design},signal);
      signal.throwIfAborted();
      doc = result;
      retry = undefined;
      baseline = value;
      dirty = changes !== version || (await ask('snapshot')) !== baseline;
      signal.throwIfAborted();
      ctx.onSave?.(doc);
      return result;
    }
    function save(name?:string) {
      return saving ??= persist(name).finally(()=>{saving=undefined;});
    }
    /** Hands the project to `write` as the text of a project file. A copy leaves unsaved edits counted as unsaved. */
    async function saveFile(name:string,write:(text:string)=>Promise<void>,copy=false) {
      if (saving) await saving;
      const value = await ask('snapshot');
      signal.throwIfAborted();
      const version = changes;
      await write(JSON.stringify({format:PROJECT_FILE,version:1,name,project:{kind:'project',...JSON.parse(value)}},null,2));
      if (copy || signal.aborted) return;
      baseline = value;
      dirty = changes !== version || (await ask('snapshot')) !== baseline;
    }
    return {
      save, saveFile, dispose, isDirty:()=>dirty,
      /** Runs a published menu command. */
      async command(command:string) {
        frame.focus();
        await ask('command',{command});
      },
      async openProjectFile(name:string,text:string) {
        frame.focus();
        await ask('projectFile',{name,text});
      },
      async appendStorageText(kind:'label'|'divider',text:string) {
        const proposal=c.parseLabelProposal({text});
        await ask('appendStorageText',{kind,text:proposal.text});
      },
      /** Shows a card of the card database in the 3D preview. */
      async previewCard(card:string,name:string) {
        await ask('previewCard',{cardId:card,name});
      },
      /** The project as it is in the editor now, saved or not. */
      async contents():Promise<c.JsonObject> { return JSON.parse(await ask('snapshot')); },
      /** A small picture of a label, as a data URL. */
      async labelPicture(document:c.JsonObject) {
        const picture = await request('labelPicture',{doc:document},120000);
        if (typeof picture !== 'string' || !picture.startsWith('data:image/png;base64,')) throw new Error('Invalid picture.');
        return picture;
      },
      /** One print file with these labels, each as many times as asked. */
      async exportLabels(items:{name:string;count:number;doc:c.JsonObject}[],options:{mode:string;plates:string;bed:string;palette:{name:string;color:string}[]}) {
        const file = await request('exportLabels',{items,...options},900000) as {name:string;blob:Blob};
        if (typeof file.name !== 'string' || !(file.blob instanceof Blob)) throw new Error('Invalid export.');
        return file;
      },
      async addLabels(kind:'label'|'divider',items:{name:string;lines:string[]}[],append=false) {
        await ask('addLabels',{kind,append,items:items.map(({name,lines})=>({name:String(name),lines:lines.map(String)}))});
      },
      async exportStorage(format:'stl'|'3mf') {
        if (!doc || saving || dirty) throw new Error('Save the project before exporting.');
        const pinned=doc, version=changes;
        const result=await request('storageExport',{format,baseline}) as
          {blob:Blob,parts:{id:string,slot:number,name:string}[],uploads:string[],inputs:{id:string;bytes:Uint8Array<ArrayBuffer>}[],entries:{id:string;bytes:Uint8Array<ArrayBuffer>}[],engine:string,options:c.JsonObject};
        if (!(result.blob instanceof Blob) || !Array.isArray(result.parts)) throw new Error('Invalid export.');
        const bytes=await result.blob.arrayBuffer();
        const digest=await sha256(new Uint8Array(bytes));
        // The sandboxed editor sends the exact input bytes; hash them here.
        const fingerprints=(files:{id:string;bytes:Uint8Array<ArrayBuffer>}[])=>Promise.all(files.map(async file=>{
          if(!(file.bytes instanceof Uint8Array)) throw new Error('Invalid export.');
          return {id:file.id,byteLength:file.bytes.byteLength,sha256:await sha256(file.bytes)};
        }));
        const inputs=await fingerprints(result.inputs), entries=await fingerprints(result.entries);
        // A cached SVG may have been deleted or access revoked since mount.
        const assets=[];
        for (const raw of result.uploads) {
          const id=c.parseAssetId(raw);
          const expected=ctx.library?.uploads.find(a=>a.id===id);
          if(!expected) throw new c.ContractError('NOT_FOUND');
          const {metadata}=await ctx.host.getAsset(id,signal);
          if(metadata.sha256!==expected.sha256) throw new c.ContractError('REVISION_CONFLICT');
          assets.push({id,sha256:metadata.sha256});
        }
        const latest=await ctx.host.getDesign(pinned.id,signal);
        c.assertRevision(pinned.revision,latest.revision);
        const artifact=c.parseStorageExport({designId:pinned.id,designRevision:pinned.revision,format,
          units:'mm',parts:result.parts.map(p=>p.id),sha256:digest,byteLength:bytes.byteLength});
        const metadata={...artifact,engine:result.engine,exporter:result.engine,
          assets:[...assets,...inputs],entries,options:result.options,partManifest:result.parts};
        const current=await ask('snapshot');
        signal.throwIfAborted();
        if (current!==baseline || doc!==pinned || version!==changes || saving || dirty)
          throw new c.ContractError('REVISION_CONFLICT');
        return {metadata,blob:result.blob,parts:result.parts};
      },
      /** Places the work area and panels in the frame. Null lets the editor stack them itself. */
      arrange(parts:Record<string,Box>|null) { if (!signal.aborted) port.postMessage({action:'arrange',parts}); },
      /** Closes the list that is open in the editor, after a click on the page around it. */
      closeList() { if (!signal.aborted) port.postMessage({action:'closeList'}); },
      setTheme(theme:c.DisplayTheme) { if (!signal.aborted) void ask('theme',{theme}).catch(()=>{dirty=true;}); },
      /** The page asks the question, so it looks like the rest of the app. A changed project name counts as an edit. */
      async canLeave(choose:()=>Promise<Exclude<c.LeaveDecision,'clean'>>,renamed=false,name?:string,
        /** Saves in another place than the server. False when the person cancelled that. */
        store?:()=>Promise<boolean>):Promise<c.LeaveDecision> {
        if (saving) await saving;
        dirty = (await ask('snapshot')) !== baseline;
        if (!dirty && !renamed) return 'clean';
        const choice = await choose();
        if (choice !== 'save') return choice;
        if (!store) await save(name);
        else if (!await store()) return 'cancel';
        return dirty?'cancel':'save';
      }
    };
  } catch (error) {
    await dispose();
    throw error;
  }
}
