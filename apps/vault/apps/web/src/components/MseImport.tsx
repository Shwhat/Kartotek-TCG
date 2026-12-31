import { useEffect, useRef, useState } from "react";
import { pickFile, pickFiles, request } from "../api";
import { refreshCardSearches } from "../card-search";
import { blankFace, blankHalf, type FaceDesign } from "../card-render";
import { readEgg } from "../mse";
import { useApp } from "../store";
import { blobToData } from "./CustomSets";
import { cardData, newDraft } from "./CardMaker";

type Plan = ReturnType<typeof readEgg>;

async function checkImage(file: File, limit: number) {
  if (!["image/png", "image/jpeg"].includes(file.type) || file.size > limit) {
    throw new Error(file.name + " must be a PNG or JPEG up to " + limit / 1024 + " KB.");
  }
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const header = file.type === "image/png" ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255];
  if (!header.every((n, i) => bytes[i] === n)) throw new Error("Unreadable picture " + file.name);
  const bitmap = await createImageBitmap(file);
  bitmap.close();
}

function designFor(item: Plan["cards"][number], code: string) {
  const front: FaceDesign = { ...blankFace(), ...item.front,
    split: "split" in item.front && item.front.split ? { ...blankHalf(), ...item.front.split } : undefined };
  return {
    ...newDraft(code), importedPicture: true, collectorNumber: item.collectorNumber, rarity: item.rarity,
    artist: item.artist, identityAuto: false, identity: item.identity, front,
    back: item.back ? { ...blankFace(), ...item.back } : null,
  };
}

export function MseImport({ close, done }: { close: () => void; done: (code: string) => void }) {
  const store = useApp();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [file, setFile] = useState<File>();
  const [images, setImages] = useState<File[]>([]);
  const [plan, setPlan] = useState<Plan>();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const review = async () => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > 12 * 1024 * 1024) throw new Error("Choose a JSON file up to 12 MB.");
      const parsed = readEgg(await file.text(), images);
      if (parsed.icon) await checkImage(parsed.icon, 512 * 1024);
      for (const [index, card] of parsed.cards.entries()) {
        if (!alive.current) return;
        setStatus("Checking pictures " + (index + 1) + " / " + parsed.cards.length);
        await checkImage(card.picture, 6 * 1024 * 1024);
        if (card.backPicture) await checkImage(card.backPicture, 6 * 1024 * 1024);
        if (JSON.stringify(designFor(card, parsed.code)).length > 199900) throw new Error("Too much text on " + card.front.name);
      }
      setCode(parsed.code);
      setName(parsed.name);
      setPlan(parsed);
    } catch (e) { setError(String(e)); }
    finally { setBusy(false); setStatus(""); }
  };
  const save = async () => {
    if (!plan || busy) return;
    setBusy(true);
    setError("");
    let added = count, started = created;
    try {
      if (!created) {
        const symbol = plan.icon ? await blobToData(plan.icon) : undefined;
        if (!alive.current) return;
        await request("/api/custom/sets", { method: "POST", body: JSON.stringify({ name, code, symbol }) });
        started = true;
        setCreated(true);
      }
      for (const item of plan.cards.slice(count)) {
        if (!alive.current) break;
        const design = designFor(item, code);
        const body = { design, card: cardData(design), picture: await blobToData(item.picture),
          backPicture: item.backPicture ? await blobToData(item.backPicture) : null };
        if (!alive.current) break;
        await request("/api/custom/cards", { method: "POST", body: JSON.stringify(body) });
        setCount(++added);
      }
      if (alive.current) {
        store.flash("Added " + added + " cards to " + name);
        close();
      }
    } catch (e) {
      const message = String(e) + (started ? " Saved " + added + " cards. Retry here to continue." : "");
      if (alive.current) setError(message);
      else store.flash(message, "err");
    } finally {
      setBusy(false);
      if (started) {
        refreshCardSearches();
        done(code);
        if (!alive.current && added < plan.cards.length) store.flash("Import stopped after " + added + " cards.", "err");
      }
    }
  };

  return <div className="iowin">
    <p className="note">Choose the JSON from Egg’s All-in-One Exporter and all pictures in its img folder. Only import cards you have permission to share with every account on this server.</p>
    <div className="btnrow">
      <button type="button" className="btn" disabled={busy || created} onClick={async () => {
        const next = await pickFile(".json");
        if (next) { setFile(next); setPlan(undefined); setError(""); }
      }}>Set JSON...</button>
      {file?.name}
      <button type="button" className="btn" disabled={busy || created} onClick={async () => {
        const next = await pickFiles("image/png,image/jpeg");
        if (next.length) { setImages(next); setPlan(undefined); setError(""); }
      }}>Pictures...</button>
      {images.length} selected
    </div>
    <button type="button" className="btn" disabled={busy || created || !file || !images.length} onClick={review}>Check files</button>
    {status && <p role="status">{status}</p>}
    {plan && <>
      <p>{plan.cards.length} cards · {plan.cards.filter(c => c.back).length} double-faced</p>
      <p className="note">{plan.cards.slice(0, 5).map(c => c.front.name).join(" · ")}{plan.cards.length > 5 && " …"}</p>
      <label className="prow">New set name<input disabled={busy || created} maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="prow">Unused code<input disabled={busy || created} maxLength={6} value={code} onChange={e => setCode(e.target.value.toLowerCase())} /></label>
      <p className="note">Use 2–6 letters or digits. Each saved card is permanent until deleted. Closing stops after the current card. Editing details keeps the original pictures.</p>
      <button type="button" className="btn primary" disabled={busy || !/^[a-z0-9]{2,6}$/.test(code) || !name.trim()} onClick={save}>
        {created ? "Continue import" : "Import new set"}
      </button>
      {created && <p role="status">{count} / {plan.cards.length} saved</p>}
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
