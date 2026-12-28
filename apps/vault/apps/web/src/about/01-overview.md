# Overview

**Your cards, catalogued.**

Kartotek TCG is a self-hosted Magic: The Gathering fan application. It is independent of Wizards of the Coast. Magic and its card artwork belong to their respective rights holders.

Sign in to your server to manage collections and decks in Vault. The shared catalog describes cards, while your collection tracks individual printings and variants. Catalog refreshes and live providers may need a network connection.

Forge, one of the tabs in Kartotek, designs labels, dividers and drawers to print. A suggested class may apply to multiple printings; a call number adds the set and collector number. An unknown acquisition date stays unknown. Only a confirmed inventory assignment moves stock. Saving or exporting a label leaves your collection unchanged.

The Android client is under development.

| Area | What it holds |
|---|---|
| **Card search** | The full local card database: every card, with one result per card name, searchable by name, type, rules text, color, set, rarity, legality, mana value, what the art shows and the card's role |
| **Collections** | The printings you own, kept in as many collections as you like (binders, boxes, sets you are completing), with finish, condition, language, prices and set completion. Wishlists hold the cards you want |
| **Decks** | Your decks, built with Quick add, text editing, tags, views and format checks, with cards in the commander zone, main deck, sideboard or maybeboard, linked to the collection copies that fill them |
| **Trade** | Saved trades: what you give and what you get with prices and a balance, completed in one step or sent to another account, wishlist matches and a public trade binder |
| **Purchases** | Everything bought, sold and traded, with Spent, Received, Value now and Gain or loss over time |
| **Wiki** | Notes pages in trees: each deck's and collection's notes, such as primers and sideboard guides, and your own pages, with links between pages and to cards. It also holds the official Magic rules |
| **Proxies** | A print list of proxies with sheet settings, a page preview and PDF and MakePlayingCards exports, and the card maker for custom cards that join the card database |
| **Forge** | Projects with printable labels, dividers and card drawers, with 3D files for your slicer and engineering drawings |
| **Card database** | The local copy of the card catalog, with prices, price history, tags, the full Scryfall records and, optionally, card pictures, that search, imports and decks match against |
| **Administration** | Server settings for admins: accounts, sign-up, the card database, pictures, backups, devices, security and the server |

Card search is where cards are found. From a search result a card is added to the collection or deck selected last. Imports use the same matching rules as search, and the camera scanner collects cards in a scanned list that is added to a collection or deck in one step. Collections and decks can be sent to other accounts as copies, shares or transfers.

## Principles

1. **Your data stays on your server.** The collection, decks and accounts are stored in one database file in the server's data folder. The card catalog, with every card's full Scryfall record, and the card pictures you choose are downloaded and kept on the server, so they work without the internet.
2. **Portable formats.** Collections import from and export to the CSV files of Moxfield, ManaBox, Archidekt, Deckbox and TCGplayer and plain text lists, and the whole library is a readable JSON backup.
3. **Your library is yours.** Collections and decks belong to your account; others see them only when you send or share them.
4. **Every change shows its result.** Lists redraw at once and a short confirmation appears in the status bar.
5. **Mistakes are easy to reverse.** Collection and deck edits, including bulk removes and moves, can be undone and redone.
6. **Keyboard first on the desktop, touch first on the phone.** Every common command has a shortcut, and the phone layout uses large touch targets.

## In this guide

| Page | Covers |
|---|---|
| [Capabilities](/about/capabilities) | What ManaWorks Vault can do today, and what is planned |
| [Getting started](/about/getting-started) | First sign-in, loading the card database and adding the first cards |
| [Screen layout](/about/screen-layout) | Menus, mode tabs, panels, workspaces, status bar and the phone layout |
| [Card search](/about/card-search) | The search box, filter syntax and the Filters panel |
| [Collections](/about/collections) | Collections, where new cards go, copy details, filter tags, the binder layout, picking rows, removing and moving cards |
| [Set completion](/about/set-completion) | Linking sets, completion and finish rules, missing cards and exports |
| [Decks](/about/decks) | Formats, zones, linking deck cards to collection copies, building, the ownership check, renaming and deleting decks |
| [Play](/about/play) | Trying out a saved deck alone, its controls and limits |
| [Prices and statistics](/about/prices-and-statistics) | Prices, values, sorting by price and the Statistics tabs |
| [Wishlists and trading](/about/wishlists-and-trading) | Wishlists, cards for trade, saved trades, trading with other accounts, matches and the trade binder |
| [Proxies and the card maker](/about/proxies) | The print list, sheet settings, PDF and MPC exports, and making custom cards and custom sets |
| [Purchases](/about/purchases) | Purchases, openings and pulled cards, sealed values, sales, trades, imported prices and the gain or loss |
| [Notes and the Wiki](/about/notes-and-the-wiki) | Notes pages on decks and collections, child pages, the editor, links, templates, history, the Wiki tab, import and export |
| [Sending and sharing](/about/sending-and-sharing) | Sending collections and decks as copies, shares or transfers, and the Inbox |
| [Import and export](/about/import-and-export) | Every file format in and out, with column tables |
| [Scanning cards](/about/scanning-cards) | Scanning cards with the camera into a scanned list, and adding them to a collection or deck |
| [Card database](/about/card-database) | Where card data comes from and how it is updated |
| [Accounts and access](/about/accounts) | Sign-in, accounts, passwords, sessions and devices |
| [Administration](/about/administration) | First-run setup, accounts, sign-up and invite codes, card database, pictures, server backups, devices, security, server and activity |
| [Android app](/about/android-app) | Using Kartotek on an Android phone, with and without a connection |
| [Storage and backups](/about/storage-and-backups) | What is stored, how to back up and restore |
| [Settings and shortcuts](/about/settings-and-shortcuts) | Preferences, themes, undo and every keyboard shortcut |
| [Messages](/about/messages) | Every message ManaWorks Vault shows, its cause and what to do |
| [Glossary](/about/glossary) | Terms with a specific meaning in ManaWorks Vault |
| [Forge](/about/forge) | Designing printable labels, dividers and drawers: projects, the first label and saving |
| [Forge screen](/about/forge-screen) | Menus, the settings tree, panels, views and workspaces in a Forge project |
| [Sets and symbols](/about/forge-sets) | The Sets panel, where symbols come from and your private symbols |
| [Labels](/about/forge-labels) | What a label is made of and every label field |
| [Layout rows and auto-fit](/about/forge-layout) | Rows of symbols and text, and how they are sized |
| [Sizes and depth](/about/forge-sizes-and-depth) | Size presets, depth profiles and how parts are stacked |
| [Dividers and drawers](/about/forge-dividers-and-drawers) | Drawer systems, stops, magnets and joints, and divider shapes and patterns |
| [Engineering drawings](/about/forge-drawings) | Paper pages, views, sections and PDF, SVG, DXF and PNG drawings |
| [Colors and fonts](/about/forge-colors-and-fonts) | Filament slots, color sets and the built-in fonts |
| [Forge export](/about/forge-export) | Every export format and its options, and exporting many sets at once |
| [Forge shortcuts](/about/forge-shortcuts) | Every shortcut in a Forge project |
| [Forge messages](/about/forge-messages) | Forge warnings and messages and what to do |
| [Forge history](/about/forge-history) | What changed in Forge before it shared the Kartotek version |
| [Technical](/about/technical) | Architecture, installation, configuration and components |
| [Release notes](/about/release-notes) | What changed in each update |
