// ---------- Add to deck: puts one or more collection entries into a deck, linked to the copies picked ----------
import { useState } from "react";
import type { Store } from "../store";
import { useApp } from "../store";
import { type CollectionEntry, FORMATS, formatName, type Zone, ZONES } from "../types";
import { closeDialog, customDialog } from "./Dialog";
import { choices, Picker } from "./Picker";

const NEW_DECK = "new-deck";

function AddToDeckWindow({ entries }: { entries: CollectionEntry[] }) {
  const store = useApp();
  // the open deck is filled in, otherwise the one changed last
  const [target, setTarget] = useState(store.deck?.id ?? store.decks[0]?.id ?? NEW_DECK);
  const [name, setName] = useState("");
  const [format, setFormat] = useState("commander");
  const [zone, setZone] = useState<Zone>(store.prefs.zone);
  const [every, setEvery] = useState(false);
  const [busy, setBusy] = useState(false);
  const copies = entries.reduce((sum, entry) => sum + entry.quantity, 0);

  const run = async () => {
    if (busy) return;
    if (target === NEW_DECK && !name.trim()) return store.flash("Enter a deck name", "err");
    setBusy(true);
    try {
      let deck = store.decks.find((item) => item.id === target);
      if (target === NEW_DECK) {
        deck = await store.createDeck(name.trim(), format, false);
        // a second try after an error uses the deck made here
        setTarget(deck.id);
      }
      if (deck && await store.addEntriesToDeck(entries, deck, zone, every)) closeDialog();
    } catch (reason) {
      store.fail(reason, "Could not create the deck.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="iowin">
      <div className="prow"><label htmlFor="todeck-deck">Deck</label>
        <Picker id="todeck-deck" label="Deck" value={target} onChange={setTarget}
          options={choices([...store.decks.map((item): [string, string] => [item.id, item.name]), [NEW_DECK, "New deck..."]])} /></div>
      {target === NEW_DECK && (
        <>
          <div className="prow"><label htmlFor="todeck-name">Deck name</label>
            <input id="todeck-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void run(); } }} /></div>
          <div className="prow"><label htmlFor="todeck-format">Format</label>
            <Picker id="todeck-format" label="Format" value={format} onChange={setFormat} options={choices(FORMATS.map((item): [string, string] => [item, formatName(item)]))} /></div>
        </>
      )}
      <div className="prow"><label htmlFor="todeck-zone">Zone</label>
        <Picker id="todeck-zone" label="Zone" value={zone} onChange={(value) => setZone(value as Zone)} options={choices(ZONES.map((item): [string, string] => [item.id, item.label]))} /></div>
      {copies > entries.length && (
        <div className="prow"><label htmlFor="todeck-count">Copies</label>
          <Picker id="todeck-count" label="Copies" value={every ? "every" : "one"} onChange={(value) => setEvery(value === "every")}
            options={choices([["one", entries.length === 1 ? "One copy" : `One of each (${entries.length} cards)`], ["every", `Every copy (${copies} cards)`]])} /></div>
      )}
      <div className="btnrow end"><button type="button" className="btn primary" disabled={busy} onClick={() => void run()}>Add to deck</button></div>
    </div>
  );
}

export function addToDeckDialog(store: Store, entries: CollectionEntry[]) {
  if (!entries.length) return store.flash("Select one or more cards first", "err");
  customDialog(entries.length === 1 ? `Add ${entries[0]!.name} to a deck` : `Add ${entries.length} entries to a deck`, () => <AddToDeckWindow entries={entries} />, 460, "Cancel");
}
