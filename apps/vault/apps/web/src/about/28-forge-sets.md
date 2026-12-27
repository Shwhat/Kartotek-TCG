# Sets and symbols

This page covers where the sets and symbols in Forge come from and how to use the Sets panel.

## Where they come from

Forge uses the card database of Kartotek: every set with its name, code, release date and type, and its Scryfall icon as the symbol. There is nothing to download separately. When an admin updates the card database, new sets appear the next time you open a project. See [Card database](/about/card-database).

Scryfall icons are a single shape, so a symbol looks the same for every rarity, and the Two-tone style prints it in one color. A set without an icon shows "No symbol".

## Sets panel: Sets

| Control | Does |
|---|---|
| Search box | Shows sets whose name or code contains the text. An exact code match is listed first. Press / to jump here. |
| Set type list | Main sets (core, expansion, masters, draft innovation, commander, funny, starter, eternal and similar), All set types, or one type |
| Year list | Any year, or one release year |
| With symbol | Hides sets that have no symbol |
| Column headings | Click Code, Name or Date to sort; click again to reverse |
| Count | Number of sets listed |

Each row shows the symbol, code, name and release date. A "Scryfall icon" badge marks sets with an icon; "No symbol" marks sets without one. Hover a row for the set type. Click a row to use the set; with the search box selected, Up and Down move through the list and Enter uses the highlighted set.

Using a set sets the label's set, clears the label name so the set name is used, and switches back to text lines from the set if the label only had custom lines.

## Private symbols

You can print your own SVG symbols. Under **Private symbols** on the Forge projects page, choose **Upload symbol...** and pick an SVG file of up to 2 MB. Symbols are private to your account.

- The file may only hold plain shapes: paths, rectangles, circles, ellipses, lines and polygons, also in groups. Export text as outlines, and leave out pictures, scripts and links.
- Dark shapes are the symbol and light shapes its border, so the Detailed, Silhouette and Two-tone styles work.
- To use it, add a **Set symbol** item in the Layout group and set its **Source** to Uploaded SVG.
- **Delete symbol** asks first. Projects that use the symbol lose its shape and show a warning.

Only upload files whose license allows this use.

## Lands, watermarks and mana symbols

The **Lands and watermarks** view, the **Land or watermark** source and **Mana symbols** items are part of the editor, but Kartotek does not supply those symbols to Forge yet. The view says so, and items that need them show a warning and are not printed. Use a private symbol instead.
