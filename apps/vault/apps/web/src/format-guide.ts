// ---------- what the Wiki says about each format: written for Kartotek, never copied from Wizards' text ----------
// Checked against the official format pages and the Comprehensive Rules on the date below. When a format changes, update
// its entry and the date. Ban lists are not written here: they change often, so the pages link to them.
import type { FORMATS } from "./types";

export const FORMATS_AS_OF = "December 28, 2026";
export const BAN_LIST = "https://magic.wizards.com/en/banned-restricted-list";

/** The label and value of each line in the table at the top of a page. */
export type FormatFacts = { players: string; deck: string; copies: string; sideboard: string; life: string; cards: string };
export type FormatGuide = {
  id: string; title: string;
  /** The format's name in a deck's settings, when Kartotek has it. */
  deck?: (typeof FORMATS)[number];
  about: string; facts: FormatFacts; special: string[];
  /** Rules this format uses, as places in the Magic rules. */
  rules: Array<[id: string, label: string]>;
  /** The page of whoever keeps the format's rules, or the best one there is. */
  source: [name: string, url: string];
  /** Where its banned and restricted cards are, when that is not Wizards' own list. null: it has none. */
  bans?: [name: string, url: string] | null;
};

const official = (name: string, slug: string): [string, string] => [`${name} at Wizards of the Coast`, `https://magic.wizards.com/en/formats/${slug}`];
const SIXTY = "60 or more";
const FOUR = "Up to 4, any number of basic lands";
const ONE = "1, any number of basic lands";
const SIDE = "Up to 15";
const CONSTRUCTED: FormatGuide["rules"] = [["100.2a", "Deck size and copies"], ["100.4a", "Sideboard"]];
const LIMITED: FormatGuide["rules"] = [["100.2b", "Limited decks"], ["100.4b", "Limited sideboards"]];
const COMMANDER: FormatGuide["rules"] = [["903", "Commander"], ["903.4", "Color identity"]];
const POOL = "Everything you got and did not put in your deck";
const LIMITED_COPIES = "As many as you have, any number of basic lands";

export const FORMAT_GROUPS: Array<{ name: string; formats: FormatGuide[] }> = [
  { name: "Constructed", formats: [
    {
      id: "standard", title: "Standard", deck: "standard",
      about: "Two players bring decks made from the newest sets. The cards change every year, so decks do too.",
      facts: { players: "2", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "The main sets of about the last three years" },
      special: [
        "Once a year, with the first main set of the year, the oldest sets leave Standard. This is called rotation.",
        "An older printing of a card is fine as long as the card itself is in a set that is still in Standard.",
        "Main sets with other worlds in them, such as Final Fantasy, are part of Standard too.",
      ],
      rules: CONSTRUCTED, source: official("Standard", "standard"),
    },
    {
      id: "pioneer", title: "Pioneer", deck: "pioneer",
      about: "Like Standard, but cards never leave. It reaches back to 2012, so it is stronger than Standard and milder than Modern.",
      facts: { players: "2", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "Standard sets from Return to Ravnica (2012) on" },
      special: ["There is no rotation.", "MTG Arena has Pioneer too. It was called Explorer there until May 2025."],
      rules: CONSTRUCTED, source: official("Pioneer", "pioneer"),
    },
    {
      id: "modern", title: "Modern", deck: "modern",
      about: "A fast format with a large pool of cards from 2003 on, without the oldest and most expensive ones.",
      facts: { players: "2", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "Standard sets from Eighth Edition (2003) on, and sets made for Modern, such as Modern Horizons" },
      special: ["There is no rotation.", "Cards made only for Commander decks and other extra products are not legal unless they are also in a Modern set."],
      rules: CONSTRUCTED, source: official("Modern", "modern"),
    },
    {
      id: "legacy", title: "Legacy", deck: "legacy",
      about: "Cards from all of Magic's history, with the very strongest ones banned.",
      facts: { players: "2", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "Every set, except the banned cards" },
      special: ["There is no rotation.", "Cards that Vintage limits to one copy are mostly banned here."],
      rules: CONSTRUCTED, source: official("Legacy", "legacy"),
    },
    {
      id: "vintage", title: "Vintage", deck: "vintage",
      about: "The most powerful format. Almost every card ever made may be played, even Black Lotus.",
      facts: { players: "2", deck: SIXTY, copies: "Up to 4, and 1 of a restricted card", sideboard: SIDE, life: "20", cards: "Every set, except a few banned cards" },
      special: ["The strongest cards are restricted instead of banned: one copy in the deck and sideboard together.", "There is no rotation."],
      rules: CONSTRUCTED, source: official("Vintage", "vintage"),
    },
    {
      id: "pauper", title: "Pauper", deck: "pauper",
      about: "Only commons. Decks are cheap, but the format is quick and has cards from all of Magic's history.",
      facts: { players: "2", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "Cards that were ever printed as a common" },
      special: ["A common printing on paper or in Magic Online counts, and then every printing of that card may be played.", "There is no rotation."],
      rules: CONSTRUCTED, source: official("Pauper", "pauper"),
    },
  ] },
  { name: "Commander", formats: [
    {
      id: "commander", title: "Commander", deck: "commander",
      about: "The most played format: a group of friends, each with a 100-card deck built around a legendary card, all against all. It is also called EDH.",
      facts: { players: "3 to 5, usually 4", deck: "Exactly 100 with the commander", copies: ONE, sideboard: "None", life: "40", cards: "Every set, except the banned cards" },
      special: [
        "The commander is a legendary creature, a legendary Vehicle, a legendary Spacecraft with power and toughness, or a card that says it can be your commander. Some cards let you have two.",
        "Every card must fit the commander's color identity: the colors of the mana symbols in its cost and its rules text.",
        "The commander starts in the command zone. You can cast it from there, for 2 more mana each time you did so before.",
        "When the commander would go to your hand, library, graveyard or exile, you may put it back in the command zone.",
        "A player who has taken 21 combat damage from the same commander loses.",
        "With three or more players, the first mulligan is free.",
        "Commander brackets help a group pick decks that make a good game together.",
      ],
      rules: [...COMMANDER, ["903.8", "Casting the commander"], ["903.10a", "Commander damage"], ["806", "All against all"]], source: official("Commander", "commander"),
    },
    {
      id: "duel", title: "Duel Commander", deck: "duel",
      about: "Commander for two players, meant for tournaments. Players made it, and they keep their own ban list.",
      facts: { players: "2", deck: "Exactly 100 with the commander", copies: ONE, sideboard: "None", life: "20", cards: "Every set, except its own banned cards" },
      special: [
        "There is no loss from commander damage.",
        "Its ban list is much longer than Commander's. Some cards are banned only as the commander.",
        "The site mtgdc.info stopped with Duel Commander in March 2026 and keeps only an old ban list. The committee's new site is duelcommander.org.",
        "Magic Online has its own two-player Commander, with a ban list that can differ.",
      ],
      rules: COMMANDER, source: ["Duel Commander Committee", "https://www.duelcommander.org/rules/quickrules/"], bans: ["Duel Commander ban list", "https://www.duelcommander.org/banlist/"],
    },
    {
      id: "paupercommander", title: "Pauper Commander", deck: "paupercommander",
      about: "Commander with cheap cards: an uncommon leads a deck of commons. It is also called PDH, and players made it.",
      facts: { players: "3 to 5, usually 4", deck: "Exactly 100 with the commander", copies: ONE, sideboard: "None", life: "30", cards: "99 commons and an uncommon commander" },
      special: [
        "The commander is any creature, Vehicle or Spacecraft that was printed as an uncommon. It does not have to be legendary.",
        "A card counts as a common when it has a common printing on paper or in Magic Online. MTG Arena does not count.",
        "16 combat damage from the same commander is enough to lose.",
        "Everything else works as in Commander.",
      ],
      rules: COMMANDER, source: ["PDH Home Base", "https://pdhhomebase.com/rules/"], bans: ["Pauper Commander rules and ban list", "https://pdhhomebase.com/rules/"],
    },
    {
      id: "predh", title: "PreDH", deck: "predh",
      about: "Commander as it was before Wizards of the Coast made cards for it. Players made it.",
      facts: { players: "3 to 5, usually 4", deck: "Exactly 100 with the commander", copies: ONE, sideboard: "None", life: "40", cards: "Cards from sets up to New Phyrexia (2011)" },
      special: ["It has the rules and the ban list of Commander. Only the cards differ."],
      rules: COMMANDER, source: ["PreDH guide at Draftsim", "https://draftsim.com/predh-mtg/"], bans: ["Commander's ban list at Wizards of the Coast", BAN_LIST],
    },
    {
      id: "oathbreaker", title: "Oathbreaker", deck: "oathbreaker",
      about: "Shorter games than Commander, with a planeswalker in charge and a spell of its own.",
      facts: { players: "3 to 5", deck: "Exactly 60 with the Oathbreaker and its spell", copies: ONE, sideboard: "None", life: "20", cards: "Every set, except the banned cards" },
      special: [
        "Your Oathbreaker is a planeswalker. Your Signature Spell is an instant or sorcery. Both start in the command zone.",
        "Every card, the Signature Spell too, must fit the Oathbreaker's color identity.",
        "You can cast the Signature Spell only while your Oathbreaker is on the battlefield. It goes back to the command zone afterwards.",
        "Each of the two costs 2 more mana for each time you cast it from the command zone before.",
      ],
      rules: [["903.4", "Color identity"], ["806", "All against all"]], source: official("Oathbreaker", "oathbreaker"),
    },
  ] },
  { name: "Brawl", formats: [
    {
      id: "brawl", title: "Brawl", deck: "brawl",
      about: "Commander for two players on MTG Arena, with 100-card decks.",
      facts: { players: "2, on MTG Arena", deck: "Exactly 100 with the commander", copies: ONE, sideboard: "None", life: "25", cards: "Cards on MTG Arena, except the banned cards" },
      special: [
        "A planeswalker can be the commander too.",
        "There is no loss from commander damage, and the first mulligan is free.",
        "Competitive Brawl is a separate queue with its own banned commanders.",
      ],
      rules: [["903.12", "The Brawl option"], ["903.4", "Color identity"]], source: official("Brawl", "brawl"),
    },
    {
      id: "standardbrawl", title: "Standard Brawl", deck: "standardbrawl",
      about: "The smaller Brawl: 60 cards from Standard. The Magic rules call this one Brawl.",
      facts: { players: "2 or more", deck: "Exactly 60 with the commander", copies: ONE, sideboard: "None", life: "25, or 30 with three or more players", cards: "Cards in Standard" },
      special: [
        "A planeswalker can be the commander too.",
        "There is no loss from commander damage, and the first mulligan is free.",
        "With a colorless commander you may play any number of one kind of basic land.",
        "Cards leave when they leave Standard.",
      ],
      rules: [["903.12", "The Brawl option"], ["903.4", "Color identity"]], source: ["Standard Brawl at MTG Wiki", "https://mtg.wiki/page/Standard_Brawl"], bans: ["Standard Brawl at MTG Wiki", "https://mtg.wiki/page/Standard_Brawl"],
    },
  ] },
  { name: "MTG Arena", formats: [
    {
      id: "historic", title: "Historic", deck: "historic",
      about: "Most of what MTG Arena has, in one format that never rotates.",
      facts: { players: "2, on MTG Arena", deck: SIXTY, copies: FOUR, sideboard: "Up to 15, or 7 in a single game", life: "20", cards: "Cards on MTG Arena, except the banned cards" },
      special: ["Cards that exist only on MTG Arena are legal.", "Cards that Arena had changed went back to their printed text in September 2026."],
      rules: CONSTRUCTED, source: official("Historic", "historic"),
    },
    {
      id: "timeless", title: "Timeless", deck: "timeless",
      about: "The strongest format on MTG Arena. Nothing is banned; the few worst cards are restricted.",
      facts: { players: "2, on MTG Arena", deck: SIXTY, copies: "Up to 4, and 1 of a restricted card", sideboard: "Up to 15, or 7 in a single game", life: "20", cards: "Every card on MTG Arena" },
      special: ["Restricted means one copy in the deck and sideboard together.", "There is no rotation."],
      rules: CONSTRUCTED, source: official("Timeless", "timeless"),
    },
    {
      id: "alchemy", title: "Alchemy", deck: "alchemy",
      about: "Standard with extra cards that exist only on MTG Arena. It ends on February 2, 2027.",
      facts: { players: "2, on MTG Arena", deck: SIXTY, copies: FOUR, sideboard: "Up to 15, or 7 in a single game", life: "20", cards: "Recent Standard sets and the Alchemy sets" },
      special: ["After it ends, its digital cards stay legal in Historic, Timeless and Brawl."],
      rules: CONSTRUCTED, source: ["The state of the formats, 2026, at Wizards of the Coast", "https://magic.wizards.com/en/news/mtg-arena/state-of-the-formats-2026"],
    },
    {
      id: "explorer", title: "Explorer", deck: "explorer",
      about: "The Pioneer cards that MTG Arena had. In May 2025 it became Pioneer, so new decks should use Pioneer.",
      facts: { players: "2, on MTG Arena", deck: SIXTY, copies: FOUR, sideboard: "Up to 15, or 7 in a single game", life: "20", cards: "Pioneer cards that were on MTG Arena" },
      special: ["An old Explorer deck can be changed to Pioneer in Deck settings."],
      rules: CONSTRUCTED, source: ["Pioneer comes to MTG Arena, at Wizards of the Coast", "https://magic.wizards.com/en/news/mtg-arena/announcing-pioneer"], bans: ["Pioneer's ban list at Wizards of the Coast", BAN_LIST],
    },
    {
      id: "gladiator", title: "Gladiator",
      about: "100 different cards and no commander, on MTG Arena. Players made it.",
      facts: { players: "2, on MTG Arena", deck: "100 or more", copies: ONE, sideboard: "None", life: "20", cards: "Cards on MTG Arena in their printed form, except its own banned cards" },
      special: ["A match is best of three, without a sideboard."],
      rules: [["100", "General"]], source: ["Gladiator at Wizards of the Coast", "https://magic.wizards.com/en/news/mtg-arena/mtg-arena-community-spotlight-gladiator"], bans: ["Gladiator at MTG Wiki", "https://mtg.wiki/page/Gladiator"],
    },
  ] },
  { name: "Draft and Sealed", formats: [
    {
      id: "draft", title: "Booster Draft",
      about: "You build your deck on the spot from packs that go around the table, one card at a time.",
      facts: { players: "2 to 8, best with 8", deck: "40 or more", copies: LIMITED_COPIES, sideboard: POOL, life: "20", cards: "The cards you draft, from 3 packs for each player" },
      special: [
        "Everyone opens a pack, takes one card and passes the rest, until the pack is gone. Then the next pack.",
        "The first and third packs go to the left, the second to the right.",
        "Most decks have about 17 lands and 23 other cards.",
        "A Cube Draft works the same way, with packs made from a collection of cards that someone chose.",
      ],
      rules: LIMITED, source: official("Booster Draft", "booster-draft"), bans: null,
    },
    {
      id: "picktwo", title: "Pick-Two Draft",
      about: "A draft for four players, where you take two cards at a time.",
      facts: { players: "4", deck: "40 or more", copies: LIMITED_COPIES, sideboard: POOL, life: "20", cards: "The cards you draft, from 3 packs for each player" },
      special: ["The packs go left, right, left, as in a Booster Draft.", "You play two rounds, one against one. The winners of the first round meet in the second."],
      rules: LIMITED, source: official("Pick-Two Draft", "pick-two-draft"), bans: null,
    },
    {
      id: "sealed", title: "Sealed Deck",
      about: "You open six packs and build a deck from what is in them. This is how most Prereleases are played.",
      facts: { players: "2 in each game", deck: "40 or more", copies: LIMITED_COPIES, sideboard: POOL, life: "20", cards: "The cards in your 6 packs" },
      special: ["Nothing is passed on: every card you open is yours to use."],
      rules: LIMITED, source: official("Sealed Deck", "sealed-deck"), bans: null,
    },
    {
      id: "team", title: "Team Draft and Team Sealed",
      about: "Teams of three play Limited together. Each player has a deck and plays one against one.",
      facts: { players: "6, in two teams of 3", deck: "40 or more for each player", copies: LIMITED_COPIES, sideboard: "The cards of the team that are in no deck", life: "20", cards: "Draft: 3 packs for each player. Sealed: 12 packs for each team" },
      special: [
        "In a Team Draft the players of the two teams sit in turn around the table, and nobody may talk about the draft while it goes on.",
        "In Team Sealed the three players share all the cards and make three decks from them.",
        "In Team Sealed the team wins when two of its three players win.",
      ],
      rules: [["100.2b", "Limited decks"], ["100.4d", "Sideboards of a team"]], source: official("Team Sealed Deck", "team-sealed-deck"), bans: null,
    },
    {
      id: "commanderdraft", title: "Commander Draft",
      about: "Draft first, then play Commander with what you got. It is made for sets such as Commander Legends and Commander Masters.",
      facts: { players: "4 in each game", deck: "60 or more with the commander", copies: LIMITED_COPIES, sideboard: "None", life: "40", cards: "The cards you draft, from 3 packs for each player" },
      special: ["You take two cards at a time.", "You may play the same card more than once.", "Color identity and the other rules of Commander still count."],
      rules: [["903.13", "Commander Draft"], ["903", "Commander"]], source: official("Commander Draft", "commander-limited"), bans: null,
    },
    {
      id: "conspiracy", title: "Conspiracy",
      about: "A draft with cards that change the draft itself, followed by a game with the whole group.",
      facts: { players: "3 or more", deck: "40 or more, conspiracies not counted", copies: LIMITED_COPIES, sideboard: POOL, life: "20", cards: "The cards you draft, from 3 Conspiracy packs for each player" },
      special: ["Conspiracy cards are not in your deck. They start in the command zone and work from there for the whole game.", "Some cards do something while you draft, such as letting you take an extra card."],
      rules: [["905", "Conspiracy Draft"], ["806", "All against all"]], source: official("Conspiracy", "conspiracy"), bans: null,
    },
  ] },
  { name: "Groups and teams", formats: [
    {
      id: "twoheaded", title: "Two-Headed Giant",
      about: "Two against two. Teammates sit together, take their turns together and share one life total.",
      facts: { players: "4, in two teams of 2", deck: "By the format you play: 60, 40 or a Commander deck", copies: "By the format you play", sideboard: "By the format you play", life: "30 for each team, or 60 with Commander decks", cards: "By the format you play" },
      special: [
        "The team that starts skips its first draw.",
        "Attack and block as one team: you can block creatures that attack your teammate.",
        "Hands, mana and cards on the battlefield stay your own. You may look at each other's hands and talk.",
        "A team loses with 15 poison counters, instead of 10 for one player.",
        "In Constructed, a team's two decks together may have four copies of a card, basic lands aside.",
        "An effect on each opponent hits both players of a team, so both losses come off the shared life.",
      ],
      rules: [["810", "Two-Headed Giant"], ["805", "Shared turns"]], source: official("Two-Headed Giant", "two-headed-giant"),
    },
    {
      id: "freeforall", title: "Free-for-all",
      about: "Any group, each player for themselves, with whatever decks you agree on. The last one left wins.",
      facts: { players: "3 or more", deck: "By the format you play", copies: "By the format you play", sideboard: "By the format you play", life: "20, or as the format says", cards: "By the format you play" },
      special: [
        "In one combat you may attack several players.",
        "The first mulligan is free.",
        "When a player loses, everything they own leaves the game.",
        "Very large groups can use Grand Melee, and two teams of three can play Emperor.",
      ],
      rules: [["806", "All against all"], ["802", "Attacking several players"], ["807", "Grand Melee"], ["809", "Emperor"]], source: ["Formats at Wizards of the Coast", "https://magic.wizards.com/en/formats"],
    },
    {
      id: "planechase", title: "Planechase",
      about: "Large plane cards change the rules for everyone while you travel between them. You can add it to almost any other format.",
      facts: { players: "2 or more", deck: "Your own deck, and 10 or more planar cards for each player", copies: "Every planar card different", sideboard: "By the format you play", life: "20, or as the format says", cards: "Plane and phenomenon cards, at most 2 phenomena for each player" },
      special: [
        "One plane is face up at a time, and it works for everyone.",
        "In your main phase you may roll the planar die. The first roll of a turn is free, and each one after it costs 1 more mana than the last.",
        "The Planeswalker symbol takes you to the next plane. The chaos symbol sets off the plane's chaos ability.",
        "A group may also share one planar deck.",
      ],
      rules: [["901", "Planechase"]], source: official("Planechase", "planechase"), bans: null,
    },
    {
      id: "archenemy", title: "Archenemy",
      about: "One strong villain with a deck of schemes against everyone else.",
      facts: { players: "4 or more", deck: "60 or more, and 20 or more schemes for the archenemy", copies: "At most 2 of the same scheme", sideboard: "By the format you play", life: "40 for the archenemy, 20 for each other player", cards: "Scheme cards for the archenemy" },
      special: [
        "The archenemy always goes first, and still draws a card.",
        "At the start of their first main phase each turn, the archenemy turns up the top scheme.",
        "The other players take their turns together and can block for each other, but have their own life.",
        "With Commander decks the archenemy has 60 life and the others share 60. The scheme deck is then 10 or more different schemes.",
      ],
      rules: [["904", "Archenemy"], ["805", "Shared turns"]], source: official("Archenemy", "archenemy"), bans: null,
    },
    {
      id: "vanguard", title: "Vanguard",
      about: "Each player has an oversized character card that changes their life, their hand and their rules.",
      facts: { players: "2 or more", deck: "Your own deck and 1 Vanguard card", copies: "By the format you play", sideboard: "By the format you play", life: "20, changed by the Vanguard card", cards: "By the format you play" },
      special: ["You start with seven cards, more or fewer by what the Vanguard card says. The most you may keep in hand changes with it.", "The Vanguard card works from the command zone all game."],
      rules: [["902", "Vanguard"]], source: ["Formats at Wizards of the Coast", "https://magic.wizards.com/en/formats"], bans: null,
    },
  ] },
  { name: "Older cards and casual", formats: [
    {
      id: "premodern", title: "Premodern", deck: "premodern",
      about: "Magic as it was from 1995 to 2003, before Modern begins. Players made it.",
      facts: { players: "2", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "Standard sets from Fourth Edition to Scourge" },
      special: ["Any printing of a legal card may be played, new ones too.", "Today's rules are used, so there is no mana burn."],
      rules: CONSTRUCTED, source: ["Premodern at MTG Wiki", "https://mtg.wiki/page/Premodern"], bans: ["Premodern at MTG Wiki", "https://mtg.wiki/page/Premodern"],
    },
    {
      id: "oldschool", title: "Old School", deck: "oldschool",
      about: "Only cards from 1993 and 1994. Players made it, and groups have their own versions.",
      facts: { players: "2", deck: SIXTY, copies: "Up to 4, and 1 of a restricted card", sideboard: SIDE, life: "20", cards: "Sets from Alpha to Fallen Empires" },
      special: [
        "Kartotek's card data follows the Eternal Central version, which allows Revised and Fallen Empires. The Swedish version leaves both out.",
        "Reprints are usually fine when they have the old frame and the original art.",
        "Restricted cards, and whether unused mana hurts you (mana burn), differ between groups. Ask before you play.",
      ],
      rules: CONSTRUCTED, source: ["Old School legality at Scryfall", "https://scryfall.com/docs/faqs/what-s-the-deal-with-old-school-legality-6"], bans: ["Old School at MTG Wiki", "https://mtg.wiki/page/Old_School"],
    },
    {
      id: "penny", title: "Penny Dreadful", deck: "penny",
      about: "Only the cheapest cards on Magic Online. Players made it.",
      facts: { players: "2, mostly on Magic Online", deck: SIXTY, copies: FOUR, sideboard: SIDE, life: "20", cards: "Cards that cost 0.02 tickets or less on Magic Online" },
      special: ["The list of legal cards is made again after each new Standard set, so a deck can lose cards."],
      rules: CONSTRUCTED, source: ["Penny Dreadful Magic", "https://pennydreadfulmagic.com/"], bans: ["Penny Dreadful Magic", "https://pennydreadfulmagic.com/"],
    },
    {
      id: "canadian", title: "Canadian Highlander",
      about: "100 different cards from all of Magic, where the strongest ones cost points. Players made it.",
      facts: { players: "2", deck: "100 or more", copies: ONE, sideboard: "None", life: "20", cards: "Nearly everything that Vintage allows" },
      special: ["Strong cards have a number of points, and a deck may have 10 points in all.", "There is no commander."],
      rules: [["100", "General"]], source: ["Canadian Highlander", "https://canadianhighlander.ca/points-list/"], bans: ["Canadian Highlander points list", "https://canadianhighlander.ca/points-list/"],
    },
    {
      id: "momir", title: "Momir Basic",
      about: "A deck of only basic lands. Each turn you trade one for a random creature. It is played on Magic Online.",
      facts: { players: "2, on Magic Online", deck: "60 basic lands and the Momir Vig avatar", copies: "Any number of basic lands", sideboard: "None", life: "24", cards: "Basic lands" },
      special: ["Discard a basic land to get a random creature from all of Magic. The more mana you pay, the bigger it is."],
      rules: [["902", "Vanguard"]], source: official("Momir Basic", "momir-basic"), bans: null,
    },
    {
      id: "casual", title: "Casual", deck: "casual",
      about: "Whatever you and your friends agree on. There is no list of legal cards.",
      facts: { players: "2 or more", deck: "60 or more is usual", copies: "Up to 4 is usual", sideboard: "If you like", life: "20", cards: "Your group decides" },
      special: ["Kartotek does not check Casual decks. Use it for Draft and Sealed decks as well, since the other formats expect at least 60 cards."],
      rules: [["100", "General"]], source: ["Formats at Wizards of the Coast", "https://magic.wizards.com/en/formats"], bans: null,
    },
  ] },
];

export const FORMAT_GUIDES = FORMAT_GROUPS.flatMap((group) => group.formats);

export type FormatHit = { id: string; title: string; snippet: string };
/** The formats that hold every word typed: those named so first, each with the text that holds the words. */
export function findFormats(term: string): FormatHit[] {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const hits = FORMAT_GUIDES.flatMap((format) => {
    const texts = [format.about, ...format.special, ...Object.values(format.facts)];
    if (!has([format.title, ...texts].join("\n"))) return [];
    return [{ id: format.id, title: format.title, snippet: has(format.title) ? format.about : texts.find(has) ?? format.about, rank: format.title.toLowerCase() === words.join(" ") ? 0 : has(format.title) ? 1 : 2 }];
  });
  return hits.sort((a, b) => a.rank - b.rank).map(({ rank: _rank, ...hit }) => hit);
}
