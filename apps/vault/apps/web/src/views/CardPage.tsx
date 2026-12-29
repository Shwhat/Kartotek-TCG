// ---------- card page: the card's art, text, versions with prices, rulings and what you own ----------
import { CardSections, CardTextAndLeadership, FoundIn, type Market, StorePrices, type Version, VersionList } from "../components/CardSections";
import { SymbolText } from "../components/SymbolPicker";
import { addCardToWishlist, addMenuItems } from "../components/AddButtons";
import { PriceHistory } from "./PriceHistory";
import { useEffect, useState } from "react";
import type { Action } from "../actions";
import { request } from "../api";
import { Icon } from "../icons";
import { usePhone } from "../narrow";
import { useApp } from "../store";
import type { CardDetail } from "../types";

type Ruling = { date: string; text: string };

/** Scryfall's art crop sits beside the normal image under the same address. */
const artOf = (url: string | null) => (url && url.includes("/normal/") ? url.replace("/normal/", "/art_crop/") : url);

/** The card's picture on a phone, as large as the screen allows. The sharper size takes over once it has loaded; without it the first one stays. */
function CardPicture({ url, name }: { url: string; name: string }) {
  const [src, setSrc] = useState(url);
  useEffect(() => {
    setSrc(url);
    if (!url.includes("/normal/")) return;
    const large = new Image();
    large.onload = () => setSrc(large.src);
    large.src = url.replace("/normal/", "/large/");
    return () => { large.onload = null; };
  }, [url]);
  return <img className="cardimg" src={src} alt={name} />;
}

export function CardPage({ actions }: { actions: Record<string, Action> }) {
  const store = useApp();
  const phone = usePhone();
  const id = store.cardPage!;
  const [card, setCard] = useState<(CardDetail & { power?: string | null; toughness?: string | null }) | null>(null);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setCard(null);
    setError("");
    request<CardDetail>(`/api/cards/${encodeURIComponent(id)}`).then((value) => { if (active) setCard(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load the card."); });
    return () => { active = false; };
  }, [id]);

  const close = () => store.setCardPage(null);
  if (error) return <div className="view cardpage"><div className="cpbar"><button type="button" className="btn" onClick={close}>Back</button></div><div className="emptynote err">{error}</div></div>;
  if (!card) return <div className="view cardpage"><div className="emptynote">Loading the card</div></div>;

  const fab: Array<[string, () => void]> = [
    ...addMenuItems(store, card).map((item): [string, () => void] => [item.label, item.run]),
    ["Add as proxy", () => void store.addToCollection(card.id, card.name, undefined, undefined, true)],
    ["Add to wishlist", () => void addCardToWishlist(store, card)],
  ];
  return (
    <div className="view cardpage" id="view-card">
      {phone ? <>
        <div className="cptop">
          <button type="button" className="cpback" aria-label="Back" onClick={close}>←</button>
          <h2>{card.name}</h2>
        </div>
        <div className="list cpbody cpfit">
          <div className="cardpanel">
            {card.image_url && <CardPicture key={card.id} url={card.image_url} name={card.name} />}
            <div>
              <div className="cptype">{card.type_line}</div>
              <CardSections key={card.id} card={card} onVersion={store.setCardPage} />
            </div>
          </div>
        </div>
      </> : <>
        <div className="cpart" style={artOf(card.image_url) ? { backgroundImage: `url("${artOf(card.image_url)}")` } : undefined}>
          <button type="button" className="cpback" aria-label="Back" onClick={close}>←</button>
          <span className="cpartname">{card.name}</span>
        </div>
        <div className="list cpbody">
          <div className="cphead">
            <div><h2>{card.name}</h2><div className="cptype">{card.type_line}</div></div>
            <div className="cpright"><span className="mana">{card.mana_cost ? <SymbolText text={card.mana_cost} /> : null}</span>{card.power != null && <b className="cppt">{card.power}/{card.toughness}</b>}</div>
          </div>
          <CardTabs key={card.id} card={card} />
        </div>
      </>}
      <button type="button" className="fab" aria-label="Card actions" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" /></button>
      {menu && (
        <div className="fabmenu" role="menu">
          {fab.map(([label, run]) => <button key={label} type="button" role="menuitem" className="pmrow" onClick={() => { setMenu(false); run(); }}><span>{label}</span></button>)}
          {actions.scan && <button type="button" role="menuitem" className="pmrow" onClick={() => { setMenu(false); close(); actions.scan!.run(); }}><span>Scan cards</span></button>}
        </div>
      )}
    </div>
  );
}

/** The wide card page's text, owned copies and tabs. The phone shows the Card panel's sections instead. */
function CardTabs({ card }: { card: CardDetail }) {
  const store = useApp();
  const { id, owned } = card;
  const currency = store.prefs.currency;
  const [versions, setVersions] = useState<Version[]>([]);
  const [rulings, setRulings] = useState<Ruling[] | null>(null);
  const [rulingsError, setRulingsError] = useState("");
  const [tab, setTab] = useState<"versions" | "rulings" | "prices" | "stores" | "found">("versions");
  // MTGJSON details (0.21.0): every store's prices, the printed text, leadership and where the printing comes from
  const [market, setMarket] = useState<Market | null>(null);

  useEffect(() => {
    let active = true;
    request<Version[]>(`/api/cards/${encodeURIComponent(id)}/printings`).then((value) => { if (active) setVersions(value); }).catch(() => undefined);
    request<Ruling[]>(`/api/cards/${encodeURIComponent(id)}/rulings`).then((value) => { if (active) setRulings(value); })
      .catch((reason: unknown) => { if (active) setRulingsError(reason instanceof Error ? reason.message : "Could not load rulings."); });
    request<Market>(`/api/cards/${encodeURIComponent(id)}/market`).then((value) => { if (active) setMarket(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [id]);

  return (
    <>
      <CardTextAndLeadership key={card.id} card={card} market={market} />
      <div className="cpowned">
        {owned.allPrintings + (owned.proxies ?? 0) === 0 ? <span className="sub">Not in your collections</span> : owned.collections.map((place) => (
          <span key={place.id} className="badge">{place.name}: {place.allPrintings}{place.proxies ? ` (+${place.proxies} proxy)` : ""}</span>
        ))}
        {card.wanted.map((place) => <span key={place.id} className="badge wish">Wanted in {place.name}</span>)}
      </div>
      <div className="seg cptabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "versions"} className={tab === "versions" ? "on" : ""} onClick={() => setTab("versions")}>Versions</button>
        <button type="button" role="tab" aria-selected={tab === "rulings"} className={tab === "rulings" ? "on" : ""} onClick={() => setTab("rulings")}>Rulings</button>
        <button type="button" role="tab" aria-selected={tab === "stores"} className={tab === "stores" ? "on" : ""} onClick={() => setTab("stores")}>Prices</button>
        <button type="button" role="tab" aria-selected={tab === "prices"} className={tab === "prices" ? "on" : ""} onClick={() => setTab("prices")}>Price history</button>
        <button type="button" role="tab" aria-selected={tab === "found"} className={tab === "found" ? "on" : ""} onClick={() => setTab("found")}>Found in</button>
      </div>
      {tab === "versions" && <VersionList cardId={card.id} versions={versions} currency={currency} onSelect={store.setCardPage} />}
      {tab === "prices" && <PriceHistory cardId={card.id} currency={currency} mainSource={market?.mainSource} />}
      {tab === "stores" && <StorePrices market={market} />}
      {tab === "found" && <FoundIn store={store} market={market} />}
      {tab === "rulings" && (
        <div className="cprulings">
          {rulingsError && <p className="note err" role="alert">Could not load rulings: {rulingsError}</p>}
          {rulings === null && !rulingsError && <p className="note">Loading rulings</p>}
          {rulings?.length === 0 && <p className="note">No rulings</p>}
          {rulings?.map((ruling, index) => <div className="cpruling" key={index}><span className="sub">{ruling.date}</span><p>{ruling.text}</p></div>)}
        </div>
      )}
    </>
  );
}
