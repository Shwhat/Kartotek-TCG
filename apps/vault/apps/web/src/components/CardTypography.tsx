import { useState } from "react";
import { pickFile, pickFiles } from "../api";
import { type FaceDesign, FRAME_STYLE_NAMES } from "../card-render";
import { addLocalFont, loadLocalFonts, localFamily, removeLocalFont, type LocalFont } from "../local-fonts";
import { readCatalog, suggestLayout } from "../mse";
import { Picker } from "./Picker";

type Props = {
  user: number; face: FaceDesign; disabled: boolean; double: boolean;
  fonts: LocalFont[]; onFonts: (fonts: LocalFont[]) => void;
  change: (patch: Partial<FaceDesign>) => void;
};

export function CardTypography({ user, face, disabled, double, fonts, onFonts, change }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const catalogKey = "kartotek.mse." + user;
  const [catalog, setCatalog] = useState<ReturnType<typeof readCatalog> | undefined>(() => {
    try { return readCatalog(localStorage.getItem(catalogKey) || ""); } catch { return undefined; }
  });
  const [shown, setShown] = useState(20);
  const [term, setTerm] = useState("");
  const [legacy, setLegacy] = useState(false);
  const key = "kartotek.type." + user + "." + face.style;
  const action = async (work: () => Promise<void>) => {
    setMessage("");
    setBusy(true);
    try { await work(); } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update the font library.");
    } finally { setBusy(false); }
  };
  const add = async () => {
    const files = await pickFiles(".woff,.woff2,.otf,.ttf");
    const errors: string[] = [];
    for (const file of files) {
      try { await addLocalFont(user, file); } catch (e) { errors.push(file.name + " — " + String(e)); }
    }
    onFonts(await loadLocalFonts(user));
    setMessage(errors.join(" "));
  };
  const choices = [{ value: "", label: "Built-in" }, ...fonts.map(f => ({ value: f.key, label: f.name }))];
  const select = (role: "titleFont" | "rulesFont", label: string) => {
    const value = face[role] ?? "";
    const available = choices.some(c => c.value === value);
    return <div className="prow"><label htmlFor={"cm-" + role}>{label}</label>
      <Picker id={"cm-" + role} label={label} value={value} disabled={disabled || busy}
        options={available ? choices : [...choices, { value, label: "Unavailable · using built-in" }]}
        onChange={v => change({ [role]: v || undefined })} />
    </div>;
  };
  const search = term.trim().toLowerCase();
  const matches = catalog?.styles.filter(s => (legacy || !s.deprecated) &&
    (s.name + " " + s.package + " " + s.group).toLowerCase().includes(search)) ?? [];
  const fontMatches = catalog?.fonts.filter(path => path.toLowerCase().includes(search)) ?? [];
  return <details>
    <summary>Fonts and templates</summary>
    {select("titleFont", "Title and type")}
    {select("rulesFont", "Rules and flavor")}
    <div className="btnrow">
      <button type="button" className="btn small" disabled={disabled || busy} onClick={() => void action(async () => {
        localStorage.setItem(key, JSON.stringify({ titleFont: face.titleFont, rulesFont: face.rulesFont }));
        setMessage("Saved this font pair for " + FRAME_STYLE_NAMES[face.style] + " on this device.");
      })}>Save pair for style</button>
      <button type="button" className="btn small" disabled={disabled || busy} onClick={() => void action(async () => {
        const pair = JSON.parse(localStorage.getItem(key) || "null");
        if (!pair) throw new Error("Save a pair for this style first.");
        change({ titleFont: pair.titleFont, rulesFont: pair.rulesFont });
      })}>Apply saved pair</button>
    </div>
    <p className="note">Use fonts you have permission to use. Files stay in this browser for your account. Other devices can view and print the saved picture.</p>
    <button type="button" className="btn small" disabled={busy} onClick={() => void action(add)}>Add fonts...</button>
    {fonts.map(font => <div key={font.key} style={{ overflowWrap: "anywhere" }}>
      <p style={{ fontFamily: localFamily(font.key, "serif"), fontSize: "1.2em" }}>{face.name || "River Guardian"} · 2/3</p>
      {font.name} <button type="button" className="btn small" disabled={busy} onClick={() => void action(async () => {
        await removeLocalFont(user, font.key);
        onFonts(await loadLocalFonts(user));
      })}>Remove</button>
    </div>)}
    <h4>Magic Set Editor</h4>
    <p className="note">Open mse-index.json to browse templates and font filenames. Apply a similar Kartotek layout as a starting point. Original artwork and scripts stay outside the catalog.</p>
    <button type="button" className="btn small" disabled={busy} onClick={() => void action(async () => {
      const file = await pickFile(".json");
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) throw new Error("Choose a catalog up to 4 MB.");
      const raw = await file.text();
      setCatalog(readCatalog(raw));
      try { localStorage.setItem(catalogKey, raw); } catch { setMessage("Catalog opened for this session only."); }
      setShown(20);
      setTerm("");
    })}>Open catalog...</button>
    {message && <p className="note" role="status">{message}</p>}
    {catalog && <>
      <input aria-label="Search templates and fonts" placeholder="Search templates and fonts" value={term} onChange={e => { setTerm(e.target.value); setShown(20); }} />
      <label className="ck"><input type="checkbox" checked={legacy} onChange={e => setLegacy(e.target.checked)} /> Include deprecated styles</label>
      <p className="note">{matches.length} templates · {fontMatches.length} font files. </p>
      <div style={{ maxHeight: "20rem", overflow: "auto", overflowWrap: "anywhere" }}>
        {matches.slice(0, shown).map(s => {
          const patch = suggestLayout(s);
          return <details key={s.package}>
            <summary>{s.name} {s.deprecated && "(deprecated)"}</summary>
            <p className="note">{s.group} · {s.version} · {s.width} × {s.height}</p>
            <p className="note">{s.dependencies.join(", ")}</p>
            <button className="btn small" type="button" disabled={disabled || (double && patch.kind === "split")}
              onClick={() => change(patch)}>Use {FRAME_STYLE_NAMES[patch.style!]} {patch.kind ?? ""}</button>
          </details>;
        })}
        {fontMatches.slice(0, shown).map((path, i) => <div key={i} className="note">{path}</div>)}
        {Math.max(matches.length, fontMatches.length) > shown &&
          <button type="button" className="btn small" onClick={() => setShown(shown + 20)}>Show more</button>}
      </div>
      <button type="button" className="btn small" onClick={() => void action(async () => {
        setCatalog(undefined);
        localStorage.removeItem(catalogKey);
      })}>Forget catalog</button>
    </>}
  </details>;
}
