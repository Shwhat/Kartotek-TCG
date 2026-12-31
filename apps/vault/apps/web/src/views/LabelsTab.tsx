// ---------- automatic labels: one for each group of the chosen sorting, with parts that can be left out or changed ----------
import { useEffect, useMemo, useRef, useState } from "react";
import { request } from "../api";
import { customDialog, dialog } from "../components/Dialog";
import { choices, type Choice, Picker } from "../components/Picker";
import { keptValue, setKept, useKept } from "../kept";
import {
  DEFAULT_LABELS, FORGE_HEADROOM, LABEL_BY, type LabelBy, type LabelCard, labelCards, labelDesign, LABEL_PARTS, labelPicture, labelSize,
  type LabelArt, type LabelArtPlace, type LabelEdit, type LabelPart, type LabelSettings, madeText, partShown, partText, type PrintLabel, typedLabels, withEdit, withPicture,
} from "../label-cards";
import type { LabelPicture } from "../label-design";
import { addSetLabels, type LabelSet, loadLabelSets, makeLabelSet, type NewLabel, useLabelSheet } from "../label-store";
import { EMPTY_LIBRARY_FILTERS, matchesLibrary, PHYSICAL_LIBRARY_CHANGED, type LibraryFilters, type PhysicalLibrary } from "../physical-library";
import { type Store, useApp } from "../store";
import { CHOICES, choosePicture, LabelPages, LabelPreview, LabelSheetForm, PrintLabels, roundMm, useLabelSettings } from "./label-parts";
import { NumberField } from "./print-sheet";

/** Asks for one of your label sets, or a new one, puts the labels in it and shows it. */
export async function addToSet(store: Store, labels: () => Promise<NewLabel[]>, done?: () => void) {
  let sets: LabelSet[];
  try {
    sets = (await loadLabelSets()).filter((item) => item.canEdit && item.kind === "paper");
  } catch (reason) {
    return store.fail(reason, "Could not load the label sets.");
  }
  const save = async (set: LabelSet) => {
    try {
      const added = await addSetLabels(set.id, await labels());
      setKept("labels:set", set.id);
      setKept("labels:label", added[0]?.id ?? null);
      setKept("labels:tab", "sets");
      store.flash(`${added.length} ${added.length === 1 ? "label" : "labels"} added to ${set.name}`);
      done?.();
    } catch (reason) {
      store.fail(reason, "Could not add the labels to the set.");
      return false;
    }
  };
  dialog("Add to a label set", [
    ...(sets.length ? [["set", "Label set", sets[0]!.id, "select", [...sets.map((item) => [item.id, item.name] as [string, string]), ["", "New label set"]]] as [string, string, string, "select", Array<[string, string]>]] : []),
    ["name", sets.length ? "Name of a new set" : "Name of the new set", sets.length ? "" : "My labels"],
  ], async (values) => {
    const chosen = sets.find((item) => item.id === values.set);
    if (chosen) return save(chosen);
    const name = String(values.name);
    if (!name) { store.flash("Give the new label set a name", "err"); return false; }
    try {
      return await save(await makeLabelSet(name));
    } catch (reason) {
      store.fail(reason, "Could not make the label set.");
      return false;
    }
  }, "Add");
}

/** The Edit window of one automatic label: each part with its check box and its text. */
function EditLabel({ card, choose, customize }: { card: LabelCard; choose: () => void; customize: () => void }) {
  const [settings, set] = useLabelSettings();
  const edit = settings.edits[card.id] ?? {};
  const change = (next: (now: LabelEdit) => LabelEdit) => set((now) => ({ edits: withEdit(now.edits, card.id, next(now.edits[card.id] ?? {})) }));
  const made = madeText(card);
  const write = (part: LabelPart, text: string) => change((now) => {
    const { [part]: _old, ...rest } = now.text ?? {};
    return { ...now, text: text === made[part] ? rest : { ...rest, [part]: text } };
  });
  const design = useMemo(() => () => labelDesign(card, settings), [card, settings]);
  const size = labelSize(settings);
  return (
    <div className="labeledit">
      <LabelPreview design={design} className={size.width > size.height ? "labelbig wide" : "labelbig"} perMm={8} />
      <div>
        {LABEL_PARTS.map(([part, name]) => {
          const id = `le-${part}`;
          return (
            <div key={part} className="prow top">
              <label className="ck"><input type="checkbox" checked={partShown(card, settings, part)} onChange={(event) => change((now) => ({ ...now, on: { ...now.on, [part]: event.target.checked } }))} /> {name}</label>
              {part === "names" ? <textarea id={id} rows={4} aria-label={`${name} text`} value={partText(card, settings, part)} onChange={(event) => write(part, event.target.value)} />
                : part !== "band" && <input id={id} aria-label={`${name} text`} value={partText(card, settings, part)} maxLength={300} onChange={(event) => write(part, event.target.value)} />}
            </div>
          );
        })}
        <div className="btnrow labelart">
          <button type="button" className="btn small" onClick={choose}>Picture...</button>
          <button type="button" className="btn small" disabled={!edit.on && !edit.text} onClick={() => change(() => ({}))}>Undo all changes</button>
          <button type="button" className="btn small" onClick={customize}>Open in the label editor...</button>
        </div>
        <p className="note">The label editor makes a copy in a label set, where you can move every part and change its size, font and color.</p>
      </div>
    </div>
  );
}

export function LabelsTab() {
  const store = useApp();
  const [settings, set] = useLabelSettings();
  const sheet = useLabelSheet();
  const [data, setData] = useState<PhysicalLibrary | null>(null);
  const [error, setError] = useState("");
  const [source, setSource] = useKept("labels:source", "all");
  const [off, setOff] = useKept<string[]>("labels:off", []);
  const [typed, setTyped] = useKept("labels:typed", "");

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
  const size = labelSize(settings);
  const labels = useMemo(() => chosen.map((card): PrintLabel => ({ id: card.id, name: card.heading, count: 1, ...labelSize(settings), design: () => labelDesign(card, settings),
    // a front label has room for the main group and the code on their own
    lines: { divider: [partText(card, settings, "heading")], label: (["under", "code", "title"] as const).filter((part) => partShown(card, settings, part)).map((part) => partText(card, settings, part)) },
  })), [chosen, settings]);
  /** Copies of the chosen labels as they are now, for the print sheet or a label set. */
  const copies = (from: PrintLabel[]): Promise<NewLabel[]> => Promise.all(from.map(async (label) => ({ name: label.name.slice(0, 160) || "Label", design: await label.design() })));
  const toggle = (id: string) => setOff((now) => (now.includes(id) ? now.filter((item) => item !== id) : [...now, id]));

  const chooseOne = () => choosePicture(store, "Picture for every label", [], (onePicture) => set({ art: "one", onePicture }));
  const chooseFor = (card: LabelCard) => {
    const keep = (picture: LabelPicture | null | undefined) => set((now) => ({ pictures: withPicture(now.pictures, card.id, picture) }));
    choosePicture(store, `Picture for ${card.heading}`, card.cards, keep, [
      ...(labelPicture(card, settings) ? [["No picture", () => keep(null)] as [string, () => void]] : []),
      ...(settings.pictures[card.id] !== undefined ? [["Same as the other labels", () => keep(undefined)] as [string, () => void]] : []),
    ]);
  };
  const live = useRef(settings);
  live.current = settings;
  const pictured = cards.some((card) => labelPicture(card, settings));

  const editLabel = (card: LabelCard) => customDialog(`Edit ${card.heading}`, (close) => (
    <EditLabel card={card} choose={() => { close(); chooseFor(card); }} customize={() => { close(); void addToSet(store, () => copies(labelsOf(card))); }} />
  ), 760);
  const labelsOf = (card: LabelCard): PrintLabel[] => [{ id: card.id, name: card.heading, count: 1, ...size, design: () => labelDesign(card, live.current) }];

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
              <button type="button" className={settings.edits[card.id] ? "btn small on" : "btn small"} aria-label={`Edit ${card.heading}`} title={settings.edits[card.id] ? "This label was changed" : undefined}
                onClick={(event) => { event.preventDefault(); editLabel(card); }}>Edit...</button>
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
        <PrintLabels labels={labels}>
          <button type="button" className="btn" disabled={!labels.length} onClick={() => void copies(labels).then(sheet.add)}>Add to print sheet</button>
          <button type="button" className="btn" disabled={!labels.length} onClick={() => void addToSet(store, () => copies(labels))}>Add to a label set...</button>
        </PrintLabels>
        <section className="psheet" aria-label="Label settings">
          <h4>Label <span className="cnt">{roundMm(size.width)} x {roundMm(size.height)} mm</span></h4>
          <div className="prow"><label htmlFor="lb-fit">Made for</label><Picker id="lb-fit" label="Made for" value={settings.fit} options={CHOICES.fit} onChange={(value) => set({ fit: value as LabelSettings["fit"] })} /></div>
          {settings.fit === "custom" ? <>
            <NumberField label="Label width" value={settings.width} min={30} max={300} unit="mm" onChange={(width) => set({ width })} />
            <NumberField label="Label height" value={settings.height} min={30} max={300} unit="mm" onChange={(height) => set({ height })} />
          </> : <>
            <div className="prow"><label htmlFor="lb-dir">Cards stand</label><Picker id="lb-dir" label="Cards stand" value={settings.direction} options={CHOICES.direction} onChange={(value) => set({ direction: value as LabelSettings["direction"] })} /></div>
            <NumberField label="Above the cards" value={settings.rise} min={4} max={40} unit="mm" onChange={(rise) => set({ rise })} />
            {settings.rise >= FORGE_HEADROOM
              ? <p className="note err">New Forge drawers have {FORGE_HEADROOM} mm above the cards. A label this tall can stop the drawer from closing.</p>
              : <p className="note">Fits a new Forge drawer for {settings.fit === "sleeved" ? "sleeved cards" : "toploaders"}, which has {FORGE_HEADROOM} mm above the cards.</p>}
          </>}
          <div className="prow"><label htmlFor="lb-band">Top band</label><Picker id="lb-band" label="Top band" value={settings.band} options={CHOICES.band} onChange={(value) => set({ band: value as LabelSettings["band"] })} /></div>
          {settings.band === "filled" && <div className="prow"><label htmlFor="lb-color">Band color</label>
            <input id="lb-color" type="color" value={settings.bandColor} onChange={(event) => set({ bandColor: event.target.value })} /></div>}
          {settings.band === "filled" && (by === "color" || then === "color") && <p className="note">Labels for a card color use that color.</p>}
          <div className="prow"><label htmlFor="lb-art">Picture</label><Picker id="lb-art" label="Picture" value={settings.art} options={CHOICES.art}
            onChange={(value) => { set({ art: value as LabelArt }); if (value === "one" && !settings.onePicture) chooseOne(); }} /></div>
          {settings.art === "one" && <div className="btnrow"><button type="button" className="btn small" onClick={chooseOne}>{settings.onePicture ? "Change picture..." : "Choose picture..."}</button>
            {settings.onePicture && <span className="sub">{settings.onePicture.name}</span>}</div>}
          {pictured && <div className="prow"><label htmlFor="lb-place">Picture goes</label><Picker id="lb-place" label="Picture goes" value={settings.artPlace} options={CHOICES.place} onChange={(value) => set({ artPlace: value as LabelArtPlace })} /></div>}
          {Object.keys(settings.pictures).length > 0 && <div className="btnrow"><button type="button" className="btn small" onClick={() => set({ pictures: {} })}>Clear pictures chosen for single labels</button></div>}
          <h4>On every label</h4>
          <div className="labelparts">
            {LABEL_PARTS.map(([part, name]) => <label key={part} className="ck"><input type="checkbox" checked={settings.parts[part]}
              onChange={(event) => set((now) => ({ parts: { ...now.parts, [part]: event.target.checked } }))} /> {name}</label>)}
          </div>
          <p className="note">Press Edit beside a label to change its text or leave a part out on that label only.</p>
        </section>
        <LabelSheetForm reset={() => set((now) => ({ ...DEFAULT_LABELS, by, then, mains, pictures: now.pictures, edits: now.edits }))} />
        <LabelPages labels={labels} empty="Choose labels to see the pages" />
      </div>
    </div>
  );
}
