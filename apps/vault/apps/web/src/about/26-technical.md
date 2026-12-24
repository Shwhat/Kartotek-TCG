# Technical

## Architecture

| Part | Technology |
|---|---|
| Interface | React and TypeScript, built with Vite into static files |
| Server | Node.js 22 with Fastify, serving the interface and a JSON API |
| Database | SQLite (built into Node.js), one file in the data folder |
| Card data | Scryfall Default Cards, All Cards (other card languages), Art Tags, Oracle Tags and rulings bulk files, read as streams, and Scryfall's set list, set symbols, symbol list, migrations, catalogs and card back. The full record of every printing is kept gzip-compressed in the database |
| SVG symbols | Set symbols (Scryfall's and uploaded ones) are cleaned on the server: scripts, event handlers, outside links and embedded pages are removed, and they are sent with a content security policy that allows no scripts |
| Card pictures | Downloaded from cards.scryfall.io into the picture folder, six at a time, keyed by Scryfall's picture address and its change stamp. Every picture address the server sends is rewritten to /pictures/, which sends the saved file or redirects to Scryfall |
| Server backups | SQLite VACUUM INTO a new file; a restore is put in place when the server starts again |
| Card text recognition | Tesseract.js with the English model, running in the browser; its files are served by ManaWorks Vault from /ocr. In the Android app, Google ML Kit text recognition on the phone |
| Receipts | The server reads PDF receipts with pdf.js (pdfjs-dist) and pictures with Tesseract.js, using the same model files served from /ocr. Receipts are kept in the database with their entry |
| Scan matching | The server compares the text read from a card with every card name (edit distance over a three-letter index) and with set codes and collector numbers |
| Sign-in | PBKDF2-SHA256 password hashes (600,000 rounds), HTTP-only session cookie, request safety header on every change |
| Phone sign-in | A random device token per phone, sent as a Bearer token; the server stores only its SHA-256 hash. The server accepts requests from the app's page origin (https://localhost) |
| Live updates | Server-sent events on /api/events. Each change (any request that changes something) is sent to the open pages and apps of the account and of the accounts sharing a collection, deck, trade or offer with it, except the page that made it (named by its x-mana-vault-client header). A comment every 25 seconds keeps tunnels and proxies from closing the stream; the page connects again on its own. The app signs in to the stream with its device token in the address |
| Notes from the web | The server fetches pages and pictures for notes with its own name lookups, refusing private and local addresses at every redirect; the browser finds the article (Readability) and simplifies it with the notes editor |
| Notes | Pages stored as markdown in the database with their versions (note_versions) and pictures (note_files). Saves carry the version they started from; an older one is answered with the newer text so the page can ask which to keep. Picture addresses are long random codes served without sign-in |
| Sync | Changes made offline are sent in order to /api/sync with a unique id each; the server applies each once and keeps the ids for 30 days. /api/sync/state reports a revision that changes with every change, and new offers |

## Request efficiency

Concurrent identical JSON GETs share one in-flight request within a page. Cancellable searches keep independent transports, and Physical Library reads always recheck access without response caching. Administrative accounts have a 15-second page-local cache; configuration and symbology have 30-second caches. Other JSON data is not retained after its request completes.

Mutations invalidate shared reads before and after the request, including uploads and failed mutations. Live changes, Android sync and foreground return also invalidate reads. Android cache keys include the server and device session. Errors are not cached, and a pre-invalidation request cannot repopulate the cache. This is separate from Android's existing offline copy; server authentication and authorization remain authoritative.

Polling waits for completion before scheduling the next request and pauses on hidden pages. The live stream reconnects on return and reloads data that may have changed. Account preferences are compared before saving and serialized; Notes failures do not create automatic write loops. See the repository's `docs/API-REQUEST-EFFICIENCY-AUDIT.md` for measured request counts and audit coverage.

## Hosting and updates

Use an account on your own Kartotek TCG server. The server stores its SQLite database and downloaded catalog locally. Back up the complete server before upgrading. The browser still needs access to the server. The standalone Forge file keeps separate projects in local browser storage.

A ready-made Docker image for AMD64 and ARM64 is published as ghcr.io/shwhat/kartotek-tcg:latest after each tested change. It is a development build, not a stable release. To update, back up the server, then run docker compose pull and docker compose up -d --wait in the folder with compose.yaml. No Android download is offered; native app packaging and signing are pending. The server health endpoint is /api/health.

## Limits

- Sending is limited to accounts on the same server.
- Imports accept files up to 5 MB and 5,000 rows; backups up to 250 MB.
- Set completion needs Scryfall's set list for printed sizes; it arrives with the first card database update after installing 0.2.0.
- Card pictures not downloaded to the server need internet access to Scryfall's image servers.
- Prices are as old as the last card database update. Price history has one entry per day a price changed, from the first update with 0.12.0.
- Only English printings and Scryfall's unofficial languages are kept; official translations are not.
- The server update check reads GitHub's release list; installing an update is done in Dockhand.
- Trades are with accounts on the same server. A trade sent to another account cannot be undone once accepted.
- A copy fills one deck card at a time; decks from other accounts never use your copies.
- Power, toughness, two-faced rules text and rulings arrive with the first card database update after installing 0.6.0.
- The scanner's live camera needs HTTPS or a local address (in the browser).
- In the Android app without a connection, searches by art tags and Oracle tags (`art:`, `otag:`) need the server.
- Notes pages hold up to 500,000 characters and pictures up to 20 MB; an import takes up to 2,000 pages at a time. Two people editing the same page are asked which text to keep, rather than seeing each other type.
- Removed deck links are kept for 60 minutes, so undo of a remove can link the copies again; after that, undo puts the cards back as missing.
- The Android app reads English card text, checks for offers about every 15 minutes rather than at once, and signs in to one server and account at a time.

## Third-party components

| Component | Used for | License |
|---|---|---|
| React, React DOM | Interface | MIT |
| Vite | Building the interface | MIT |
| Tesseract.js, Tesseract.js core | Card text recognition | Apache 2.0 |
| pdf-lib | Making the proxy PDF | MIT |
| fflate | Making and reading zip files (MakePlayingCards pictures, notes import and export) | MIT |
| Tiptap (@tiptap/core, @tiptap/react, @tiptap/pm, @tiptap/starter-kit, @tiptap/markdown and extensions) and ProseMirror | The notes editor and its markdown | MIT |
| marked | Reading markdown in the notes editor | MIT |
| @mozilla/readability | Finding the main article of a web page for notes | Apache-2.0 |
| Tesseract English model (@tesseract.js-data/eng) | Card text recognition | Apache 2.0 |
| Capacitor (@capacitor/core, @capacitor/android, @capacitor/cli) | Android app | MIT |
| pdf.js (pdfjs-dist) | Reading PDF receipts on the server | Apache 2.0 |
| Crimson Pro, Merriweather Sans (@fontsource) | Card maker fonts, bundled with the interface | SIL Open Font License 1.1 |
| Google ML Kit text recognition | Card text recognition in the Android app | ML Kit terms of service |
| AndroidX (AppCompat, WorkManager, Security) | Android app | Apache 2.0 |
| Fastify, @fastify/static | Web server | MIT |
| Scryfall data and pictures (Art Tags and Oracle Tags included) | Card data, tags, prices and card pictures | Scryfall's API terms; card pictures are by Wizards of the Coast |
| csv-parse | Reading CSV files | MIT |
| stream-json, stream-chain | Reading the card catalog and MTGJSON's files one entry at a time | BSD 3-Clause |
| MTGJSON data | Card records, store prices and history, booster contents, sealed products and barcodes, decklists, TCGplayer SKUs, keyword and card type lists | MIT |
| Scryfall data | Card information and images | Scryfall data is provided under its own terms. ManaWorks Vault is not produced by or endorsed by Scryfall or Wizards of the Coast |
