// ---------- 3D label sets on the Labels page: what a set holds, the ways into the editor, and the 3D print sheet ----------
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { isApp } from "../android/platform";
import { downloadBlob } from "../api";
import { rowMenu } from "../components/ContextMenu";
import { confirmDialog, dialog, type Field } from "../components/Dialog";
import { choices, Picker } from "../components/Picker";
import { setKept, useKept } from "../kept";
import { addSolids, type NewSolid, setOfProject, type Solid, type SolidLabel } from "../label-solids";
import { addSetSolid, deleteLabel, type LabelSet, loadLabelSets, loadSetSolids, makeLabelSet, type SheetSolid, useLabelSheet } from "../label-store";
import { type Store, useApp } from "../store";
import { openLabelSet } from "./forge-labels";
import type { Editor } from "./forge-runtime";
import { BEDS, exportSolids, type SolidPrint } from "./solid-export";
import { Quantity } from "./Views";

/** The fields that ask for one of your 3D label sets or a new one, for a dialog. */
export function solidSetFields(sets: LabelSet[], others: Array<[string, string]> = []): Field[] {
  const options: Array<[string, string]> = [...others, ...sets.map((set): [string, string] => [set.id, set.name]), ["", "New 3D label set"]];
  return [
    ...(options.length > 1 ? [["set", "Put them in", options[0]![0], "select", options] as Field] : []),
    ["name", options.length > 1 ? "Name of a new set" : "Name of the new set", options.length > 1 ? "" : "My 3D labels"],
  ];
}
export const ownSolidSets = async () => (await loadLabelSets()).filter((set) => set.canEdit && set.kind === "3d");
/** The set chosen in those fields, made first when it is a new one. Null when a new one has no name. */
export async function chosenSolidSet(store: Store, sets: LabelSet[], values: Record<string, string | boolean>): Promise<LabelSet | null> {
  const known = sets.find((set) => set.id === values.set);
  if (known) return known;
  const name = String(values.name);
  if (!name) { store.flash("Give the new label set a name", "err"); return null; }
  return makeLabelSet(name, "3d");
}

/** Copies labels and dividers of the open project into a 3D label set. */
export async function addProjectLabels(store: Store, editor: Editor) {
  let sets: LabelSet[], contents: Record<string, unknown>;
  try {
    [sets, contents] = await Promise.all([ownSolidSets(), editor.contents()]);
  } catch (reason) {
    return store.fail(reason, "Could not load the label sets.");
  }
  const { project, labels } = setOfProject(contents);
  const open = (contents.tabs as Record<string, { pid?: string }> | undefined)?.[String(contents.active)]?.pid;
  const shown = labels.find((label) => label.pid === open);
  const of = (kind: string) => labels.filter((label) => label.doc.kind === kind);
  const which: Array<[string, string]> = [
    ...(shown ? [["one", `Only ${shown.name}`] as [string, string]] : []),
    ...([["label", "label"], ["divider", "divider"]] as const).flatMap(([kind, word]): Array<[string, string]> => { const { length } = of(kind); return length ? [[kind, `${length === 1 ? "The" : `All ${length}`} ${word}${length === 1 ? "" : "s"}`]] : []; }),
    ["all", "All labels and dividers"],
  ];
  dialog("Add to a 3D label set", [["what", "Add", which[0]![0], "select", which], ...solidSetFields(sets)], async (values) => {
    const chosen = values.what === "all" ? labels : values.what === "one" ? [shown!] : of(String(values.what));
    try {
      const made: NewSolid[] = [];
      for (const { name, doc } of chosen) made.push({ name, design: { doc, picture: await editor.labelPicture(doc).catch(() => "") } });
      const set = await chosenSolidSet(store, sets, values);
      if (!set) return false;
      const ids = await addSolids(set.id, made, project);
      setKept("labels:set", set.id);
      setKept("labels:label", ids[0] ?? null);
      store.flash(`${made.length} ${made.length === 1 ? "design" : "designs"} added to ${set.name}`);
    } catch (reason) {
      store.fail(reason, "Could not add the labels to the set.");
      return false;
    }
  }, "Add", <p className="note">The set gets copies. Later changes in this project do not change them.</p>);
}

export function SolidPicture({ design, className }: { design: Solid; className: string }) {
  return <span className={`${className} solidpic`}>{design.picture ? <img src={design.picture} alt="" /> : <span className="sub">No picture</span>}</span>;
}
const sizeText = ({ doc: { size } }: Solid) => `${size.w} x ${size.h} x ${size.t} mm`;
const kindText = ({ doc }: Solid) => (doc.kind === "divider" ? "Divider" : "Label");

/** A chosen 3D set: its labels, the one that is chosen, and what can be done with it. */
export function SolidSet({ set, list, changed }: { set: LabelSet; list: ReactNode; changed: () => void }) {
  const store = useApp();
  const sheet = useLabelSheet();
  const [labels, setLabels] = useState<SolidLabel[] | null>(null);
  const [error, setError] = useState("");
  const [labelId, setLabelId] = useKept<string | null>("labels:label", null);
  const load = useCallback(() => loadSetSolids(set.id).then((next) => { setLabels(next); setError(""); }, (reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load the labels.")), [set.id]);
  useEffect(() => { void load(); }, [load]);
  // the editor is part of Forge, which the Android app does not have
  const editable = set.canEdit && !isApp();
  const chosen = labels?.find((label) => label.id === labelId) ?? labels?.[0] ?? null;
  const toSheet = (some: SolidLabel[]) => sheet.add(some.map(({ id, name, design }) => ({ kind: "3d", labelId: id, setId: set.id, name, design })));
  const duplicate = async (label: SolidLabel) => {
    try {
      const added = await addSetSolid(set.id, { name: `${label.name} copy`.slice(0, 160), design: label.design });
      await load();
      setLabelId(added.id);
      changed();
    } catch (reason) {
      store.fail(reason, "Could not add the label.");
    }
  };
  const remove = async (label: SolidLabel) => {
    if (!await confirmDialog("Delete label", `Delete ${label.name}? It also leaves every print sheet.`, "Delete")) return;
    try {
      await deleteLabel(label.id);
      await load();
      changed();
    } catch (reason) {
      store.fail(reason, "Could not delete the label.");
    }
  };
  const menu = (label: SolidLabel) => rowMenu(store, label.name, () => [
    editable && { label: "Edit in 3D", run: () => openLabelSet(store, set.id, { label: label.id }) },
    { label: "Add to print sheet", run: () => toSheet([label]) },
    set.canEdit && { label: "Duplicate", run: () => void duplicate(label) },
    set.canEdit && { label: "Delete...", run: () => void remove(label) },
  ]);
  return (
    <div className="makerbody labelstudio">
      <section className="makerlist" aria-label="Label sets">
        {list}
        {error && <p role="alert" className="note err pad">{error}</p>}
        {!labels && !error && <p className="note pad" role="status">Loading the labels</p>}
        {labels?.length === 0 && <p className="note pad">No labels in this set yet</p>}
        <div className="labelthumbs">
          {labels?.map((label) => (
            <button key={label.id} type="button" className={label.id === chosen?.id ? "labelthumb on" : "labelthumb"} {...menu(label)} onClick={() => setLabelId(label.id)}>
              <SolidPicture design={label.design} className="labelsmall" /><span>{label.name}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="labelwork" aria-label="Label">
        <div className="btnrow labeltools">
          {editable && <button type="button" className="btn small" disabled={!labels} onClick={() => openLabelSet(store, set.id, { make: "label" })}>New label</button>}
          {editable && <button type="button" className="btn small" disabled={!labels} onClick={() => openLabelSet(store, set.id, { make: "divider" })}>New divider</button>}
          {editable && chosen && <button type="button" className="btn small primary" onClick={() => openLabelSet(store, set.id, { label: chosen.id })}>Edit in 3D</button>}
          {chosen && <button type="button" className="btn small" onClick={() => toSheet([chosen])}>Add to print sheet</button>}
          {set.canEdit && chosen && <button type="button" className="btn small" onClick={() => void duplicate(chosen)}>Duplicate</button>}
          {set.canEdit && chosen && <button type="button" className="btn small" onClick={() => void remove(chosen)}>Delete label...</button>}
        </div>
        {chosen ? <div className="labelspace"><SolidPicture design={chosen.design} className="solidbig" /></div>
          : <div className="empty"><p>{!labels ? "" : editable ? "Make a label or a divider to start." : "This set has no labels yet."}</p></div>}
      </section>
      <section className="makerform" aria-label="Label fields">
        {!set.canEdit && <p className="note">Made by {set.ownerName || "another account"}. You can print these labels. Only their maker can change them.</p>}
        {chosen && <>
          <h4>{kindText(chosen.design)}</h4>
          <p><b>{chosen.name}</b></p>
          <p className="note">{sizeText(chosen.design)}</p>
          {editable && <p className="note">Edit in 3D opens the whole set in the editor. There you change the size, text, symbols, colors and depth of each label, and save them together.</p>}
        </>}
        {!!labels?.length && <div className="btnrow"><button type="button" className="btn small" onClick={() => toSheet(labels)}>Add all {labels.length} to the print sheet</button></div>}
      </section>
    </div>
  );
}

// ---------- the 3D print sheet ----------
const MODES = choices([["standard", "3MF for any slicer"], ["project", "Bambu Studio project"], ["zip", "ZIP with one STL for each label"]]);
const PLATES = choices([["packed", "As many as fit on a plate"], ["each", "Each on its own plate"]]);

function FromSolidSets({ add }: { add: (set: LabelSet, labels: SolidLabel[]) => void }) {
  const store = useApp();
  const [sets, setSets] = useState<LabelSet[]>([]);
  const [chosen, setChosen] = useKept<string>("labels:from-solids", "");
  const [labels, setLabels] = useState<SolidLabel[]>([]);
  useEffect(() => { void loadLabelSets().then((list) => setSets(list.filter((item) => item.kind === "3d" && item.labelCount))).catch((reason: unknown) => store.fail(reason, "Could not load the label sets.")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const from = sets.find((item) => item.id === chosen);
  const id = from?.id;
  useEffect(() => {
    let current = true;
    setLabels([]);
    if (id) void loadSetSolids(id).then((list) => { if (current) setLabels(list); }).catch((reason: unknown) => store.fail(reason, "Could not load the labels."));
    return () => { current = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="labelsort">
      <div className="prow"><label htmlFor="ps-set">Add from a set</label>
        <Picker id="ps-set" label="Add from a set" value={id ?? ""} options={[{ value: "", label: sets.length ? "Choose a 3D label set" : "No 3D label sets yet" }, ...sets.map((item) => ({ value: item.id, label: item.name }))]} onChange={setChosen} /></div>
      {from && labels.length > 0 && <>
        <div className="labelpickrow">
          {labels.map((label) => (
            <button key={label.id} type="button" className="labelthumb" aria-label={`Add ${label.name}`} title={`Add ${label.name}`} onClick={() => add(from, [label])}><SolidPicture design={label.design} className="labelsmall" /><span>{label.name}</span></button>
          ))}
        </div>
        <div className="btnrow"><button type="button" className="btn small" onClick={() => add(from, labels)}>Add all {labels.length}</button></div>
      </>}
      <div className="btnrow"><button type="button" className="btn small" onClick={() => setKept("labels:tab", "sets")}>Make a 3D label...</button></div>
    </div>
  );
}

export function SolidSheet() {
  const store = useApp();
  const sheet = useLabelSheet();
  const lines = sheet.lines?.filter((line): line is SheetSolid => line.kind === "3d");
  const [print, setPrint] = useKept<SolidPrint>("labels:solid-print", { mode: "standard", plates: "packed", bed: "h2d" });
  const running = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => running.current?.abort(), []);
  const count = (lines ?? []).reduce((sum, line) => sum + line.count, 0);
  const make = async () => {
    const stop = running.current = new AbortController();
    setBusy(true);
    try {
      const file = await exportSolids(store.user.name, lines!, print, stop.signal);
      if (stop.signal.aborted) return;
      downloadBlob(file.name, file.blob);
      store.flash(`${file.name} saved`);
    } catch (reason) {
      if (!stop.signal.aborted) store.fail(reason, "Could not make the print file.");
    } finally {
      if (running.current === stop) setBusy(false);
    }
  };
  const clear = () => void confirmDialog("Clear the 3D print sheet", "Take every 3D label off the print sheet? Your label sets keep their labels.", "Clear").then((yes) => { if (yes) sheet.clear("3d"); });
  return (
    <div className="proxybody">
      <section className="plist" aria-label="3D print sheet">
        <FromSolidSets add={(set, list) => sheet.add(list.map(({ id, name, design }) => ({ kind: "3d", labelId: id, setId: set.id, name, design })))} />
        <div className="plines">
          {sheet.error && <p role="alert" className="note err pad">{sheet.error}</p>}
          {!lines && !sheet.error && <p className="note pad" role="status">Loading the print sheet</p>}
          {lines?.length === 0 && <p className="note pad">No 3D labels to print yet. Add labels from a 3D label set.</p>}
          {lines?.map((line) => (
            <div key={line.id} className="row pline sheetline">
              <SolidPicture design={line.design} className="labelsmall" />
              <div className="rowmain"><b>{line.name}</b><div className="rowmeta">{kindText(line.design)}, {sizeText(line.design)}</div></div>
              <Quantity value={line.count} name={line.name} max={100} onChange={(next) => (next < 1 ? sheet.remove(line.id) : sheet.set(line.id, { count: next }))} />
              <button type="button" className="btn small" aria-label={`Edit ${line.name}`} title="Open it in its label set" onClick={() => { setKept("labels:set", line.setId); setKept("labels:label", line.labelId); setKept("labels:tab", "sets"); }}>Edit...</button>
              <button type="button" className="btn small" aria-label={`Remove ${line.name} from the print sheet`} onClick={() => sheet.remove(line.id)}>Remove</button>
            </div>
          ))}
        </div>
        <div className="pfoot"><span className="sub">{count} to print</span>
          <button type="button" className="btn small" disabled={!lines?.length} onClick={clear}>Clear...</button></div>
      </section>
      <div className="pside">
        <section className="pexport" aria-label="Print 3D labels">
          <h4>3D print <span className="cnt">{count} {count === 1 ? "label" : "labels"}</span></h4>
          <div className="prow"><label htmlFor="ps-mode">File</label><Picker id="ps-mode" label="File" value={print.mode} options={MODES} onChange={(mode) => setPrint((now) => ({ ...now, mode: mode as SolidPrint["mode"] }))} /></div>
          {print.mode !== "zip" && <>
            <div className="prow"><label htmlFor="ps-bed">Printer</label><Picker id="ps-bed" label="Printer" value={print.bed} options={choices(BEDS)} onChange={(bed) => setPrint((now) => ({ ...now, bed }))} /></div>
            <div className="prow"><label htmlFor="ps-plates">Plates</label><Picker id="ps-plates" label="Plates" value={print.plates} options={PLATES} onChange={(plates) => setPrint((now) => ({ ...now, plates: plates as SolidPrint["plates"] }))} /></div>
          </>}
          <div className="btnrow labelart">
            <button type="button" className="btn primary" disabled={busy || !lines?.length || isApp()} onClick={() => void make()}>Export</button>
            {busy && <button type="button" className="btn" onClick={() => { running.current?.abort(); setBusy(false); }}>Stop</button>}
          </div>
          {busy && <p className="note" role="status">Building the labels</p>}
          {isApp() && <p className="note">Open Kartotek in a browser to export 3D labels.</p>}
          {print.mode === "zip" && <p className="note">The name of each file starts with how many to print, such as 3x.</p>}
          <p className="note">Labels from sets with other filament colors keep their colors. The file then lists the colors of all of them, up to 16.</p>
        </section>
      </div>
    </div>
  );
}
