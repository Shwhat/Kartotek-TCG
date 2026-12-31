// ---------- the Labels page: automatic labels, label sets and the print sheet. In Forge, and in Proxies in the Android app. ----------
import { useKept } from "../kept";
import { useLabelSheet } from "../label-store";
import { LabelSets, type LabelUndo } from "./LabelSets";
import { LabelSheet } from "./LabelSheet";
import { LabelsTab } from "./LabelsTab";

type Tab = "auto" | "sets" | "sheet";
const TABS: Array<[Tab, string]> = [["auto", "Automatic labels"], ["sets", "Label sets"], ["sheet", "Print sheet"]];
const nothing = () => undefined;

export function LabelsView({ undo = nothing }: { undo?: (state: LabelUndo | null) => void }) {
  const [tab, setTab] = useKept<Tab>("labels:tab", "auto");
  const { lines } = useLabelSheet();
  const count = (lines ?? []).reduce((sum, line) => sum + line.count, 0);
  return (
    <div className="labelsview">
      <div className="seg" role="tablist" aria-label="Labels">
        {TABS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{name}{id === "sheet" && count > 0 ? ` (${count})` : ""}</button>)}
      </div>
      {tab === "sets" ? <LabelSets undo={undo} /> : tab === "sheet" ? <LabelSheet /> : <LabelsTab />}
    </div>
  );
}
