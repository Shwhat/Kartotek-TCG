// ---------- the label print sheet: any labels, each as many times as you like ----------
import { useEffect, useMemo, useState } from "react";
import { confirmDialog } from "../components/Dialog";
import { Picker } from "../components/Picker";
import { setKept, useKept } from "../kept";
import { DEFAULT_LABELS, type PrintLabel } from "../label-cards";
import { type LabelKind, type LabelSet, loadLabelSets, loadSetLabels, type SetLabel, type SheetLabel, useLabelSheet } from "../label-store";
import { useApp } from "../store";
import { LabelPages, LabelPreview, LabelSheetForm, PrintLabels, roundMm, useLabelSettings } from "./label-parts";
import { addToSet } from "./LabelsTab";
import { SolidSheet } from "./solid-sets";
import { Quantity } from "./Views";

/** Labels of a set, to add one by one or all at once. */
function FromSets({ add }: { add: (set: string, labels: SetLabel[]) => void }) {
  const store = useApp();
  const [sets, setSets] = useState<LabelSet[]>([]);
  const [chosen, setChosen] = useKept<string>("labels:from-set", "");
  const [labels, setLabels] = useState<SetLabel[]>([]);
  useEffect(() => { void loadLabelSets().then((list) => setSets(list.filter((item) => item.kind === "paper" && item.labelCount))).catch((reason: unknown) => store.fail(reason, "Could not load the label sets.")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const from = sets.some((item) => item.id === chosen) ? chosen : "";
  useEffect(() => {
    let current = true;
    setLabels([]);
    if (from) void loadSetLabels(from).then((list) => { if (current) setLabels(list); }).catch((reason: unknown) => store.fail(reason, "Could not load the labels."));
    return () => { current = false; };
  }, [from]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="labelsort">
      <div className="prow"><label htmlFor="lp-set">Add from a set</label>
        <Picker id="lp-set" label="Add from a set" value={from} options={[{ value: "", label: sets.length ? "Choose a label set" : "No label sets yet" }, ...sets.map((item) => ({ value: item.id, label: item.name }))]} onChange={setChosen} /></div>
      {labels.length > 0 && <>
        <div className="labelpickrow">
          {labels.map((label) => (
            <button key={label.id} type="button" className="labelthumb" aria-label={`Add ${label.name}`} title={`Add ${label.name}`} onClick={() => add(from, [label])}><LabelPreview design={label.design} className="labelsmall" perMm={2} /><span>{label.name}</span></button>
          ))}
        </div>
        <div className="btnrow"><button type="button" className="btn small" onClick={() => add(from, labels)}>Add all {labels.length}</button></div>
      </>}
      <div className="btnrow">
        <button type="button" className="btn small" onClick={() => setKept("labels:tab", "auto")}>Add automatic labels...</button>
        <button type="button" className="btn small" onClick={() => setKept("labels:tab", "sets")}>Make a label...</button>
      </div>
    </div>
  );
}

/** The print sheet has a part for paper and one for 3D printing. */
export function LabelSheet() {
  const { lines } = useLabelSheet();
  const [kind, setKind] = useKept<LabelKind | null>("labels:sheet-kind", null);
  // opens on the part that has labels
  const shown = kind ?? (lines?.length && lines.every((line) => line.kind === "3d") ? "3d" : "paper");
  const count = (of: LabelKind) => (lines ?? []).reduce((sum, line) => sum + (line.kind === of ? line.count : 0), 0);
  return <>
    <div className="seg sheetkinds" role="group" aria-label="Print on">
      {([["paper", "Paper"], ["3d", "3D"]] as const).map(([id, name]) => <button key={id} type="button" className={shown === id ? "on" : ""} aria-pressed={shown === id} onClick={() => setKind(id)}>{name}{count(id) > 0 ? ` (${count(id)})` : ""}</button>)}
    </div>
    {shown === "3d" ? <SolidSheet /> : <PaperSheet />}
  </>;
}

function PaperSheet() {
  const store = useApp();
  const sheet = useLabelSheet();
  const [, set] = useLabelSettings();
  const lines = useMemo(() => sheet.lines?.filter((line): line is SheetLabel => line.kind === "paper"), [sheet.lines]);
  const labels = useMemo(() => (lines ?? []).map((line): PrintLabel => ({ id: line.id, name: line.name, count: line.count, width: line.design.width, height: line.design.height, design: () => Promise.resolve(line.design) })), [lines]);
  const edit = (line: SheetLabel) => {
    if (!line.labelId) return void addToSet(store, () => Promise.resolve([{ name: line.name, design: line.design }]));
    if (line.setId) setKept("labels:set", line.setId);
    setKept("labels:label", line.labelId);
    setKept("labels:tab", "sets");
  };
  const clear = () => void confirmDialog("Clear the print sheet", "Take every label off the print sheet? Your label sets keep their labels.", "Clear").then((yes) => { if (yes) sheet.clear("paper"); });
  return (
    <div className="proxybody">
      <section className="plist" aria-label="Print sheet">
        <FromSets add={(set, list) => sheet.add(list.map(({ id, name, design }) => ({ labelId: id, setId: set, name, design })))} />
        <div className="plines">
          {sheet.error && <p role="alert" className="note err pad">{sheet.error}</p>}
          {!lines && !sheet.error && <p className="note pad" role="status">Loading the print sheet</p>}
          {lines?.length === 0 && <p className="note pad">No labels to print yet. Add labels from a label set, or automatic labels.</p>}
          {lines?.map((line) => (
            <div key={line.id} className="row pline sheetline">
              <LabelPreview design={line.design} className="labelsmall" perMm={2} />
              <div className="rowmain"><b>{line.name}</b><div className="rowmeta">{roundMm(line.design.width)} x {roundMm(line.design.height)} mm</div></div>
              <Quantity value={line.count} name={line.name} max={100} onChange={(count) => (count < 1 ? sheet.remove(line.id) : sheet.set(line.id, { count }))} />
              <button type="button" className="btn small" aria-label={`Edit ${line.name}`} title={line.labelId ? "Open it in its label set" : "Copy it to a label set and change it there"} onClick={() => edit(line)}>Edit...</button>
              <button type="button" className="btn small" aria-label={`Remove ${line.name} from the print sheet`} onClick={() => sheet.remove(line.id)}>Remove</button>
            </div>
          ))}
        </div>
        <div className="pfoot"><span className="sub">{(lines ?? []).reduce((sum, line) => sum + line.count, 0)} to print</span>
          <button type="button" className="btn small" disabled={!lines?.length} onClick={clear}>Clear...</button></div>
      </section>
      <div className="pside">
        <PrintLabels labels={labels} />
        <LabelSheetForm reset={() => set({ sheet: DEFAULT_LABELS.sheet, both: DEFAULT_LABELS.both })} />
        <LabelPages labels={labels} empty="Add labels to see the pages" />
      </div>
    </div>
  );
}
