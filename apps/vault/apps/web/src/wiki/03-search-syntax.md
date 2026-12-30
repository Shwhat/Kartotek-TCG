# Search syntax

Search syntax is a short way to say exactly which cards you want. Type it in the search box, or in **Advanced search** in the Filters panel. It also works where you add cards to a deck, a trade or the print list.

## How it works

A filter is a word, a sign and a value, with no spaces between them: `t:dragon`, `mv<=3`, `set:fdn`. Capital letters do not matter.

| To | Type | Example |
|---|---|---|
| Match several things at once | Filters with a space between them | `t:goblin c:r mv<=2` |
| Match one thing or another | `or`, with parentheses around it | `t:legendary (t:elf or t:goblin)` |
| Leave something out | A minus sign in front | `t:dragon -c:r` |
| Use a value with spaces | Quotes around the value | `o:"draw a card"` |
| Find one exact name | `!` in front | `!"Lightning Bolt"` |
| Compare a number | `=`, `!=`, `<`, `>`, `<=` or `>=` | `pow>=4` |

Words without a filter look in the name, the type and the rules text.

The fields in the **Filters** panel and the search box fill each other in. Type FDN in **Set code** and the search box shows `set:fdn`, so filling in fields is an easy way to learn the syntax.

## Searches to try

| To find | Type |
|---|---|
| Cheap red creatures | `t:creature c:r mv<=2` |
| Cards a green and white Commander deck may play | `id<=gw legal:commander` |
| Removal that fits a black Commander deck | `role:removal id<=b` |
| Rare cards you own from one set | `is:owned r:rare set:fdn` |
| Foils under a dollar | `is:foil usd<1` |
| Cards with a cat in the picture | `art:cat` |

## The card

| Filter | Finds | Example |
|---|---|---|
| `name:` | Part of the name | `name:bolt` |
| `t:` or `type:` | Part of the type line | `t:legendary` |
| `o:` or `oracle:` | Words in the rules text | `o:"enters the battlefield"` |
| `kw:` or `keyword:` | A keyword ability | `kw:flying` |
| `m:` or `mana:` | Part of the mana cost | `m:{R}{R}` |
| `mv`, `cmc` or `manavalue` | The mana value. `mv:even` and `mv:odd` work too | `mv>=4` |
| `pow` or `power`, `tou` or `toughness` | Power or toughness | `pow>=4 tou<2` |
| `role:`, `function:` or `otag:` | What the card does in a deck | `role:ramp` |
| `legal:`, `f:` or `format:` | Cards legal in a format | `legal:modern` |
| `can:` | Cards that can lead a deck: `can:commander`, `can:oathbreaker` or `can:brawl` | `can:commander c:g` |

## Color

Use the letters W (white), U (blue), B (black), R (red) and G (green), or a name such as `red` or `azorius`.

| Filter | Finds | Example |
|---|---|---|
| `c:` or `color:` | Cards with all of these colors, and maybe more | `c:ur` |
| `c=` | Cards with exactly these colors | `c=ur` |
| `c<=` | Cards with no other colors than these, colorless cards too | `c<=ur` |
| `c:c` or `c:colorless` | Cards with no color | `c:c t:artifact` |
| `c:multicolor` | Cards with more than one color | `c:multicolor` |
| `c=2` | Cards with this many colors | `c=2` |
| `id:` or `identity:` | Color identity, with the same signs. Use `id<=` for what fits a Commander deck | `id<=wub` |

## The printing

| Filter | Finds | Example |
|---|---|---|
| `set:`, `s:`, `e:` or `edition:` | A set, by its code or part of its name | `set:fdn` |
| `cn` or `number` | The collector number | `set:neo cn>=294 cn<=303` |
| `r:` or `rarity:` | common, uncommon, rare, mythic, special or bonus | `r:mythic` |
| `year` | The year it came out | `year>=2020` |
| `a:` or `artist:` | The artist | `a:"rebecca guay"` |
| `art:` or `atag:` | What the picture shows | `art:dragon` |
| `frame:` | The frame: 1993, 1997, 2003, 2015 or future | `frame:1993` |
| `border:` | black, white, borderless, silver or gold | `border:white` |
| `lang:` | The language of the card, such as `en`, `ja` or `de` | `lang:ja` |
| `is:foil`, `is:nonfoil`, `is:etched` | Printings made in that finish | `is:etched` |
| `is:fullart`, `is:borderless`, `is:showcase`, `is:extendedart`, `is:promo` | Special versions | `is:borderless t:land` |
| `is:surgefoil`, `is:galaxyfoil` and other foil names | A special kind of foil | `is:surgefoil` |
| `is:reprint`, `is:starter` | Reprints, or cards only in starter products | `is:reprint t:dragon` |
| `in:` | Cards found in a product | `in:"collector booster"` |

## Yours, and prices

| Filter | Finds | Example |
|---|---|---|
| `is:owned` | Cards you own | `is:owned r:mythic` |
| `not:owned` | Cards you do not own | `not:owned set:fdn` |
| `is:custom` | Cards made in the card maker | `is:custom` |
| `usd` | The price in US dollars | `usd<1` |
| `store:` | The price at one store: tcgplayer, cardkingdom, cardsphere, cardmarket or cardhoarder | `store:cardkingdom<5` |
| `buylist` | The most a store pays for it | `buylist>2` |

## When a search does not work

- **Unsupported search filter** means the word before the sign is not in these tables. Check the spelling.
- No results often means one filter too many. Take them away one at a time.
- `set:` with a code finds that set. With a word, such as `set:dominaria`, it finds every set with the word in its name.
- For anything Kartotek does not know, set **Search in** to **Scryfall** in the Filters panel, type the search in **Advanced search** and choose **Search Scryfall**.

More about this: [Card search in the full guide](/about/card-search).
