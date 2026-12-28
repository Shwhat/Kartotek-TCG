// ---------- the Commander bracket of a deck: its badge, and the window that shows why and sets it ----------
import { useState } from "react";
import { type Bracket, type BracketReason, BRACKETS_AS_OF } from "../../../server/src/deck-bracket";
import type { Store } from "../store";
import type { Deck } from "../types";
import { openBracketGuide } from "./BracketPages";
import { customDialog } from "./Dialog";

const BRACKETS: Array<{ id: Bracket; name: string; about: string }> = [
  { id: 1, name: "Exhibition", about: "Built around a theme or an idea rather than winning. No Game Changers." },
  { id: 2, name: "Battlecruiser", about: "Longer games that build up slowly, about 8 turns. No Game Changers." },
  { id: 3, name: "Clash", about: "About 7 turns. Up to 3 Game Changers, none of them fast mana. No two-card combos." },
  { id: 4, name: "High-Power", about: "About 5 turns. Up to 6 Game Changers, up to 3 of them fast mana. Combos and extra turns are fine." },
  { id: 5, name: "Unlimited", about: "No limits, including mass land denial and tournament (cEDH) decks." },
];
const bracketName = (id: Bracket) => `${id}, ${BRACKETS[id - 1]!.name}`;

/** The bracket choices as a list, for the deck settings: the estimate ("") and the five brackets. */
export const bracketChoices = (deck: Deck): Array<[string, string]> => [
  ["", deck.bracket_estimate ? `Estimate from the cards (${deck.bracket_estimate.bracket})` : "Estimate from the cards"],
  ...BRACKETS.map((item): [string, string] => [String(item.id), `${item.id}. ${item.name}`]),
];
export const readBracket = (value: string) => (value ? Number(value) as Bracket : null);
export const bracketSaved = (bracket: Bracket | null) => (bracket ? `Bracket set to ${bracketName(bracket)}` : "Bracket follows the estimate");

type BracketDeck = Pick<Deck, "format" | "bracket" | "bracket_estimate">;

/** The bracket a deck shows: the one chosen for it, or else the estimate. Null when it has none. */
export function deckBracket(deck: BracketDeck): { id: Bracket; title: string; label: string } | null {
  if (deck.format !== "commander") return null;
  const id = deck.bracket ?? deck.bracket_estimate?.bracket;
  if (!id) return null;
  return { id, label: `Bracket ${id}`, title: `Commander bracket ${bracketName(id)}, ${deck.bracket ? "chosen for this deck" : "estimated from the cards"}` };
}

function reasonText({ kind, bracket, cards }: BracketReason): string {
  const count = cards.length;
  if (kind === "game_changers") return `${count} Game ${count === 1 ? "Changer" : "Changers"}`;
  if (kind === "fast_mana") return `${count} fast mana Game ${count === 1 ? "Changer" : "Changers"}`;
  if (kind === "extra_turns") return `${count} extra turn cards`;
  if (kind === "combo") return "Two-card combo";
  return bracket === 5 && count === 1 ? "Mass land denial card" : "Mass land denial cards";
}

/** Shows what the cards say about the bracket, and sets the deck's own. `save` returns false when it could not be saved. */
export function bracketDialog(store: Store, deck: Deck, save: (bracket: Bracket | null, done: string) => Promise<boolean>) {
  customDialog(`Commander bracket of ${deck.name}`, (close) => <BracketWindow store={store} deck={deck} save={save} close={close} />, 620, "Cancel");
}

/** The bracket window for the open deck. */
export function openBracketDialog(store: Store) {
  if (!store.deck) return store.flash("Open a deck first", "err");
  bracketDialog(store, store.deck, (bracket, done) => store.updateDeckInfo({ bracket }, done));
}

function BracketWindow({ store, deck, save, close }: { store: Store; deck: Deck; save: Parameters<typeof bracketDialog>[2]; close: () => void }) {
  const estimate = deck.bracket_estimate ?? null;
  const [chosen, setChosen] = useState<Bracket | null>(deck.bracket ?? null);
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    setBusy(true);
    const saved = await save(chosen, bracketSaved(chosen));
    setBusy(false);
    if (saved) close();
  };
  return (
    <div className="bracketwin">
      {estimate ? (
        <section aria-label="Estimate from the cards">
          <h4>Estimate from the cards: {bracketName(estimate.bracket)}</h4>
          {estimate.reasons.length > 0 ? (
            <ul>
              {estimate.reasons.map((reason) => (
                <li key={`${reason.kind}:${reason.cards.join("|")}`}>
                  <b>{reasonText(reason)}</b> <span className="muted">(bracket {reason.bracket}{reason.bracket < 5 ? " or higher" : ""})</span>
                  <div>{reason.cards.join(reason.kind === "combo" ? " + " : ", ")}</div>
                </li>
              ))}
            </ul>
          ) : <p className="note">No Game Changers, mass land denial, known two-card combos or repeated extra turns.</p>}
          <p className="note">The cards cannot show how fast the deck is or what you built it for, and only well-known combos are found. Choose the bracket yourself if the estimate does not fit.</p>
        </section>
      ) : <p className="note">Add cards to get an estimate.</p>}
      <div role="radiogroup" aria-label="Bracket" className="bracketlist">
        <label className="check"><input type="radio" name="bracket" checked={chosen === null} onChange={() => setChosen(null)} />
          <span><b>Use the estimate</b><span className="note">Changes with the cards</span></span></label>
        {BRACKETS.map((item) => (
          <label className="check" key={item.id}><input type="radio" name="bracket" checked={chosen === item.id} onChange={() => setChosen(item.id)} />
            <span><b>{item.id}. {item.name}</b><span className="note">{item.about}</span></span></label>
        ))}
      </div>
      {chosen !== null && estimate && chosen < estimate.bracket && (
        <p className="note err" role="status">The cards listed above are not allowed in bracket {chosen} unless your group agrees.</p>
      )}
      <p className="note">Official Commander Brackets (Beta) of {BRACKETS_AS_OF}. <button type="button" className="rulelink" onClick={() => { close(); openBracketGuide(store); }}>How brackets work</button></p>
      <div className="btnrow"><button type="button" className="btn primary" disabled={busy} onClick={() => void apply()}>Save</button></div>
    </div>
  );
}
