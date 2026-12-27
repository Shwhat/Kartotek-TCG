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
| Forge | The design editor runs in the browser inside a sandboxed frame that has no access to your account, cookies or the server; it exchanges only project data, set icons and private symbols with the page around it. Geometry is built in the browser with polygon outlines, three.js and the Manifold WebAssembly engine, and exports are written there. Projects, preferences and private symbols are kept in the same database and data folder as everything else |
| Sync | Changes made offline are sent in order to /api/sync with a unique id each; the server applies each once and keeps the ids for 30 days. /api/sync/state reports a revision that changes with every change, and new offers |

## Request efficiency

Concurrent identical JSON GETs share one in-flight request within a page. Cancellable searches keep independent transports, and Physical Library reads always recheck access without response caching. Administrative accounts have a 15-second page-local cache; configuration and symbology have 30-second caches. Other JSON data is not retained after its request completes.

Mutations invalidate shared reads before and after the request, including uploads and failed mutations. Live changes, Android sync and foreground return also invalidate reads. Android cache keys include the server and device session. Errors are not cached, and a pre-invalidation request cannot repopulate the cache. This is separate from Android's existing offline copy; server authentication and authorization remain authoritative.

Polling waits for completion before scheduling the next request and pauses on hidden pages. The live stream reconnects on return and reloads data that may have changed. Account preferences are compared before saving and serialized; Notes failures do not create automatic write loops. See the repository's `docs/API-REQUEST-EFFICIENCY-AUDIT.md` for measured request counts and audit coverage.

## Forge geometry

Drawer preview geometry is reused when only drawer filament slots, assigned label or divider base, symbol or grid slots, text or mana group slots that preserve membership, unused default text colors, or card appearance change. Splitting or merging groups still rebuilds the assembly. Legacy layouts retain their default text color dependency. Identical label designs assigned to multiple drawers share outline and mesh generation within the same assembly build, while each placed mesh remains independent. One matching label template and one project-divider template are retained across builds and invalidated by changes to their documents, short names or available assets. A tray template and shaped-front and handle results are reused when their inputs match, including after edits to embedded or project labels. Row, column and pull-out changes also reuse the tray template.

Assigned row-based layout names and preset identities do not affect assembly geometry; their rows still do. Legacy layouts retain those fields in the key because normalization uses them.
Shaping includes housing meshes as inputs only when it rounds a framed recessed housing. Other housing changes, including magnet cavities, do not invalidate unchanged fronts and handles; changes to actual shaping inputs still do.
When housing shaping is not needed, front and handle results are also retained per drawer for the previous build. A group is reused only when its shape descriptor, handle settings and input meshes match exactly. Framed recessed housings keep the whole-set path.
Assembly preview and tray template keys omit magnet dimensions when the magnet count is zero. Settings remain validated, and enabling magnets or changing active dimensions invalidates the relevant geometry.
Perforated tray outlines and construction, detailed tray construction, tray front-wall trimming and front and handle shaping use cancellable background workers.
The 3D preview keeps indexed geometry with flat shading when the browser supports the required WebGL features; other browsers retain the previous non-indexed path. Printable and export meshes are unchanged.
Matching tray previews share one geometry with independent scene transforms and materials. Sharing is limited to unchanged template-derived trays whose preview coordinates agree within 0.0001 mm after float32 offset rounding; cut or otherwise replaced trays use their own buffers. Preview placement rechecks this bound, and printable mesh arrays remain independent.
Matching label parts in a drawer assembly can also share preview geometry when their independently placed coordinates meet the same bound. Different label templates retain independent geometry, and each placement keeps its own material.
Label and divider preview caches retain meshes for unchanged documents, base, symbol and grid filament changes, and text or mana filament changes that preserve grouping. Changes that alter text or mana grouping and other slot changes still rebuild geometry. Text and mana changes also rebuild if existing warnings name an old slot. A bounded preview-only part cache reuses meshes when their exact solid and slab inputs match, including after returning to an earlier edit. Other meshes are regenerated and compared byte-for-byte with matching previous meshes so identical meshes retain their preview buffers. Bounded text and SVG outline caches also reuse unchanged work during geometry edits.
Within each label or divider model, ring trees constructed while checking outline contacts are reused for meshing only when all path coordinates and lengths still match. The model-scoped cache does not change the printable geometry.
When a set is selected, label and divider preview keys exclude the document title, since name-sourced text uses the set name. Without a set the title remains a geometry dependency.
For optional developer measurements, append `?geometryDiagnostics=1` to the URL and call `window.forgeGeometryDiagnostics.snapshot()` in the browser console. The output includes mesh counts, cache decisions, worker and generation durations, selected 2D Boolean durations, render calls and resource estimates. The Manifold evaluation and extraction timing includes lazy solid evaluation and mesh extraction together, including in workers; it is not Boolean-only time. Label and assembly preview cache misses identify up to eight changed dependency paths, as well as changed asset references. `reset()` clears counters. Paint rate is an estimate based on application paints, not display FPS; GPU memory is unavailable.

### Forge limits

- Private symbols are SVG files of up to 2 MB.
- Text uses the characters of the chosen font; the built-in fonts cover Latin characters.
- The top edge is rounded or chamfered on the top face only; the face on the bed stays square.
- The SVG and DXF exports show the front of the label; the PNG of a batch export is not offered.
- Items move within the label; parts moved outside it are cut off.
- The 3D preview needs WebGL; without it the 2D layout and exports still work.
- Drawer-system splitting is limited to supported tray and housing solids with capped flat butt faces and adhesive assembly. Housings with screw joints or magnet pockets, labels, handles and holders are not cut; physical fit and joint strength need print testing.

## Hosting and updates

Use an account on your own Kartotek TCG server. The server stores its SQLite database and downloaded catalog locally. Back up the complete server before upgrading. The browser still needs access to the server.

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
| three.js 0.147 | Forge 3D preview, SVG reading and triangulation | MIT |
| opentype.js 1.3.4 | Reading fonts and turning text into outlines in Forge | MIT |
| Clipper 6.4.2 (JavaScript port) | Combining and offsetting outlines in Forge | Boost Software License 1.0 |
| Manifold 3.5.5 | Drawer solid trimming and union in Forge | Apache License 2.0 |
| Fontsource font files (33 families) | Built-in Forge fonts | SIL Open Font License 1.1 |
| Fastify, @fastify/static | Web server | MIT |
| Scryfall data and pictures (Art Tags and Oracle Tags included) | Card data, tags, prices and card pictures | Scryfall's API terms; card pictures are by Wizards of the Coast |
| csv-parse | Reading CSV files | MIT |
| stream-json, stream-chain | Reading the card catalog and MTGJSON's files one entry at a time | BSD 3-Clause |
| MTGJSON data | Card records, store prices and history, booster contents, sealed products and barcodes, decklists, TCGplayer SKUs, keyword and card type lists | MIT |
| Scryfall data | Card information and images | Scryfall data is provided under its own terms. ManaWorks Vault is not produced by or endorsed by Scryfall or Wizards of the Coast |
