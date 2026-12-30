// ---------- a card's details as sections that open and close: the Card panel and the phone's card page ----------
import { useEffect, useState, type ReactNode } from "react";
import { request } from "../api";
import { type Store, useApp } from "../store";
import { capitalize, type CardDetail, type Currency, formatName, money, type OwnedIn, type PriceFields } from "../types";
import { PriceHistory } from "../views/PriceHistory";
import { LanguagePip, SetIcon } from "./CardMarks";
import { preconAsDeck } from "./Precons";
import { SymbolText } from "./SymbolPicker";

export type Version = PriceFields & {
  id: string; name: string; set_code: string; set_name: string; collector_number: string; rarity: string; image_url: string | null; finishes: string;
  released_at: string | null; lang?: string;
};

/** Every section of a card, from its cost and text to the copies owned. A section reads its data when it is opened. */
export function CardSections({ card, onVersion }: { card: CardDetail; onVersion: (id: string) => void }) {
  const store = useApp();
  const owned = card.owned;
  const currency = store.prefs.currency;
  const prices = card.prices;
  const copies = (item: Pick<OwnedIn, "regular" | "foil" | "etched">) =>
    [`${item.regular} regular`, `${item.foil} foil`, ...(item.etched ? [`${item.etched} etched`] : [])].join(", ");
  return (
    <>
      <details className="pgrp" open>
        <summary><h4>Card</h4></summary>
        <div className="prow"><label>Mana cost</label><span>{card.mana_cost ? <SymbolText text={card.mana_cost} /> : "None"}</span></div>
        <div className="prow"><label>Mana value</label><span>{card.mana_value ?? 0}</span></div>
        {card.power != null && card.toughness != null && <div className="prow"><label>Power / toughness</label><span>{card.power}/{card.toughness}</span></div>}
        {card.oracle_text && <div className="oracle"><SymbolText text={card.oracle_text} /></div>}
      </details>
      <details className="pgrp">
        <summary>Format legality</summary>
        <CardLegalities legalities={card.legalities} />
      </details>
      <PanelSection title="Printed text and leadership">
        <PanelMarket key={card.id} card={card} section="details" />
      </PanelSection>
      <CardRulingsSection cardId={card.id} />
      <PanelSection title="Versions">
        <PanelVersions key={card.id} cardId={card.id} onSelect={onVersion} />
      </PanelSection>
      <details className="pgrp" open>
        <summary><h4>Printing</h4></summary>
        <div className="prow"><label>Set</label><span>{card.set_name} ({card.set_code.toUpperCase()})</span></div>
        <div className="prow"><label>Number</label><span>{card.collector_number}</span></div>
        <div className="prow"><label>Rarity</label><span>{capitalize(card.rarity)}</span></div>
        {card.artist && <div className="prow"><label>Artist</label><span>{card.artist}</span></div>}
        {card.released_at && <div className="prow"><label>Released</label><span>{card.released_at}</span></div>}
        {card.flavor_name && <div className="prow"><label>Also printed as</label><span>{card.flavor_name}</span></div>}
      </details>
      <PanelSection title="Store prices">
        <PanelMarket key={card.id} card={card} section="prices" />
      </PanelSection>
      <PanelSection title="Price history">
        <PanelMarket key={card.id} card={card} section="history" />
      </PanelSection>
      <PanelSection title="Found in">
        <PanelMarket key={card.id} card={card} section="found" />
      </PanelSection>
      <details className="pgrp" open>
        <summary><h4>Prices</h4></summary>
        <div className="prow"><label>Regular</label><span>{money(prices?.usd, currency)}</span></div>
        <div className="prow"><label>Foil</label><span>{money(prices?.usd_foil, currency)}</span></div>
        {prices?.usd_etched !== null && prices?.usd_etched !== undefined && (
          <div className="prow"><label>Etched</label><span>{money(prices.usd_etched, currency)}</span></div>)}
        {card.pricesUpdatedAt && <p className="note">{new Date(card.pricesUpdatedAt).toLocaleDateString()}</p>}
      </details>
      <details className="pgrp" open>
        <summary><h4>Owned</h4></summary>
        <div className="prow"><label>This printing</label><span>{copies(owned)}</span></div>
        <div className="prow"><label>All printings</label><span>{owned.allPrintings}</span></div>
        {owned.collections.map((item) => (
          <div className="prow" key={item.id}><label title={item.name}>{item.name}</label>
            <span>{item.regular || item.foil || item.etched ? copies(item) : item.allPrintings ? "Other printings only" : "No real copies"}
              {item.allPrintings > item.regular + item.foil + item.etched ? ` (${item.allPrintings} with other printings)` : ""}{item.trade ? `, ${item.trade} for trade` : ""}{item.proxies ? `, ${item.proxies} ${item.proxies === 1 ? "proxy" : "proxies"}` : ""}</span></div>
        ))}
        {!owned.collections.length && <p className="note">Not owned</p>}
        {card.wanted.map((item) => (
          <div className="prow" key={item.id}><label title={item.name}>{item.name}</label><span>Wanted: {item.allPrintings} {item.allPrintings === 1 ? "copy" : "copies"} (wishlist)</span></div>
        ))}
      </details>
    </>
  );
}

function CardRulingsSection({ cardId }: { cardId: string }) {
  const [open, setOpen] = useState(false);
  return <details className="pgrp" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Rulings</summary>
    {open && <CardRulings key={cardId} cardId={cardId} />}
  </details>;
}

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className="pgrp" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{title}</summary>
    {open && children}
  </details>;
}

export function usePanelResource<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    request<T>(url).then((value) => { if (active) setData(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "The request failed."); });
    return () => { active = false; };
  }, [url, attempt]);
  return { data, error, retry: () => setAttempt((value) => value + 1) };
}

function PanelVersions({ cardId, onSelect }: { cardId: string; onSelect: (id: string) => void }) {
  const store = useApp();
  const { data, error, retry } = usePanelResource<Version[]>(`/api/cards/${encodeURIComponent(cardId)}/printings`);
  if (error) return <div role="alert" className="note err">Could not load versions: {error} <button type="button" className="btn small" onClick={retry}>Retry</button></div>;
  if (!data) return <p className="note">Loading versions</p>;
  return <VersionList cardId={cardId} versions={data} currency={store.prefs.currency} onSelect={onSelect} />;
}

function PanelMarket({ card, section }: { card: CardDetail; section: "prices" | "history" | "found" | "details" }) {
  const store = useApp();
  const { data, error, retry } = usePanelResource<Market>(`/api/cards/${encodeURIComponent(card.id)}/market`);
  if (error) return <div role="alert" className="note err">Could not load card market data: {error} <button type="button" className="btn small" onClick={retry}>Retry</button></div>;
  if (!data) return <p className="note">Loading card market data</p>;
  if (section === "prices") return <StorePrices market={data} />;
  if (section === "history") return <PriceHistory cardId={card.id} currency={store.prefs.currency} mainSource={data.mainSource} />;
  if (section === "details") return <CardTextAndLeadership card={card} market={data} />;
  return <FoundIn store={store} market={data} />;
}

export function CardLegalities({ legalities }: { legalities?: string }) {
  if (!legalities) return <p className="note">Format legality is unavailable for this card.</p>;
  let value: unknown;
  try {
    value = JSON.parse(legalities) as unknown;
  } catch {
    return <p className="note err" role="alert">Could not read format legality for this card.</p>;
  }
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.values(value).some((status) => typeof status !== "string")) {
    return <p className="note err" role="alert">Could not read format legality for this card.</p>;
  }
  const entries = Object.entries(value);
  if (!entries.length) return <p className="note">Format legality is unavailable for this card.</p>;
  return <div className="cardlegalities">{entries.map(([format, status]) => (
    <div key={format}><span className={`badge ${status === "legal" ? "own" : status === "banned" ? "illegal" : status === "restricted" ? "restricted" : ""}`}>{status.replace(/_/g, " ")}</span>
      <span>{formatName(format.replace(/_/g, " "))}</span></div>
  ))}</div>;
}

export function CardRulings({ cardId }: { cardId: string }) {
  const [rulings, setRulings] = useState<Array<{ date: string; text: string }> | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setRulings(null);
    setError("");
    request<Array<{ date: string; text: string }>>(`/api/cards/${encodeURIComponent(cardId)}/rulings`)
      .then((value) => { if (active) setRulings(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load rulings."); });
    return () => { active = false; };
  }, [cardId, attempt]);
  return <div className="cprulings">
    {error && <div role="alert" className="note err">Could not load rulings: {error} <button type="button" className="btn small" onClick={() => setAttempt((value) => value + 1)}>Retry</button></div>}
    {rulings === null && !error && <p className="note">Loading rulings</p>}
    {rulings?.length === 0 && <p className="note">No rulings</p>}
    {rulings?.map((ruling, index) => <div className="cpruling" key={index}><span className="sub">{ruling.date}</span><p>{ruling.text}</p></div>)}
  </div>;
}

export function VersionList({ cardId, versions, currency, onSelect }: {
  cardId: string; versions: Version[]; currency: Currency; onSelect: (id: string) => void;
}) {
  const rows = [...versions].sort((a, b) => (a.id === cardId ? -1 : b.id === cardId ? 1 : 0));
  return <div className="cpversions">
    <div className="cpnote sub">Market price ({currency.toUpperCase()})</div>
    {rows.length === 0 && <p className="note">No versions found.</p>}
    {rows.map((version) => {
      const finishes = version.finishes ? version.finishes.split(",") : ["nonfoil", "foil"];
      return <button type="button" key={version.id} className={version.id === cardId ? "cpver on" : "cpver"} onClick={() => onSelect(version.id)}
        onKeyDown={(event) => { if (event.key === "Enter") event.stopPropagation(); }}>
        {version.image_url ? <img className="thumb-img" src={version.image_url} alt="" loading="lazy" /> : <span className="thumb-img none">MV</span>}
        <span className="cpvermain">
          <b><SetIcon code={version.set_code} />{version.set_name} ({version.set_code.toUpperCase()}) <LanguagePip lang={version.lang} /></b>
          <span className="sub">#{version.collector_number} {capitalize(version.rarity)}{version.released_at ? `, ${version.released_at.slice(0, 4)}` : ""}</span>
        </span>
        <span className="cpprices">
          {finishes.includes("nonfoil") && <span><span className="sub">Regular</span> {money(version.price_usd, currency)}</span>}
          {finishes.includes("foil") && <span><span className="sub">Foil</span> {money(version.price_usd_foil, currency)}</span>}
          {finishes.includes("etched") && <span><span className="sub">Etched</span> {money(version.price_usd_etched ?? version.price_usd_foil, currency)}</span>}
        </span>
      </button>;
    })}
  </div>;
}

type StoreRow = { store: string; label: string; currency: string; r: number | null; rf: number | null; re: number | null; b: number | null; bf: number | null; be: number | null };
export type Market = {
  mainSource: string; prices: StoreRow[]; oracleText: string | null; typeLine: string | null; printedText: string | null; printedType: string | null;
  isReprint: boolean; isStarter: boolean; leadership: { commander: boolean; oathbreaker: boolean; brawl: boolean } | null; hasRecord: boolean;
  foundIn: Array<{ id: string; name: string; setCode: string; product: string; productLabel: string; deckName: string | null; deckCode: string | null; finishes: number[] }>;
};

export function CardTextAndLeadership({ card, market }: { card: CardDetail; market: Market | null }) {
  const [printed, setPrinted] = useState(false);
  const text = printed && market?.printedText ? market.printedText : card.oracle_text;
  const leaders = (["commander", "oathbreaker", "brawl"] as const).filter((format) => market?.leadership?.[format]);
  return <>
    {market?.printedText && (market.printedText !== market.oracleText || (market.printedType && market.printedType !== market.typeLine)) && (
      <div className="cptextbar">
        <div className="seg" role="group" aria-label="Card text">
          <button type="button" className={printed ? "" : "on"} aria-pressed={!printed} onClick={() => setPrinted(false)}>Oracle</button>
          <button type="button" className={printed ? "on" : ""} aria-pressed={printed} onClick={() => setPrinted(true)}>Printed</button>
        </div>
        {printed && market.printedType && <span className="sub">{market.printedType}</span>}
      </div>
    )}
    {text && <div className="cptext">{text.split("\n").map((line, index) => <p key={index}><SymbolText text={line} /></p>)}</div>}
    {(leaders.length > 0 || market?.isReprint) && <div className="cplead">
      {leaders.map((format) => <span key={format} className="badge">Can lead {format === "commander" ? "Commander" : format === "oathbreaker" ? "Oathbreaker" : "Brawl"}</span>)}
      {market?.isReprint && <span className="badge">Reprint</span>}
    </div>}
  </>;
}

const storeMoney = (value: number | null, unit: string) => (value === null ? "" : unit === "USD" ? money(value, "usd") : unit === "EUR" ? `€${value.toFixed(2)}` : `${value.toFixed(2)} tix`);

/** Prices (0.21.0): one row per store, regular, foil and etched, retail and buylist. A store with no price shows a blank cell. */
export function StorePrices({ market }: { market: Market | null }) {
  if (!market) return <p className="note">Loading the prices</p>;
  const rows = [...market.prices].sort((a, b) => (a.store === market.mainSource ? -1 : b.store === market.mainSource ? 1 : 0));
  return (
    <div className="gridwrapper">
      <table className="cpstores">
        <thead><tr><th>Store</th><th>Regular</th><th>Foil</th><th>Etched</th><th>Buylist</th><th>Buylist foil</th><th>Buylist etched</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.store} className={row.store === market.mainSource ? "main" : ""}>
              <td>{row.label}{row.store === market.mainSource ? " (main)" : ""}{row.currency !== "USD" ? <span className="sub"> {row.currency === "EUR" ? "euros" : "MTGO tix"}</span> : null}</td>
              {(["r", "rf", "re", "b", "bf", "be"] as const).map((kind) => <td key={kind}>{storeMoney(row[kind], row.currency)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!market.hasRecord && <p className="note">MTGJSON has no record of this printing yet, so only Scryfall's prices are shown.</p>}
    </div>
  );
}

/** Found in (0.21.0): every sealed product and precon the printing can come from, grouped by product type. */
export function FoundIn({ store, market }: { store: Store; market: Market | null }) {
  if (!market) return <p className="note">Loading the products</p>;
  if (!market.foundIn.length) return <p className="note">No product lists this printing.</p>;
  const groups = new Map<string, Market["foundIn"]>();
  for (const item of market.foundIn) groups.set(item.productLabel, [...(groups.get(item.productLabel) ?? []), item]);
  const finish = (codes: number[]) => codes.map((code) => (code === 1 ? "foil" : code === 2 ? "etched" : "regular")).join(", ");
  return (
    <div className="cpfound">
      {[...groups.entries()].map(([label, items]) => (
        <section key={label}>
          <h5>{label}</h5>
          {items.map((item) => (
            <button key={item.id} type="button" className="lnk" title={item.deckName ? "Open its decklist as a new deck" : "Find the cards this product holds"}
              onClick={() => { if (item.deckName) void preconAsDeck(store, item.deckCode ?? item.setCode.toUpperCase(), item.deckName); else { store.setSearchText(`in:"${item.name}"`); store.setView("cards"); } }}>
              <SetIcon code={item.setCode} />{item.name} <span className="sub">({finish(item.finishes)})</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
