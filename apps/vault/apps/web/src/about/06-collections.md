# Collections

A collection holds the cards you own, such as a binder, a box or a set you are completing. Each account has its own collections, and every copy you record lives in exactly one of them.

## Sealed inventory

Open a collection's **Sealed** tab to record unopened products separately from its cards. **Add product...** accepts a name, quantity and packs per product, with an optional catalog match, or links one of your purchase lines in a collection you own instead. Linked quantities come from Purchases and are not counted twice. Remove the inventory link before deleting its purchase or purchase line.

**Open...** lets you confirm how many independent products to open, choose the destination collection and enter the actual cards. A catalog product can preview known cards for review and adjustment; unknown, random and unavailable contents are not guessed. **Copy scanned list** copies its cards into the opening without clearing the list. Confirming adds only the listed cards and reduces sealed stock together. For products containing packs, choose whether to retain those packs as unopened inventory.

For purchase-linked products, **Separate packs...** records packs taken from containers without opening or duplicating them. Open the packs and record their pulls in Purchases. Once packs have been separated, their purchase line's pack count cannot be changed. Sealed inventory is included in backups. On Android it requires a server connection and completed inventory sync.

## Physical Library

The **Library** tab browses the entries of every accessible owned-card collection, excluding wishlists and marking proxies. Search by card, rules text, set or location; filter by collection, role or category, color, card type (creatures or noncreatures), mana value and cards within a color identity. Colorless cards are included in a chosen color identity. The color filter uses card colors; color identity is a separate deck-building filter.

The buttons at the top select the same **Grid**, **Binder** and **List** card designs used elsewhere. Grid uses the shared Small/Medium/Large card sizes; Binder has nine pockets per page; List shows the usual thumbnail, name and mana row. Desktop and phone remember their layouts separately. Card pictures show standard count, finish and price bubbles, with the collection and set, call number, locations and linked decks under them. Click a picture to open its Card page.

Roles appear as bubbles. In picture views, **View > Card layout...** moves or hides those bubbles (**Library roles**) and the other lines: **Library collection and set**, **Library call number**, **Library locations** and **Library linked decks**. Turn **Same layout everywhere** off and select **Library** to change only the Library. Moving or hiding something does not change the card.

Each card has a **call number** made of its class, a name cutter, its set code and its collector number, in that order. Lightning Bolt from Magic 2010 is `530 LIG M10 146`: class 530 Burn/Drain, the first three letters of the name, the set, then the number printed on the card. The cutter ignores spaces, punctuation and accents, and skips a leading A, An or The, so The One Ring files under `ONE`.

The Library is always in call number order, like a library shelf: by class, then cutter, then set, then collector number. The collector number tells apart cards that would otherwise match, such as two burn spells starting with Lightning in the same set, or two versions of one card. Copies of one printing share a call number whatever their finish, condition or language. A card without a class has no call number and comes after the classified cards until you give it a role.

**How filing works**, at the top of the Library, opens a Wiki page that explains the Dewey Decimal System, lists the classes and shows how to put real cards in order.

**Print labels** makes label cards for the groups in the Library, on paper or in 3D. See [Paper labels](/about/forge#paper-labels).

**Suggest text** in Forge's **Labels from a collection** (in the New list) starts a label with the full call number. **Create label in Forge** in the Library fills it in for you. A card without a class starts with its name and set instead.

**Edit library details** opens the standard editing dialog and lets you keep the automatic roles or choose your own, including none. Automatic roles come from the card's type and rules text, are used right away and can be wrong. To change them, untick **Choose roles automatically**, tick the roles you want and choose **Save roles**. The roles apply to every printing of the card in that collection. **File under** is **Automatic** or **Choose a divider**; then **Divider** chooses one of the roles of the card. That divider is the class in the call number.

**Sharing and filing codes** opens the codes of the chosen **Collection**. Up and Down move categories or roles in taxonomy controls and role badges without renumbering them. Changing a code changes the call numbers that use it. A category code is a full hundred, such as 500, and its roles use codes in that hundred, such as 530. Changing a category code changes its roles' codes too. You can swap two codes in one save, but two entries cannot share a code. You see the changes and confirm them before they are saved. **Restore default codes and order** brings back the first order and codes for you to review and save. The cards keep their roles, and locations are not renamed or moved.

**Show where cards are stored**, on the bar of the Library tab, is off by default. Turning it on shows where copies are stored (**Stored in**) and how many have **No location**; under **Where the copies are**, **Add location** and **Save locations** give each location a name and a number of copies, never more than you own. Turning it off keeps the saved locations. A call number does not say where a copy is, and adding or linking a deck card does not physically move a copy. Remove a copy's location before you change, sell, move or remove it; otherwise an error is shown and the locations are kept.

Only the collection owner can turn **Share this collection's roles, codes and locations with the people it is shared with** (in **Sharing and filing codes**) on or off. Sharing is off by default: they can browse the cards with their automatic roles, but cannot see or edit the owner's own roles, codes or locations. When sharing is on, they can see and edit Library data. Disabling it or revoking collection access hides that data on refresh/live updates. **Refresh** loads the newest data; if someone else changed the same card, refresh and make your change again. Live changes and access refreshes close unsaved editors with a notice; reopen them to review and reapply changes.

Library reads and edits require a connection on Android so private Library data is not served from an offline cache. Library data for collections you own is included in backups.

## Collection settings

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| Name | Text, 1 to 100 characters | Yes | None | Shown in the Collections panel, the collection view and the status bar |
| Description | Text, up to 500 characters | No | Empty | A note for yourself, such as where the binder is kept |
| Completion rule | None, Main set, Every printing, or Each card name once | Yes | None | How set completion is counted; see [Set completion](/about/set-completion). None tracks no completion, for bulk cards; the Completion and Missing tabs are then hidden. Choose another rule at any time in Collection settings |
| Finish rule | Any finish, Regular only, Foil only, or One of each | Yes | Any finish | Which finishes count toward set completion. Etched copies count as foil |
| Wishlist | Ticked or not | No | Not ticked | Ticked makes the collection a wishlist: its cards are wanted, not owned; see [Wishlists and trading](/about/wishlists-and-trading) |
| Linked sets | Any number of sets, or none | No | None | The sets whose completion this collection tracks |
| Cover card | Any card in the collection | No | The most valuable card | Shown in the Collections panel while its view is **Grid** or **List with covers**. Chosen with **Use as cover card** in a card's right-click menu |

A new account starts with an empty collection named **Main collection** that is not linked to any set.

## Creating and changing collections

1. **New collection...** (File menu, **New...** in the Collections panel, **New collection...** in the scanner's Add to window, or in the Import window) asks for every field above except the cover card.
2. To link sets, type part of a set name or code in **Linked sets**, then tick the sets in the list. Chosen sets appear as chips above the list; **×** on a chip removes it. Sets appear once the card database is loaded.
3. **Create collection** creates it, opens it in the collection view and, when it is your only collection, makes it the target collection.
4. **Collection settings...** changes any field of the open collection except the cover card. Changing the rules or the linked sets never changes the cards in the collection.
5. **Delete collection...** asks "Delete name and its N cards?" and removes the collection and its cards. A collection shared with other people warns that they will lose it too. Deleting cannot be undone, and it clears the undo history.

## Where new cards go

New cards go to the collection or deck **selected last**. How a click works depends on where you are:

| Where | One click (or tap) | Double click (or double tap) |
|---|---|---|
| Collection or Decks tab: the switcher and the Collections and Decks panels | Opens it | Opens it |
| Search tab and the other tabs: the Collections and Decks panels | Picks it as where new cards go; the search stays open | Opens it in the Collection or Decks tab |

Only a true double click opens (at the computer's double-click speed); a slow second click only picks it again. Coming back to Search keeps the search, the filters, the results and the scroll position. Only that one is highlighted and marked **Adding here** in its panel. The status bar shows it as ADDING TO: name, or ADDING TO: DECK name; clicking it with a deck open switches between the deck and the target collection ("Adding to name").

- With a collection selected, **Add to collection** puts cards into it, the **target collection**.
- With a deck selected, every add command (**Add to collection**, Enter, a double-click in card search, the Card panel and the scanner's **Add to**, which is filled in with the deck) adds the card to that deck in the target zone. A free collection copy is linked; when free copies are in more than one collection you choose one; with none the card is missing (see [Decks](/about/decks)). **Add as proxy** still adds a proxy copy to the target collection.
- **Switch collection for new cards** (C), clicking ADDING TO in the status bar without a deck open, and **+ Add** in the collection view header choose a collection.
- The add button names where the card goes: **+ name** (or **Add to name** in the Card panel) follows the collection or deck selected last. Card search results, the Card panel, the card page and right-click menus use it.
- The choice is kept for your account. If the target collection is deleted, the first remaining collection becomes the target.
- In the Missing tab, **+ Collection** adds the card to the open collection instead, in the finish that is missing.

## Adding cards

1. Select a printing in the card search.
2. Press Enter, choose **+ collection name** under the card, double-click it, or use **Add to collection**. The right-click menu and the card page have **Add to collection name...**.
3. The printing chooser opens titled "Add card name to collection name", with the printing shown selected and the finish set by Add as foil. Press Enter to take it, or pick another printing or finish (only the finishes a printing is made in are offered). A card made in only one printing and one finish skips the chooser.
4. One copy is added to the target collection (or the deck selected last). If that collection already has the printing in the same finish, its count goes up by one.
5. When a wishlist wants the card, its want goes down by one (see [Wishlists and trading](/about/wishlists-and-trading)).

**Add as proxy** (right-click menu, card page) adds a proxy copy instead.

**Add as foil** decides the finish the printing chooser starts on: foil when it is on and the printing is made in foil. It is off by default and kept for your account. Switch it with **F** or FOIL in the status bar.

### Add precon to collection...

**Add precon to collection...** in the File menu lists every preconstructed deck MTGJSON knows (name, set, release date, deck type) with a find box. After a precon is chosen, **Add to** picks the collection (or New collection..., named after the precon), and **Add cards** adds every card of its commander, main board and side board as Near Mint English copies in the printing and finish the decklist names, as one undo step. A decklist is downloaded the first time it is used and kept. When it cannot be downloaded, nothing is added and the message says so.

### New collection...

Every list that chooses where cards go to (Add deck to collection, Move, imports, the scanner, single cards in a purchase, Open..., Change collection..., cards you get in a trade, proxy copies and Add precon to collection...) ends with **New collection...**. Choosing it asks for a name, filled in where there is one to suggest (the product, precon or deck); **Create** makes an ordinary collection of yours and picks it, with every other choice kept, and **Cancel** keeps the collection chosen before.

## Collection entries

Each entry (row) is one printing in one finish, condition and language, real or a proxy. A printing can have several rows in the same collection, for example a regular near mint English row, a foil played Japanese row and a proxy row.

| Field | Type | Default | Notes |
|---|---|---|---|
| Card | Printing | | The exact set and collector number |
| Finish | Regular, Foil or Etched | Regular, or Foil when Add as foil is on | Set by Add as foil, Copy details, or an import's Foil column |
| Condition | Mint, Near mint, Lightly played, Moderately played, Heavily played or Damaged | Near mint | Set by Copy details or an import's Condition column |
| Language | English and the other languages cards are printed in | English | Set by Copy details or an import's Language column |
| Count | Whole number from 1 to 10,000 | 1 | A count that would drop below 1 removes the entry |
| For trade | Whole number from 0 to the count | 0 | How many of the copies are on your trade list. Proxies are never for trade |
| Proxy | Yes or no | No | A proxy is a printed stand-in card. It is kept in its own row, marked PROXY everywhere, has no value, and does not count toward set completion, collection value or statistics. It can fill a deck card |
| Purchase price | Number, 0 or more | Empty | What you paid for one copy |
| Purchase currency | Three letter code | USD with a price | The currency of the purchase price |
| Date added | Date | The day the row was first added | Set by imports that carry it |
| Misprint, Altered, Signed | Yes or no | No | Marks for special copies |
| Decks | List | None | The decks the row's copies fill; see [Decks](/about/decks) |

Rows that are not regular, near mint or English show the difference after the set, for example "Foil, Lightly played, Japanese".

## Copy details

**Copy details...** (E, the details button on a row, the right-click menu, or a double-click in the binder) changes the selected row's Finish, Condition, Language, Proxy, For trade, Purchase price, Purchase currency, Date added, Misprint, Altered and Signed. All copies in the row change together. When another row already has the new finish, condition, language and proxy, the two rows are merged and their counts and numbers for trade are added together. Copies linked to decks stay linked. A change can be undone.

| Message | Cause |
|---|---|
| Enter a number for trade from 0 to N | For trade is not a whole number, or is more than the row's count |
| Enter a purchase price of 0 or more | The purchase price is not a number |
| Enter a three letter currency such as USD | The currency is not three letters |
| Enter the date added as a date, such as 2026-08-10 | The date is not a date |
| Select a row in the collection first | Copy details with no row selected |
| Card name changed | The change was saved |

## Change printing

**Change printing...** in an entry's right-click menu changes the printing of its copies, for a card that was added as the wrong printing, or their finish, such as switching to the foil version. Choose the printing and finish in the printing chooser. With more than one copy, **How many to change** (all by default) changes only that many; the rest stay, so two copies can become one regular and one foil. The copies keep their count, condition, language, proxy mark, number for trade and copy details. When the collection already has a row of the new printing with the same finish, condition, language and proxy, the rows are merged. Free copies change first. When copies linked to a deck change, ManaWorks Vault asks "A copy that changes is in deck name. Change the deck too?":

| Answer | What happens |
|---|---|
| **Yes, change the deck** | The copies stay linked and the deck cards they fill change to the new printing and finish too |
| **No, show it as missing** | Only the copies change. The deck keeps its version, those deck cards show **Missing** and **Other version owned**, and the message ends with "decks kept their version" |
| Cancel | Nothing changes |

The change can be undone (undo changes the copies back; deck links removed by No are not put back), and the message reads "Card name is now (SET) number", followed by "foil" or "etched" for those finishes, or "N of M Card name changed to (SET) number" when only some copies change.

## The collection view

Press **2** (or the **Collection** tab) to open it. The header holds:

| Item | Use |
|---|---|
| Collection switcher | The button with the collection's name. It opens a list of your collections with their card counts and values, with All collections first (see below) |
| Cards, Completion, Missing, Statistics, Notes | The tabs; see [Set completion](/about/set-completion) for Completion and Missing (shown only with a completion rule), [Prices and statistics](/about/prices-and-statistics) for Statistics, and [Notes and the Wiki](/about/notes-and-the-wiki) for Notes (not on All collections) |
| Wishlist | Shown when the collection is a wishlist |
| Shared by name, or Shared with names | Shown for shared collections |
| Filter box | Keeps the rows whose card name, set name, set code or collection name contains the text (Cards tab). The Filters panel also filters the rows (Filtering: Collection) |
| Group, Sort, layout, card size, deck and trade filters, Select cards | On the bar itself (Cards tab, see [Options](#options) below). On a phone or when the bar is narrow they are behind an **Options** button, where an amber number shows how many of its filters are on |
| + Add | Makes the open collection the target collection and goes to the card search, so the cards you add go here (not in All collections) |
| Count | Cards and unique rows in the collection and its value (wanted value for a wishlist), such as "1,122 cards (314 unique), $390.32". While a filter hides rows, it adds "showing N of M" |

### The collection switcher

The switcher lists every collection, including those shared with you, with a Wishlist or Shared badge. Type to find a collection by name; Up and Down move through the list, Enter opens the highlighted collection and Esc closes the list. One click on a collection makes it where new cards go and keeps the list open (it is marked Adding here); a double click opens it. All collections opens with one click. **Sort** orders the list by Recently opened, Name, Date created, Card count or Value, and is kept for your account. **New collection...** is at the bottom of the list. On a phone the list opens as a full sheet. Opening a collection closes the About guide.

### The home screen on a phone

On a phone and in the Android app, the Collection tab opens on a home screen with the cover card, name, card count and value of every collection. **All collections** is first and shows several covers together. A tap opens a collection and makes it where new cards go; a long press opens its menu.

- **Grid** shows large covers and **List** shows one collection in each row. The choice is kept for your account.
- The find box and **Sort** work as in the switcher, and both use the same order. **New...** makes a collection.
- The button beside the collection switcher goes back to the home screen. So do Back and a tap on **Collection** in the bottom bar while a collection is open. Coming back from another tab shows the collection you left open.

### All collections

**All collections** is always the first entry of the switcher. It lists every row of every collection you own or that is shared with you, each with a badge naming its collection, and its count line adds up every collection. Wishlists are left out unless **Include wishlists** is on (kept for your account). It has the Cards tab only.

Everything done to a row acts on the row's own collection: counts, Copy details, Remove, Move, marking for trade, and picking several rows across collections (a bulk remove or move is one step for every collection involved, and can be undone).

### Options

These are on the bar above the cards. On a phone, or when the bar is narrow, the **Options** button opens them.

| Item | Use |
|---|---|
| Group | For the List layout: Type, Subtype, Rarity, Color, Color identity, Mana value, Set, Artist or No grouping; see [List views](/about/screen-layout#list-views). Kept for your account |
| Sort | Name, Mana value, Price, highest first, Price, lowest first, Rarity, Color, Quantity, or Set and number. Kept for your account |
| Layout | Grid, Binder or List (see Card layouts) |
| Card size | Small, Medium or Large, for the Grid layout. Kept for your account |
| Decks | **Any**, **In a deck** (rows whose copies fill a deck) or **Not in a deck** |
| For trade only | Keeps only rows with copies for trade |
| Include wishlists | All collections only: also lists the rows of wishlists |
| Select cards | Turns on checkboxes for selecting rows by tap or click |
| Done | Closes the list opened by the **Options** button |

Above the cards, a tag shows each active filter, with **×** to remove it, and **Clear tags** when there are two or more.

## Filter tags

Clicking the set code or rarity on a row keeps only the rows that share it, and adds a tag above the rows. Clicking a bar in the Statistics tab opens the Cards tab with that bar's tag. Tags combine with each other and with the filter box.

| Tag | Keeps rows whose |
|---|---|
| Set | Printing is from the set |
| Rarity | Printing has the rarity |
| Color | Card is that one color, Multicolor (two or more) or Colorless |
| Type | Type line holds the type (front face for two-faced cards) |
| Mana value | Mana value is in the group, lands excluded |
| Finish | Finish is Regular, Foil or Etched |
| For trade | Row has copies for trade |
| In a deck, Not in a deck | Row's copies fill a deck, or fill none |
| Owned | Copies are the ones counted by **OWNED** in card search, without proxies or wishlists |

Tags, the filter box and the Filters panel's collection filters stay when you open another collection. The Owned tag is for All collections and goes away when you open one collection.

## Card layouts

The Cards tab shows the rows in the current sort and filter in one of three layouts. Each layout is kept for your account, separately for the desktop and the phone. New accounts start with Grid. Change it on the bar, or with **B**, which switches between Binder and Grid.

| Layout | Shows |
|---|---|
| Grid | Card pictures that fill the width of the work area, as many in a row as fit (on a phone, 4, 3 or 2 in a row for Small, Medium and Large). More cards appear as you scroll, with no pages |
| Binder | Pages of nine printings in three rows, like a binder sheet, as large as the work area allows |
| List | One row per entry, as described below |

In Grid and Binder each printing has one picture, with a pip bar under it that holds every pip, so nothing covers the card: the count (such as 1x or 2x), REGULAR, FOIL or ETCHED (special foils by name, such as SURGE FOIL), the condition and language when not near mint English (such as LP and JA), Proxy, a T badge with the number for trade, **Printing removed** when Scryfall removed the printing (a click opens Change printing...), and the price when Prices on pictures is on. Where each of these sits around the picture is set in **View, Card layout...** (see [Screen layout](/about/screen-layout)). When the printing is held as more than one kind of copy (such as regular and foil), a line for each sits under the picture with its pips (REGULAR, FOIL, ETCHED and the others) and its count.

Click a picture or line to select it, Ctrl+click or Shift+click to select several, double-click to open Copy details, and right-click (or long press on a phone) for its menu. Clicking a picture with lines selects the first line; right-clicking it opens the first line's menu. All collections uses the same layout. The List layout keeps one row per entry.

In the Binder, **First**, **Previous page**, **Next page** and **Last**, or Page Up and Page Down, turn the pages. Type a page number in the page box and press Enter to go to that page.

## List layout

In the List layout, each entry shows the card image, name, a FOIL or ETCHED badge, a PROXY badge, a FOR TRADE badge with the number for trade, set, set code, collector number, rarity, the condition and language when not near mint English, a green tag for each deck its copies fill (with ×N for more than one; clicking it opens the deck), the row's value (Proxy for proxies), the count with minus and plus buttons, and details, move and remove buttons. Copies in no deck are free.

## Picking several cards

| To | Do |
|---|---|
| Select one card | Click it, or move to it with Up and Down |
| Add or remove a card from the selected cards | Ctrl+click it (Cmd+click on a Mac), or tap it with **Select cards** turned on |
| Select a range | Click the first card, then Shift+click the last |
| Select every card the filter box shows | Ctrl+A, **Select all cards**, or **Select all** in the bar above the list |
| Clear the selection | Esc, or **Done** in the bar above the list |

When more than one card is selected (or Select cards is on), a bar above the list shows how many entries and cards are selected, with **Select all**, **Move...**, **Add to deck...**, **For trade**, **Not for trade**, **Keep only 1**, **Remove...** and **Done**. For trade and Not for trade work like Mark for trade and Mark as not for trade; see [Wishlists and trading](/about/wishlists-and-trading). The status bar also shows the number selected.

Right-click (or long press) any selected card to do the same to all of them: **Move selected...**, **Add selected to deck...**, **Mark for trade**, **Mark as not for trade**, **Keep only 1** and **Remove selected...**. Right-clicking a card that is not selected opens the menu for that card alone.

## Removing cards

- Minus at a count of 1 removes that entry at once.
- The remove button on an entry, or **Remove** in its right-click menu, removes an entry with one copy at once. With more copies it asks **How many to remove** ("There are N copies."), with **Keep only 1** and **Remove all**. Copies in no deck are removed first.
- **Keep only 1** (right-click menu of an entry with more than one copy, or the bar above the list) leaves one copy of each selected entry, for copies added by accident. It is one step that can be undone. With every selected entry at one copy it says "Each selected card has one copy already".
- **Remove selected...** (Delete key, or **Remove...** in the bar above the list) asks first, for example "Remove 37 entries (112 cards) from Binder?", with **Remove all** (every selected entry goes) and **Keep only 1**.
- To remove many cards of one kind, type in the filter box (for example a set name), press Ctrl+A, then Delete.

## Moving cards

- The move button on a row opens **Move**: choose the collection to move to and, when the entry has more than one copy, how many copies to move.
- **Move selected...** (**Move...** in the bar above the list, or the right-click menu or move button of any selected card) moves every copy of each selected entry to the chosen collection.
- Moved copies are added to the other collection's counts, in a row with the same finish, condition and language. A move needs at least two collections.
- Copies marked for trade stay behind while enough copies are left; the rest of the marks move with the copies.
- Copies in no deck move first. When more copies move than are free, the deck links move with them, so the decks keep their cards.
- Removing copies that fill a deck makes those deck cards missing.

## Adding cards to a deck

- **Add to deck...** (in the bar above the list, or the right-click menu of a card) and **Add selected to deck...** (the right-click menu of any selected card) put the cards into a deck. The cards stay in the collection.
- Choose the deck, or **New deck...** with a name and format, and the zone. The open deck and the target zone are filled in.
- When an entry has more than one copy, **Copies** chooses **One of each** or **Every copy**.
- Each card keeps its printing and finish and is linked to the copy selected. A copy that already fills a deck is not taken from it, so that card is missing in the deck chosen, and the message says how many are missing.
- All of the cards are one undo step.

## Owned counts

The Card panel's Owned group shows, for the selected printing, the regular, foil and etched copies across all your collections (proxies are not counted as owned), the copies of every printing of the same card, and a line for each collection that holds the card, with the number for trade. A collection that holds only other printings of the card shows "Other printings only". Wishlists are not counted; each wishlist that holds the card has its own "Wanted" line.

## Collections panel

The Collections panel lists your collections, including those shared with you, with the number of cards, their value and, for collections linked to sets, a completion bar and percentage. One click on a collection opens it in the collection view and makes it where new cards go; it is highlighted until a deck is selected. The collection cards go to shows **Adding here** while it is selected. Right-click or long press a collection for its menu (see [Screen layout](/about/screen-layout)). A **Shared** badge marks collections shared with or by you, and a **Wishlist** badge marks wishlists.

The find box at the top of the panel shows only the collections whose name has the words you type. The three-line menu in its upper right corner holds the panel's settings. **View** has three choices:

- **Grid**: large cover cards side by side, with the name, card count and value under each. A wider panel shows more in a row.
- **List with covers**: one collection in each row, with its cover card beside the name.
- **List**: names only.

To choose the cover card, right-click a card in the collection and choose **Use as cover card**; **Stop using as cover card** in the same menu goes back to the most valuable card. If the cover card leaves the collection, the most valuable card is shown instead. In a shared collection everyone sees the same cover card. Choosing a cover card needs a connection to the server.

## Undo

Adding cards, changing counts, removing entries (one or many), moving cards, Copy details, trade marks and adding to the wishlist can be undone with Ctrl+Z and redone with Ctrl+Y. A bulk remove or move undoes as one step. Creating, changing and deleting collections cannot be undone.
