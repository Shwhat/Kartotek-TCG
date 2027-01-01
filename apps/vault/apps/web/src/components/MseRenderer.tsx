import { useEffect, useMemo, useRef, useState } from "react";
import { request } from "../api";
import type { FaceDesign } from "../card-render";
import { Picker } from "./Picker";

type Style = { preview?: string; options?: Record<string, string[]>; name: string; group: string; width: string; height: string; version: string };
type Catalog = { enabled: boolean; canSync: boolean; syncing: boolean; failed: boolean; styles: Record<string, Style> };
type Side = "front" | "back";
type Draft = {
  front: FaceDesign; back: FaceDesign | null; rarity: string; artist: string;
  collectorNumber: string; setCode: string; importedPicture?: boolean;
};
type Art = { data: string | null };
type Images = Record<Side, Art>;

// The snapshot identity includes every input to the renderer. A late response can never
// become the picture of another edit, another face or a different card.
export function useMseRenderer(draft: Draft, arts: Images, setName: string, ready: boolean, changed: boolean) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const snapshot = useMemo(() => ({ draft, arts, setName, ready }), [draft, arts, setName, ready]);
  const [result, setResult] = useState<{ source: typeof snapshot; pictures: Partial<Record<Side, string>> }>();
  const queue = useRef(Promise.resolve());
  const [retry, setRetry] = useState(0);
  const [syncError, setSyncError] = useState("");
  const active = !draft.importedPicture && !!(draft.front.mseStyle || draft.back?.mseStyle);
  const pictures = result?.source === snapshot ? result.pictures : undefined;
  const available = !!catalog && Object.keys(catalog.styles).length > 0;

  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const data = await request<Catalog>("/api/mse/styles", { cache: "no-store" });
        if (!current) return;
        setCatalog(data);
        setSyncError("");
        if (data.enabled && !Object.keys(data.styles).length) timer = setTimeout(refresh, data.syncing ? 3000 : 20000);
      } catch {
        if (current) setSyncError("Could not load shared templates.");
      }
    };
    void refresh();
    return () => { current = false; clearTimeout(timer); };
  }, [attempt]);

  const reload = () => setAttempt(n => n + 1);
  const sync = async () => {
    try {
      setSyncError("");
      await request("/api/mse/sync", { method: "POST" });
      reload();
    } catch (reason) {
      setSyncError(reason instanceof Error ? reason.message : "Could not add templates.");
    }
  };

  useEffect(() => {
    let current = true;
    setError("");
    setProgress("");
    setResult(undefined);
    if (!active || !changed || !ready || !available) return;
    setProgress("Updating preview…");

    const update = async () => {
      const rendered: Partial<Record<Side, string>> = {};
      try {
        for (const side of ["front", "back"] as const) {
          const face = draft[side];
          if (!face?.mseStyle || !current) continue;
          const { split, art: _place, mseStyle, mseOptions, ...fields } = face;
          const second = face.kind === "split" && split ? { ...split, art: arts.back.data } : null;
          const body = JSON.stringify({
            style: mseStyle, options: mseOptions, setCode: draft.setCode, setName, number: draft.collectorNumber,
            rarity: draft.rarity, artist: draft.artist, face: { ...fields, art: arts[side].data }, second,
          });
          for (let n = 0; current; n++) {
            try {
              const response = await request<{ picture: string }>("/api/mse/render", { method: "POST", body });
              if (!response.picture?.startsWith("data:image/png;base64,")) throw new Error("No preview returned.");
              rendered[side] = response.picture;
              break;
            } catch (reason) {
              if ((reason as { status?: number })?.status !== 429 || n >= 15) throw reason;
              await new Promise(done => setTimeout(done, 1200));
            }
          }
        }
        if (current) setResult({ source: snapshot, pictures: rendered });
      } catch (reason) {
        if (current) setError(reason instanceof Error ? reason.message : "Could not update preview.");
      } finally { if (current) setProgress(""); }
    };
    // Coalesce typing and wait out the previous request without accepting its stale pixels.
    const timer = setTimeout(() => { queue.current = queue.current.then(update); }, 500);
    return () => { current = false; clearTimeout(timer); };
  }, [active, changed, ready, available, snapshot, draft, arts, setName, retry]);

  return { catalog, reload, sync, syncError, retry: () => setRetry(n => n + 1), error, progress, active, pictures };
}

export function MseRenderer({ engine, face, change, disabled }: {
  engine: ReturnType<typeof useMseRenderer>; face: FaceDesign;
  change: (patch: Partial<FaceDesign>) => void; disabled: boolean;
}) {
  const { catalog, active, progress, error, syncError } = engine;
  const styles = catalog?.styles ?? {};
  if (syncError && !catalog) return <p className="note">{syncError} <button className="btn small" type="button" onClick={engine.reload}>Retry</button></p>;
  if (!catalog?.enabled && !active) return null;
  if (catalog?.enabled && !Object.keys(styles).length && !active) return <div className="note">
    {catalog.syncing ? <p role="status">Adding Magic templates for everyone. You can leave this page.</p> : catalog.canSync ? <>
      <p>Add 370 Magic templates for everyone on this server. Kartotek downloads Full Magic Pack from GitHub once, including its fonts, scripts and exporter. Allow several GB of disk space. Only add it if you have permission to use these resources.</p>
      <button className="btn small" type="button" onClick={() => void engine.sync()}>Add Magic templates</button>
    </> : <p>An administrator can add the shared Magic templates here.</p>}
    {catalog.failed && <p role="alert">The download failed. Check the server’s connection and free space, then try again.</p>}
    {syncError && <p role="alert">{syncError}</p>}
  </div>;
  const selected = face.mseStyle ?? "";
  const options = Object.entries(styles).map(([value, item]) => ({
    value, label: item.name, icon: item.preview ? <img src={item.preview} alt="" loading="lazy" width="29" height="38"
      style={{ verticalAlign: "middle", marginRight: 6, objectFit: "contain" }} /> : null, detail: value + " · " + item.width + " × " + item.height, group: item.group.split("/")[1] || "Magic",
  })).sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
  const offline = !options.length;
  if (selected && !styles[selected]) options.unshift({ value: selected, label: "Unavailable · " + selected, detail: "", group: "", icon: null });
  return <>
    <div className="prow"><label htmlFor="cm-mse">MSE template</label>
      <Picker id="cm-mse" label="MSE template" value={selected} options={[{ value: "", label: "Kartotek layout" }, ...options]}
        disabled={disabled} onChange={value => change({ mseStyle: value || undefined, mseOptions: undefined })} />
    </div>
    {selected && (Object.keys(styles[selected]?.options ?? {}).length > 0 || face.mseOptions) && <details>
      <summary>Template options</summary>
      {Object.entries(styles[selected]?.options ?? {}).map(([name, values], i) =>
        <div className="prow" key={name}>
          <label htmlFor={"cm-mse-opt-" + i}>{name}</label>
          <Picker id={"cm-mse-opt-" + i} label={name} value={face.mseOptions?.[name] ?? ""}
            options={[{ value: "", label: "Template default" }, ...values.map(value => ({ value, label: value }))]}
            disabled={disabled} onChange={value => {
              const next = { ...face.mseOptions };
              if (value) next[name] = value;
              else delete next[name];
              change({ mseOptions: next });
            }} />
        </div>)}
      <button className="btn small" type="button" disabled={disabled} onClick={() => change({ mseOptions: undefined })}>Reset template options</button>
    </details>}
    {offline && <p className="note">Templates unavailable. <button type="button" className="btn small" onClick={engine.reload}>Refresh</button></p>}
    {selected && <p className="note">The template sets the fonts, frame and art placement. The preview updates as you edit.</p>}
    {progress && <p role="status" className="note">{progress}</p>}
    {error && <p role="alert" className="note">{error} <button type="button" className="btn small" onClick={engine.retry}>Retry</button></p>}
  </>;
}
