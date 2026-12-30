import {newUuid} from "../uuid";
import {useEffect, useRef, useState} from "react";
import type {StorageSnapshot} from "../../../../../../packages/shared-contracts/src/index";
import type {Collection} from "../types";
import {useApp} from "../store";
import {isApp} from "../android/platform";
import {loadForge, type Editor} from "./forge-runtime";
import "./storage-tools.css";

type Place={id:string;label:string;kind:string;revision:string};
type Access={owner:boolean;editor:boolean;editorIds:number[];locations:Place[];revision:string};
type Endpoint={id:string;revision:string}|null;
type Draft={collectionId:string;collectionRevision:string;moves:Array<{
  rowId:string;rowRevision:string;allocationRevision:string;source:Endpoint;destination:Endpoint;quantity:number
}>};
type Review={draft:Draft;key:string;remaining:number};
type Props={initial?:string;editor?:Editor;disabled?:boolean;refresh?:()=>void;
  /** In Forge a menu opens this instead of a button. */
  open?:boolean;setOpen?:(open:boolean)=>void};
const pointer="kartotek.storage.selection";
const base="/api/v1/storage";
const empty="Unassigned";

export function StorageTools(props:Props){
  const [shown,setShown]=useState(false);
  const open=props.open??shown, setOpen=props.setOpen??setShown;
  const [selection,setSelection]=useState<{snapshotId:string;rowId:string;source?:string}>();
  useEffect(()=>{
    if(!props.editor) return;
    try {
      const saved=sessionStorage.getItem(pointer);
      sessionStorage.removeItem(pointer);
      if(saved){
        const value=JSON.parse(saved);
        if(/^[a-f0-9-]{36}$/.test(value.snapshotId)&&/^[a-f0-9]{64}$/.test(value.rowId)){
          setSelection(value); setOpen(true);
        }
      }
    } catch { /* A blocked browser store still permits manual selection. */ }
  },[props.editor,setOpen]);
  return <>
    {!props.editor&&<button type="button" className="btn" disabled={props.disabled} onClick={()=>setOpen(true)}>Storage & labels</button>}
    {open&&!props.disabled&&<StorageDialog {...props} selection={selection} close={()=>{setOpen(false);setSelection(undefined);}}/>}
  </>;
}

function StorageDialog({initial,editor,refresh,selection,close}:Props&{
  selection?:{snapshotId:string;rowId:string;source?:string};close:()=>void
}){
  const {user,openForge}=useApp();
  const modal=useRef<HTMLDialogElement>(null);
  const controller=useRef<AbortController|null>(null);
  const account=useRef("");
  const lock=useRef(false);
  const [collections,setCollections]=useState<Collection[]>([]);
  const [collectionId,setCollection]=useState("");
  const [access,setAccess]=useState<Access>();
  const [quotes,setQuotes]=useState<Record<string,{minor:number;source:string}|null>>({});
  const [manifest,setManifest]=useState("");
  const [page,setPage]=useState<StorageSnapshot>();
  const [rowId,setRow]=useState("");
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const [amount,setAmount]=useState("1");
  const [review,setReview]=useState<Review>();
  const [label,setLabel]=useState("");
  const [kind,setKind]=useState("box");
  const [placeId,setPlace]=useState("");
  const [text,setText]=useState("");
  const [format,setFormat]=useState<"stl"|"3mf">("3mf");
  const [design,setDesign]=useState<"label"|"divider">("label");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const collection=collections.find(c=>c.id===collectionId);
  const row=page?.rows.find(r=>r.rowId===rowId);
  const quote=quotes[rowId];
  const places=access?.locations??[];
  const place=places.find(p=>p.id===placeId);
  const available=from?row?.allocations.find(a=>a.locationId===from)?.quantity??0:row?.unassigned??0;
  const quantity=Number(amount);
  const nameOf=(id:string)=>places.find(p=>p.id===id)?.label??empty;
  function endpoint(id:string){
    const p=places.find(p=>p.id===id);
    return p?{id:p.id,revision:p.revision}:null;
  }
  function reset(){
    setReview(undefined);setText("");setFrom("");setTo("");setAmount("1");setPlace("");setLabel("");
  }
  async function call<T>(path:string,payload?:object,method=payload?"POST":"GET"):Promise<T>{
    const signal=controller.current!.signal;
    signal.throwIfAborted();
    const response=await fetch(path,{method,signal,cache:"no-store",redirect:"error",
      headers:{"x-mana-vault":"1",...(account.current?{"x-kartotek-account":account.current}:{}),
        ...(payload?{"content-type":"application/json"}:{})},
      body:payload?JSON.stringify(payload):undefined});
    if(!response.ok) throw Object.assign(new Error(),{status:response.status});
    const value=await response.json();
    signal.throwIfAborted();
    return value;
  }
  async function run(task:()=>Promise<void>,message="Could not complete this action. Check your connection and try again."){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    const signal=controller.current!.signal;
    try {await task();}
    catch(reason){
      if(signal.aborted)return;
      const status=(reason as {status?:number})?.status;
      if(status===401||status===403||status===404){
        setPage(undefined);setCollections([]);setAccess(undefined);reset();
        setError("Access is unavailable. Close and reopen after checking your account and Library sharing.");
      } else if(status===409){
        setReview(undefined);setPage(undefined);setAccess(undefined);reset();
        setError("Stock, location or access changed. Refresh and review the move again.");
      } else setError(message);
    }finally{if(!signal.aborted){lock.current=false;setBusy(false);}}
  }
  async function load(id:string,cursor?:string,existing?:StorageSnapshot,selected?:string,resume?:string){
    reset();setQuotes({});setCollection(id);setAccess(undefined);setPage(undefined);
    const rights=await call<Access>(base+"/collections/"+encodeURIComponent(id)+"/locations");
    const next=existing??await call<StorageSnapshot>(base+"/snapshots",{collectionId:id,cursor,resume});
    if(rights.revision!==next.collectionRevision)throw Object.assign(new Error(),{status:409});
    setQuotes(await call(base+"/snapshots/"+next.snapshotId+"/quotes"));
    setAccess(rights);setPage(next);setRow(next.rows.find(r=>r.rowId===selected)?.rowId??next.rows[0]?.rowId??"");
  }
  useEffect(()=>{
    const dialog=modal.current!;
    const ctrl=new AbortController();
    controller.current=ctrl;lock.current=false;
    dialog.showModal();
    void run(async()=>{
      const me=await call<{userId:string;displayName:string}>("/api/v1/me");
      if(me.displayName!==user.name)throw Object.assign(new Error(),{status:403});
      account.current=me.userId;
      const list=(await call<Collection[]>("/api/collections")).filter(c=>c.kind==="collection");
      if((await call<{userId:string}>("/api/v1/me")).userId!==account.current)
        throw Object.assign(new Error(),{status:403});
      setCollections(list);
      if(selection){
        const snapshot=await call<StorageSnapshot>(base+"/snapshots/"+selection.snapshotId);
        await load(snapshot.collectionId,undefined,snapshot,selection.rowId);
        const source=snapshot.locations.some(l=>l.id===selection.source)?selection.source:undefined;
        if(source)setFrom(source);
        // The card was already chosen in the Library, so its text is ready to add.
        if(snapshot.rows.some(r=>r.rowId===selection.rowId))await fill(snapshot,selection.rowId,source);
      }else{
        const id=list.find(c=>c.id===initial)?.id??list.find(c=>c.role==="owner")?.id??list[0]?.id;
        if(id)await load(id);
      }
    });
    const clear=()=>{ctrl.abort();dialog.close();};
    window.addEventListener("offline",clear,{signal:ctrl.signal});
    window.addEventListener("pagehide",clear,{signal:ctrl.signal});
    return ()=>{ctrl.abort();dialog.close();};
  },[]);
  useEffect(()=>{
    if(!page)return;
    const signal=controller.current!.signal;
    const check=()=>{
      if(!document.hidden&&!lock.current) void call(base+"/snapshots/"+page.snapshotId).catch(()=>{
        if(!signal.aborted&&!lock.current)modal.current?.close();
      });
    };
    document.addEventListener("visibilitychange",check);
    const timer=setInterval(check,30000);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",check);};
  },[page]);
  async function suggest(){
    if(!row||!page)return;
    await fill(await call<StorageSnapshot>(base+"/snapshots/"+page.snapshotId),row.rowId,from||undefined);
  }
  async function fill(snapshot:StorageSnapshot,id:string,location?:string){
    const signal=controller.current!.signal;
    const runtime=await loadForge();
    signal.throwIfAborted();
    setText(runtime.suggestStorageText(snapshot,id,true,location).text);
  }
  async function preview(){
    if(!page||!row)return;
    const draft={collectionId,collectionRevision:page.collectionRevision,moves:[{
      rowId:row.rowId,rowRevision:row.rowRevision,allocationRevision:row.allocationRevision,
      source:endpoint(from),destination:endpoint(to),quantity
    }]};
    const result=await call<{rows:{unassigned:number}[]}>(base+"/assignment-previews",draft);
    setReview({draft,key:newUuid(),remaining:result.rows[0]!.unassigned});
  }
  async function confirmMove(){
    if(!review)return;
    const receipt=await call<{receiptId:string}>(base+"/assignments/confirm",
      {...review.draft,confirmed:true,idempotencyKey:review.key});
    setReview(undefined);setNotice("Assignment recorded. Receipt "+receipt.receiptId);
    refresh?.();
    await load(collectionId,undefined,undefined,rowId,page?.snapshotId);
  }
  async function updatePlace(remove=false){
    if(!page)return;
    if(place){
      await call(base+"/locations",{collectionId,id:place.id,revision:place.revision,...(remove?{remove:true}:{label})},"PUT");
    }else await call(base+"/locations",{collectionId,collectionRevision:page.collectionRevision,label,kind});
    await load(collectionId,undefined,undefined,rowId,page?.snapshotId);
    refresh?.();setNotice(remove?"Location removed.":"Location saved.");
  }
  async function download(){
    await call("/api/v1/prefs/forge");
    const result=await editor!.exportStorage(format);
    controller.current!.signal.throwIfAborted();
    const url=URL.createObjectURL(result.blob);
    const link=document.createElement("a");
    link.href=url;link.download="kartotek-"+result.metadata.designRevision+"."+format;
    link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    setManifest(JSON.stringify(result.metadata,null,2));
    setNotice("Revision "+result.metadata.designRevision+" · "+result.metadata.parts.length+
      " parts · "+result.metadata.byteLength+" bytes · SHA-256 "+result.metadata.sha256);
  }
  return <dialog ref={modal} className="storage-tools" aria-label="Storage and labels" onClose={event=>{if(!event.currentTarget.open)close();}}
    onCancel={event=>{if(busy)event.preventDefault();}}>
    <div className="dlghead">{editor?"Labels from a collection":"Storage & labels"}</div>
    <div className="storage-content">
      <fieldset disabled={busy}>
        {collections.length>0&&<div className="storage-line">
          <label>Collection<select value={collectionId} onChange={e=>void run(()=>load(e.target.value))}>
            {collections.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
          <button className="btn" onClick={()=>void run(()=>load(collectionId))}>Refresh</button>
        </div>}
        {!collections.length&&!busy&&!error&&<p>Create a collection first.</p>}
        {access&&page&&<>
          {!editor&&access.editor&&<details>
            <summary>Manage locations{access.owner?" and access":""}</summary>
            <label>Location<select value={placeId} onChange={e=>{
              setPlace(e.target.value);setLabel(places.find(p=>p.id===e.target.value)?.label??"");
            }}>
              <option value="">New location</option>
              {places.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
            </select></label>
            <div className="storage-line">
              {!place&&<label>Kind<select value={kind} onChange={e=>setKind(e.target.value)}>
                {["box","binder","drawer","case","other"].map(k=><option key={k}>{k}</option>)}
              </select></label>}
              <label>Location name<input maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></label>
              <button className="btn" disabled={!label.trim()} onClick={()=>void run(()=>updatePlace())}>
                {place?"Rename":"Create location"}</button>
              {place&&<button className="btn" onClick={()=>{if(confirm("Remove this empty location?"))void run(()=>updatePlace(true));}}>Remove</button>}
            </div>
            {access.owner&&collection?.sharedWith.map(member=><label key={member.id} className="storage-grant">
              <input type="checkbox" checked={access.editorIds.includes(member.id)} onChange={event=>{
                const granted=event.target.checked;
                void run(async()=>{
                  await call(base+"/editors",{collectionId,userId:member.id,editor:granted,collectionRevision:page.collectionRevision},"PUT");
                  await load(collectionId,undefined,undefined,rowId,page?.snapshotId);refresh?.();
                });
              }}/>Let {member.name} move cards when Library sharing is on</label>)}
          </details>}
          {page.rows.length>0?<label>Card and printing<select value={rowId} onChange={e=>{reset();setRow(e.target.value);}}>
            {page.rows.map(r=><option key={r.rowId} value={r.rowId}>
              {r.name??r.printingId} · {r.setCode} · {r.finish} · {r.language} · {r.condition}{r.proxy?" · proxy":""} · {r.printingId}
            </option>)}
          </select></label>:<p>No owned cards in this collection.</p>}
          {row&&<>
            <div className="storage-counts">{[["Owned",row.quantity],["Assigned",row.allocated],["Unassigned",row.unassigned]].map(([title,value])=>
              <div key={title}><strong>{value}</strong>{title}</div>)}</div>
            {quote&&<div className="note">Saved price &middot; USD {(quote.minor/100).toFixed(2)} from {quote.source}</div>}
            {row.allocations.length>0&&<div>{row.allocations.map(a=><span key={a.locationId}>{nameOf(a.locationId)} × {a.quantity}　</span>)}</div>}
            {!editor&&<>
              <div className="storage-line">
                <label>From<select value={from} onChange={e=>{setReview(undefined);setFrom(e.target.value);}}>
                  <option value="">{empty}</option>
                  {row.allocations.map(a=><option key={a.locationId} value={a.locationId}>{nameOf(a.locationId)}</option>)}
                </select></label>
                <label>To<select value={to} onChange={e=>{setReview(undefined);setTo(e.target.value);}}>
                  <option value="">{empty}</option>{places.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
                </select></label>
                <label>Quantity<input type="number" min={1} max={available} value={amount} onChange={e=>{setReview(undefined);setAmount(e.target.value);}}/></label>
              </div>
              {!places.length&&<p>Create a location before assigning cards.</p>}
              {!access.editor&&<p>Ask the owner to let you move cards.</p>}
              <button className="btn" disabled={from===to||!Number.isSafeInteger(quantity)||quantity<1||quantity>available}
                onClick={()=>void run(preview)}>Preview move</button>
              {review&&<section className="storage-review">
                <strong>{quantity} × {row.name??row.printingId} · {nameOf(from)} → {nameOf(to)}</strong>
                <p>{review.remaining} unassigned after this move. Check the physical fit yourself.</p>
                {access.editor&&<button className="btn primary" onClick={()=>void run(confirmMove,
                  "Confirmation was interrupted. Retry the same move to check its receipt, or refresh before making another move.")}>Move cards</button>}
              </section>}
              {!isApp()&&<button className="btn" onClick={()=>void run(async()=>{
                await call(base+"/snapshots/"+page.snapshotId);
                sessionStorage.setItem(pointer,JSON.stringify({snapshotId:page.snapshotId,rowId,source:from}));
                openForge({page:"editor",id:null});
              })}>Create label in Forge</button>}
            </>}
            {editor&&<>
              <div className="storage-line">
                <label>Label location<select value={from} onChange={e=>{setFrom(e.target.value);setText("");}}>
                  <option value="">None</option>
                  {row.allocations.map(a=><option key={a.locationId} value={a.locationId}>{nameOf(a.locationId)}</option>)}
                </select></label>
                <label>Add text to<select value={design} onChange={e=>setDesign(e.target.value as typeof design)}>
                  <option value="label">Label</option><option value="divider">Divider</option>
                </select></label>
                <button className="btn" onClick={()=>void run(suggest)}>Suggest text</button>
              </div>
              <label>Label text<input value={text} maxLength={2048} onChange={e=>setText(e.target.value)}/></label>
              <button className="btn primary" disabled={!text.trim()} onClick={()=>void run(async()=>{
                await call(base+"/snapshots/"+page.snapshotId);
                await editor.appendStorageText(design,text);close();
              },"Could not add the text. Try again.")}>Add text row</button>
              <p className="note">Adds an editable row to the open label or divider and shows it.</p>
            </>}
          </>}
          <div className="btnrow">
            {page.nextCursor&&<button className="btn small" onClick={()=>void run(()=>load(collectionId,page.nextCursor))}>More cards</button>}
          </div>
        </>}
        {editor&&<div className="storage-line">
          <label>Saved design<select value={format} onChange={e=>setFormat(e.target.value as typeof format)}>
            <option value="3mf">3MF</option><option value="stl">STL</option>
          </select></label>
          <button className="btn" onClick={()=>void run(download,"Save the active label or divider, check its geometry and try again.")}>Export saved design</button>
        </div>}
      </fieldset>
      {manifest&&<details><summary>Export details</summary><pre style={{whiteSpace:"pre-wrap"}}>{manifest}</pre></details>}
      {error&&<p role="alert">{error}</p>}
      <div role="status">{busy?"Working…":notice}</div>
    </div>
    <div className="dlgbtns"><button className="btn" disabled={busy} onClick={close}>Close</button></div>
  </dialog>;
}
