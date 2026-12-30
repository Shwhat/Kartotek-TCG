// ---------- the Commander brackets in the Wiki: what they mean, how a deck gets its bracket and the cards that count ----------
import { useEffect } from "react";
import { BRACKETS_AS_OF, BRACKETS_SOURCE, COMBOS, GAME_CHANGER_GROUPS, GAME_CHANGERS, LAND_DENIAL } from "../../../server/src/deck-bracket";
import { useKept } from "../kept";
import type { Store } from "../store";
import { openWikiPage } from "./NotesPane";

type Block = { heading: string } | { text: string } | { list: string[] } | { columns: string[]; rows: string[][] };
type Page = { id: string; title: string; blocks: Block[] };

const PAGES: Page[] = [
  {
    id: "rules", title: "The five brackets",
    blocks: [
      { text: "Commander brackets help a group find decks that make a good game together. Each deck gets a number from 1 to 5, and players compare numbers before they start. They come from Wizards of the Coast, are still called a beta, and are a starting point for a talk with your group, not rules that make a deck illegal." },
      { columns: ["Bracket", "Name", "What it is for", "Usual turns"], rows: [
        ["1", "Exhibition", "Showing off a theme, a story or a joke. Winning comes second, and a group may bend the rules for it.", "About 9"],
        ["2", "Battlecruiser", "Slower games with big plays, where everyone gets time to build up.", "About 8"],
        ["3", "Clash", "Strong, well-tuned decks that still leave room for a back and forth.", "About 7"],
        ["4", "High-Power", "Fast decks with the strongest cards, within some limits.", "About 5"],
        ["5", "Unlimited", "Anything the format allows, including tournament decks (cEDH).", "Any"],
      ] },
      { heading: "What each bracket allows" },
      { columns: ["Bracket", "Game Changers", "Fast mana among them", "Two-card combos", "Several extra turns", "Mass land denial"], rows: [
        ["1 and 2", "None", "None", "No", "No", "No"],
        ["3", "Up to 3", "None", "No", "No", "No"],
        ["4", "Up to 6", "Up to 3", "Yes", "Yes", "No"],
        ["5", "Any number", "Any number", "Yes", "Yes", "Yes"],
      ] },
      { text: "The turns are how many everyone can expect to play before someone loses. A group can agree to other limits." },
      { heading: "What the words mean" },
      { list: [
        `Game Changers: an official list of ${GAME_CHANGERS.length} cards that can take over a game by themselves.`,
        "Fast mana: the Game Changers that stay in play and give more mana than they cost early on, such as Mana Vault. Sol Ring is not one of them; every deck may have it.",
        "Two-card combo: two cards that together win the game, or repeat without end.",
        "Several extra turns: planning to take more than one extra turn. One extra turn card is fine in every bracket.",
        "Mass land denial: cards that destroy, return or lock down many lands, or change what they make, such as Armageddon and Blood Moon.",
      ] },
    ],
  },
  {
    id: "estimate", title: "How a deck gets its bracket",
    blocks: [
      { text: "Kartotek reads the main deck and the commander of each Commander deck and gives it the lowest bracket that allows all of its cards. The sideboard and maybeboard do not count, and the bracket changes when the cards do." },
      { heading: "How the cards are counted" },
      { text: "Every deck starts at bracket 2. Each line below that fits the deck raises it to the bracket shown, and the highest one counts." },
      { columns: ["In the deck", "Bracket"], rows: [
        ["None of the cards below", "2"],
        ["1 to 3 Game Changers", "3"],
        ["4 to 6 Game Changers", "4"],
        ["1 to 3 fast mana Game Changers", "4"],
        ["Both cards of a known two-card combo", "4"],
        ["2 or more cards that give an extra turn", "4"],
        ["7 or more Game Changers", "5"],
        ["4 or more fast mana Game Changers", "5"],
        ["Any mass land denial card", "5"],
      ] },
      { text: "For example, a deck with Rhystic Study and Smothering Tithe has 2 Game Changers, so it is bracket 3. Add Mana Vault, which is fast mana, and it becomes bracket 4." },
      { heading: "What the cards cannot show" },
      { list: [
        "Why you built the deck. Bracket 1 is about the idea behind a deck, so Kartotek never picks it for you.",
        "How fast the deck is. A deck without Game Changers can still win early, and then belongs in a higher bracket.",
        "How you play it. Two cards of a combo can be in a deck by accident, and an extra turn card can be there for one big turn.",
        "Every combo. Kartotek knows the well-known two-card combos and mass land denial cards, so a rare one can be missed.",
      ] },
      { heading: "Choosing it yourself" },
      { text: "Click the bracket at the top of a deck to see which cards decide it. Pick another bracket there if the estimate does not fit, and Save. The same choice is in Deck settings, in the deck's right-click menu, and on its Notes tab. The deck then keeps your choice when its cards change. Use the estimate goes back to counting the cards." },
    ],
  },
  {
    id: "cards", title: "Cards that count",
    blocks: [
      { text: "The Game Changers are the official list. Wizards of the Coast has no list of two-card combos or mass land denial cards, so those are the well-known ones Kartotek looks for." },
      ...GAME_CHANGER_GROUPS.flatMap((group): Block[] => [{ heading: `Game Changers: ${group.name.toLowerCase()} (${group.cards.length})` }, { text: group.cards.join(" \u00B7 ") }]),
      { heading: "Two-card combos" },
      { text: "Any card on the left with any card on the right." },
      { columns: ["One of these", "With one of these"], rows: COMBOS.map(([left, right]) => [left.join(" \u00B7 "), right.join(" \u00B7 ")]) },
      { heading: `Mass land denial (${LAND_DENIAL.length})` },
      { text: LAND_DENIAL.join(" \u00B7 ") },
      { heading: "Extra turns" },
      { text: "Every card whose rules text gives an extra turn counts, so there is no list." },
    ],
  },
];

// ---------- page addresses: "brackets:estimate" ----------

const addressOf = (page: Page) => `brackets:${page.id}`;
const pageAt = (id: string) => PAGES.find((page) => addressOf(page) === id);
export const isBracketPage = (id: string) => !!pageAt(id);

/** Opens the page that explains how a deck gets its bracket, in the Wiki tab. */
export function openBracketGuide(store: Store) {
  store.setView("wiki");
  openWikiPage("brackets:estimate");
}

/** The bracket pages for lists of links. */
export const BRACKET_PAGES = PAGES.map((page) => ({ id: addressOf(page), title: page.title }));

/** The bracket pages in the tree: a branch among the Commander formats, open while one of them is read. */
export function BracketTree({ openId, open }: { openId: string | null; open: (id: string) => void }) {
  const [shows, setShows] = useKept<boolean>("wiki:brackets:unfolded", false);
  const inside = !!openId && isBracketPage(openId);
  useEffect(() => { if (inside) setShows(true); }, [inside, setShows]);
  return (
    <div role="none">
      <div role="treeitem" aria-level={2} aria-selected={false} aria-expanded={shows} className="trow" style={{ paddingLeft: 20 }} onClick={() => setShows(!shows)}>
        <button type="button" className="tfold" aria-label={`${shows ? "Hide" : "Show"} pages under Commander brackets`} onClick={(event) => { event.stopPropagation(); setShows(!shows); }}>{shows ? "\u25BE" : "\u25B8"}</button>
        <span className="ttitle">Commander brackets</span>
      </div>
      {shows && (
        <div role="group" aria-label="Commander brackets">
          {BRACKET_PAGES.map((page) => (
            <div key={page.id} role="treeitem" aria-level={3} aria-selected={openId === page.id} className={openId === page.id ? "trow on" : "trow"} style={{ paddingLeft: 34 }} onClick={() => open(page.id)}>
              <span className="tfold" /><span className="ttitle" title={page.title}>{page.title}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- the search box ----------

const textsOf = (block: Block): string[] => ("heading" in block ? [block.heading] : "text" in block ? [block.text] : "list" in block ? block.list : block.rows.map((row) => row.join(", ")));

/** The pages that hold every word typed, each with the first text that holds one of them. */
export function findBracketPages(term: string): Array<{ id: string; title: string; snippet: string }> {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return PAGES.flatMap((page) => {
    const texts = page.blocks.flatMap(textsOf);
    const all = ["commander brackets", page.title, ...texts].join("\n").toLowerCase();
    if (!words.every((word) => all.includes(word))) return [];
    const text = texts.find((item) => words.every((word) => item.toLowerCase().includes(word))) ?? texts[0]!;
    const at = Math.max(0, text.toLowerCase().indexOf(words[0]!) - 30);
    return [{ id: addressOf(page), title: page.title, snippet: `${at ? "..." : ""}${text.slice(at, at + 120)}${text.length > at + 120 ? "..." : ""}` }];
  });
}

export function BracketsFound({ term, open }: { term: string; open: (id: string) => void }) {
  const found = findBracketPages(term);
  if (!found.length) return null;
  return (
    <section className="tsection">
      <h4>Commander brackets found</h4>
      <div role="listbox" aria-label="Commander bracket pages found">
        {found.map((hit) => (
          <button key={hit.id} type="button" role="option" aria-selected={false} className="trow found" onClick={() => open(hit.id)}>
            <span className="rowmain"><span className="ttitle">{hit.title}</span><span className="rowmeta">{hit.snippet}</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- the open page ----------

export function BlockView({ block }: { block: Block }) {
  if ("heading" in block) return <h3>{block.heading}</h3>;
  if ("text" in block) return <p>{block.text}</p>;
  if ("list" in block) return <ul>{block.list.map((item) => <li key={item}>{item}</li>)}</ul>;
  return (
    <div className={block.columns.length > 2 ? "brackettable wide" : "brackettable"}>
      <table>
        <thead><tr>{block.columns.map((name) => <th key={name}>{name}</th>)}</tr></thead>
        <tbody>{block.rows.map((row) => <tr key={row.join("|")}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function BracketPage({ id, open }: { id: string; open: (id: string) => void }) {
  const page = pageAt(id);
  if (!page) return null;
  const at = PAGES.indexOf(page);
  const previous = PAGES[at - 1], next = PAGES[at + 1];
  return (
    <div className="npage bracketpage">
      <div className="nhead"><h2 className="ntitle">{page.title}</h2></div>
      <div className="nsub">Commander brackets, in Formats, by the official update of {BRACKETS_AS_OF}</div>
      <div className="rulesbody">
        {page.blocks.map((block, index) => <BlockView key={index} block={block} />)}
        <div className="rulepager">
          {previous ? <button type="button" className="rulelink" onClick={() => open(addressOf(previous))}>Previous: {previous.title}</button> : <span />}
          {next ? <button type="button" className="rulelink" onClick={() => open(addressOf(next))}>Next: {next.title}</button> : <span />}
        </div>
        <p className="rulesource">Commander brackets and Game Changers are by Wizards of the Coast. <a href={BRACKETS_SOURCE} target="_blank" rel="noreferrer">Read the official article</a>.</p>
      </div>
    </div>
  );
}
