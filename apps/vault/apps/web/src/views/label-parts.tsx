// ---------- what the parts of the Labels page share: drawn labels, picking a picture, the sheet and its export ----------
import { useEffect, useMemo, useRef, useState } from "react";
import { isApp } from "../android/platform";
import { downloadBlob } from "../api";
import { ArtLibrary, uploadToLibrary } from "../components/ArtLibrary";
import { ArtSearch } from "../components/CardMaker";
import { choiceDialog, customDialog, dialog } from "../components/Dialog";
import { choices, Picker } from "../components/Picker";
import { type LabelCard, labelGroups, type LabelSettings, type PrintLabel } from "../label-cards";
import { designLines, drawDesign, type LabelDesign, type LabelPicture, loadPictures, type Pictures } from "../label-design";
import { buildPdf, type SheetSettings } from "../proxy-print";
import { type Store, useApp } from "../store";
import { SOLIDS_IN_SET } from "../label-solids";
import { FORGE_LABELS, openLabelSet, sendForgeLabels } from "./forge-labels";
import { MARK_CHOICES, NumberField, PAPER_CHOICES } from "./print-sheet";
import { chosenSolidSet, ownSolidSets, solidSetFields } from "./solid-sets";

export const roundMm = (value: number) => Math.round(value * 10) / 10;

export function useLabelSettings() {
  const store = useApp();
  const set = (change: Partial<LabelSettings> | ((now: LabelSettings) => Partial<LabelSettings>)) =>
    store.setPrefs(({ labelCards: now }) => ({ labelCards: { ...now, ...(typeof change === "function" ? change(now) : change) } }));
  return [store.prefs.labelCards, set] as const;
}

/** One label as a picture, drawn only once it is near the visible part of the page. */
export function LabelPreview({ design, className, perMm = 5 }: { design: LabelDesign | (() => Promise<LabelDesign>); className?: string; perMm?: number }) {
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let live = true;
    const draw = async () => {
      const made = typeof design === "function" ? await design() : design;
      const pictures = await loadPictures(made);
      if (live) element.replaceChildren(drawDesign(made, perMm, 0, pictures));
    };
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      void draw();
    }, { rootMargin: "200px" });
    watch.observe(element);
    return () => { live = false; watch.disconnect(); };
  }, [design, perMm]);
  return <span ref={holder} className={className} />;
}

/** Asks for a picture: one of the cards behind the label, any other card, or a picture of your own. */
export const choosePicture = (store: Store, title: string, offered: LabelCard["cards"], done: (picture: LabelPicture) => void, others: Array<[string, () => void]> = []) => customDialog(title, (close) => {
  const use = (picture: LabelPicture) => { close(); done(picture); };
  const upload = async () => {
    try {
      const added = await uploadToLibrary(store);
      if (added) use({ kind: "art", id: added.art.id, name: added.art.name });
    } catch (reason) {
      store.fail(reason, "Could not upload the picture.");
    }
  };
  const library = () => {
    close();
    customDialog("Art library", (shut) => (
      <ArtLibrary store={store} canUse useLabel="Use on the label" onUse={(art) => { shut(); done({ kind: "art", id: art.id, name: art.name }); }} />
    ), 760, "Cancel");
  };
  return <>
    <div className="btnrow labelart">
      <button type="button" className="btn small" onClick={() => void upload()}>Upload a picture...</button>
      <button type="button" className="btn small" onClick={library}>Art library...</button>
      {others.map(([label, run]) => <button key={label} type="button" className="btn small" onClick={() => { close(); run(); }}>{label}</button>)}
    </div>
    <p className="note">Uploaded pictures go to the art library, which every account can see.</p>
    <ArtSearch first={offered} onPick={(card) => use({ kind: "card", id: card.id, name: card.name })} />
  </>;
}, 720, "Cancel");

const plural = (count: number) => `${count} ${count === 1 ? "label" : "labels"}`;

/** Loads every picture first, so a label is never printed without its picture unnoticed. Null when the person stops. */
async function readyToPrint(labels: PrintLabel[], progress: (text: string) => void): Promise<Map<string, { design: LabelDesign; pictures: Pictures }> | null> {
  for (;;) {
    let done = 0;
    const made = await Promise.all(labels.map(async (label) => {
      const design = await label.design();
      const pictures = await loadPictures(design, true);
      done += 1;
      progress(`Loading the pictures: ${done} of ${labels.length}`);
      return { label, design, pictures };
    }));
    const missing = made.filter(({ pictures }) => [...pictures.values()].includes(null)).map(({ label }) => label.name);
    const ready = new Map(made.map(({ label, design, pictures }) => [label.id, { design, pictures }]));
    if (!missing.length) return ready;
    progress("");
    const answer = await choiceDialog("Some pictures are missing", <>
      The {missing.length === 1 ? "picture of this label" : `pictures of these ${missing.length} labels`} could not be loaded.
      <span className="misslist">{missing.join(", ")}</span>
    </>, [["again", "Try again", true], ["anyway", "Export without them"]]);
    if (answer === "anyway") return ready;
    if (answer !== "again") return null;
  }
}

/** One PDF for all labels; labels of another size get pages of their own. */
async function labelsPdf(labels: PrintLabel[], sheet: SheetSettings, bothSides: boolean, progress: (text: string) => void): Promise<Uint8Array | null> {
  const ready = await readyToPrint(labels, progress);
  if (!ready) return null;
  const parts: Uint8Array[] = [];
  let before = 0;
  for (const group of labelGroups(labels, sheet)) {
    parts.push(await buildPdf(group.lines, group.sheet, (done) => progress(`Making the PDF: label ${before + done} of ${labels.length}`), {
      title: "Labels", bothSides, draw: (slot) => { const { design, pictures } = ready.get(slot.cardId)!; return drawDesign(design, 300 / 25.4, sheet.bleed, pictures); },
    }));
    before += group.lines.length;
  }
  if (parts.length === 1) return parts[0]!;
  const { PDFDocument } = await import("pdf-lib");
  const all = await PDFDocument.load(parts[0]!);
  for (const part of parts.slice(1)) {
    const from = await PDFDocument.load(part);
    for (const page of await all.copyPages(from, from.getPageIndices())) all.addPage(page);
  }
  return all.save();
}

async function print3d(store: Store, labels: PrintLabel[]) {
  if (labels.length > FORGE_LABELS) return store.flash(`Forge makes up to ${FORGE_LABELS} at a time. Leave some labels out first`, "err");
  let sets: Awaited<ReturnType<typeof ownSolidSets>>;
  try {
    sets = await ownSolidSets();
  } catch (reason) {
    return store.fail(reason, "Could not load the label sets.");
  }
  dialog("3D print these labels", [
    ["kind", "Make", "divider", "select", [["divider", "Dividers"], ["label", "Front labels"]]],
    ...solidSetFields(sets, [["project", "A new 3D project"]]),
  ], async (values) => {
    const kind = values.kind === "label" ? "label" : "divider";
    try {
      // a divider shows one line above the cards; a front label has room for the rest
      const made = await Promise.all(labels.map(async (label) => {
        const lines = (label.lines?.[kind] ?? designLines(await label.design())).map((line) => line.slice(0, 512)).filter((line) => line.trim());
        return { name: label.name.slice(0, 160) || "Label", lines: kind === "divider" ? lines.slice(0, 1) : lines };
      }));
      const items = made.map((item) => ({ ...item, lines: item.lines.length ? item.lines : [item.name] }));
      if (values.set === "project") {
        sendForgeLabels({ kind, items });
        store.openForge({ page: "editor", id: null });
        return;
      }
      const set = await chosenSolidSet(store, sets, values);
      if (!set) return false;
      if (set.labelCount + items.length > SOLIDS_IN_SET) { store.flash(`A 3D label set holds up to ${SOLIDS_IN_SET} labels`, "err"); return false; }
      openLabelSet(store, set.id, { add: { kind, items } });
    } catch (reason) {
      store.fail(reason, "Could not send the labels to Forge.");
      return false;
    }
  }, "Open in Forge", <>
    <p>Forge makes one design for each of the {labels.length} labels. The designs hold the text of the labels, not their pictures.</p>
    <p><b>Dividers</b> stand between the cards in a drawer. <b>Front labels</b> slide into the holder on a drawer front.</p>
  </>);
}

/** The Print section: the PDF, the 3D print, and what the page adds. */
export function PrintLabels({ labels, children }: { labels: PrintLabel[]; children?: React.ReactNode }) {
  const store = useApp();
  const [settings] = useLabelSettings();
  const [busy, setBusy] = useState("");
  const groups = useMemo(() => labelGroups(labels, settings.sheet), [labels, settings.sheet]);
  const tooLarge = groups.find((group) => !group.fits)?.sheet;
  const count = labels.reduce((sum, label) => sum + label.count, 0);
  const pdf = async () => {
    try {
      setBusy("Making the PDF");
      const bytes = await labelsPdf(labels, settings.sheet, settings.both, setBusy);
      if (!bytes) return;
      downloadBlob("labels.pdf", new Blob([bytes as BlobPart], { type: "application/pdf" }));
      store.flash(`PDF with ${plural(count)} saved. Print it at 100%, not fit to page`);
    } catch (reason) {
      store.fail(reason, "Could not make the PDF.");
    } finally {
      setBusy("");
    }
  };
  return (
    <section className="pexport" aria-label="Print labels">
      <h4>Print <span className="cnt">{plural(count)}</span></h4>
      <div className="btnrow labelart">
        <button type="button" className="btn primary" disabled={!!busy || !labels.length || !!tooLarge} onClick={() => void pdf()}>Export PDF</button>
        {!isApp() && <button type="button" className="btn" disabled={!!busy || !labels.length} onClick={() => void print3d(store, labels)}>3D print in Forge...</button>}
        {children}
      </div>
      {busy && <p className="note" role="status">{busy}</p>}
      {tooLarge && <p className="note err" role="alert">A label of {roundMm(tooLarge.cardWidth)} x {roundMm(tooLarge.cardHeight)} mm does not fit on this paper. Choose larger paper or smaller margins.</p>}
    </section>
  );
}

export function LabelSheetForm({ reset }: { reset: () => void }) {
  const [{ sheet, both }, set] = useLabelSettings();
  const setSheet = (change: Partial<SheetSettings>) => set((now) => ({ sheet: { ...now.sheet, ...change } }));
  return (
    <section className="psheet" aria-label="Sheet settings">
      <h4>Sheet</h4>
      <div className="prow"><label htmlFor="lb-paper">Paper</label><Picker id="lb-paper" label="Paper" value={sheet.paper} options={PAPER_CHOICES} onChange={(value) => setSheet({ paper: value as SheetSettings["paper"] })} /></div>
      {sheet.paper === "custom" && <>
        <NumberField label="Page width" value={sheet.pageWidth} min={50} max={1000} unit="mm" onChange={(pageWidth) => setSheet({ pageWidth })} />
        <NumberField label="Page height" value={sheet.pageHeight} min={50} max={1000} unit="mm" onChange={(pageHeight) => setSheet({ pageHeight })} />
      </>}
      <NumberField label="Margins" value={sheet.margin} min={0} max={50} unit="mm" onChange={(margin) => setSheet({ margin })} />
      <NumberField label="Gap" value={sheet.gap} min={0} max={20} unit="mm" onChange={(gap) => setSheet({ gap })} />
      <NumberField label="Bleed" value={sheet.bleed} min={0} max={3} step={0.25} unit="mm" onChange={(bleed) => setSheet({ bleed })} />
      <div className="prow"><label htmlFor="lb-marks">Cutting guides</label><Picker id="lb-marks" label="Cutting guides" value={sheet.marks} options={MARK_CHOICES} onChange={(value) => setSheet({ marks: value as SheetSettings["marks"] })} /></div>
      <label className="ck"><input type="checkbox" checked={both} onChange={(event) => set({ both: event.target.checked })} /> Print on both sides</label>
      <div className="btnrow"><button type="button" className="btn small" onClick={reset}>Reset</button></div>
    </section>
  );
}

const PAGES_SHOWN = 6;
export function LabelPages({ labels, empty }: { labels: PrintLabel[]; empty: string }) {
  const [{ sheet }] = useLabelSettings();
  const [shown, setShown] = useState(PAGES_SHOWN);
  const groups = useMemo(() => labelGroups(labels, sheet), [labels, sheet]);
  const byId = useMemo(() => new Map(labels.map((label) => [label.id, label])), [labels]);
  const pages = groups.filter((group) => group.fits).flatMap(({ layout }) => layout.pages.map((slots) => ({ slots, layout })));
  const one = groups.length === 1 ? groups[0]!.layout : null;
  return (
    <section className="ppreview" aria-label="Page preview">
      <h4>Preview <span className="cnt">{pages.length} {pages.length === 1 ? "page" : "pages"}{one ? `, ${one.columns} x ${one.rows} per page` : ""}</span></h4>
      {!labels.length && <p className="note pad">{empty}</p>}
      <div className="ppages labelpages">
        {pages.slice(0, shown).map(({ slots, layout }, index) => (
          <div key={index} className="ppage" style={{ aspectRatio: `${layout.width} / ${layout.height}`, background: "#ffffff" }} aria-label={`Page ${index + 1}`} role="img">
            {slots.map((slot, place) => (
              <div key={place} className="pslot" style={{ left: `${(slot.x / layout.width) * 100}%`, top: `${(slot.y / layout.height) * 100}%`, width: `${(slot.width / layout.width) * 100}%`, height: `${(slot.height / layout.height) * 100}%` }}>
                <LabelPreview design={byId.get(slot.cardId)!.design} className="labelpic" />
              </div>
            ))}
            <span className="pnum">{index + 1}</span>
          </div>
        ))}
      </div>
      {pages.length > shown && <button type="button" className="btn small" onClick={() => setShown(shown + 12)}>Show more pages</button>}
    </section>
  );
}

export const CHOICES = {
  fit: choices([["sleeved", "Sleeved cards (67 x 93 mm)"], ["toploader", "Toploaders (76 x 100 mm)"], ["custom", "Custom size"]]),
  direction: choices([["upright", "Upright"], ["sideways", "Sideways"]]),
  band: choices([["filled", "Colored"], ["plain", "Plain (saves ink)"]]),
  art: choices([["none", "No picture"], ["cards", "The rarest card behind each label"], ["one", "One picture on every label"]]),
  place: choices([["part", "Under or beside the text"], ["full", "Behind the text"], ["whole", "Whole card or picture"]]),
};
