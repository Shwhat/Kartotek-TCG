// ---------- the formats in the Wiki: a list of all of them and a page for each ----------
import { useEffect } from "react";
import { BAN_LIST, findFormats, FORMAT_GROUPS, FORMAT_GUIDES, type FormatFacts, type FormatGuide, FORMATS_AS_OF } from "../format-guide";
import { useKept } from "../kept";
import { useApp } from "../store";
import { EMPTY_FILTERS, formatName } from "../types";
import { BlockView, BRACKET_PAGES, BracketTree, isBracketPage } from "./BracketPages";

// ---------- page addresses: "formats:all", "formats:modern" ----------

const ALL = "formats:all";
/** The group that holds the Commander bracket pages too. */
const BRACKET_GROUP = "Commander";
const addressOf = (format: FormatGuide) => `formats:${format.id}`;
const formatAt = (id: string) => FORMAT_GUIDES.find((format) => addressOf(format) === id);
export const isFormatPage = (id: string) => id === ALL || !!formatAt(id);

export function FormatTree({ openId, open }: { openId: string | null; open: (id: string) => void }) {
  const [unfolded, setUnfolded] = useKept<string[]>("wiki:formats:unfolded", []);
  const group = openId && isBracketPage(openId) ? BRACKET_GROUP : FORMAT_GROUPS.find((item) => item.formats.some((format) => addressOf(format) === openId))?.name;
  useEffect(() => {
    // the group of the open page shows its formats
    if (group) setUnfolded((before) => (before.includes(group) ? before : [...before, group]));
  }, [group, setUnfolded]);
  const row = (id: string, title: string, depth: number) => (
    <div key={id} role="treeitem" aria-level={depth + 1} aria-selected={openId === id} className={openId === id ? "trow on" : "trow"} style={{ paddingLeft: 6 + depth * 14 }} onClick={() => open(id)}>
      <span className="tfold" /><span className="ttitle" title={title}>{title}</span>
    </div>
  );
  return (
    <div role="tree" aria-label="Formats">
      {row(ALL, "All formats", 0)}
      {FORMAT_GROUPS.map(({ name, formats }) => {
        const shows = unfolded.includes(name);
        const toggle = () => setUnfolded(shows ? unfolded.filter((item) => item !== name) : [...unfolded, name]);
        return (
          <div key={name} role="none">
            <div role="treeitem" aria-level={1} aria-selected={false} aria-expanded={shows} className="trow" onClick={toggle}>
              <button type="button" className="tfold" aria-label={`${shows ? "Hide" : "Show"} formats under ${name}`} onClick={(event) => { event.stopPropagation(); toggle(); }}>{shows ? "\u25BE" : "\u25B8"}</button>
              <span className="ttitle">{name}</span>
            </div>
            {shows && (
              <div role="group">
                {formats.map((format) => row(addressOf(format), format.title, 1))}
                {name === BRACKET_GROUP && <BracketTree openId={openId} open={open} />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FormatsFound({ term, open }: { term: string; open: (id: string) => void }) {
  const found = findFormats(term);
  if (!found.length) return null;
  return (
    <section className="tsection">
      <h4>Formats found</h4>
      <div role="listbox" aria-label="Formats found">
        {found.map((hit) => (
          <button key={hit.id} type="button" role="option" aria-selected={false} className="trow found" onClick={() => open(`formats:${hit.id}`)}>
            <span className="rowmain"><span className="ttitle">{hit.title}</span><span className="rowmeta">{hit.snippet}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- the open page ----------

const FACTS: Array<[keyof FormatFacts, string]> = [["players", "Players"], ["deck", "Cards in a deck"], ["copies", "Copies of a card"], ["sideboard", "Sideboard"], ["life", "Starting life"], ["cards", "Cards you may use"]];

function AllFormats({ open }: { open: (id: string) => void }) {
  return (
    <>
      <p>A format says which cards you may play and how you build your deck. The rules of the game itself are the same in all of them, apart from what each page says.</p>
      {FORMAT_GROUPS.map(({ name, formats }) => (
        <section key={name}>
          <h3>{name}</h3>
          <div className="brackettable wide">
            <table>
              <thead><tr><th>Format</th><th>Players</th><th>Cards in a deck</th><th>Starting life</th></tr></thead>
              <tbody>{formats.map((format) => (
                <tr key={format.id}>
                  <td><button type="button" className="rulelink" onClick={() => open(addressOf(format))}>{format.title}</button></td>
                  <td>{format.facts.players}</td><td>{format.facts.deck}</td><td>{format.facts.life}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {name === BRACKET_GROUP && <p><button type="button" className="rulelink" onClick={() => open("brackets:rules")}>Commander brackets</button> help a group pick decks that make a good game together.</p>}
        </section>
      ))}
    </>
  );
}

function OneFormat({ format, open }: { format: FormatGuide; open: (id: string) => void }) {
  const store = useApp();
  const { deck } = format;
  const bans = format.bans === undefined ? ["Banned and restricted cards at Wizards of the Coast", BAN_LIST] as const : format.bans;
  const restricted = /restricted/.test(format.facts.copies);
  return (
    <>
      <p>{format.about}</p>
      <div className="brackettable"><table className="formatfacts"><tbody>
        {FACTS.map(([key, label]) => <tr key={key}><th scope="row">{label}</th><td>{format.facts[key]}</td></tr>)}
      </tbody></table></div>
      <h3>Good to know</h3>
      <BlockView block={{ list: format.special }} />
      {format.id === "commander" && <>
        <h3>Commander brackets</h3>
        <p>A bracket is a number from 1 to 5 that says how strong a deck is meant to be.</p>
        <p className="formatlinks">{BRACKET_PAGES.map((page) => <button key={page.id} type="button" className="rulelink" onClick={() => open(page.id)}>{page.title}</button>)}</p>
      </>}
      <h3>In the Magic rules</h3>
      <p className="formatlinks">{format.rules.map(([id, label]) => <button key={id} type="button" className="rulelink" onClick={() => open(`rules:${id}`)}>{id} {label}</button>)}</p>
      {deck && deck !== "casual" && <>
        <h3>In Kartotek</h3>
        <p>Choose {formatName(deck)} in a deck's settings, and Kartotek checks its size, its copies and whether each card is legal.</p>
        <p><button type="button" className="btn small" onClick={() => { store.setFilters({ ...EMPTY_FILTERS, format: deck }); store.setView("cards"); }}>Search cards legal in {formatName(deck)}</button></p>
        {restricted && <p className="note">The search leaves out restricted cards. A card's page shows them as restricted.</p>}
      </>}
      <h3>Read more</h3>
      <ul>
        <li><a href={format.source[1]} target="_blank" rel="noreferrer">{format.source[0]}</a></li>
        {bans && bans[1] !== format.source[1] && <li><a href={bans[1]} target="_blank" rel="noreferrer">{bans[0]}</a></li>}
      </ul>
    </>
  );
}

export function FormatPage({ id, open }: { id: string; open: (id: string) => void }) {
  const format = formatAt(id);
  const order = [{ id: ALL, title: "All formats" }, ...FORMAT_GUIDES.map((item) => ({ id: addressOf(item), title: item.title }))];
  const at = order.findIndex((item) => item.id === id);
  const previous = order[at - 1], next = order[at + 1];
  const group = FORMAT_GROUPS.find((item) => format && item.formats.includes(format));
  return (
    <div className="npage bracketpage">
      <div className="nhead"><h2 className="ntitle">{format?.title ?? "All formats"}</h2></div>
      <div className="nsub">{group ? `${group.name}, in Formats` : "Formats"}, as of {FORMATS_AS_OF}</div>
      <div className="rulesbody">
        {format ? <OneFormat format={format} open={open} /> : <AllFormats open={open} />}
        <div className="rulepager">
          {previous ? <button type="button" className="rulelink" onClick={() => open(previous.id)}>Previous: {previous.title}</button> : <span />}
          {next ? <button type="button" className="rulelink" onClick={() => open(next.id)}>Next: {next.title}</button> : <span />}
        </div>
      </div>
    </div>
  );
}
