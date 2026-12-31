import { useEffect, useMemo, useRef, useState } from "react";
import { request } from "../api";
import type { FaceDesign } from "../card-render";
import { Picker } from "./Picker";

type Style = { options?: Record<string, string[]>; name: string; group: string; width: string; height: string; version: string };
type Catalog = { enabled: boolean; styles: Record<string, Style> };
type Side = "front" | "back";
type Draft = {
  front: FaceDesign; back: FaceDesign | null; rarity: string; artist: string;
  collectorNumber: string; setCode: string; importedPicture?: boolean;
};
type Art = { data: string | null };
type Images = Record<Side, Art>;

// The snapshot identity includes every input to the renderer. A late response can never
// become the picture of another edit, another face or a different card.
export function useMseRenderer(draft: Draft, arts: Images, setName: string, ready: boolean) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const snapshot = useMemo(() => ({ draft, arts, setName, ready }), [draft, arts, setName, ready]);
  const [result, setResult] = useState<{ source: typeof snapshot; pictures: Partial<Record<Side, string>> }>();
  const sequence = useRef(0);
  const active = !draft.importedPicture && !!(draft.front.mseStyle || draft.back?.mseStyle);
  const pictures = result?.source === snapshot ? result.pictures : undefined;
  useEffect(() => {
    let current = true;
    void request<Catalog>("/api/mse/styles", { cache: "no-store" })
      .then(data => { if (current) setCatalog(data); })
      .catch(() => { if (current) setCatalog(undefined); });
    return () => { current = false; };
  }, [attempt]);
  useEffect(() => {
    setError("");
    return () => { sequence.current++; };
  }, [snapshot]);
  const render = async () => {
    const token = ++sequence.current;
    setError("");
    const rendered: Partial<Record<Side, string>> = {};
    try {
      for (const side of ["front", "back"] as const) {
        const face = draft[side];
        if (!face?.mseStyle || token !== sequence.current) continue;
        setProgress("Rendering " + side + "…");
        const { split, art: _place, mseStyle, mseOptions, ...fields } = face;
        const second = face.kind === "split" && split ? { ...split, art: arts.back.data } : null;
        const response = await request<{ picture: string }>("/api/mse/render", {
          method: "POST", body: JSON.stringify({
            style: mseStyle, options: mseOptions, setCode: draft.setCode, setName, number: draft.collectorNumber,
            rarity: draft.rarity, artist: draft.artist, face: { ...fields, art: arts[side].data }, second,
          }),
        });
        if (!response.picture?.startsWith("data:image/png;base64,")) throw new Error("MSE returned no picture.");
        rendered[side] = response.picture;
      }
      if (token === sequence.current) setResult({ source: snapshot, pictures: rendered });
    } catch (reason) {
      if (token === sequence.current) setError(reason instanceof Error ? reason.message : "Could not render.");
    } finally { setProgress(""); }
  };
  return { catalog, reload: () => setAttempt(n => n + 1), render, error, progress, active, pictures, ready };
}

export function MseRenderer({ engine, face, change, disabled }: {
  engine: ReturnType<typeof useMseRenderer>; face: FaceDesign;
  change: (patch: Partial<FaceDesign>) => void; disabled: boolean;
}) {
  const { catalog, active, progress, pictures, error } = engine;
  const styles = catalog?.styles ?? {};
  if (!catalog?.enabled && !active) return null;
  const selected = face.mseStyle ?? "";
  const options = Object.entries(styles).map(([value, item]) => ({
    value, label: item.name, detail: value + " · " + item.width + " × " + item.height, group: item.group.split("/")[1] || "Magic",
  })).sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
  const offline = !options.length;
  if (selected && !styles[selected]) options.unshift({ value: selected, label: "Unavailable · " + selected, detail: "", group: "" });
  return <>
    <div className="prow"><label htmlFor="cm-mse">MSE template</label>
      <Picker id="cm-mse" label="MSE template" value={selected} options={[{ value: "", label: "Kartotek layout" }, ...options]}
        disabled={disabled || !!progress} onChange={value => change({ mseStyle: value || undefined, mseOptions: undefined })} />
    </div>
    {selected && (Object.keys(styles[selected]?.options ?? {}).length > 0 || face.mseOptions) && <details>
      <summary>Template options</summary>
      {Object.entries(styles[selected]?.options ?? {}).map(([name, values], i) =>
        <div className="prow" key={name}>
          <label htmlFor={"cm-mse-opt-" + i}>{name}</label>
          <Picker id={"cm-mse-opt-" + i} label={name} value={face.mseOptions?.[name] ?? ""}
            options={[{ value: "", label: "Template default" }, ...values.map(value => ({ value, label: value }))]}
            disabled={disabled || !!progress} onChange={value => {
              const next = { ...face.mseOptions };
              if (value) next[name] = value;
              else delete next[name];
              change({ mseOptions: next });
            }} />
        </div>)}
      <button className="btn small" type="button" disabled={disabled} onClick={() => change({ mseOptions: undefined })}>Reset template options</button>
    </details>}
    {offline && <p className="note">Renderer offline or starting. <button type="button" className="btn small" onClick={engine.reload}>Refresh</button></p>}
    {active && <>
      {selected && <p className="note">MSE uses the installed template’s fonts, frame and art placement. Use Split card to supply two sets of fields on one sheet.</p>}
      <div className="btnrow">
        <button type="button" className="btn primary" disabled={!!progress || !engine.ready || offline || disabled}
          onClick={engine.render}>{progress || "Render with MSE"}</button>
        <span role="status" className="note">{pictures ? "Rendered" : "Render after editing to save."}</span>
      </div>
      {error && <p role="alert" className="note">{error}</p>}
    </>}
  </>;
}
