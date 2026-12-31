# Proxies and the card maker

The Proxies view prints proxies of any card and makes custom cards. Open it with the **Proxies** tab (key 5), or the **Proxies** button on the Home screen of a phone. It has three tabs: **Print**, **Card maker** and **Custom sets**.

## The print list

The print list holds the cards to print. It is saved with your account on the server, so it is the same on every device, and it stays until you clear it.

| Way to add cards | What it adds |
|---|---|
| **From deck...** (Print a deck...) | Every card of a deck in the commander zone, main deck and sideboard (not the maybeboard), or only its missing cards |
| **Missing cards...** (Print missing cards...) | The cards of a deck that have no linked copy |
| **From collection...** | Every row of a collection, with its count |
| **Selected cards** | The rows selected in the open collection |
| **Paste list...** | Lines in the deck list format, such as `4 Lightning Bolt` or `1 Opt (XLN) 65 *F*`. Lines that match no card are listed after adding |
| **Add tokens** | The tokens the listed cards make, one of each, that are not already listed |
| The search box | Any card in the card database, custom cards included, with **+ Print** |
| **Add to print list** | In the right-click menu of search results, collection rows and deck cards, and in the card maker |

A card already listed with the same faces gets its count raised. Each line shows the card's picture, set and number, and has:

| Control | What it does |
|---|---|
| **Printing...** | Chooses another printing of the card (the printing chooser) |
| Faces | For two-faced cards: **Front**, **Back** or **Both faces**. One-faced cards print their front |
| Minus and plus | The count, from 1 to 100. Below 1 the line is removed |
| **Remove** | Takes the line off the list |

**Clear list** removes every line after asking. Count changes are saved a moment after the last change.

### Sort and layout

Above the lines, **Sort** orders the list, and the group, layout and card size are beside it (behind **Options** on a phone or a narrow bar). They are kept for your account. The preview, the PDF and the MakePlayingCards pictures follow the list's order.

| Sort | Order |
|---|---|
| Order added | The order the cards were added (the default) |
| Name | A to Z |
| Set | By set name and collector number |
| Mana value | Lowest first |
| Rarity | Mythic, rare, uncommon, common |
| Color | White, blue, black, red, green, then multicolor, then colorless |
| Price | Highest first |
| Count | Most copies first |

| Layout | Shows |
|---|---|
| List (the default) | One line per card with its picture, set and number and the controls above |
| Grid | Card pictures with the count on each, in Small, Medium or Large; minus, plus and **Remove** under each |
| Binder | Nine pockets a page, with **Previous page** and **Next page** |

## Sheet settings

| Setting | Choices | Default |
|---|---|---|
| Paper | Letter (8.5 x 11 in), A4 (210 x 297 mm), Legal (8.5 x 14 in), Custom size (Page width and Page height in millimetres) | Letter |
| Margins | 0 to 50 mm on every side | 6 mm |
| Card size | Standard (63 x 88 mm) or Custom size (Card width and Card height) | Standard |
| Scale | 50 to 150 percent of the card size | 100% |
| Gap | 0 to 20 mm between cards | 0 mm |
| Bleed | 0 to 3 mm around each card, filled with the edges of the card picture | 0 mm |
| Cutting guides | Cut lines (lines through the whole page along every card edge), Corner marks (3 mm marks outside each corner), None | Cut lines |
| Background | Any color for the page | White |
| Card backs | None, Standard back (the standard Magic card back, downloaded by the card database update) or Uploaded back (**Upload back...**, a JPEG, PNG or WebP picture up to 6 MB, kept with your account) | None |

**Reset sheet** returns every setting to its default. The settings are kept with your preferences.

The page layout puts as many columns and rows on a page as fit inside the margins and centers the grid. For example, standard cards on Letter paper with 6 mm margins fit 3 columns and 3 rows: 3 x 63 mm = 189 mm fits in 215.9 - 12 = 203.9 mm, and 3 x 88 mm = 264 mm fits in 279.4 - 12 = 267.4 mm. Every card printed counts once per face: a line of 4 two-faced cards printed with both faces fills 8 places.

**Preview** shows every page with the cards in their places, the number of pages and the cards per page.

With a card back chosen, the PDF adds a back page after each page of fronts. The backs are mirrored left to right, so they line up with the fronts when the sheet is printed on both sides (flip on the long edge). A two-faced card printed with both faces takes one place, with its back face on the reverse; every other card has the chosen card back on the reverse. For example, 9 cards on Letter paper make one page of fronts and one page of backs.

## Exports

| Export | File | Contents |
|---|---|---|
| **Export PDF** | proxies.pdf | The pages with the sheet settings. Each card face is drawn once at 300 DPI from its full-size picture (745 x 1040 pixels from Scryfall, or the custom card's picture) |
| **MakePlayingCards pictures** | makeplayingcards.zip | One picture per card face in list order, 822 x 1122 pixels (2.74 x 3.74 inches at 300 DPI, the card in the middle 750 x 1050 with bleed around it), named with the order, the count and the card, such as "003 4x Sol Ring.jpg", ready to upload to MakePlayingCards. The zip also holds back.jpg, the card back in the same size (the uploaded back when Card backs is Uploaded back, otherwise the standard back), for the back of the order |
| **MPC Autofill list** | mpc-autofill.txt, and custom-cards.zip when custom cards are listed | One line per card with its count, such as `4 Sol Ring`, for the card list box of MPC Autofill, which finds its own scans. Two-faced cards printed with one face are listed by that face's name. Custom cards are left out of the list and put in custom-cards.zip as MakePlayingCards pictures |

ManaWorks Vault makes every export itself and does not depend on MPC Autofill or download anything from it. Card pictures are downloaded from Scryfall through your server, three at a time, and a picture that fails is tried again. When the full-size picture cannot be had, the server uses the large picture (or the normal one), from its picture folder first.

Before a PDF or a MakePlayingCards zip is made, every picture is loaded. If some cannot be had, **Some card pictures are missing** lists those cards:

| Choice | What happens |
|---|---|
| **Try again** | Asks for the missing pictures again |
| **Export anyway** | Makes the file; each card without a picture prints as a white card with its name |
| **Cancel** | Makes nothing |

**After exporting, add the printed cards as proxies to** adds the printed cards, one per line count, after the export, as one step that can be undone. It is off by default.

| Chosen | What happens |
|---|---|
| A collection | The cards are added as proxy copies (Near mint, English, regular) |
| A deck | The cards are added as proxy copies to the collection chosen in **Proxy copies go in**, and linked to the deck's missing cards of the same printing. Cards the deck does not have are added to its main deck with the proxies linked |

## Drawer labels

Labels for drawers and boxes are made in Forge, under **Labels**. See [Paper labels](/about/forge#paper-labels). The Android app has them in the **Labels** tab of Proxies.

## Card maker

The card maker makes custom cards with a live preview. A saved custom card is a card in the card database for every account on the server.

### The list

The list on the left shows every custom card under a heading for its custom set, with its number, type and maker, and a search box. A right-click (long press) on a set heading opens the custom set menu: **Edit set...**, **Show its cards**, **New card in this set** and **Delete...**. The card maker opens on the card opened last; with no card made yet, it starts a new one. **New card** starts an empty card in the set chosen last with the next free collector number. **Custom sets...** opens the Custom sets tab on the card's set (on a new set when no set is chosen), and **Edit set...** in a set heading's menu opens it on that set. Clicking a card opens it. Leaving a card with changes that are not saved asks first. The card being made stays while other views are used.

The card's fields and saved preview open while its art loads. If you edit before the art loads, the live preview appears without it until loading finishes. Saving, duplicating, exporting and changing art wait until it has loaded; if loading fails, use **Retry loading art**.

Custom sets are reached from the **Custom sets** tab beside Print and Card maker; the card maker's list has no Custom sets... button. **Edit set...** on a set heading's right-click menu opens the Custom sets tab with that set chosen.

### Buttons

| Button | What it does |
|---|---|
| **Save to card database** (**Save** for a saved card) | Checks the card, draws its pictures at 1490 x 2080 pixels and saves it. Saving changes it everywhere it is used |
| **Duplicate** | Makes an unsaved copy with the next free collector number |
| **Export PNG** | Saves the face shown as a picture |
| **Add to print list** | Adds the saved card, both faces for a double-faced card |
| **Delete...** | Deletes the card after a warning (see Rules below) |

"Not saved yet" shows while there are changes. A card made by another account opens for looking, exporting and printing; its fields cannot be changed.

### Fonts and templates

Open **Fonts and templates** under the face you are editing. **Add fonts...** accepts TTF, OTF, WOFF and WOFF2 files up to 8 MB each. Choose files you have permission to use for your cards. Preview the samples and select a font for **Title and type** and **Rules and flavor**. The title font also covers the power and toughness box. Choose **Built-in** to return to the original font for either role.

**Save pair for style** remembers both choices for the current style. Choose that style on another face and use **Apply saved pair** to reuse them. Each face keeps its own choices when saved. **Remove** deletes a local font. You can add the same file again.

This browser stores up to 24 fonts for your account. Backups and other devices receive the saved pictures and font references only. Clearing site data removes your local fonts, pairs and catalog. When a font is missing the editor previews and exports with a built-in substitute. Restore the file or select a replacement before saving. Changes to set symbols skip cards with missing fonts.

**Open catalog...** reads a Kartotek-Data `mse-index.json` file up to 4 MB. Search by style name, group, package or font filename. Expand a style for its size, version and dependencies. **Include deprecated styles** shows older entries. **Show more** reveals another 20 matches. The layout button applies a similar Kartotek style and, where available, a card kind. The catalog contains descriptions only. It cannot install fonts, run MSE scripts or reproduce the original frames. **Forget catalog** removes the list from this browser.

### Shared Magic templates

On an AMD64 server, an administrator can choose **Add Magic templates** on an editable card. This downloads Full Magic Pack once for the whole server, including its fonts, graphics, scripts and exporter. Use resources you have permission to use. Allow several GB of disk space. You can leave Card maker during the download.

1. Open **MSE template** to browse the 370 shared previews. Search by name, group or package. Choose a template on the face you want to design. No catalog file is needed.
2. Enter the text and choose artwork. **Template options** lists the choices supplied by the style. **Reset template options** restores its defaults. The template sets the fonts, frame and placement. The preview updates automatically after you pause.
3. For two parts on one sheet, choose **Split card** and enter both parts. For separate front and back pictures, use **Double-faced card** and choose a template on each side.
4. Review the updated preview. Choose **Export PNG** to keep the current face at its original size, or save the card for search and printing. The saved picture opens immediately the next time you view it.

Use **Kartotek layout** to return to the built-in designs. Changing a set symbol leaves saved Magic Set Editor pictures alone. Use **Duplicate** on an imported picture to start a new editable design.

Check combined layouts and printed sizes. Some templates use special fields that Card maker does not offer. If a preview fails, check your artwork and template, then choose **Retry**. A saved picture can be up to 6 MB per face.

### Card fields

| Field | Notes |
|---|---|
| Custom set | The custom set the card belongs to; required |
| Printing of | Optionally choose an existing official card, such as Sol Ring, to show this custom card in its printing chooser and Versions tab. The custom card gets the legality and rulings of that card, and they stay up to date with it. It keeps its own design, name, text and other card data. Remove the link to make it independent again; save to apply either change |
| Collector number | Up to 10 letters, digits and dashes, unique in the set |
| Rarity | Common, Uncommon, Rare, Mythic rare or Special. Picks the set's symbol for that rarity when it has one, and colors the main symbol when the set uses rarity colors |
| Artist | Shown on the card's information line as "Illus." |
| Double-faced card | Adds a back face, edited the same way with the **Front face** and **Back face** tabs |
| Kind | Normal, Creature, Planeswalker, Saga, Token or Split card |
| Style | Classic (the default), Borderless, Full art, Showcase, Nickname or Showcase Nickname; see the table below |
| Frame | Automatic, White, Blue, Black, Red, Green, the ten two-color hybrids, Multicolor (gold), Artifact, Colorless, Land or Vehicle. **Choose frame...** beside it shows a small picture of the card in every style, then in every frame, to choose from |
| Legendary crown | Automatic (the default: a crown when the type line says Legendary), On or Off |
| Power and toughness box | Automatic (the default: shown for creatures and vehicles, or when power or toughness is filled), On or Off |
| Name | Required. Card names from the card database are suggested while typing |
| Nickname | Nickname style only: shown in the name bar, with the card's name in a small bar under it |
| Mana cost | Symbols in braces, such as {2}{R} |
| Type line | Required. Card types, supertypes and subtypes are suggested while typing |
| Rules text | One ability per line. Keywords are suggested at the start of a line or after a comma. Symbols in braces are drawn as mana symbols; text in parentheses is reminder text in italics. Planeswalker lines such as "+1: Draw a card." get a loyalty cost badge; saga lines such as "I: ..." or "II, III: ..." get a chapter badge |
| Rules text size, Flavor text size | 60 to 140 percent. Text that does not fit shrinks further |
| Flavor text | In italics under a line |
| Power, Toughness | Shown in a box at the bottom right (see Power and toughness box) |
| Second half | Split card only: the second half's name, mana cost, type line, rules text and flavor text |
| Loyalty | For planeswalkers, in a shield at the bottom right |

**Symbols**, on the face heading line, opens the Symbols window. A click on a symbol puts it at the cursor of the mana cost or the rules text, whichever was used last (the mana cost before either is used); the window's title says which. On a desktop the window floats over the card maker and moves by its title bar; on a phone it is a sheet at the bottom of the screen. **Close**, **Symbols** again or Esc closes it.

The window shows the symbols as they are drawn on the card, in groups: Numbers, Colors (white, blue, black, red, green, colorless and snow), Phyrexian, Hybrid, Two or color and Other (tap, untap, energy and the rest). Once the card database update has loaded Scryfall's symbol list, the groups hold every symbol in it (except the ones from joke sets), and pointing at a symbol shows its name, such as "one white or blue mana". Before that, the groups are Numbers (0 to 20 and X), the seven colors, the five Phyrexian symbols, the ten hybrid pairs, 2/W to 2/G, and tap, untap and energy.

| Style | How the card is drawn |
|---|---|
| Classic | The frame, name bar, art box, type line and text box |
| Borderless | The art fills the whole card; the bars and text box sit over it, a little see-through |
| Full art | The art fills the frame behind the type line and text box, which sit over it |
| Showcase | A gold-trimmed frame with a double gold line, a diamond at each corner and bars with cut corners |
| Nickname | Classic, with the nickname in the name bar and the card's name in a small bar at the top of the art |
| Showcase Nickname | Showcase, with the nickname in the name bar and the card's name in a small bar at the top of the art |

Each style comes in every frame color, including the ten hybrids, which are drawn half in each color. Dragging the art moves it inside the area the style gives it.

| Layout | How it is drawn |
|---|---|
| Saga | Chapters down the left half with chapter badges, the art down the right half |
| Split card | The card turned on its side with two halves, each with its name, mana cost, art, type line and text. **First half** and **Second half** above the art controls choose which half's art is changed |
| Vehicle frame | A brown frame with a lighter power and toughness box |

Card names and rules text use bundled fonts under the SIL Open Font License (see [Technical](/about/technical)).

On a phone the card maker is one page that scrolls: the card at the top, then the fields. A tap on the card shows it full size; **Close** or a tap closes it.

The Automatic frame follows the mana cost and type: no colored symbols gives Vehicle (for vehicles), Artifact (for artifacts) or Colorless, a land without a mana cost gives Land, one color gives that color, two colors in hybrid symbols only gives that hybrid, and two or more colors otherwise give Multicolor (gold).

The frames are ManaWorks Vault's own designs, with the parts of a card in their usual places: name bar with mana cost, art box, type line with set symbol, text box, power and toughness box and an information line. They are not copies of the frame artwork printed on real cards. Mana symbols are Scryfall's symbol pictures, downloaded once by the server and kept in its database; a symbol that cannot be downloaded is drawn as a colored circle with its letters.

### Art

| Control | What it does |
|---|---|
| **Upload art...** | A JPEG, PNG or WebP picture up to 10 MB. Saving the card also keeps the art in your art library |
| **Art library...** | Opens your art library to choose art for this face |
| **Art of a card...** | Searches the card database and uses the chosen card's art |
| **Remove art** | Clears the art |
| Zoom | 50 to 300 percent |
| Dragging the art | Moves it inside the art box |

### Card data

| Field | Notes |
|---|---|
| Colors from the mana cost | On by default. Off: choose the colors |
| Color identity from the mana symbols on the card | On by default (mana cost and rules text). Off: choose the colors |
| Finishes | Regular, Foil, Etched; at least one |
| Price (USD) | Optional. The price is used for every finish |
| Legal in | The formats the card is legal in. New cards are legal in Casual only. A card with a **Printing of** link shows the legality and rulings of the linked card here instead |
| Tokens it makes | Tokens from the card database, found by name |

Colors from the mana cost, Color identity and the mana value use Scryfall's symbol list once the card database update has loaded it: {W/U} is white and blue, {2/R} counts 2, and {R/P} is red. Before that, numbers count as themselves, X as 0, a hybrid symbol as its larger part and every other symbol as 1.

### Art library

The art library keeps pictures for the card maker. There is one art library for the server: every account sees and uses every picture in it. Each picture shows who added it. Only the account that added a picture, or an admin, can rename or delete it. Pictures are part of the backups of the account that added them.

| Command | What it does |
|---|---|
| **Upload art...** (in the window) | Adds JPEG, PNG or WebP pictures up to 10 MB each, named after their files. Several files can be chosen at once |
| A click on a picture | Uses it on the face being edited |
| Right-click (long press) menu | **Use on this card**, and for the account that added it or an admin, **Rename...** and **Delete...** |
| Find art by name | Shows only the pictures whose name holds the words |

Art uploaded on a card or chosen with **Art of a card...** is added to the library when the card is saved; the same picture is kept once. Deleting a picture from the library leaves the cards that use it unchanged.

## Custom sets

The **Custom sets** tab makes and changes custom sets. It is laid out like the card maker: the list of sets on the left, the chosen set's fields and symbols in the middle and a sample card on the right. On a phone the parts are stacked, as in the card maker.

### The set list

The list shows every custom set with its main symbol, name, code, card count and maker, and a search box (**Find a custom set**) that keeps the sets whose name or code holds the text. **New set** starts an empty set; **Create set** saves it. Clicking a set opens it. The tab opens on the set asked for (from the card maker), or on the set opened last, or your first set. Leaving a set with changes that are not saved asks first.

A right-click (a long press on a phone) on a set opens its menu, the same as on a set heading in the card maker:

| Command | What it does |
|---|---|
| **Edit set...** | Your own sets: opens the set in the tab |
| **Show its cards** | Card search for `set:` and the set's code |
| **New card in this set** | Opens the card maker on a new card in the set, numbered after its last card |
| **Delete...** | Your own sets without cards: asks, then deletes the set |

### Importing Magic Set Editor cards

1. In Magic Set Editor, use **Egg’s All-in-One Exporter** with PNG or JPEG output.
2. Open **Custom sets** and choose **Import MSE...**. Choose the exported JSON with **Set JSON...**, then select all the pictures from the export’s img folder with **Pictures...**.
3. Choose **Check files**. Up to 2,000 cards fit in one import. The JSON limit is 12 MB and each picture can be up to 6 MB. Picture names follow the export position, such as `0.png` or `1_front.jpg` and `1_back.jpg`. Include both pictures for double-faced cards. An optional `icon.png` up to 512 KB supplies the set symbol.
4. Review the card count, set name and unused 2–6 character code. Choose **Import new set**. The cards become visible to everyone on your server. Only import work you may share with them.

Kartotek reads names, costs, types, text, power and toughness, loyalty, artist, color identity, rarity and collector numbers. Unrecognized rarities become Special. A two-part card with one picture uses the split layout for editable fields. A missing picture or a duplicate number stops the file check. Correct the files and select them again. An interrupted upload keeps cards already added. Use **Continue import** in the same window to retry the remaining cards. Closing stops the import after the current card. There is no automatic undo.

The original pictures stay fixed, including their printed names and set codes. Editing card details updates search and collection data. **Export PNG** uses the original picture dimensions. **Duplicate** starts a new editable Kartotek design with the card details. Supply your own art for the copy.

### Importing sets

**Import sets...** beside **New set** adds the custom sets of a backup file, with their cards, designs, pictures, art and symbols. It reads a backup from this program or from its earlier versions, Mana Vault and ManaWorks Vault. Only the custom sets and their cards are taken from the file; your collections and decks stay as they are. (**Restore backup...** in the File menu replaces them.)

1. In the program that has the set, choose **Download backup** in the File menu.
2. Here, open **Custom sets**, choose **Import sets...** and pick that file.
3. Tick the sets to add and choose **Import sets**.

- You become the maker of the imported sets and cards.
- A card that is already on the server is left as it is, so the same file can be imported again.
- When you already have the set (the same code and name), its missing cards are added. A card whose collector number is taken in it is left out and named.
- When another set uses the code, give the imported set a new one. The saved card pictures show the old code until each card is saved again in the card maker.
- Backups do not hold the **Rarity colors** and **Common symbol** choices. An imported set starts with rarity colors on and a black common symbol.
- An import has no undo. Delete the cards and then the set to remove it.

### Set fields

| Field | Type | Required | Notes |
|---|---|---|---|
| Name | Text, up to 100 characters | Yes | |
| Code | 2 to 6 letters or digits, such as XXX | Yes | A code used by a Scryfall set or another custom set cannot be taken. A new code moves every card of the set to it |
| Release date | Date | No | Today for a new set. Cards of the set get the date |
| Rarity colors (a one-color SVG main symbol) | Check box | No | On by default. A card of a rarity with no symbol of its own draws an SVG main symbol in its rarity colors with a white outline: black for common, silver for uncommon, gold for rare, orange for mythic rare and purple for special. Off: the symbol keeps its own colors |

**Save** (**Create set** for a new set) saves every change at once, the symbols included, and can be undone and redone (the arrows in the title bar). Undo of a new set deletes it. **Not saved yet** shows while there are changes. **New card in this set** opens the card maker on a new card in the set. Another account's set is shown read only, with "Made by name. Only its maker can change it."

### Symbols

A set has a main symbol and can have its own symbol for each rarity: Common, Uncommon, Rare, Mythic rare and Special. Each has a row with the symbol shown and:

| Button | What it does |
|---|---|
| Upload... | An SVG, PNG, JPEG or WebP file up to 512 KB |
| Scryfall set symbol... | The symbol of any Scryfall set, from the symbols the card database update saved, found by name or code |
| Remove | Removes the symbol |

A card uses its rarity's symbol when the set has one, drawn in its own colors. Otherwise it uses the main symbol, in rarity colors when that is on. A rarity row with no symbol shows "Uses the main symbol". With no symbol at all, the card shows the set code in a circle. The set list, card search, printing lists and set filters show the main symbol.

#### Rarity colors and the common symbol

With **Rarity colors** on, a main symbol in SVG, or in PNG or WebP with a transparent background, is drawn in the card's rarity color: common black, uncommon silver, rare gold, mythic orange-red, special purple, with shading and a thin outline. Its shape is filled; its own colors are not used. A JPEG, or a PNG or WebP with no transparent pixels, keeps its own colors, and its row shows "This picture has no transparent background, so it keeps its own colors." Rarity colors is turned on for a new set and when a new main symbol is chosen.

**Common symbol** (shown with Rarity colors on): **Black** (the default) or **White**, which draws the common symbol in white with a thin dark outline, for sets where black would not stand out.

A rarity's own symbol is drawn as uploaded. The colors show in the card maker preview, the sample card, saved card pictures, printed proxies and the card page. Saving a change to Rarity colors, Common symbol or the main symbol draws the saved pictures of the set's cards again (the cards your account made), as part of the save.

### Sample card

A sample card shows the set's code and the symbol a card of the chosen **Rarity** would get, with the changes not saved yet.

### Cards in the set

The cards of the set, by collector number, with their name, rarity and maker. A double click (or Enter) opens a card in the card maker.

SVG symbols are cleaned when they are saved: scripts, event handlers, links to other files and embedded pages are removed, and an SVG without any drawing left is refused with "This SVG has no drawing ManaWorks Vault can use".

### Rules

- Custom cards and custom sets are shared by every account on the server. Each shows who made it, and only that account can change or delete it.
- Custom cards work like every other card: card search (also `is:custom` and `set:XXX`), collections, decks with format checks by the chosen legality, deck import and Quick add by name or set and number, trades, statistics, exports and the print list. They show a Custom badge. The scanner does not match them.
- Linked custom printings share the existing card's identity for owned-card counts and deck matching. Changing or removing a link is blocked if it would make a deck's linked copies or upgrade wishes incompatible; remove those links or wishes first.
- If an older backup contains a deck using a custom card whose printing link has since changed, restore the card's previous link before restoring that backup.
- Card database updates never change or remove custom cards.
- A custom card that is in another account's collection, deck or trade cannot be deleted. Deleting one that is only in your own collections and decks removes those copies and deck cards too.
- Backups include the custom sets and custom cards you made or use, with their pictures and art.
