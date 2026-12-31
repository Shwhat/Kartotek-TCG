# Scanning cards

The scanner watches the camera continuously, recognizes each card held in front of it, and collects the cards in a scanned list. Nothing is added to a collection or deck until **Add to...** is chosen.

## Recognition modes

Open **Settings → Advanced → Scanner mode**. **Hybrid** compares the full card and its artwork with a visual index on this device. It checks the text and asks for a steadier view if the two disagree. If the index is missing or there is no strong visual match, it uses the text scanner.

**Visual only** skips text recognition. Fill the outline and hold the card still for two matching views. Check the language, set filters and finish. Similar printings require a choice even in Quick mode. **Legacy** restores the original text-first scanner described below.

For offline visual scanning on Android, sync the card catalog and open Advanced while connected. Wait for the card face count before disconnecting. Updates run while Advanced or the scanner is open. An unavailable index requires a connection to a configured server for the first download.

## Opening the scanner

| Where | How |
|---|---|
| Desktop | **Scan card...** in the File menu, or **Scan cards** on Home. The scanner opens in a large window: the camera on the left, the scanned list on the right. Close it with **Close**, Esc, or by clicking outside it. |
| Phone | The **Scan** tab in the bottom tab bar. The camera fills the screen; the scanned list opens as a sheet. Choosing another tab leaves the scanner. |

The browser asks for camera access the first time. The camera turns off when the scanner closes.

## Scanning

1. Hold a card inside the outline in good light, so that it fills most of the outline. It may be a little tilted or off center.
2. The scanner reads the card about twice a second. When it recognizes a card it adds one copy to the top of the scanned list with the finish, condition and language on the strip, plays a short tone and vibrates (when those settings are on), and the message shows **Added** and the card name. A card is added as soon as its name was read. While it stays in view, the scanner reads its set and number and changes the row to the right printing.
3. Move to the next card. You do not have to wait for the set and number. When the card is taken away before they were read, its picture decides; when that is not clear either, the row shows **Check printing**. With a set filter, a card is added only once its printing is known. A card that stays in view is counted once. To count another copy of the same card, lay it over the first, take the card out of view and bring it back, or choose **+1**. The scanner notices the hand that passes in front of the card, so covering a counted card and uncovering it counts it again.

Tapping or clicking the camera picture focuses on that point where the camera allows it; otherwise the camera keeps focusing automatically.

## How a card is recognized

When the first read does not settle which card it is, a card held at an angle or off center is straightened for the next one, when its edges can be seen against the table. Text recognition runs on the device. Camera pictures are never sent to the server; only the text read from them is.

1. The scanner reads the name line at the top of the card and the information line at the bottom left, which on cards printed since 2019 holds the collector number and set code (for example "0164 C" and "TRK EN").
2. The set code and collector number identify the exact printing when they agree with the name. A set code with letters and digits mixed up ("C1B" for CLB) still counts when the card has a printing with that number in the set it resembles.
3. Cards from before set codes were printed often have a collector number ("146/249"). It identifies the printing when only one printing of the card has that number; the copyright year decides between equal numbers.
4. The name is compared with every card name in the card database, allowing for small reading mistakes ("Lightning Bo1t" matches Lightning Bolt). Front face names of double-faced cards and flavor names (such as the Godzilla series titles) match too, and so do names printed in other languages that use the Latin alphabet, when the card database holds those languages.
5. A card identified by set code and collector number needs one read. A card identified by collector number alone, or without a readable name, needs two that agree.
6. A card read by name waits about a second for its set and number, or longer on a slow phone, until the scanner has looked for them in every place. Then the name alone counts, after at least two reads (three when the name was hard to read). When the picture of one printing already clearly wins after two reads, that printing is added without waiting longer.
7. When a read finds nothing, or only the name, the next reads look in wider areas around the top and bottom of the outline, then for a smaller card in the middle, so a card held larger, smaller or off center is still found.

When the printing stays uncertain, the scanner compares the card in view with the pictures of its printings (up to 60, for up to 2 seconds). This happens on the device. The pictures come from the server, so without a connection the order stays newest first. Printings with the same art look alike to it. When every printing was compared and one clearly wins, it is added without asking.

A card whose name, set code and collector number were all read well is added at once. Any other card known by its number is compared with its own picture first. When the artwork is clearly another card's, the message says that it does not look like the card, and the scanner reads again. If the same card comes out once more, you are asked. Without a connection this check is left out.

**Foil**: newer foils print a star between the set code and the language, other cards a dot. A card with a star is added as foil. When the mark is too blurred to tell, the choice on the strip counts. Older foils have no star, so choose **Foil** on the strip for them.

**Language**: the language read beside the set code, or the language of the name, is used for the copy instead of the one on the strip.

Light text on dark title bars (borderless and showcase frames) is read as well. Foil glare, sleeves with reflections and very small or blurred cards can prevent a match; **Add a card by name** covers those.

## Choosing the printing

| The card was read by | What happens |
|---|---|
| Set code and collector number | That printing is added. With a set filter, a printing from another set is not added: the message shows "Not in set: card name (SET)" in red. If the language differs from the strip, the matching set and collector number in the selected language is used instead |
| Name only, or name and set | The printings that fit are the card's printings in the filter sets and selected language (all sets and languages without a set filter), without promos when Ignore promos is on. None: a warning is shown. One: it is added. More than one: with **Quick mode** on, the most likely is added; with Quick mode off, the one whose picture clearly wins is added, or else the printing picker opens |

The **printing picker** opens over the lower half of the camera. It shows a **Filter sets** box and a row of card pictures that scrolls sideways, most likely first (printings that fit the number or year read, then those that look most like the card, then the newest), each with its set name, set code and collector number. Tapping a picture adds that printing. **Skip** closes the picker without adding the card. Scanning pauses while the picker is open.

With a set filter, if the selected language is unavailable in the matching printings, the scanner warns and does not add the card. The database must include the language's printings.

## Camera controls

At the top right of the camera:

| Control | What it does |
|---|---|
| **Scanned list** (phone, with the number of cards scanned) | Opens the scanned list sheet |
| **Flashlight** | Turns the camera light on or off. The scanner opens a back camera that has a light when there is one, and remembers it; in the Android app, when the camera itself cannot switch its light, the phone's own light control is used. On a camera without a light (most computer cameras) the scanner shows "This camera has no light" |
| **Scanner settings** | Opens the scanner settings. A number on it shows the active filters (each set, and Ignore promos) |
| Set chips with a lock (for example **LEA**) | One for each set in the set filter. Tapping one opens the scanner settings |
| PROXY | Shown while Mark as proxy is on |

With **Display total value** on, the value of the scanned list (proxies have none) shows at the bottom left of the camera.

## The strip

Under the camera, the most recently scanned card shows its picture, quantity, name, set name, set code, collector number, Foil and Proxy when they apply, and with **Display copies in collection** on, how many copies of the card your collections already hold. Tapping it opens the card's page; the pencil opens the edit window.

**Wrong card?** corrects the last scan. It shows what the camera saw and the printings of the card, those that look most like it first. Tap the right one, or type another name to find another card. **Change to foil** or **Change to regular** corrects the finish. **Remove this scan** takes one copy out of the list. **Save scan as file** saves what the camera saw of this scan, together with the other wrong scans, without changing the list.

Below it, the strip sets the next cards:

| Item | What it does |
|---|---|
| **Regular** or **Foil** | The finish of the next cards (the same as Prefer foil if possible). A printing that exists in one finish only gets that finish |
| Condition (NM, LP and so on) | The condition of the next cards |
| Language (EN, JA and so on) | The language of the next cards |
| **+1** | Adds another copy of the last card |

## Scanned list

The header shows how many cards are scanned (copies, not rows). Each row shows the quantity and name, the set name, set code, collector number, the finish (**Regular** or **Foil**), the condition and language when not NM and EN, PROXY, **Check printing** when the printing is a guess, and when it was scanned (for example "A moment ago" or "5 minutes ago"). The newest card is at the top. Scanning the same printing with the same details again raises that row's quantity and moves it to the top. Tapping a row opens the card's page.

| Control | What it does |
|---|---|
| **Add a card by name** and **+** | Adds the card whose name is closest to the typed text, with the same matching as the camera |
| Edit (pencil) | Opens the edit window for the row |
| Remove (bin) | Removes the row from the list |
| **Clear** | Removes every row, after asking |
| **Add to...** | Adds every scanned card to a collection or deck |

The list is kept on this device and browser for the signed-in account, so it survives closing the scanner or reloading the page, until the cards are added or cleared.

### Edit window

| Field | Type | Notes |
|---|---|---|
| Quantity | Number | 1 to 999 |
| Finish | Regular or Foil | The printing must exist in that finish |
| Printing | List | Every printing of the card, newest first, as set name, set code, collector number and year |
| Condition | Mint to Damaged | |
| Language | Any card language | |
| Proxy | Yes or no | |

When an edit makes two rows the same, they are combined.

### Add to

**Add to...** opens a window:

| Item | Choices |
|---|---|
| Add N to | Collections: every collection and wishlist the account owns or shares, and **New collection...**. Decks: every deck, and **New deck...** |
| Name | For a new collection or deck |
| Copies go into (decks) | **New collection: deck name**, or any of your collections. Filled in with the collection used for that deck last time |

- In a collection or wishlist, each row adds its quantity with its finish, condition, language and proxy (foil rows of printings that only come etched are added as etched), up to 10,000 copies.
- In a deck, the copies go into the chosen collection first, and each row is added to the deck's target zone, linked to those copies; see [Decks](/about/decks). The collection chosen is remembered for the deck.
- Copies added to a collection lower the wants of wishlists that hold the card.
- The whole list is one undo step, named for example "Add 5 scanned cards to Main collection".
- The added rows leave the scanned list.
- New collections and decks can be made, and cards added, without a connection in the Android app.

## Scanner settings

The settings sheet opens over the camera. **Done** closes it. Settings are saved for your account at once.

| Setting | Choices | Default |
|---|---|---|
| Quick mode (picks the most likely printing) | On or off | Off |
| Play sounds | On or off | On |
| Vibrate | On or off | On |
| Mark as proxy | On or off | Off |
| Camera | Back camera or Front camera | Back camera |
| Filters: Set | Any number of sets. Type part of a set name or code, then tap the set. Each set shows as a chip; **×** removes it | None |
| Ignore promos | On or off | Off |
| Prefer foil if possible | On or off | Off |
| On screen: Display total value | On or off | Off |
| On screen: Display copies in collection | On or off | Off |
| Wrong scans | **Save as file**, **Delete** | The last 40 scans corrected with **Wrong card?**, with the camera picture and the text read, and how long the latest scans took. The Android app asks where to save the file. They stay on this device until you save or delete them, or sign out of the Android app |

The set filter stays on until it is changed.

## Requirements and limits

- The scanner asks the back camera for 4K video, because the line at the bottom of a card is very small. A camera without it gives its nearest size, and the set and number are then harder to read.
- The camera needs a secure connection (HTTPS) or a local address such as localhost. Without it, cards can still be added by name.
- The first scan on a device loads the text recognition files (about 7 MB) from the ManaWorks Vault server; the browser keeps them for later scans. No internet connection is needed.
- Recognition reads the Latin alphabet. Japanese, Chinese, Korean and Russian cards are found by their set code and collector number when the information line can be read.
- The scanner pauses while a window, the picker, the settings, the card page or the scanned list sheet is open, and while the page is hidden.

## Messages

| Message | Meaning and what to do |
|---|---|
| Starting camera | The browser is opening the camera |
| Loading text recognition | The text recognition files are loading |
| Point the camera at a card and fill the outline | Ready; no card is recognized at the moment |
| Reading card name | A card name was read once; hold the card steady for a second read |
| Reading the set and number of card name | The name is known; the scanner waits a moment for the line at the bottom of the card |
| Comparing pictures of card name | The card has several printings that fit; their pictures are compared with the card |
| This does not look like card name. Reading again | The artwork in view is clearly another card's; the card is read once more |
| Is this card name? | The same card came out again; tap it if it is right, or choose **Skip** |
| Choose the printing of card name | The printing picker is open; the most likely printing is first |
| Added card name | The card was added to the scanned list |
| Not in set: card name (SET) | The card is from a set outside the set filter; it was not added |
| Text recognition could not start: reason | The text recognition files could not load. Reload the page; if it continues, check that the server is up to date |
| Scanning stopped for a moment: reason | A read or the match on the server failed; scanning tries again by itself |
| Camera access is unavailable. Open ManaWorks Vault over HTTPS (or localhost), or add cards by name. | The page is not on a secure connection, or the browser has no camera support |
| Camera permission was denied. Allow camera access in your browser settings, or add cards by name. | Camera access was refused |
| No camera was found. Add cards by name instead. | The device has no camera |
| Could not start camera: reason | The camera failed to open, for example because another app is using it |
| card name added to the scanned list | Add a card by name found a card |
| No card name is close to "text" | Add a card by name found nothing close enough; check the spelling |
| Could not look up that name. | The server could not be reached |
| No set matches | The picker's Filter sets box matches no printing |
| Enter a quantity from 1 to 999 | The edit window has a quantity out of range |
| set and number is not printed in foil (or a normal finish) | The chosen printing does not exist in the chosen finish |
| Could not load the printings of this card. | The edit window opened with the current printing only |
| N cards added to destination | Add to finished |
| Enter a name for the new collection (or deck) | New collection... or New deck... without a name |
| Could not add the scanned cards. | Add to failed; the scanned list is unchanged |
| Scanned list cleared | Clear finished |

## Scanning into an opening

While an opening is active (see [Purchases](/about/purchases)), the scanner shows **Scanning into: name** over the camera (with "(1 of 3)" when several packs were opened together, and a **Next pack** button while a pack waits), and **Add to...** fills in the opening's collection, named "collection (Opening: name)". Cards added there are also added to the opening. An opening started on another device works the same way: start it on the web page and scan on the phone.

## Test your own cards

Open **Settings → Advanced → Scanner benchmark**. Pick one collection or all your own collections. Start with **Quick** for up to 25 cards. A printing in another language or finish is a separate choice. Proxies, custom cards and removed printings are left out.

- **Representative** favors printings you own more often. **Challenge** looks for tricky combinations such as shared artwork, old frames and previous corrections.
- Expand **Coverage and gaps** to see which categories you can test. Use **Check up to 250 pictures** for an optional estimate of light, dark and similar artwork. Run it again for more pictures.
- Save the pull list. Use the collection and location labels to find your cards. Check each one off or choose **Replace** before photographing it. The same card may meet several goals.

Once everything is pulled, select **Start or resume photos**. Check the actual set, number, finish and language against the card. Keep a straight-on view and change the light for each photo. Review the crop before choosing **Keep photo**. Kept photos are fixed for future comparisons. Open **Saved tests** on the same device to resume.

**Run pull-list comparison** compares the photos against only the selected printings. Use at least two different card identities. A small list makes this easier than a normal scan. Check first choices, top-ten matches and missed editions by lighting. The time shown covers matching after preparing the photo. The memory figure covers the reference vectors.

For a larger catalog, **Export photos** saves the labeled images in parts of up to 12. Keep all parts of one test together. Run the comparison in Kartotek Scanner and choose **Import results** to review it here. Exported files contain photos. Keep them private. Deleting a test removes its photos and history from this device. Any exported copies remain where you saved them.
