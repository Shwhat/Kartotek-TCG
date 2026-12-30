# Notes and the Wiki

Notes are pages of formatted text for yourself and the people you share with: a deck primer, a sideboard guide, a list of cards to buy, plans for a binder. Each deck and each collection has its own tree of pages on its **Notes** tab, and the **Wiki** tab shows every page you can read, including pages not attached to anything.

## Pages

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| Title | Text, 1 to 200 characters | Yes | None | Shown in the tree and as the page heading. The top page of a deck or collection always has its name |
| Text | Formatted text, up to 500,000 characters | No | Empty, or the template's text | Saved as markdown |
| Attached to | A deck, a collection, or nothing | No | Where the page was made | A child page always belongs to the same deck or collection as its parent |
| Parent | Another page | No | None | Pages can be nested to any depth |
| Order | Place among the pages beside it | No | At the end | Changed by dragging |
| Pinned | Yes or no | No | No | Your own choice: pinning does not pin the page for others |

The page shows when it was last saved and by whom, and where it is (the deck or collection, or My pages).

### The top page of a deck or collection

The first time a deck's or collection's Notes tab opens, its top page is made, named after the deck or collection. Its child pages hang under it, including when the app is opened over HTTP on a local network. The top page cannot be deleted or moved, and renaming the deck or collection renames it.

A deck's top page is the deck's description. Saving either one changes the other.

## The Notes tab

Decks and collections (not All collections) have a **Notes** tab. On a deck it also holds the **Cover card** and **Format** that were on the Description tab.

The tab shows the deck's or collection's tree on the left and the open page on the right. On a phone the open page fills the screen and **Pages** shows the tree. The tab keeps the open page while you switch to other tabs and back.

## The Wiki tab

**Wiki** is a mode tab on the desktop (key 7) and a **Wiki** button on the phone's Home screen; **Wiki view** is also in the View menu and the phone's Menu. The header has **New page...**, **From web address...**, **Upload document...**, **Import pages...**, **Export...** and **Templates...**.

The left side, from top to bottom:

| Part | Shows |
|---|---|
| Search notes, guides and rules | A box that finds pages whose title or text holds every word typed, with the matching text under each result. Words inside a PDF are found too, with their page number. A title match comes first. Using Kartotek pages, formats, Commander bracket pages and rules that match are listed under the pages. Clear the box to see the tree again |
| Pinned | The pages you pinned (shown only when there are some) |
| Decks | Each deck whose notes have text or child pages, as a branch with its pages |
| Collections | Each collection whose notes have text or child pages, as a branch with its pages |
| My pages | Pages not attached to anything. Only you see them |
| Using Kartotek | Short pages for day-to-day use; see Using Kartotek below |
| Formats | A page for each format, and the Commander brackets; see Formats below |
| Magic rules | The official Magic rules; see Magic rules below |
| Recent | The last 10 pages you opened |

Click a page to open it; the small arrow before a page hides or shows the pages under it. Each section heading hides or shows the section. **Expand all** and **Collapse all** under the search box do this for everything at once. **Not saved** beside a page means that you have changes to it that are not saved yet.

## Using Kartotek

**Using Kartotek** in the Wiki has short pages for day-to-day use: Start here, Finding cards, Search syntax, Your collection, Scanning cards, Building decks, Filing cards by number, Wishlists and trades, Printing proxies, Purchases, Labels and drawers, and Writing notes. They can be read but not changed, and work without a connection in the Android app. Each page links to its part of this guide, which covers everything in full.

- **Search syntax** also opens with **Syntax help** beside the card search box, and with **Search syntax help** in the Filters panel.
- **Filing cards by number** explains the Dewey Decimal System and how to use the Library's call numbers on a real shelf. It also opens with **How filing works** in the Library.

They are not part of the Wiki's exports.

## Formats

**Formats** in the Wiki has a page for each way to play Magic, in groups: Constructed, Commander, Brawl, MTG Arena, Draft and Sealed, Groups and teams, and Older cards and casual. **All formats** lists them side by side. The pages can be read but not changed.

- **The table** at the top of a page has the number of players, the deck size, how many copies of a card you may play, the sideboard, the starting life and the cards you may use.
- **In the Magic rules** opens the matching rules in Magic rules below.
- **Search cards legal in** opens the card search with only the cards that are legal in the format. It is on the pages of formats a deck can have in Kartotek.
- **Read more** links to the page of whoever keeps the format, and to its banned and restricted cards. Those lists change often, so they are not copied here.

The date under the title says when the pages were last brought up to date. They are not part of the Wiki's exports.

### Commander brackets

**Commander brackets**, under **Commander** in Formats, has three pages, which can be read but not changed:

- **The five brackets:** what each bracket is for and what it allows.
- **How a deck gets its bracket:** how Kartotek works out the bracket of a deck, and what it cannot tell from the cards.
- **Cards that count:** the Game Changers, and the two-card combos and mass land denial cards Kartotek looks for.

They are not part of the Wiki's exports. See [Decks](/about/decks) for choosing a deck's bracket yourself.

## Magic rules

**Magic rules** in the Wiki holds the official Magic: The Gathering Comprehensive Rules in English: the Introduction, the numbered sections with their chapters, the Glossary and the Credits. They can be read but not changed.

- **Contents:** click a section to show its chapters, and a chapter to read it. **Previous** and **Next** at the bottom of a page go through the rules in order.
- **Search:** type words to find every rule and Glossary entry that holds all of them, or a rule number such as `702.19` or `509.1a`. Up to 60 results are shown, names and exact numbers first.
- **Links:** a rule number in the text opens that rule. Click the number in front of a rule to put its address in the browser's address bar, to bookmark it or send it to someone with an account on the server.
- **New versions:** the server downloads the rules from Wizards of the Coast the first time someone opens the Wiki or the Android app. After that it looks for a new version when someone opens the Wiki, at most once a day. **Check for new rules** on a rules page looks right away, and so does the same button in **Administration**, **Cards and pictures**. The date the rules took effect is under the page title.
- **Connection:** the server needs internet access to download the rules. Without it, the rules already downloaded stay available. The Android app keeps its own copy, downloaded when it opens, and shows and searches the rules without a connection.

The rules are not part of the Wiki's exports or account backups.

## Editing a page

A page opens for reading. Choose **Edit** above it to change its title and text. A new page opens for editing at once.

| Button | What it does |
|---|---|
| Edit | Opens the page for editing and shows the formatting buttons |
| Save (Ctrl+S) | Saves the title and text as a new version and goes back to reading |
| Cancel | Goes back to the page as it was last saved. When you changed something, it asks first |

Nothing changes for other people until you save. When you open another page or close the program while editing, your changes are kept on that device: the page shows **You have changes to this page that are not saved**, with **Continue editing** and **Discard changes**. They are not on your other devices until you save. While you edit, the words beside the title show **Not saved yet**, **Saving** or **Not saved** (when saving failed; choose **Save** to try again).

| Button | What it does | Typed shortcut |
|---|---|---|
| H1, H2, H3 | Heading 1, Heading 2, Heading 3 | `# `, `## `, `### ` at the start of a line |
| Bold, Italic | Bold and italic text | Ctrl+B, Ctrl+I, `**text**`, `*text*` |
| Strikethrough, Code | Crossed out text and inline code | `~~text~~`, `` `text` `` |
| Bullet list, Numbered list | Lists | `- ` or `1. ` at the start of a line |
| Checklist | A list of tick boxes | `[ ] ` at the start of a line |
| Quote, Code block | A quoted block and a block of code | `> ` and three backticks at the start of a line |
| Divider | A line across the page | `---` on its own line |
| Table | A table of 3 rows and 3 columns with a heading row. While the cursor is in a table, **Add row**, **Add column**, **Delete row**, **Delete column** and **Delete table** show beside it, and its right-click menu has Add row above, Add row below, Add column left, Add column right, Delete row, Delete column and Delete table | |
| Link | Asks for a web address and links the selected text (or adds the address as a link). An empty address removes the link. Ctrl+click opens a link while editing | Ctrl+K |
| Page link | A link to another page (see below) | `[[` |
| Card link | A link to a card (see below) | |
| Picture | Adds one or more pictures from files | Paste or drop a picture |
| Undo, Redo | Undo and redo typing in the page | Ctrl+Z, Ctrl+Y |

Checklist boxes also tick with a click while reading a page, and that change is saved at once.

### Page links

**Page link** (or typing `[[`) opens a list of page titles with a find box. Choose a page, or type a new title and choose **New page: title**. The link shows the title on a blue background. A link to a page that does not exist is red with a dashed line; clicking it makes the page (beside the page the link is on) and opens it.

Clicking a link opens the page with that title: one in the same deck or collection first, then any page you can read with that title. Titles are matched without regard to capital letters. Renaming a page changes the links to it in every page you can read, and the message names how many pages changed. Each page lists the pages that link to it under **Linked from** at the bottom.

### Card links

**Card link** opens a find box for card names (type at least two letters). The link shows the card name in green. Pointing at it on the desktop shows the card's picture (the newest printing); clicking or tapping it opens the card page.

### Pictures

Pictures (PNG, JPEG, GIF, WebP, AVIF or SVG, up to 20 MB) are kept on the server with the page. Pictures larger than 2,000 pixels on a side are made smaller before they are sent. To put a picture in a page, choose **Edit** and then **Picture**, paste it, or drop it on the text. Dropping a picture on a page you are reading opens the page for editing. Pictures show in the page. A click while reading, or a double click while editing, opens a picture larger in a window over the page. Only signed-in people who can read a page with the picture can open it, even with its address. Exported pages contain their pictures.

## Documents

**Upload document...** adds files from your computer or phone to the Wiki, several at a time and up to 100 MB each. It is in the Wiki header and the File menu, and **Upload document here...** in the right-click menu of a page adds them under that page. On the desktop you can also drag files onto the list of pages: onto a page they go under it, elsewhere they go into My pages (or under the top page of the deck or collection).

Each file gets a page of its own, with a mark such as PDF or DOCX in the list. It can be renamed, moved, pinned, shared and deleted like any other page, and **Download** on the page saves the original file.

| File | What you get |
|---|---|
| PDF | The PDF opens on the page. **Previous**, **Next** and the page number go through it, and **Smaller**, **Larger** and **Fit width** change its size. **Notes** beside **Document** holds your own text about it |
| Word (.docx) | A page with the document's text that you can change, and the original file attached. Headings, bold, italic, strikethrough, lists, tables, links, pictures and footnotes are kept; colors, fonts, columns, headers and footers are not. Changing the page does not change the attached file |
| Picture (PNG, JPEG, GIF, WebP, AVIF, SVG, BMP) | The picture shows on the page, with room for text under it. Click it to see it larger |
| Markdown, text and HTML | A page, as with **Import pages...** |
| Any other file, .doc included | A page that keeps the file for download, with room for notes |

- **Search:** the search finds the words inside a PDF. Click a result to open the PDF at that page with the words marked. A scanned PDF holds pictures of text, so its words cannot be found.
- **Who can open a document:** you must be signed in and be able to read its page. A document in My pages is private; one in a deck's or collection's notes is open to everyone it is shared with.
- **Password:** a PDF with a password is kept, but opens only after downloading it.

## Child pages, moving and deleting

| Command | Where | What it does |
|---|---|---|
| New child page... | The page header, and the right-click menu of a page (long press on a phone) | Makes a page under this one |
| Rename... | Right-click menu | Changes the title (also done in the title box while editing the page) |
| Pin, Unpin | The page header and the right-click menu | Adds the page to Pinned, or takes it off |
| Save as template... | Right-click menu | Saves the page's text as one of your templates |
| Move to... | Right-click menu | Moves the page and its child pages under another page, to the top of a deck's or collection's notes, or to My pages (top level) |
| Export... | Right-click menu | See Import and export below |
| New child page from web address... | Right-click menu | Makes a child page from a web page (see Web pages below) |
| Upload document here... | Right-click menu | Adds files under this page (see Documents above) |
| Import pages here... | Right-click menu | Imports markdown and HTML files as child pages of this page |
| History... | The page header and the right-click menu | See History below |
| Delete... | Right-click menu | Deletes the page. A page with child pages asks: **Delete with child pages** or **Move child pages up** (they take the deleted page's place) |
| More... | The page header | Opens the right-click menu of the page |

Drag a page in the tree onto another page to put it under that page, or onto the top or bottom edge of a page to put it before or after that page. A blue line or box shows where it lands. Dropping onto a deck's or collection's top page puts the page under it. Pages are dragged on the desktop; on a phone use **Move to...**.

New pages, moves, deletes and template deletes can be undone (Ctrl+Z or the Undo button). Deleted pages can be put back for a day.

## Templates

**New page...** asks for a title and **Start from**: Blank, a built-in template or one of yours.

| Template | Holds |
|---|---|
| Deck primer | Overview, Game plan, Key cards, Mulligans, Combos, Matchups (a table) and Changes |
| Combo | Pieces, Steps and Results |
| Sideboard guide | A table of matchups with what comes in and what goes out |
| Collection plan | Goals, Wanted cards (a checklist) and Notes |

**Save as template...** saves any page's text under a name. **Templates...** (Wiki header, and **Notes templates...** in the File menu) lists the built-in templates and yours, with **Rename** and **Delete** for yours.

## History

Every **Save** keeps a version of the page. Boxes ticked while reading within 10 minutes of each other join one version. The newest 50 versions are kept, and older than those, the last version of each day for 90 days.

**History...** lists the versions with their time and who saved them (the newest is marked Current). Choose one to see it, and **Restore this version** to make it the page's text again. A restore is a version of its own, so it can be reversed by restoring the version before it.

## Two people editing at once

When someone else (or you, on another device) saved the page after you opened it, your next save shows both texts side by side and asks which to keep:

| Choice | Result |
|---|---|
| Keep mine | Your text replaces theirs. Theirs stays in History |
| Keep theirs | Their text is shown and yours is dropped |
| Keep both | Their text stays on the page, and yours becomes a new page beside it named "title (my copy)" |
| Decide later | Nothing is saved yet; the page shows **Not saved** and asks again at the next save |

When the other person changed only the title and you only the text, or the other way around, both are kept without asking.

A page that is open but not being changed shows the newest text as soon as someone else saves it.

## Sharing

The notes of a deck or collection follow its sharing: everyone it is shared with can read and change its notes, see its pages in the Wiki and search them. Pages in My pages are private. Moving a page into a shared deck or collection shows it to its members; moving it to My pages makes it private to the person who moved it. Deleting a deck or collection deletes its notes. Sending a copy of a deck or collection does not copy its notes.

## Import and export

**Export...** offers **This page and its child pages**, **The whole deck or collection tree** (for a page in a deck or collection) and **The whole Wiki**. The download is a zip of .md files in folders that follow the tree: a page with child pages is a .md file with a folder of the same name beside it. Pictures are in an `attachments` folder and the pages point to them there. Documents are included as their original files. Page and card links stay as `[[Page title]]` and `[[card:Card name]]`.

**Import pages...** takes .md, .markdown, .txt, .html and .htm files and pictures, or a zip of them (such as an Obsidian vault or a saved web page). Each folder becomes a page with the files in it as its child pages, and a file named like a folder becomes that folder's page. Settings at the top of a markdown file between `---` lines are left out. Pictures among the files are added when a page names them as `![text](path/name.png)`, `![[name.png]]` or (in an HTML file) `<img src="path/name.png">`; they are found by their path or their file name. HTML files are read as described in Web pages below. From the Wiki header and the File menu the imported pages go into My pages; Import pages here... puts them under the page chosen. Import can be undone, which deletes the imported pages.

## Web pages

Web pages come into notes in three ways:

| Way | How | What is kept |
|---|---|---|
| Paste | Copy part or all of a web page in a browser and paste it into a notes page | What was selected |
| Import pages... | Choose .html files, or a page saved from a browser: its .html file with the pictures from its folder (Page_files), chosen together or in a zip | The page's main article |
| From web address... | Type a web address (https:// is added when it is left out). The server fetches the page; the new page is titled from the article | The page's main article |

- **Main article:** for whole pages, menus, navigation, ads, sidebars, comments, footers, scripts and forms are dropped. When no article is found, the whole page is kept. A page title that adds the site's name to the article's heading ("Primer - Site") is shortened to the heading, and a first heading that repeats the title is dropped.
- **Source line:** an imported or fetched page starts with "Source: address, copied date". For a saved page the address is the one the browser noted when saving it; without one it is the file name.
- **Simplified:** headings, bold, italic, strikethrough, lists, tables, links, quotes, code blocks, dividers and pictures stay, in reading order. Colors, fonts, columns, boxes and backgrounds are dropped. An embedded video, map or sound becomes a link: **Watch the video**, **Open the map**, **Listen to the audio** or **Open the embedded content**. Links to places on the same page become plain text, and links on the page become full web addresses.
- **Pictures:** each picture from the web is copied to the server and kept as a note picture (the same kinds and 20 MB limit as other pictures). While pasted pictures are copied, the page shows **Copying N pictures**. A picture that cannot be copied stays as a link to its web address, and a message names how many.
- **Limits:** the server fetches http and https addresses only, up to 10 MB in 20 seconds, following up to 5 redirects. Addresses on the server's own network (localhost, private, local and link-local addresses, and names that lead to them) are refused. Pages behind a sign-in cannot be fetched by the server; copy and paste them instead.

Deck exports in **Plain text list** end with the deck's description (its top notes page) as lines starting with `//` under `// Notes`. Deck imports skip lines that start with `//`.

## Android app

Pages you can read are kept on the phone and can be read, searched, changed, made, moved, pinned and deleted without a connection. Pictures added offline are kept on the phone and sent with the changes. When the connection returns, the changes are sent; when a page was changed on the server meanwhile, the app asks which text to keep (see Two people editing at once). Templates, History, import, export, documents and New page from web address... need a connection. Pictures pasted from the web while offline stay as links; they are copied when the connection returns while the page is open, or the next time the page is opened online.

## Backups

Account backups hold your pages (on your own decks and collections and in My pages), their versions and pictures, your pins and your templates. Restoring a backup replaces your pages in My pages and your templates, and puts back the pages of the restored decks and collections. Server backups hold everything.

Account backups do not hold uploaded documents, only their pages and notes. Restoring a backup on the same server puts each document that is still there back on its page; on another server the page comes back without its file. Use a server backup, or **Export...** in the Wiki, to keep a copy of the documents.
