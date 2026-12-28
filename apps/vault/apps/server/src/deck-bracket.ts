// ---------- Commander brackets: what a deck's cards say about its bracket ----------
// The rules and the Game Changers list of the official Commander Brackets (Beta) update of December 14, 2026:
// the address in BRACKETS_SOURCE. When Wizards of the Coast changes them, update this file, the Wiki pages in
// web/src/components/BracketPages.tsx, the choices in DeckBracket.tsx and the Commander bracket section of the guide.

export const BRACKETS_AS_OF = "December 14, 2026";
export const BRACKETS_SOURCE = "https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026";
export type Bracket = 1 | 2 | 3 | 4 | 5;
export type BracketReason = {
  kind: "game_changers" | "fast_mana" | "extra_turns" | "combo" | "land_denial";
  /** The lowest bracket that allows these cards. */
  bracket: Bracket;
  /** Card names; for a combo, its two cards. */
  cards: string[];
};
export type BracketEstimate = { bracket: Bracket; reasons: BracketReason[] };
type BracketCard = { name: string; zone: string; oracle_text?: string | null };

/** Permanent fast mana: the Game Changers that Bracket 3 does not allow and Bracket 4 limits to three. */
const FAST_MANA = [
  "Ancient Tomb", "Chrome Mox", "Gaea's Cradle", "Gemstone Caverns", "Grim Monolith", "Lion's Eye Diamond", "Mana Vault", "Mishra's Workshop",
  "Mox Amber", "Mox Diamond", "Mox Opal", "Serra's Sanctum",
];
/** The official list, by the official categories. */
export const GAME_CHANGER_GROUPS: Array<{ name: string; cards: string[] }> = [
  { name: "Disruption", cards: [
    "Aura Shards", "Braids, Cabal Minion", "Cyclonic Rift", "Drannith Magistrate", "Farewell", "Fierce Guardianship", "Force of Will", "Glacial Chasm",
    "Grand Arbiter Augustin IV", "Humility", "Narset, Parter of Veils", "Notion Thief", "Opposition Agent", "Orcish Bowmasters", "Teferi's Protection",
    "Tergrid, God of Fright", "The Tabernacle at Pendrell Vale",
  ] },
  { name: "Tutors", cards: [
    "Crop Rotation", "Demonic Consultation", "Demonic Tutor", "Enlightened Tutor", "Entomb", "Gamble", "Gifts Ungiven", "Imperial Seal", "Intuition",
    "Mystical Tutor", "Natural Order", "Survival of the Fittest", "Tainted Pact", "Vampiric Tutor", "Worldly Tutor",
  ] },
  { name: "Resource advantage", cards: [
    "Bolas's Citadel", "Field of the Dead", "Griselbrand", "Jeska's Will", "Mana Drain", "Necropotence", "Rhystic Study", "Seedborn Muse",
    "Smothering Tithe", "Sylvan Primordial", "The One Ring",
  ] },
  { name: "Permanent fast mana", cards: FAST_MANA },
  { name: "Combo pieces", cards: ["Ad Nauseam", "Displacer Kitten", "Thassa's Oracle", "Underworld Breach"] },
];
export const GAME_CHANGERS = GAME_CHANGER_GROUPS.flatMap((group) => group.cards);

/**
 * Mass land denial. The official definition is cards that regularly destroy, exile or bounce other lands, keep lands
 * tapped, or change what four or more lands make. There is no official list, so these are the known ones.
 */
export const LAND_DENIAL = [
  "Apocalypse", "Armageddon", "Back to Basics", "Bend or Break", "Blood Moon", "Boom // Bust", "Burning of Xinye", "Cataclysm", "Catastrophe",
  "Contamination", "Death Cloud", "Decree of Annihilation", "Destructive Force", "Devastation", "Epicenter", "Fall of the Thran", "Global Ruin",
  "Harbinger of the Seas", "Hokori, Dust Drinker", "Impending Disaster", "Infernal Darkness", "Jokulhaups", "Keldon Firebombers", "Magus of the Moon",
  "Myojin of Infinite Rage", "Obliterate", "Ravages of War", "Rising Waters", "Ritual of Subdual", "Ruination", "Stasis", "Static Orb", "Sunder",
  "Tectonic Break", "Thoughts of Ruin", "Upheaval", "Wildfire", "Winter Moon", "Winter Orb", "Worldfire", "Worldslayer", "Zhao, the Moon Slayer",
];

/** Well-known two-card combos: each card on the left with each card on the right. */
export const COMBOS: Array<[string[], string[]]> = [
  [["Thassa's Oracle", "Laboratory Maniac", "Jace, Wielder of Mysteries"], ["Demonic Consultation", "Tainted Pact"]],
  [["Thassa's Oracle", "Jace, Wielder of Mysteries"], ["Enter the Infinite"]],
  [["Exquisite Blood", "Bloodthirsty Conqueror"], ["Sanguine Bond", "Vito, Thorn of the Dusk Rose", "Enduring Tenacity", "Marauding Blight-Priest",
    "Starscape Cleric", "Defiant Bloodlord", "Aetherflux Reservoir"]],
  [["Exquisite Blood"], ["Vizkopa Guildmage"]],
  [["Isochron Scepter"], ["Dramatic Reversal"]],
  [["Dualcaster Mage"], ["Twinflame", "Heat Shimmer", "Molten Duplication", "Electroduplicate", "Saw in Half", "Ghostly Flicker"]],
  [["Kiki-Jiki, Mirror Breaker"], ["Zealous Conscripts", "Pestermite", "Deceiver Exarch", "Felidar Guardian", "Restoration Angel", "Village Bell-Ringer",
    "Combat Celebrant", "Helm of the Host"]],
  [["Splinter Twin"], ["Pestermite", "Deceiver Exarch", "Village Bell-Ringer", "Zealous Conscripts"]],
  [["Helm of the Host"], ["Godo, Bandit Warlord", "Combat Celebrant", "Aurelia, the Warleader", "Scourge of the Throne"]],
  [["Niv-Mizzet, Parun", "Niv-Mizzet, the Firemind"], ["Curiosity", "Ophidian Eye", "Tandem Lookout", "Niv-Mizzet, Visionary"]],
  [["Basalt Monolith"], ["Rings of Brighthearth", "Kinnan, Bonder Prodigy", "Forsaken Monument", "Forensic Gadgeteer", "Power Artifact", "Nyxbloom Ancient"]],
  [["Grim Monolith"], ["Power Artifact"]],
  [["Heliod, Sun-Crowned"], ["Walking Ballista", "Spike Feeder"]],
  [["Archangel of Thune"], ["Spike Feeder"]],
  [["Mikaeus, the Unhallowed"], ["Triskelion"]],
  [["Phyrexian Altar"], ["Gravecrawler"]],
  [["Chatterfang, Squirrel General"], ["Pitiless Plunderer"]],
  [["Mindcrank"], ["Bloodchief Ascension", "Duskmantle Guildmage"]],
  [["Chain of Smog"], ["Professor Onyx", "Witherbloom Apprentice"]],
  [["Peregrin Took"], ["Nuka-Cola Vending Machine", "Experimental Confectioner"]],
  [["The Gitrog Monster"], ["Dakmor Salvage", "The Necrobloom"]],
  [["Bruvac the Grandiloquent"], ["Maddening Cacophony", "Traumatize", "Cut Your Losses", "Singularity Rupture", "Terisian Mindbreaker", "Fleet Swallower"]],
  [["Riverchurn Monument"], ["Maddening Cacophony", "Cut Your Losses", "Singularity Rupture"]],
  [["Deadeye Navigator"], ["Peregrine Drake", "Palinchron"]],
  [["Food Chain"], ["Squee, the Immortal", "Eternal Scourge", "Misthollow Griffin"]],
  [["Aggravated Assault"], ["Sword of Feast and Famine", "Bear Umbra", "The Reaver Cleaver", "Neheb, the Eternal", "Savage Ventmaw", "Selvala, Heart of the Wilds",
    "Old Gnawbone"]],
  [["Hellkite Charger"], ["Old Gnawbone", "Sozin's Comet", "The Reaver Cleaver"]],
  [["Blowfly Infestation"], ["Nest of Scarabs", "Hapatra, Vizier of Poisons"]],
  [["Staff of Domination", "Umbral Mantle"], ["Marwyn, the Nurturer", "Selvala, Heart of the Wilds"]],
  [["Staff of Domination"], ["Circle of Dreams Druid"]],
  [["Umbral Mantle"], ["Priest of Titania", "Elvish Archdruid"]],
  [["Scurry Oak"], ["Ivy Lane Denizen", "Rosie Cotton of South Lane"]],
  [["Basking Broodscale"], ["Rosie Cotton of South Lane"]],
  [["Ashaya, Soul of the Wild"], ["Quirion Ranger"]],
  [["Bloom Tender"], ["Freed from the Real", "Pemmin's Aura"]],
  [["Devoted Druid"], ["Vizier of Remedies", "Swift Reconfiguration", "Hazel's Brewmaster"]],
  [["Mycosynth Lattice"], ["Karn, the Great Creator", "Vandalblast"]],
  [["Vito, Thorn of the Dusk Rose"], ["Blood Tribute", "Shard of the Nightbringer"]],
  [["Animate Dead", "Dance of the Dead", "Necromancy"], ["Worldgorger Dragon"]],
  [["Animate Dead"], ["Abdel Adrian, Gorion's Ward"]],
  [["Reiterate"], ["Jeska's Will", "Mana Geyser", "Brass's Bounty"]],
  [["Painter's Servant"], ["Grindstone"]],
  [["Helm of Obedience"], ["Rest in Peace", "Leyline of the Void"]],
  [["Vesuvan Shapeshifter"], ["Brine Elemental"]],
  [["The Chain Veil"], ["Teferi, Temporal Archmage"]],
  [["Drogskol Reaver"], ["Queza, Augur of Agonies", "Shabraz, the Skyshark", "Sheoldred, the Apocalypse"]],
  [["Time Sieve"], ["Tivit, Seller of Secrets"]],
  [["Peer into the Abyss"], ["Orcish Bowmasters", "Underworld Dreams", "Bloodletter of Aclazotz"]],
];

/** Card text that gives an extra turn, not text that stops one or talks about one. */
const EXTRA_TURN = /\btakes? (?:an|one|two|three|four|five|x|that many) extra turns?\b/i;

/** A card is known by its full name or by the name of its front face. */
const keys = (name: string) => [name, name.split(" // ")[0]!].map((text) => text.toLowerCase());
const setOf = (names: string[]) => new Set(names.map((name) => name.toLowerCase()));
const isIn = (names: Set<string>, card: string) => keys(card).some((key) => names.has(key));
const gameChangers = setOf(GAME_CHANGERS);
const fastMana = setOf(FAST_MANA);
const landDenial = setOf(LAND_DENIAL);

/**
 * The lowest bracket whose limits the main deck and commander keep to, and the cards behind it. It is never below 2:
 * Bracket 1 is about what the deck is for, which its cards do not show. Null for other formats and for a deck without cards.
 */
export function estimateBracket(format: string, cards: BracketCard[]): BracketEstimate | null {
  if (format !== "commander") return null;
  const played = new Map(cards.filter((card) => card.zone === "main" || card.zone === "commander").map((card) => [card.name, card]));
  if (!played.size) return null;
  const names = [...played.keys()].sort((a, b) => a.localeCompare(b));
  const reasons: BracketReason[] = [];

  const denial = names.filter((name) => isIn(landDenial, name));
  if (denial.length) reasons.push({ kind: "land_denial", bracket: 5, cards: denial });

  const changers = names.filter((name) => isIn(gameChangers, name));
  if (changers.length) reasons.push({ kind: "game_changers", bracket: changers.length > 6 ? 5 : changers.length > 3 ? 4 : 3, cards: changers });

  const fast = names.filter((name) => isIn(fastMana, name));
  if (fast.length) reasons.push({ kind: "fast_mana", bracket: fast.length > 3 ? 5 : 4, cards: fast });

  const held = new Map(names.flatMap((name) => keys(name).map((key): [string, string] => [key, name])));
  for (const [left, right] of COMBOS) {
    for (const first of left) {
      for (const second of right) {
        const pair = [held.get(first.toLowerCase()), held.get(second.toLowerCase())];
        if (pair[0] && pair[1]) reasons.push({ kind: "combo", bracket: 4, cards: [pair[0], pair[1]] });
      }
    }
  }

  const turns = names.filter((name) => EXTRA_TURN.test(played.get(name)!.oracle_text ?? ""));
  if (turns.length > 1) reasons.push({ kind: "extra_turns", bracket: 4, cards: turns });

  reasons.sort((a, b) => b.bracket - a.bracket);
  return { bracket: reasons[0]?.bracket ?? 2, reasons };
}
