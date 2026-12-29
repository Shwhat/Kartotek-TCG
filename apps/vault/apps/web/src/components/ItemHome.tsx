// ---------- phone home screens of Collections and Decks: every cover and name, as a grid or a list ----------
import { useRef, useState } from "react";
import type { Action } from "../actions";
import { Icon } from "../icons";
import { useKeptScroll } from "../kept";
import type { ItemHome as Kind } from "../navigation";
import { useApp } from "../store";
import type { SwitchSort } from "../types";
import { DeckProfile } from "./DeckProfile";
import { choices, Picker } from "./Picker";
import { type Item, openSwitchItem, SWITCH_SORTS, switchItemMenu, useSwitchItems, useSwitchOrder } from "./Switcher";

/** Goes back from the open collection or deck to the home screen. Phones only. */
export function HomeButton({ kind }: { kind: Kind }) {
  const store = useApp();
  if (!store.phone) return null;
  const label = kind === "collection" ? "Back to all collections" : "Back to all decks";
  return <button type="button" className="btn homeback" aria-label={label} title={label} onClick={() => store.showItemHome(kind)}><Icon name="grid" /></button>;
}

/** The first screen of the Collection and Decks tabs on a phone. Tapping a cover opens that collection or deck. */
export function ItemHome({ kind, actions }: { kind: Kind; actions: Record<string, Action> }) {
  const store = useApp();
  const [term, setTerm] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const items = useSwitchItems(kind);
  const { sort, setSort, shown } = useSwitchOrder(kind, items, term);
  const pref = kind === "collection" ? "collectionHome" : "deckHome";
  const layout = store.prefs[pref];
  const loading = kind === "collection" ? store.collections === null : !store.decksLoaded;
  const own = items.filter((item) => !item.pinned);
  // All collections stands for the others, so it shows their covers together
  const found = own.flatMap((item) => item.image ? [item.image] : []);
  const covers = found.slice(0, found.length < 4 ? 2 : 4);
  useKeptScroll(`home-${kind}`, list, !loading);
  const names = kind === "collection" ? "collections" : "decks";
  const create = kind === "collection" ? actions["collection.new"] : actions.newDeck;
  const target = (item: Item) => kind === "collection" ? store.prefs.addTo === "collection" && store.prefs.targetCollection === item.id
    : store.prefs.addTo === "deck" && store.deck?.id === item.id;
  return (
    <div className="view itemhome" id={`view-${kind}-home`}>
      <div className="ihbar">
        <label className="searchbox">
          <Icon name="find" className="nicon" />
          <input value={term} placeholder={`Find a ${kind}`} aria-label={`Find a ${kind}`} onChange={(event) => setTerm(event.target.value)} />
        </label>
        <Picker label={`Sort ${names}`} prefix="Sort: " value={sort} onChange={(value) => setSort(value as SwitchSort)} options={choices(SWITCH_SORTS[kind])} />
        <div className="seg" role="group" aria-label={`Show ${names} as`}>
          {(["grid", "list"] as const).map((id) => (
            <button key={id} type="button" className={layout === id ? "on" : ""} aria-pressed={layout === id} onClick={() => store.setPrefs({ [pref]: id })}>{id === "grid" ? "Grid" : "List"}</button>
          ))}
        </div>
        <button type="button" className="btn" onClick={create?.run}>New...</button>
      </div>
      <div className={`ihitems ${layout}`} ref={list}>
        {loading ? <div className="emptynote">Loading {names}</div>
          : own.length === 0 ? <div className="empty"><Icon name={kind} /><b>No {names} yet</b><button type="button" className="btn primary" onClick={create?.run}>New {kind}...</button></div>
          : shown.length === 0 ? <div className="emptynote">Nothing matches</div>
          : shown.map((item) => (
            <button type="button" key={item.id} className="ihitem" onClick={() => openSwitchItem(store, kind, item.id)} {...switchItemMenu(store, kind, item.id)}>
              {item.pinned && covers.length > 1
                ? <span className="ihcover several" aria-hidden="true">{covers.map((src, index) => <img key={index} src={src} alt="" loading="lazy" />)}</span>
                : item.image ?? (item.pinned ? covers[0] : null) ? <img className="ihcover" src={item.image ?? covers[0]} alt="" loading="lazy" />
                : <span className="ihcover none" aria-hidden="true"><Icon name={kind} /></span>}
              <span className="ihtext">
                <b>{item.name}</b>
                <span className="sub">{item.detail}</span>
                {(item.badge || target(item)) && <span className="ihmarks">
                  {item.badge && <span className={item.badge === "Wishlist" ? "badge wish" : "badge"}>{item.badge}</span>}
                  {target(item) && <span className="target-mark strong">Adding here</span>}
                </span>}
                {kind === "deck" && layout === "list" && <DeckProfile deck={item} />}
              </span>
            </button>
          ))}
      </div>
    </div>
  );
}
