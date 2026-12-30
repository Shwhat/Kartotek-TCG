// ---------- drawer labels: label cards for the groups of the chosen sorting, printed on paper or sent to Forge ----------
import { useEffect, useMemo, useRef, useState } from "react";
import { isApp } from "../android/platform";
import { downloadBlob, request } from "../api";
import { ArtLibrary, uploadToLibrary } from "../components/ArtLibrary";
import { ArtSearch } from "../components/CardMaker";
import { choiceDialog, customDialog } from "../components/Dialog";
import { choices, type Choice, Picker } from "../components/Picker";
import { keptValue, useKept } from "../kept";
import {
  DEFAULT_LABELS, drawLabel, FORGE_HEADROOM, LABEL_BY, type LabelBy, type LabelCard, labelCards, labelDrawer, labelFitsPage, labelLayout, labelLines, labelSheet, labelPicture, labelSize,
  type LabelArt, type LabelArtPlace, type LabelPicture, type LabelSettings, loadLabelPicture, typedLabels, withPicture,
} from "../label-cards";
import { EMPTY_LIBRARY_FILTERS, matchesLibrary, PHYSICAL_LIBRARY_CHANGED, type LibraryFilters, type PhysicalLibrary } from "../physical-library";
import { buildPdf, type SheetSettings } from "../proxy-print";
import { useApp } from "../store";
import { FORGE_LABELS, sendForgeLabels } from "./forge-labels";
import { MARK_CHOICES, NumberField, PAPER_CHOICES } from "./print-sheet";

const FIT_CHOICES: Choice[] = choices([["sleeved", "Sleeved cards (67 x 93 mm)"], ["toploader", "Toploaders (76 x 100 mm)"], ["custom", "Custom size"]]);
const DIRECTION_CHOICES: Choice[] = choices([["upright", "Upright"], ["sideways", "Sideways"]]);
const BAND_CHOICES: Choice[] = choices([["filled", "Colored"], ["plain", "Plain (saves ink)"]]);
const ART_CHOICES: Choice[] = choices([["none", "No picture"], ["cards", "The rarest card behind each label"], ["one", "One picture on every label"]]);
const PLACE_CHOICES: Choice[] = choices([["part", "Under or beside the text"], ["full", "Behind the text"], ["whole", "Whole card or picture"]]);
const PAGES_SHOWN = 6;

const round = (value: number) => Math.round(value * 10) / 10;

/** One label as a picture, drawn only once it is near the visible part of the page. */
function LabelPreview({ card, settings, className }: { card: LabelCard; settings: LabelSettings; className?: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let live = true;
    const draw = () => {
      if (!labelPicture(card, settings)) return element.replaceChildren(drawLabel(card, settings, 5));
      void loadLabelPicture(card, settings, false).then((picture) => { if (live) element.replaceChildren(drawLabel(card, settings, 5, 0, picture)); });
    };
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      draw();
    }, { rootMargin: "200px" });
    watch.observe(element);
    return () => { live = false; watch.disconnect(); };
  }, [card, settings]);
  return <span ref={holder} className={className} />;
}

export function LabelsTab() {
  const store = useApp();
  const settings = store.prefs.labelCards;
  const set = (change: Partial<LabelSettings>) => store.setPrefs({ labelCards: { ...settings, ...change } });
  const setSheet = (change: Partial<SheetSettings>) => set({ sheet: { ...settings.sheet, ...change } });
  const [data, setData] = useState<PhysicalLibrary | null>(null);
  const [error, setError] = useState("");
  const [source, setSource] = useKept("labels:source", "all");
  const [off, setOff] = useKept<string[]>("labels:off", []);
  const [typed, setTyped] = useKept("labels:typed", "");
  const [pagesShown, setPagesShown] = useState(PAGES_SHOWN);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let current = true;
    const load = () => void request<PhysicalLibrary>("/api/physical-library")
      .then((next) => { if (current) { setData(next); setError(""); } })
      .catch((reason: unknown) => { if (current) { setData(null); setError(reason instanceof Error ? reason.message : "Could not load the Library."); } });
    load();
    window.addEventListener(PHYSICAL_LIBRARY_CHANGED, load);
    return () => { current = false; window.removeEventListener(PHYSICAL_LIBRARY_CHANGED, load); };
  }, []);

  const filters = (keptValue("library:filters") as LibraryFilters | undefined) ?? EMPTY_LIBRARY_FILTERS;
  const filtered = Object.values(filters).some(Boolean);
  const sources: Choice[] = [
    { value: "all", label: "All collections" },
    ...(filtered ? [{ value: "shown", label: "The cards the Library shows now" }] : []),
    ...(data?.collections ?? []).map((collection) => ({ value: collection.id, label: collection.name, group: "Collections" })),
  ];
  const from = sources.some((item) => item.value === source) ? source : "all";
  const { by, then, mains } = settings;
  const cards = useMemo(() => {
    const entries = (data?.entries ?? []).filter((entry) => (from === "all" ? true : from === "shown" ? matchesLibrary(entry, filters) : entry.collection_id === from));
    return [...labelCards(entries, data?.collections ?? [], { by, then, mains }), ...typedLabels(typed)];
  }, [data, from, filters, by, then, mains, typed]);
  const skipped = useMemo(() => new Set(off), [off]);
  const chosen = useMemo(() => cards.filter((card) => !skipped.has(card.id)), [cards, skipped]);
  const sheet = useMemo(() => labelSheet(settings), [settings]);
  const fits = labelFitsPage(sheet);
  const layout = useMemo(() => labelLayout(chosen, sheet), [chosen, sheet]);
  const byId = useMemo(() => new Map(chosen.map((card) => [card.id, card])), [chosen]);
  const size = labelSize(settings);
  const toggle = (id: string) => setOff((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id]));

  /** Asks for a picture: one of the cards behind the label, any other card, or a picture of your own. */
  const choosePicture = (title: string, offered: LabelCard["cards"], done: (picture: LabelPicture) => void, others: Array<[string, () => void]> = []) => customDialog(title, (close) => {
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
  const chooseOne = () => choosePicture("Picture for every label", [], (onePicture) => set({ art: "one", onePicture }));
  const chooseFor = (card: LabelCard) => {
    const keep = (picture: LabelPicture | null | undefined) => set({ pictures: withPicture(settings.pictures, card.id, picture) });
    choosePicture(`Picture for ${card.heading}`, card.cards, keep, [
      ...(labelPicture(card, settings) ? [["No picture", () => keep(null)] as [string, () => void]] : []),
      ...(settings.pictures[card.id] !== undefined ? [["Same as the other labels", () => keep(undefined)] as [string, () => void]] : []),
    ]);
  };
  const pictured = cards.some((card) => labelPicture(card, settings));

  /** Loads every picture first, so a label is never printed without its picture unnoticed. */
  const picturesReady = async (): Promise<boolean> => {
    const wanted = chosen.filter((card) => labelPicture(card, settings));
    for (;;) {
      let done = 0;
      const missing = (await Promise.all(wanted.map(async (card) => {
        const picture = await loadLabelPicture(card, settings, true);
        done += 1;
        setBusy(`Loading the pictures: ${done} of ${wanted.length}`);
        return picture ? null : card.heading;
      }))).filter((name) => name !== null);
      if (!missing.length) return true;
      setBusy("");
      const answer = await choiceDialog("Some pictures are missing", <>
        The {missing.length === 1 ? "picture of this label" : `pictures of these ${missing.length} labels`} could not be loaded.
        <span className="misslist">{missing.join(", ")}</span>
      </>, [["again", "Try again", true], ["anyway", "Export without them"]]);
      if (answer === "anyway") return true;
      if (answer !== "again") return false;
    }
  };

  const pdf = async () => {
    try {
      setBusy("Making the PDF");
      if (!await picturesReady()) return;
      const bytes = await buildPdf(labelLines(chosen), sheet, (done, total) => setBusy(`Making the PDF: label ${done} of ${total}`),
        { title: "Drawer labels", draw: labelDrawer(chosen, settings), bothSides: settings.both });
      downloadBlob("drawer-labels.pdf", new Blob([bytes as BlobPart], { type: "application/pdf" }));
      store.flash(`PDF with ${chosen.length} ${chosen.length === 1 ? "label" : "labels"} saved. Print it at 100%, not fit to page`);
    } catch (reason) {
      store.fail(reason, "Could not make the PDF.");
    } finally {
      setBusy("");
    }
  };

  const print3d = async () => {
    if (chosen.length > FORGE_LABELS) return store.flash(`Forge makes up to ${FORGE_LABELS} at a time. Untick some labels first`, "err");
    const kind = await choiceDialog<"divider" | "label">("3D print these labels", <>
      <p>Forge opens a new project with one design for each of the {chosen.length} chosen labels.</p>
      <p><b>Dividers</b> stand between the cards in a drawer. <b>Front labels</b> slide into the holder on a drawer front.</p>
      {pictured && <p>Pictures are printed on paper labels only.</p>}
    </>, [["divider", "Dividers", true], ["label", "Front labels"]]);
    if (!kind) return;
    // a divider shows one line above the cards; a front label has room for the main group and the code on their own
    sendForgeLabels({ kind, items: chosen.map((card) => ({
      name: card.heading.slice(0, 160), lines: kind === "divider" ? [card.heading] : [card.under, card.code, card.title].filter(Boolean),
    })) });
    store.openForge({ page: "editor", id: null });
  };

  return (
    <div className="proxybody">
      <section className="plist" aria-label="Labels">
        <div className="labelsort">
          <div className="prow"><label htmlFor="lb-from">Cards from</label><Picker id="lb-from" label="Cards from" value={from} options={sources} onChange={setSource} /></div>
          <div className="prow"><label htmlFor="lb-by">One label for each</label>
            <Picker id="lb-by" label="One label for each" value={by} options={choices(LABEL_BY)} onChange={(value) => set({ by: value as LabelBy, ...(value === then ? { then: "none" } : {}) })} /></div>
          {by !== "call" && <div className="prow"><label htmlFor="lb-then">Then for each</label>
            <Picker id="lb-then" label="Then for each" value={then} options={[{ value: "none", label: "Nothing more" }, ...choices(LABEL_BY.filter(([id]) => id !== by))]}
              onChange={(value) => set({ then: value as LabelSettings["then"] })} /></div>}
          {by !== "call" && then !== "none" && <label className="ck"><input type="checkbox" checked={mains} onChange={(event) => set({ mains: event.target.checked })} /> Also a label for each main group</label>}
          <div className="prow top"><label htmlFor="lb-typed">Your own labels</label>
            <textarea id="lb-typed" rows={2} value={typed} placeholder={"One a line, such as:\n530 | Burn"} onChange={(event) => setTyped(event.target.value)} /></div>
        </div>
        <div className="plines">
          {error && <p role="alert" className="note err pad">{error}</p>}
          {!data && !error && <p className="note pad" role="status">Loading the Library</p>}
          {data && !cards.length && <p className="note pad">No cards here. Choose another collection, or type your own labels.</p>}
          {cards.map((card) => (
            <label key={card.id} className={`row labelrow${card.under ? " inner" : ""}`}>
              <input type="checkbox" checked={!skipped.has(card.id)} onChange={() => toggle(card.id)} />
              <span className="rowmain"><b>{[card.code, card.title].filter(Boolean).join(" ")}</b>
                {card.under && <span className="sub"> in {card.under}</span>}
                {card.range && <span className="rowsub">{card.range}</span>}</span>
              {card.count > 0 && <span className="sub">{card.count.toLocaleString()}</span>}
              <button type="button" className="btn small" aria-label={`Picture for ${card.heading}`} title={labelPicture(card, settings)?.name || "No picture"}
                onClick={(event) => { event.preventDefault(); chooseFor(card); }}>{labelPicture(card, settings) ? "Picture" : "Add picture"}</button>
            </label>
          ))}
        </div>
        <div className="pfoot"><span className="sub">{chosen.length} of {cards.length} chosen</span>
          <span className="btnrow">
            <button type="button" className="btn small" disabled={chosen.length === cards.length} onClick={() => setOff([])}>Choose all</button>
            <button type="button" className="btn small" disabled={!chosen.length} onClick={() => setOff(cards.map((card) => card.id))}>Choose none</button>
          </span>
        </div>
      </section>
      <div className="pside">
        <section className="pexport" aria-label="Print labels">
          <h4>Print <span className="cnt">{chosen.length} {chosen.length === 1 ? "label" : "labels"}</span></h4>
          <div className="btnrow">
            <button type="button" className="btn primary" disabled={!!busy || !chosen.length || !fits} onClick={() => void pdf()}>Export PDF</button>
            {!isApp() && <button type="button" className="btn" disabled={!!busy || !chosen.length} onClick={() => void print3d()}>3D print in Forge...</button>}
          </div>
          {busy && <p className="note" role="status">{busy}</p>}
          {!fits && <p className="note err" role="alert">A label of {round(size.width)} x {round(size.height)} mm does not fit on this paper. Choose larger paper or smaller margins.</p>}
        </section>
        <section className="psheet" aria-label="Label settings">
          <h4>Label <span className="cnt">{round(size.width)} x {round(size.height)} mm</span></h4>
          <div className="prow"><label htmlFor="lb-fit">Made for</label><Picker id="lb-fit" label="Made for" value={settings.fit} options={FIT_CHOICES} onChange={(value) => set({ fit: value as LabelSettings["fit"] })} /></div>
          {settings.fit === "custom" ? <>
            <NumberField label="Label width" value={settings.width} min={30} max={300} unit="mm" onChange={(width) => set({ width })} />
            <NumberField label="Label height" value={settings.height} min={30} max={300} unit="mm" onChange={(height) => set({ height })} />
          </> : <>
            <div className="prow"><label htmlFor="lb-dir">Cards stand</label><Picker id="lb-dir" label="Cards stand" value={settings.direction} options={DIRECTION_CHOICES} onChange={(value) => set({ direction: value as LabelSettings["direction"] })} /></div>
            <NumberField label="Above the cards" value={settings.rise} min={4} max={40} unit="mm" onChange={(rise) => set({ rise })} />
            {settings.rise >= FORGE_HEADROOM
              ? <p className="note err">New Forge drawers have {FORGE_HEADROOM} mm above the cards. A label this tall can stop the drawer from closing.</p>
              : <p className="note">Fits a new Forge drawer for {settings.fit === "sleeved" ? "sleeved cards" : "toploaders"}, which has {FORGE_HEADROOM} mm above the cards.</p>}
          </>}
          <div className="prow"><label htmlFor="lb-band">Top band</label><Picker id="lb-band" label="Top band" value={settings.band} options={BAND_CHOICES} onChange={(value) => set({ band: value as LabelSettings["band"] })} /></div>
          {settings.band === "filled" && <div className="prow"><label htmlFor="lb-color">Band color</label>
            <input id="lb-color" type="color" value={settings.bandColor} onChange={(event) => set({ bandColor: event.target.value })} /></div>}
          {settings.band === "filled" && (by === "color" || then === "color") && <p className="note">Labels for a card color use that color.</p>}
          <div className="prow"><label htmlFor="lb-art">Picture</label><Picker id="lb-art" label="Picture" value={settings.art} options={ART_CHOICES}
            onChange={(value) => { set({ art: value as LabelArt }); if (value === "one" && !settings.onePicture) chooseOne(); }} /></div>
          {settings.art === "one" && <div className="btnrow"><button type="button" className="btn small" onClick={chooseOne}>{settings.onePicture ? "Change picture..." : "Choose picture..."}</button>
            {settings.onePicture && <span className="sub">{settings.onePicture.name}</span>}</div>}
          {pictured && <div className="prow"><label htmlFor="lb-place">Picture goes</label><Picker id="lb-place" label="Picture goes" value={settings.artPlace} options={PLACE_CHOICES} onChange={(value) => set({ artPlace: value as LabelArtPlace })} /></div>}
          {Object.keys(settings.pictures).length > 0 && <div className="btnrow"><button type="button" className="btn small" onClick={() => set({ pictures: {} })}>Clear pictures chosen for single labels</button></div>}
          <label className="ck"><input type="checkbox" checked={settings.names} onChange={(event) => set({ names: event.target.checked })} /> List the cards on the label</label>
          <label className="ck"><input type="checkbox" checked={settings.both} onChange={(event) => set({ both: event.target.checked })} /> Print on both sides</label>
        </section>
        <section className="psheet" aria-label="Sheet settings">
          <h4>Sheet</h4>
          <div className="prow"><label htmlFor="lb-paper">Paper</label><Picker id="lb-paper" label="Paper" value={settings.sheet.paper} options={PAPER_CHOICES} onChange={(value) => setSheet({ paper: value as SheetSettings["paper"] })} /></div>
          {settings.sheet.paper === "custom" && <>
            <NumberField label="Page width" value={settings.sheet.pageWidth} min={50} max={1000} unit="mm" onChange={(pageWidth) => setSheet({ pageWidth })} />
            <NumberField label="Page height" value={settings.sheet.pageHeight} min={50} max={1000} unit="mm" onChange={(pageHeight) => setSheet({ pageHeight })} />
          </>}
          <NumberField label="Margins" value={settings.sheet.margin} min={0} max={50} unit="mm" onChange={(margin) => setSheet({ margin })} />
          <NumberField label="Gap" value={settings.sheet.gap} min={0} max={20} unit="mm" onChange={(gap) => setSheet({ gap })} />
          <NumberField label="Bleed" value={settings.sheet.bleed} min={0} max={3} step={0.25} unit="mm" onChange={(bleed) => setSheet({ bleed })} />
          <div className="prow"><label htmlFor="lb-marks">Cutting guides</label><Picker id="lb-marks" label="Cutting guides" value={settings.sheet.marks} options={MARK_CHOICES} onChange={(value) => setSheet({ marks: value as SheetSettings["marks"] })} /></div>
          <div className="btnrow"><button type="button" className="btn small" onClick={() => store.setPrefs({ labelCards: { ...DEFAULT_LABELS, by, then, mains, pictures: settings.pictures } })}>Reset label and sheet</button></div>
        </section>
        <section className="ppreview" aria-label="Page preview">
          <h4>Preview <span className="cnt">{layout.pages.length} {layout.pages.length === 1 ? "page" : "pages"}, {layout.columns} x {layout.rows} per page</span></h4>
          {!chosen.length && <p className="note pad">Choose labels to see the pages</p>}
          {fits && <div className="ppages labelpages">
            {layout.pages.slice(0, pagesShown).map((slots, index) => (
              <div key={index} className="ppage" style={{ aspectRatio: `${layout.width} / ${layout.height}`, background: "#ffffff" }} aria-label={`Page ${index + 1}`} role="img">
                {slots.map((slot) => (
                  <div key={slot.cardId} className="pslot" style={{ left: `${(slot.x / layout.width) * 100}%`, top: `${(slot.y / layout.height) * 100}%`, width: `${(slot.width / layout.width) * 100}%`, height: `${(slot.height / layout.height) * 100}%` }}>
                    <LabelPreview card={byId.get(slot.cardId)!} settings={settings} className="labelpic" />
                  </div>
                ))}
                <span className="pnum">{index + 1}</span>
              </div>
            ))}
          </div>}
          {fits && layout.pages.length > pagesShown && <button type="button" className="btn small" onClick={() => setPagesShown(pagesShown + 12)}>Show more pages</button>}
        </section>
      </div>
    </div>
  );
}
