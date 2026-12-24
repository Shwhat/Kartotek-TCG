import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import { Icon } from "../icons";
import {
  addManualToken, attachManualCard, canAttachManualCard, changeManualCounter, changeManualTotal, copyManualCard, drawManualCards, moveManualCard,
  nextManualTurn, playManualCard, removeManualToken, shuffleManualLibrary, startManualGame, toggleManualTap, untapManualBattlefield, type ManualCard, type ManualGame, type ManualZone,
} from "../manual-play";
import { useApp } from "../store";
import type { DeckCard } from "../types";

function cardPicture(card: Pick<ManualCard, "name" | "imageUrl" | "custom" | "token" | "faceDown">) {
  if (card.faceDown) return <span className="playcardname">Face down</span>;
  return card.imageUrl
    ? <img src={card.imageUrl} alt={card.name} draggable={false} />
    : <span className="playcardname">{card.name}{card.custom && <small>Custom</small>}{card.token && <small>Token</small>}</span>;
}

const MANUAL_COUNTERS = ["+1/+1", "-1/-1", "loyalty", "charge", "custom"] as const;
type ManualCounter = typeof MANUAL_COUNTERS[number];

function ManualCounterControls({ card, change }: { card: ManualCard; change: (name: ManualCounter, delta: 1 | -1) => void }) {
  const [counter, setCounter] = useState<ManualCounter>("+1/+1");
  const count = card.counters[counter] ?? 0;
  return <>
    <label>Counter <select aria-label={`Counter type for ${card.name}`} value={counter}
      onChange={(event) => {
        const selected = MANUAL_COUNTERS.find((name) => name === event.target.value);
        if (selected) setCounter(selected);
      }}>
      {MANUAL_COUNTERS.map((name) => <option key={name} value={name}>{name}</option>)}
    </select></label>
    <button type="button" className="btn small" aria-label={`Add counter to ${card.name}`} disabled={count >= 999} onClick={() => change(counter, 1)}>+</button>
    <button type="button" className="btn small" aria-label={`Remove counter from ${card.name}`} disabled={count <= 0} onClick={() => change(counter, -1)}>-</button>
    {Object.entries(card.counters).map(([name, value]) => <span className="badge" key={name}>{name}: {value}</span>)}
  </>;
}

type ManualDestination = ManualZone | "library-top";
const MANUAL_ZONES: readonly { id: ManualDestination; label: string }[] = [
  { id: "library-top", label: "Library top" },
  { id: "library", label: "Library bottom" },
  { id: "hand", label: "Hand" },
  { id: "battlefield", label: "Battlefield" },
  { id: "graveyard", label: "Graveyard" },
  { id: "exile", label: "Exile" },
  { id: "command", label: "Command zone" },
];

function ManualMoveSelect({ card, from, move, disabled }: {
  card: ManualCard; from: ManualZone; move: (card: ManualCard, from: ManualZone, to: ManualDestination) => void; disabled?: boolean;
}) {
  return <label>Move to <select aria-label={`Move ${card.name} from ${from}`} value="" disabled={disabled}
    onChange={(event) => {
      const target = MANUAL_ZONES.find(({ id }) => id === event.target.value);
      if (target && (target.id !== from || from === "library")) move(card, from, target.id);
    }}>
    <option value="">Choose zone</option>
    {MANUAL_ZONES.filter(({ id }) => id !== from || from === "library").map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
  </select></label>;
}

function useManualZoneDrag(move: (card: ManualCard, from: ManualZone, to: ManualDestination) => void) {
  const [dragging, setDragging] = useState<{ card: ManualCard; from: ManualZone } | null>(null);
  const start = (event: DragEvent, card: ManualCard, from: ManualZone) => {
    event.dataTransfer.setData("text/plain", card.id);
    event.dataTransfer.effectAllowed = "move";
    setDragging({ card, from });
  };
  const target = (to: ManualZone) => ({
    onDragOver: (event: DragEvent) => { if (dragging && dragging.from !== to) event.preventDefault(); },
    onDrop: (event: DragEvent) => {
      if (!dragging || dragging.from === to) return;
      event.preventDefault();
      move(dragging.card, dragging.from, to);
      setDragging(null);
    },
  });
  return { start, target, end: () => setDragging(null) };
}

function ManualSolo({ cards }: { cards: readonly DeckCard[] }) {
  const [game, setGame] = useState<ManualGame | null>(null);
  const [tokenName, setTokenName] = useState("");
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [roll, setRoll] = useState("");

  useEffect(() => {
    setGame(null);
    setShowLibrary(false);
  }, [cards]);

  const newGame = (mulligans = 0) => setGame(startManualGame(cards, mulligans));
  const move = (card: ManualCard, from: ManualZone, to: ManualDestination) => {
    setGame((current) => current ? moveManualCard(current, card.id, from, to === "library-top" ? "library" : to,
      to === "library-top" ? { libraryPosition: "top" } : to === "library" ? { libraryPosition: "bottom" } : {}) : current);
  };
  const drag = useManualZoneDrag(move);
  const play = (card: ManualCard) => setGame((current) => current ? playManualCard(current, card.id) : current);

  if (!game) {
    return (
      <section className="play-panel">
        <h2>Solo game</h2>
        <p>Play offline with a saved deck. Rules are resolved by you, and no game action changes the saved deck or collection.</p>
        <button type="button" className="btn primary" disabled={!cards.some((card) => card.zone === "main" && card.quantity > 0)} onClick={() => newGame()}>
          New solo game
        </button>
        {!cards.some((card) => card.zone === "main" && card.quantity > 0) && <p className="note">Add cards to the main deck before starting.</p>}
      </section>
    );
  }

  const zone = (title: string, from: ManualZone, values: readonly ManualCard[], body: (card: ManualCard) => ReactNode, extra?: ReactNode) => (
    <section className="play-zone" data-zone={from} {...drag.target(from)}>
      <h3>{title} <span className="cnt">{values.length}</span>{extra}</h3>
      <div className="play-card-row">{values.map((card) => <article className={card.tapped ? "play-card tapped" : "play-card"} key={card.id}
        draggable={from !== "hand" || game.bottom === 0} onDragStart={(event) => drag.start(event, card, from)} onDragEnd={drag.end}>
        {(from !== "hand" || game.bottom === 0) && <span className="play-drag-handle" aria-hidden="true">Drag</span>}
        {cardPicture(card)}
        <div className="play-card-actions">{body(card)}<ManualMoveSelect card={card} from={from} move={move} disabled={from === "hand" && game.bottom > 0} />
          {card.token && <button type="button" className="btn small" aria-label={`Remove ${card.name} token`} onClick={() => setGame((current) => current ? removeManualToken(current, card.id, from) : current)}>Remove token</button>}
        </div>
      </article>)}</div>
    </section>
  );

  return (
    <div className="play-panel">
      <div className="play-toolbar">
        <button type="button" className="btn small primary" onClick={() => newGame()}>New game</button>
        <button type="button" className="btn small" onClick={() => newGame(game.mulligans + 1)}>Mulligan</button>
        <button type="button" className="btn small" disabled={!game.library.length} onClick={() => setGame((current) => current ? drawManualCards(current) : current)}>Draw</button>
        <button type="button" className="btn small" disabled={game.library.length < 2} onClick={() => setGame((current) => current ? shuffleManualLibrary(current) : current)}>Shuffle library</button>
        <button type="button" className="btn small" onClick={() => setGame((current) => current ? nextManualTurn(current) : current)}>Next turn and untap</button>
        <button type="button" className="btn small" disabled={!game.battlefield.some((card) => card.tapped)} onClick={() => setGame((current) => current ? untapManualBattlefield(current) : current)}>Untap all</button>
        <button type="button" className="btn small" onClick={() => setShowLibrary((current) => !current)}>{showLibrary ? "Hide library" : "Show library"}</button>
        <span className="phpos">Turn {game.turn} · {game.library.length} in library · {game.mulligans} mulligans</span>
      </div>
      {game.bottom > 0 && <p className="legalbar warn">Choose {game.bottom} card{game.bottom === 1 ? "" : "s"} from your hand to put on the bottom.</p>}
      <div className="play-totals">
        <span>Life <button type="button" className="btn small" aria-label="Lose one life" onClick={() => setGame((current) => current ? changeManualTotal(current, "life", -1) : current)}>-</button> <b>{game.life}</b> <button type="button" className="btn small" aria-label="Gain one life" onClick={() => setGame((current) => current ? changeManualTotal(current, "life", 1) : current)}>+</button></span>
        <span>Poison <button type="button" className="btn small" aria-label="Remove one poison counter" onClick={() => setGame((current) => current ? changeManualTotal(current, "poison", -1) : current)}>-</button> <b>{game.poison}</b> <button type="button" className="btn small" aria-label="Add one poison counter" onClick={() => setGame((current) => current ? changeManualTotal(current, "poison", 1) : current)}>+</button></span>
        <span>Energy <button type="button" className="btn small" aria-label="Remove one energy counter" disabled={game.energy <= 0} onClick={() => setGame((current) => current ? changeManualTotal(current, "energy", -1) : current)}>-</button> <b>{game.energy}</b> <button type="button" className="btn small" aria-label="Add one energy counter" disabled={game.energy >= 999} onClick={() => setGame((current) => current ? changeManualTotal(current, "energy", 1) : current)}>+</button></span>
        <form className="play-token" onSubmit={(event) => {
          event.preventDefault();
          setGame((current) => current ? addManualToken(current, tokenName) : current);
          setTokenName("");
        }}>
          <label htmlFor="play-token-name">Token</label>
          <input id="play-token-name" value={tokenName} onChange={(event) => setTokenName(event.target.value)} maxLength={100} />
          <button type="submit" className="btn small" disabled={!tokenName.trim()}>Add</button>
        </form>
        <span className="play-random">
          <button type="button" className="btn small" onClick={() => setRoll(`d20: ${1 + Math.floor(Math.random() * 20)}`)}>Roll d20</button>
          <button type="button" className="btn small" onClick={() => setRoll(Math.random() < 0.5 ? "Coin: heads" : "Coin: tails")}>Flip coin</button>
          {roll && <b role="status">{roll}</b>}
        </span>
      </div>
      {zone("Command zone", "command", game.command, (card) => <button type="button" className="btn small" onClick={() => move(card, "command", "battlefield")}>Play</button>)}
      {zone("Battlefield", "battlefield", game.battlefield, (card) => <>
        <button type="button" className="btn small" onClick={() => setGame((current) => current ? toggleManualTap(current, card.id) : current)}>{card.tapped ? "Untap" : "Tap"}</button>
        <ManualCounterControls card={card} change={(name, delta) => setGame((current) => current ? changeManualCounter(current, card.id, name, delta) : current)} />
        <button type="button" className="btn small" onClick={() => setGame((current) => current ? copyManualCard(current, card.id) : current)}>Copy</button>
        <button type="button" className="btn small" onClick={() => move(card, "battlefield", "graveyard")}>Graveyard</button>
        <button type="button" className="btn small" onClick={() => move(card, "battlefield", "exile")}>Exile</button>
        <button type="button" className="btn small" onClick={() => setGame((current) => current ? moveManualCard(current, card.id, "battlefield", "battlefield", { faceDown: !card.faceDown }) : current)}>{card.faceDown ? "Reveal" : "Face down"}</button>
        <label>Attached to <select aria-label={`Attach ${card.name}`} value={card.attachedTo ?? ""}
          onChange={(event) => setGame((current) => current ? attachManualCard(current, card.id, event.target.value || null) : current)}>
          <option value="">Nothing</option>
          {game.battlefield.filter((target) => target.id !== card.id).map((target) =>
            <option value={target.id} key={target.id} disabled={!canAttachManualCard(game, card.id, target.id)}>{target.name}</option>)}
        </select></label>
      </>)}
      {zone("Hand", "hand", game.hand, (card) => <button type="button" className="btn small primary" onClick={() => play(card)}>{game.bottom > 0 ? "Put on bottom" : "Play"}</button>)}
      {zone("Graveyard", "graveyard", game.graveyard, (card) => <button type="button" className="btn small" onClick={() => move(card, "graveyard", "hand")}>Return to hand</button>)}
      {zone("Exile", "exile", game.exile, (card) => <button type="button" className="btn small" onClick={() => move(card, "exile", "hand")}>Return to hand</button>)}
      <section className="play-zone" data-zone="library" {...drag.target("library")}><h3>Library <span className="cnt">{game.library.length}</span></h3>
        {showLibrary && <>
        <label>Search library <input value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} /></label>
        <div className="play-library-list">{game.library.filter((card) => card.name.toLowerCase().includes(libraryQuery.trim().toLowerCase())).map((card) =>
          <span key={card.id} draggable onDragStart={(event) => drag.start(event, card, "library")} onDragEnd={drag.end}>{card.name} <button type="button" className="btn small" aria-label={`Put ${card.name} into hand`}
            onClick={() => move(card, "library", "hand")}>To hand</button><ManualMoveSelect card={card} from="library" move={move} />
            {card.token && <button type="button" className="btn small" aria-label={`Remove ${card.name} token`}
              onClick={() => setGame((current) => current ? removeManualToken(current, card.id, "library") : current)}>Remove token</button>}</span>)}</div>
        </>}
      </section>
      <p className="note">Solo play does not enforce Magic rules. The game stays in this browser session and is lost when the page is refreshed or closed.</p>
    </div>
  );
}

export function PlayView() {
  const store = useApp();
  const [selectedDeckId, setSelectedDeckId] = useState(store.deck?.id ?? "");

  useEffect(() => {
    if (!selectedDeckId && store.decks[0]) setSelectedDeckId(store.decks[0].id);
  }, [selectedDeckId, store.decks]);

  useEffect(() => {
    if (selectedDeckId && store.deck?.id !== selectedDeckId) void store.openDeck(selectedDeckId);
  }, [selectedDeckId, store.deck?.id, store.openDeck]);

  const deck = store.deck?.id === selectedDeckId ? store.deck : null;

  return (
    <div className="view" id="view-play">
      <div className="play-heading">
        <div><h1><Icon name="playtest" /> Play</h1><p>Try out saved decks on your own without changing your collection or deck list.</p></div>
        <label>Saved deck <select value={selectedDeckId} onChange={(event) => setSelectedDeckId(event.target.value)}>
          <option value="">Choose a deck</option>
          {store.decks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
      </div>
      {!deck && <div className="empty"><Icon name="deck" /><b>Choose a saved deck to play</b>
        <button type="button" className="btn" onClick={() => store.setView("deck")}>Open Decks</button>
      </div>}
      {deck && <ManualSolo cards={deck.cards} />}
    </div>
  );
}
