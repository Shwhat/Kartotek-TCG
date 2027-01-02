import { useEffect, useState } from "react";
import { bytes } from "../bytes";
import { saveBlobAs } from "./platform";
import { recoveryKey, recoveredDecks, estimateSet, installed, installPhone, installSet, inventory, setStatus, type Inventory } from "./installed";

export function PhoneData() {
  const [device,setDevice] = useState<Inventory>();
  const [server,setServer] = useState<Inventory>();
  const [info,setInfo] = useState("");
  const [busy,setBusy] = useState(false);
  const [visual,setVisual] = useState(false);
  const [code,setCode] = useState("");
  const [images,setImages] = useState(true);
  const [history,setHistory] = useState(false);
  const [boosters,setBoosters] = useState(false);
  const [faces,setFaces] = useState<number>();
  const [sets,setSets] = useState<Awaited<ReturnType<typeof setStatus>>>([]);
  const [scanner,setScanner] = useState(false);
  const [unsent,setUnsent] = useState<Awaited<ReturnType<typeof recoveredDecks>>>([]);
  const read = async () => {
    setUnsent(await recoveredDecks());
    const pack = await installed();
    setDevice(pack?.summary);
    setScanner(!!pack?.visual);
    setSets(await setStatus());
  };
  useEffect(() => {
    void read().catch(() => setInfo("Could not read phone storage."));
    void inventory().then(setServer).catch(() => setInfo("Connect to the paired server to refresh downloads."));
  },[]);
  useEffect(() => {
    let active = true;
    setFaces(undefined);
    if (!code) return;
    const timer = setTimeout(() => void estimateSet(code).then(d=>{if(active)setFaces(d.images.length);}).catch(()=>{if(active)setInfo("Check the set code and server connection.");}),500);
    return () => { active=false; clearTimeout(timer); };
  },[code]);
  const run = async (set:boolean) => {
    setBusy(true);
    try {
      if (set) await installSet(code,images,history,boosters,setInfo);
      else await installPhone(setInfo,visual);
      await read();
      setInfo("Download finished. Review installed counts below.");
    } catch (e) {setInfo(String(e));}
    finally {setBusy(false);}
  };
  return <section className="admsec">
    <h3>Offline data on this phone</h3>
    <p>{server ? "Server catalog, prices, rulings, tags, rules and precons — about "+bytes(server.estimate)+" before optional downloads." : "Server estimate unavailable."}</p>
    <label><input type="checkbox" checked={visual} onChange={e=>setVisual(e.target.checked)} /> Include configured visual scanner</label>
    <div className="btnrow"><button type="button" className="btn primary" disabled={busy || !server} onClick={()=>void run(false)}>Download to this phone</button></div>
    <p role="status">{info}</p>
    <p>{device ? device.cards+" printings · "+device.decks.resolved+"/"+device.decks.catalog+" precons · "+device.rulings+" rulings · "+device.tags+" tags · "+(device.rules?"Rules installed":"Rules missing")+" · Prices "+(device.priceDate??"unavailable")+" · "+(scanner?"Visual index installed":"Visual index skipped") : "No offline download recorded on this phone."}</p>
    <p>Choose a set to add pictures, history or virtual boosters.</p>
    <label>Set code <input value={code} maxLength={12} onChange={e=>setCode(e.target.value.trim().toLowerCase())}/></label>
    <div><label><input type="checkbox" checked={images} onChange={e=>setImages(e.target.checked)}/> Small pictures {faces!==undefined && "(about "+bytes(faces*10000)+")"}</label></div>
    <div><label><input type="checkbox" checked={history} onChange={e=>setHistory(e.target.checked)}/> Price history</label></div>
    <div><label><input type="checkbox" checked={boosters} onChange={e=>setBoosters(e.target.checked)}/> Virtual boosters</label></div>
    <button type="button" className="btn" disabled={busy || !device || !code || faces===undefined || !(images||history||boosters)} onClick={()=>void run(true)}>Download set data</button>
    {sets.map(s=><p key={s.code}>{s.code.toUpperCase()} · {s.images}/{s.expected} pictures · {s.history} price histories · {s.boosters} booster types</p>)}
    {unsent.map(({key,detail})=><p key={key}>
      {detail.name} could not sync. Save a copy before signing out.{" "}
      <button type="button" className="btn" onClick={()=>{
        if (!key.startsWith(recoveryKey())) return;
        void saveBlobAs("deck.json",new Blob([JSON.stringify(detail,null,2)],{type:"application/json"}))
          .catch(()=>setInfo("Could not save this copy."));
      }}>Save local deck as JSON</button>
    </p>)}
    <p>Physical Library and sealed inventory require the server and a completed sync. Sync pending edits before signing out. Signing out removes phone downloads.</p>
  </section>;
}
