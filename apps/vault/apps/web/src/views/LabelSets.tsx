// ---------- label sets: labels made by hand, with every part placed, changed or turned off as you like ----------
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { request } from "../api";
import { loadCardFonts } from "../card-fonts";
import { rowMenu } from "../components/ContextMenu";
import { confirmDialog, customDialog, dialog } from "../components/Dialog";
import { choices, type Choice, Picker } from "../components/Picker";
import { isApp } from "../android/platform";
import { setKept, useKept } from "../kept";
import { autoDesign, DEFAULT_LABELS, type LabelFit, labelSize, typedLabels } from "../label-cards";
import {
  drawDesign, itemId, LABEL_FONTS, type LabelDesign, type LabelImage, type LabelItem, type LabelShape, type LabelText, type LabelTurn, loadPictures, MAX_ITEMS, pictureItem, type Pictures, shapeItem, textItem,
} from "../label-design";
import { addSetLabels, deleteLabel, deleteLabelSet, type LabelKind, type LabelSet, loadLabelSets, loadSetLabels, loadSetSolids, makeLabelSet, renameLabelSet, saveLabel, type SetLabel, useLabelSheet } from "../label-store";
import { useApp } from "../store";
import { openLabelSet } from "./forge-labels";
import { choosePicture, LabelPreview, roundMm, useLabelSettings } from "./label-parts";
import { NumberField } from "./print-sheet";
import { SolidSet } from "./solid-sets";

export type LabelUndo = { undo: boolean; redo: boolean; run: (command: string) => void };
type Working = { id: string; name: string; design: LabelDesign };
const ALIGN: Choice[] = choices([["left", "Left"], ["center", "Center"], ["right", "Right"]]);
const VALIGN: Choice[] = choices([["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]]);
const FLOW: Choice[] = choices([["wrap", "Wrapped lines"], ["line", "One line"], ["list", "List, one entry a line"]]);
const TURN: Choice[] = choices([["0", "None"], ["90", "90°"], ["180", "180°"], ["270", "270°"]]);
const CROP: Choice[] = choices([["art", "Only the art"], ["card", "The whole card"]]);
const PICTURE_FIT: Choice[] = choices([["cover", "Fill the space"], ["contain", "Show all of it"]]);
const SIZES: Choice[] = choices([["sleeved upright", "Sleeved cards, upright"], ["sleeved sideways", "Sleeved cards, sideways"], ["toploader upright", "Toploaders, upright"], ["toploader sideways", "Toploaders, sideways"], ["custom", "Custom size"]]);
const sizeOf = (choice: string, rise: number) => {
  const [fit, direction] = choice.split(" ") as [LabelFit, "upright" | "sideways"];
  return labelSize({ ...DEFAULT_LABELS, fit, direction, rise });
};

/** A set symbol from the sets of the card database. */
function SymbolPick({ onPick }: { onPick: (set: { code: string; name: string }) => void }) {
  const [term, setTerm] = useState("");
  const [sets, setSets] = useState<Array<{ code: string; name: string; symbolUrl: string }> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      request<Array<{ code: string; name: string; symbolUrl: string }>>(`/api/sets/symbols?q=${encodeURIComponent(term.trim())}`).then(setSets)
        .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load the set symbols."));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [term]);
  return (
    <div className="symsets">
      <input autoFocus value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Find a set by name or code" aria-label="Find a set" />
      {error && <p className="note err">{error}</p>}
      {sets?.length === 0 && <p className="note">No set symbols found. Updating the card database loads them.</p>}
      <div className="symsetgrid" role="list">
        {sets?.map((set) => (
          <button key={set.code} type="button" className="symset" title={`${set.name} (${set.code.toUpperCase()})`} onClick={() => onPick(set)}>
            <img src={set.symbolUrl} alt="" loading="lazy" /><span>{set.name}</span><span className="sub">{set.code.toUpperCase()}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- the label on the work area ----------
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Handle = typeof HANDLES[number] | "move";
const LEAST = 1;

function Stage({ design, selected, disabled, select, change, onKey }: {
  design: LabelDesign; selected: string | null; disabled: boolean; select: (id: string | null) => void;
  /** `first` is set at the start of a drag, so the whole drag is undone at once. */
  change: (item: LabelItem, first: boolean) => void; onKey: (event: KeyboardEvent) => void;
}) {
  const space = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(4);
  const [pictures, setPictures] = useState<Pictures>(new Map());
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const drag = useRef<{ handle: Handle; x: number; y: number; item: LabelItem; moved: boolean } | null>(null);
  const { width, height } = design;
  useLayoutEffect(() => {
    const element = space.current;
    if (!element) return;
    const measure = () => setScale(Math.max(1, Math.min((element.clientWidth - 40) / width, (element.clientHeight - 40) / height, 12)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, [width, height]);
  // pictures load once and stay while the label is changed
  const wanted = JSON.stringify(design.items.map((item) => (item.type === "picture" ? [item.id, item.on, item.picture?.kind, item.picture?.id, item.crop] : item.type === "text" ? item.font : "")));
  useEffect(() => {
    let live = true;
    void loadPictures(design).then((next) => { if (live) setPictures(next); });
    return () => { live = false; };
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => holder.current?.replaceChildren(drawDesign(design, scale * Math.min(3, window.devicePixelRatio || 1), 0, pictures)));
    return () => window.cancelAnimationFrame(frame);
  }, [design, scale, pictures]);

  const start = (event: ReactPointerEvent, item: LabelItem, handle: Handle) => {
    event.stopPropagation();
    select(item.id);
    if (disabled || event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = { handle, x: event.clientX, y: event.clientY, item, moved: false };
  };
  const move = (event: ReactPointerEvent) => {
    const now = drag.current;
    if (!now) return;
    const dx = (event.clientX - now.x) / scale, dy = (event.clientY - now.y) / scale;
    if (!now.moved && Math.hypot(dx, dy) * scale < 3) return;
    const { item, handle } = now;
    const place = { x: item.x, y: item.y, width: item.width, height: item.height };
    const half = (value: number) => Math.round(value * 2) / 2;
    /** Snaps to the edges and the middle of the label; Alt turns it off. */
    const near = (value: number, marks: number[]) => (event.altKey ? null : marks.find((mark) => Math.abs(mark - value) * scale < 6) ?? null);
    let x: number | null = null, y: number | null = null;
    if (handle === "move") {
      place.x = half(item.x + dx);
      place.y = half(item.y + dy);
      for (const [part, to] of [[0, 0], [0.5, width / 2], [1, width]] as const) if (x === null && near(place.x + place.width * part, [to]) !== null) { x = to; place.x = to - place.width * part; }
      for (const [part, to] of [[0, 0], [0.5, height / 2], [1, height]] as const) if (y === null && near(place.y + place.height * part, [to]) !== null) { y = to; place.y = to - place.height * part; }
    } else {
      const right = item.x + item.width, bottom = item.y + item.height;
      if (handle.includes("w")) { x = near(item.x + dx, [0, width / 2]); place.x = Math.min(x ?? half(item.x + dx), right - LEAST); place.width = right - place.x; }
      if (handle.includes("e")) { x = near(right + dx, [width / 2, width]); place.width = Math.max(LEAST, (x ?? half(right + dx)) - item.x); }
      if (handle.includes("n")) { y = near(item.y + dy, [0, height / 2]); place.y = Math.min(y ?? half(item.y + dy), bottom - LEAST); place.height = bottom - place.y; }
      if (handle.includes("s")) { y = near(bottom + dy, [height / 2, height]); place.height = Math.max(LEAST, (y ?? half(bottom + dy)) - item.y); }
    }
    setGuides({ x, y });
    change({ ...item, ...place }, !now.moved);
    now.moved = true;
  };
  const end = () => { drag.current = null; setGuides({ x: null, y: null }); };
  const px = (value: number) => `${value * scale}px`;
  return (
    <div className="labelspace" ref={space} tabIndex={0} aria-label="Label" onKeyDown={onKey} onPointerDown={() => select(null)}>
      <div className="labelstage" style={{ width: px(width), height: px(height) }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div ref={holder} className="labelpaint" />
        {design.items.map((item) => item.on && (
          <div key={item.id} data-part={item.name} className={item.id === selected ? "labelpart on" : "labelpart"} style={{ left: px(item.x), top: px(item.y), width: px(item.width), height: px(item.height) }}
            onPointerDown={(event) => { event.currentTarget.closest<HTMLElement>(".labelspace")?.focus({ preventScroll: true }); start(event, item, "move"); }}>
            {item.id === selected && !disabled && HANDLES.map((handle) => <i key={handle} className={`labelhandle ${handle}`} onPointerDown={(event) => start(event, item, handle)} />)}
          </div>
        ))}
        {guides.x !== null && <span className="labelguide" style={{ left: px(guides.x), top: 0, bottom: 0 }} />}
        {guides.y !== null && <span className="labelguide" style={{ top: px(guides.y), left: 0, right: 0 }} />}
      </div>
    </div>
  );
}

// ---------- the fields of the chosen part ----------
function Color({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return <div className="prow"><label htmlFor={id}>{label}</label><input id={id} type="color" value={value} onChange={(event) => onChange(event.target.value)} /></div>;
}
function Slider({ id, label, value, min, max, step, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return <div className="prow"><label htmlFor={id}>{label}</label><input id={id} type="range" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} /></div>;
}

function PartFields({ item, change, pickPicture, textBox }: { item: LabelItem; change: (item: LabelItem) => void; pickPicture: (item: LabelImage) => void; textBox: RefObject<HTMLTextAreaElement | null> }) {
  const mm = (key: "x" | "y" | "width" | "height", label: string, min: number) => (
    <NumberField label={label} value={roundMm(item[key])} min={min} max={500} unit="mm" onChange={(value) => change({ ...item, [key]: value })} />
  );
  const text = (next: Partial<LabelText>) => change({ ...item as LabelText, ...next });
  const picture = (next: Partial<LabelImage>) => change({ ...item as LabelImage, ...next });
  const shape = (next: Partial<LabelShape>) => change({ ...item as LabelShape, ...next });
  return <>
    <div className="prow"><label htmlFor="li-name">Part name</label><input id="li-name" value={item.name} maxLength={80} onChange={(event) => change({ ...item, name: event.target.value })} /></div>
    {item.type === "text" && <>
      <div className="prow top"><label htmlFor="li-text">Text</label><textarea id="li-text" ref={textBox} rows={item.flow === "line" ? 2 : 4} value={item.text} onChange={(event) => text({ text: event.target.value })} /></div>
      <div className="prow"><label htmlFor="li-font">Font</label><Picker id="li-font" label="Font" value={item.font} options={choices(LABEL_FONTS)} onChange={(font) => text({ font: font as LabelText["font"] })} /></div>
      <NumberField label="Letter height" value={roundMm(item.size)} min={0.5} max={100} unit="mm" onChange={(size) => text({ size })} />
      <NumberField label="Shrink down to" value={roundMm(item.least)} min={0.5} max={100} unit="mm" onChange={(least) => text({ least })} />
      <div className="btnrow">
        <label className="ck"><input type="checkbox" checked={item.bold} onChange={(event) => text({ bold: event.target.checked })} /> Bold</label>
        <label className="ck"><input type="checkbox" checked={item.italic} onChange={(event) => text({ italic: event.target.checked })} /> Italic</label>
      </div>
      <Color id="li-color" label="Color" value={item.color} onChange={(color) => text({ color })} />
      <div className="prow"><label htmlFor="li-flow">Lines</label><Picker id="li-flow" label="Lines" value={item.flow} options={FLOW} onChange={(flow) => text({ flow: flow as LabelText["flow"] })} /></div>
      {item.flow === "list" && <NumberField label="Columns" value={item.columns} min={1} max={4} step={1} unit="" onChange={(columns) => text({ columns: Math.round(columns) })} />}
      <div className="prow"><label htmlFor="li-align">Side</label><Picker id="li-align" label="Side" value={item.align} options={ALIGN} onChange={(align) => text({ align: align as LabelText["align"] })} /></div>
      {item.flow !== "list" && <div className="prow"><label htmlFor="li-valign">Height in its space</label><Picker id="li-valign" label="Height in its space" value={item.valign} options={VALIGN} onChange={(valign) => text({ valign: valign as LabelText["valign"] })} /></div>}
    </>}
    {item.type === "picture" && <>
      <div className="btnrow"><button type="button" className="btn small" onClick={() => pickPicture(item)}>{item.picture ? "Change picture..." : "Choose picture..."}</button><span className="sub">{item.picture?.name}</span></div>
      {item.picture?.kind === "card" && <div className="prow"><label htmlFor="li-crop">Show</label><Picker id="li-crop" label="Show" value={item.crop} options={CROP} onChange={(crop) => picture({ crop: crop as LabelImage["crop"], fit: crop === "card" ? "contain" : "cover" })} /></div>}
      <div className="prow"><label htmlFor="li-fit">Fit</label><Picker id="li-fit" label="Fit" value={item.fit} options={PICTURE_FIT} onChange={(fit) => picture({ fit: fit as LabelImage["fit"] })} /></div>
      {item.fit === "cover" && <>
        <Slider id="li-zoom" label="Zoom" value={item.zoom} min={1} max={5} step={0.05} onChange={(zoom) => picture({ zoom })} />
        <Slider id="li-fx" label="Left to right" value={item.focusX} min={0} max={1} step={0.01} onChange={(focusX) => picture({ focusX })} />
        <Slider id="li-fy" label="Top to bottom" value={item.focusY} min={0} max={1} step={0.01} onChange={(focusY) => picture({ focusY })} />
      </>}
      {item.picture?.kind === "set" && <Color id="li-tint" label="Color" value={item.tint ?? "#000000"} onChange={(tint) => picture({ tint })} />}
    </>}
    {item.type === "shape" && <>
      <label className="ck"><input type="checkbox" checked={item.fill !== null} onChange={(event) => shape({ fill: event.target.checked ? "#4a2e19" : null })} /> Filled</label>
      {item.fill !== null && <Color id="li-fill" label="Fill color" value={item.fill} onChange={(fill) => shape({ fill })} />}
      <Slider id="li-opacity" label="Opacity" value={item.opacity} min={0} max={100} step={1} onChange={(opacity) => shape({ opacity })} />
      <NumberField label="Border" value={roundMm(item.border)} min={0} max={20} step={0.1} unit="mm" onChange={(border) => shape({ border })} />
      {item.border > 0 && <Color id="li-border" label="Border color" value={item.borderColor} onChange={(borderColor) => shape({ borderColor })} />}
      <NumberField label="Round corners" value={roundMm(item.round)} min={0} max={100} unit="mm" onChange={(round) => shape({ round })} />
    </>}
    {mm("x", "From the left", -500)}{mm("y", "From the top", -500)}{mm("width", "Width", LEAST)}{mm("height", "Height", 0.2)}
    <div className="prow"><label htmlFor="li-turn">Turned</label><Picker id="li-turn" label="Turned" value={String(item.turn)} options={TURN} onChange={(turn) => change({ ...item, turn: Number(turn) as LabelTurn })} /></div>
  </>;
}

// ---------- the page ----------
const STEPS = 100;
export function LabelSets({ undo }: { undo: (state: LabelUndo | null) => void }) {
  const store = useApp();
  const sheet = useLabelSheet();
  const [settings] = useLabelSettings();
  const [sets, setSets] = useState<LabelSet[] | null>(null);
  const [setId, setSetId] = useKept<string | null>("labels:set", null);
  const [labelId, setLabelId] = useKept<string | null>("labels:label", null);
  const [labels, setLabels] = useState<SetLabel[] | null>(null);
  const [working, setWorking] = useState<Working | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<"saved" | "waiting" | "failed">("saved");
  const [error, setError] = useState("");
  const [past, setPast] = useState<Working[]>([]);
  const [future, setFuture] = useState<Working[]>([]);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const set = sets?.find((item) => item.id === setId) ?? null;
  const kind = set?.kind;
  const editable = !!set?.canEdit;
  const live = useRef({ working, past, future, editable });
  live.current = { working, past, future, editable };

  // ---------- saving: every change is saved a moment later ----------
  const unsaved = useRef<Working | null>(null);
  const timer = useRef(0);
  const busy = useRef<Promise<void>>(Promise.resolve());
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    busy.current = busy.current.then(async () => {
      const next = unsaved.current;
      if (!next) return;
      unsaved.current = null;
      try {
        await saveLabel(next.id, { name: next.name.trim() || "Label", design: next.design });
        if (!unsaved.current) setStatus("saved");
      } catch (reason) {
        // kept for the next try, unless there is a newer change
        unsaved.current ??= next;
        setStatus("failed");
        store.fail(reason, "Could not save the label.");
      }
    });
    return busy.current;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (unsaved.current) { void flush(); event.preventDefault(); event.returnValue = true; } };
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); void flush(); };
  }, [flush]);

  const show = (next: Working) => {
    setWorking(next);
    setLabels((list) => list?.map((label) => (label.id === next.id ? { ...label, name: next.name, design: next.design } : label)) ?? null);
    unsaved.current = next;
    setStatus("waiting");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 700);
  };
  const last = useRef({ what: "", at: 0 });
  /** Applies a change. Changes to the same field that follow quickly are undone together. */
  const apply = (next: Partial<Working>, what: string, step?: boolean) => {
    const now = live.current.working;
    if (!now || !live.current.editable) return;
    const fresh = step ?? (last.current.what !== what || Date.now() - last.current.at > 900);
    last.current = { what, at: Date.now() };
    if (fresh) setPast((list) => [...list.slice(-(STEPS - 1)), now]);
    setFuture([]);
    show({ ...now, ...next });
  };
  const setItems = (items: LabelItem[], what: string, step?: boolean) => { const now = live.current.working; if (now) apply({ design: { ...now.design, items } }, what, step); };
  const changeItem = (item: LabelItem, what = `${item.id}`, step?: boolean) => { const now = live.current.working; if (now) setItems(now.design.items.map((old) => (old.id === item.id ? item : old)), what, step); };
  const travel = useCallback((command: string) => {
    const { working: now, past: back, future: ahead } = live.current;
    const from = command === "undo" ? back : ahead;
    const next = from[from.length - 1];
    if (!now || !next) return;
    last.current = { what: "", at: 0 };
    if (command === "undo") { setPast(back.slice(0, -1)); setFuture([...ahead, now]); } else { setFuture(ahead.slice(0, -1)); setPast([...back, now]); }
    show(next);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const canUndo = past.length > 0, canRedo = future.length > 0;
  useEffect(() => undo({ undo: canUndo, redo: canRedo, run: travel }), [undo, canUndo, canRedo, travel]);
  useEffect(() => () => undo(null), [undo]);

  // ---------- loading ----------
  const reloadSets = useCallback(async () => {
    try {
      const list = await loadLabelSets();
      setSets(list);
      setError("");
      return list;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load the label sets.");
      return null;
    }
  }, []);
  useEffect(() => { void loadCardFonts(); void reloadSets().then((list) => {
    if (list) setSetId((now) => (list.some((item) => item.id === now) ? now : (list.find((item) => item.canEdit) ?? list[0])?.id ?? null));
  }); }, [reloadSets, setSetId]);
  const open = (label: SetLabel | null) => {
    void flush();
    setPast([]);
    setFuture([]);
    setSelected(null);
    setLabelId(label?.id ?? null);
    setWorking(label && { id: label.id, name: label.name, design: label.design });
  };
  const wantedLabel = useRef(labelId);
  wantedLabel.current = labelId;
  useEffect(() => {
    let current = true;
    setLabels(null);
    setWorking(null);
    // a 3D set loads its own labels
    if (!setId || kind !== "paper") return;
    // a change still on its way is in the list that comes back
    void flush().then(() => loadSetLabels(setId)).then((list) => {
      if (!current) return;
      setLabels(list);
      open(list.find((label) => label.id === wantedLabel.current) ?? list[0] ?? null);
    }).catch((reason: unknown) => { if (current) setError(reason instanceof Error ? reason.message : "Could not load the labels."); });
    return () => { current = false; };
  }, [setId, kind, flush]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- sets ----------
  const newSet = () => dialog("New label set", [["name", "Name", ""], ...(isApp() ? [] : [["kind", "Labels for", "paper", "select", [["paper", "Paper"], ["3d", "3D printing"]]] as [string, string, string, "select", Array<[string, string]>]])], async (values) => {
    const name = String(values.name);
    if (!name) { store.flash("Give the label set a name", "err"); return false; }
    try {
      const type: LabelKind = values.kind === "3d" ? "3d" : "paper";
      const made = await makeLabelSet(name, type);
      if (type === "3d") {
        // its first label is made in the editor
        setKept("labels:label", null);
        setKept("labels:set", made.id);
        return void openLabelSet(store, made.id, { make: "label" });
      }
      const [first] = await addSetLabels(made.id, [blank()]);
      await reloadSets();
      setLabelId(first!.id);
      setSetId(made.id);
    } catch (reason) {
      store.fail(reason, "Could not make the label set.");
      return false;
    }
  }, "Create set");
  const renameSet = (item: LabelSet) => dialog("Rename label set", [["name", "Name", item.name]], async (values) => {
    try {
      await renameLabelSet(item.id, String(values.name));
      await reloadSets();
    } catch (reason) {
      store.fail(reason, "Could not rename the label set.");
      return false;
    }
  }, "Rename");
  const removeSet = async (item: LabelSet) => {
    if (!await confirmDialog("Delete label set", `Delete ${item.name} and its ${item.labelCount} ${item.labelCount === 1 ? "label" : "labels"}? They also leave every print sheet.`, "Delete set")) return;
    try {
      if (item.id === setId) unsaved.current = null;
      await deleteLabelSet(item.id);
      const list = await reloadSets();
      if (item.id === setId) setSetId((list?.find((other) => other.canEdit) ?? list?.[0])?.id ?? null);
      store.flash(`${item.name} deleted`);
    } catch (reason) {
      store.fail(reason, "Could not delete the label set.");
    }
  };
  const setMenu = (item: LabelSet) => rowMenu(store, item.name, () => [
    item.labelCount > 0 && { label: "Add all to the print sheet", run: () => void flush().then(async () => {
      if (item.kind === "3d") sheet.add((await loadSetSolids(item.id)).map(({ id, name, design }) => ({ kind: "3d", labelId: id, setId: item.id, name, design })));
      else sheet.add((await loadSetLabels(item.id)).map(({ id, name, design }) => ({ labelId: id, setId: item.id, name, design })));
    }).catch((reason: unknown) => store.fail(reason, "Could not load the labels.")) },
    item.canEdit && { label: "Rename...", run: () => renameSet(item) },
    item.canEdit && { label: "Delete...", run: () => void removeSet(item) },
  ]);

  // ---------- labels ----------
  /** A new label looks like an automatic one, ready to be changed. */
  const blank = (): { name: string; design: LabelDesign } => ({ name: "New label", design: autoDesign(typedLabels("000 | New label")[0]!, { ...settings, art: "none", edits: {}, pictures: {}, parts: DEFAULT_LABELS.parts }, null) });
  const addLabel = async (label: { name: string; design: LabelDesign }) => {
    if (!set) return;
    try {
      await flush();
      const [added] = await addSetLabels(set.id, [label]);
      setLabels((list) => [...list ?? [], added!]);
      open(added!);
      void reloadSets();
    } catch (reason) {
      store.fail(reason, "Could not add the label.");
    }
  };
  const duplicate = (label: { name: string; design: LabelDesign }) => addLabel({ name: `${label.name} copy`.slice(0, 160), design: { ...label.design, items: label.design.items.map((item) => ({ ...item, id: itemId() })) } });
  const removeLabel = async (label: { id: string; name: string }) => {
    if (!await confirmDialog("Delete label", `Delete ${label.name}? It also leaves every print sheet.`, "Delete")) return;
    try {
      if (unsaved.current?.id === label.id) unsaved.current = null;
      await busy.current;
      await deleteLabel(label.id);
      const rest = (labels ?? []).filter((item) => item.id !== label.id);
      const at = (labels ?? []).findIndex((item) => item.id === label.id);
      setLabels(rest);
      if (working?.id === label.id) open(rest[Math.min(at, rest.length - 1)] ?? null);
      void reloadSets();
    } catch (reason) {
      store.fail(reason, "Could not delete the label.");
    }
  };
  const toSheet = (label: { id: string; name: string; design: LabelDesign }) => { void flush(); sheet.add([{ labelId: label.id, setId: set!.id, name: label.name, design: label.design }]); };
  const labelMenu = (label: SetLabel) => rowMenu(store, label.name, () => [
    { label: "Add to print sheet", run: () => toSheet(label) },
    editable && { label: "Duplicate", run: () => void duplicate(label) },
    editable && { label: "Delete...", run: () => void removeLabel(label) },
  ]);

  // ---------- parts ----------
  const design = working?.design;
  const item = design?.items.find((part) => part.id === selected) ?? null;
  const addItem = (part: LabelItem) => {
    if (!design) return;
    if (design.items.length >= MAX_ITEMS) return store.flash(`A label holds up to ${MAX_ITEMS} parts`, "err");
    setItems([...design.items, part], "add", true);
    setSelected(part.id);
  };
  const removeItem = (id: string) => { if (design) { setItems(design.items.filter((part) => part.id !== id), "remove", true); setSelected(null); } };
  const pickPicture = (part: LabelImage) => choosePicture(store, "Picture for this part", [], (picture) => {
    const now = live.current.working?.design.items.find((old) => old.id === part.id);
    if (now?.type === "picture") changeItem({ ...now, picture, tint: null, ...(now.picture?.kind === "set" ? { fit: "cover" } : {}) }, "picture", true);
  });
  const addPicture = () => choosePicture(store, "Add a picture", [], (picture) => addItem(pictureItem({ picture, name: picture.name || "Picture", x: 4, y: 40, width: Math.max(10, (design?.width ?? 40) - 8), height: 40 })));
  const addSymbol = () => customDialog("Add a set symbol", (close) => (
    <SymbolPick onPick={(symbol) => {
      close();
      addItem(pictureItem({ picture: { kind: "set", id: symbol.code, name: symbol.name }, name: `${symbol.name} symbol`.slice(0, 80), x: Math.max(0, (design?.width ?? 40) - 18), y: 12, width: 14, height: 14, fit: "contain", tint: "#1c1712" }));
    }} />
  ), 620, "Cancel");
  /** Moves a part in front of or behind its neighbor; the list shows the front one first. */
  const order = (id: string, by: 1 | -1) => {
    if (!design) return;
    const items = [...design.items];
    const at = items.findIndex((part) => part.id === id);
    if (!items[at + by]) return;
    [items[at], items[at + by]] = [items[at + by]!, items[at]!];
    setItems(items, "order", true);
  };
  const onKey = (event: KeyboardEvent) => {
    const keys = event.ctrlKey || event.metaKey;
    if (keys && !event.altKey && ["z", "y"].includes(event.key.toLowerCase())) {
      event.preventDefault();
      // the page has the same shortcut
      event.stopPropagation();
      travel(event.key.toLowerCase() === "y" || event.shiftKey ? "redo" : "undo");
      return;
    }
    if (!item || !editable) return;
    const step = event.shiftKey ? 5 : 0.5;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (by) { event.preventDefault(); changeItem({ ...item, x: item.x + by[0]!, y: item.y + by[1]! }, `move ${item.id}`); }
    else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); removeItem(item.id); }
    else if (event.key === "Escape") setSelected(null);
    else if (event.key === "Enter" && item.type === "text") { event.preventDefault(); textBox.current?.focus(); textBox.current?.select(); }
  };
  const sizeChoice = useMemo(() => (design ? SIZES.find(({ value }) => {
    if (value === "custom") return true;
    const size = sizeOf(value, settings.rise);
    return Math.abs(size.width - design.width) < 0.05 && Math.abs(size.height - design.height) < 0.05;
  })!.value : "custom"), [design, settings.rise]);
  /** The parts keep their place on the label, so a band across the whole width still is one. */
  const resize = (size: { width: number; height: number }) => {
    if (!design) return;
    const wide = size.width / design.width, high = size.height / design.height;
    apply({ design: { ...design, ...size, items: design.items.map((part) => ({ ...part, x: part.x * wide, width: part.width * wide, y: part.y * high, height: part.height * high })) } }, "size");
  };

  const list = <>
        <div className="navbar"><button type="button" className="btn small" onClick={newSet}>New label set...</button></div>
        {error && <p role="alert" className="note err pad">{error}</p>}
        {!sets && !error && <p className="note pad" role="status">Loading the label sets</p>}
        {sets?.length === 0 && <p className="note pad">No label sets yet. A label set holds labels you make yourself, for paper or for 3D printing. They stay out of card search.</p>}
        {sets?.map((entry) => (
          <div key={entry.id} role="button" tabIndex={0} className={entry.id === setId ? "navitem colitem active" : "navitem colitem"} {...setMenu(entry)}
            onClick={() => { if (entry.id !== setId) setSetId(entry.id); }} onKeyDown={(event) => { if (event.key === "Enter" && entry.id !== setId) setSetId(entry.id); }}>
            <span className="colline"><span className="nl">{entry.name}</span></span>
            <span className="colline sub"><span className="cnt">{entry.labelCount} {entry.kind === "3d" ? "3D " : ""}{entry.labelCount === 1 ? "label" : "labels"}{entry.canEdit ? "" : `, by ${entry.ownerName}`}</span></span>
          </div>
        ))}
        {set && <div className="navbar labelhead"><b>Labels</b>
          {editable && kind === "paper" && <button type="button" className="btn small" onClick={() => void addLabel(blank())}>New label</button>}
          {editable && <button type="button" className="btn small" onClick={() => renameSet(set)}>Rename set...</button>}
          {editable && <button type="button" className="btn small" onClick={() => void removeSet(set)}>Delete set...</button>}
        </div>}
  </>;
  if (set?.kind === "3d") return <SolidSet key={set.id} set={set} list={list} changed={() => void reloadSets()} />;
  return (
    <div className="makerbody labelstudio">
      <section className="makerlist" aria-label="Label sets">
        {list}
        {set && !labels && !error && <p className="note pad" role="status">Loading the labels</p>}
        {labels?.length === 0 && <p className="note pad">No labels in this set yet</p>}
        <div className="labelthumbs">
          {labels?.map((label) => (
            <button key={label.id} type="button" className={label.id === working?.id ? "labelthumb on" : "labelthumb"} {...labelMenu(label)} onClick={() => { if (label.id !== working?.id) open(label); }}>
              <LabelPreview design={label.design} className="labelsmall" perMm={2} /><span>{label.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="labelwork" aria-label="Label">
        {working && design ? <>
          <div className="btnrow labeltools">
            {editable && <>
              <button type="button" className="btn small" onClick={() => addItem(textItem({ x: 4, y: Math.min(40, design.height / 2), width: Math.max(10, design.width - 8), height: 12 }))}>Add text</button>
              <button type="button" className="btn small" onClick={addPicture}>Add picture...</button>
              <button type="button" className="btn small" onClick={addSymbol}>Add set symbol...</button>
              <button type="button" className="btn small" onClick={() => addItem(shapeItem({ x: 4, y: Math.min(40, design.height / 2), width: Math.max(10, design.width - 8), height: 10 }))}>Add shape</button>
            </>}
            <button type="button" className="btn small primary" onClick={() => toSheet(working)}>Add to print sheet</button>
            {editable && <button type="button" className="btn small" onClick={() => void duplicate(working)}>Duplicate</button>}
            {editable && <button type="button" className="btn small" onClick={() => void removeLabel(working)}>Delete label...</button>}
            <span className="sub" role="status">{!editable ? "" : status === "saved" ? "Saved" : status === "waiting" ? "Saving" : "Not saved"}</span>
            {status === "failed" && <button type="button" className="btn small" onClick={() => void flush()}>Try again</button>}
          </div>
          <Stage design={design} selected={selected} disabled={!editable} select={setSelected} change={(next, first) => changeItem(next, `drag ${next.id}`, first)} onKey={onKey} />
        </> : <div className="empty"><p>{set ? "Choose a label, or make a new one." : "Make a label set to start."}</p></div>}
      </section>

      <section className="makerform" aria-label="Label fields">
        {set && !editable && <p className="note">Made by {set.ownerName || "another account"}. You can print these labels. Only their maker can change them.</p>}
        {working && design && <fieldset className="labelfields" disabled={!editable}>
          <h4>Label</h4>
          <div className="prow"><label htmlFor="ls-name">Name</label><input id="ls-name" value={working.name} maxLength={160} onChange={(event) => apply({ name: event.target.value }, "name")} /></div>
          <div className="prow"><label htmlFor="ls-size">Size</label><Picker id="ls-size" label="Size" value={sizeChoice} options={SIZES} onChange={(value) => { if (value !== "custom") resize(sizeOf(value, settings.rise)); }} /></div>
          <NumberField label="Label width" value={roundMm(design.width)} min={10} max={500} unit="mm" onChange={(width) => resize({ width, height: design.height })} />
          <NumberField label="Label height" value={roundMm(design.height)} min={10} max={500} unit="mm" onChange={(height) => resize({ width: design.width, height })} />
          <Color id="ls-paper" label="Background" value={design.background} onChange={(background) => apply({ design: { ...design, background } }, "background")} />
          <h4>Parts</h4>
          {!design.items.length && <p className="note">No parts. Add text, a picture or a shape above the label.</p>}
          <div className="labellayers">
            {[...design.items].reverse().map((part) => (
              <div key={part.id} className={part.id === selected ? "labellayer on" : "labellayer"}>
                <input type="checkbox" aria-label={`Show ${part.name}`} checked={part.on} onChange={(event) => changeItem({ ...part, on: event.target.checked }, `on ${part.id}`, true)} />
                <button type="button" className="labellayername" aria-pressed={part.id === selected} onClick={() => setSelected(part.id)}>{part.name || "Part"}{part.type === "text" && part.text !== part.name && <span className="sub"> {part.text.slice(0, 40)}</span>}</button>
                <button type="button" className="btn small" aria-label={`Move ${part.name} forward`} title="Forward" onClick={() => order(part.id, 1)}>↑</button>
                <button type="button" className="btn small" aria-label={`Move ${part.name} back`} title="Back" onClick={() => order(part.id, -1)}>↓</button>
                <button type="button" className="btn small" aria-label={`Delete ${part.name}`} title="Delete" onClick={() => removeItem(part.id)}>×</button>
              </div>
            ))}
          </div>
          {item && <><h4>{item.type === "text" ? "Text" : item.type === "picture" ? "Picture" : "Shape"}</h4>
            <PartFields key={item.id} item={item} change={(next) => changeItem(next)} pickPicture={pickPicture} textBox={textBox} />
            <div className="btnrow"><button type="button" className="btn small" onClick={() => addItem({ ...item, id: itemId(), name: `${item.name} copy`.slice(0, 80), x: item.x + 2, y: item.y + 2 })}>Duplicate part</button></div></>}
        </fieldset>}
      </section>
    </div>
  );
}
