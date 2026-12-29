# Technical

## Architecture

| Part | Technology |
|---|---|
| Interface | React and TypeScript |
| Server | Node.js 22 with Fastify |
| Database | SQLite, one file in the data folder |
| Card data | Scryfall and MTGJSON, kept on the server; see [Card database](/about/card-database) |
| Card pictures | Downloaded from Scryfall into the picture folder, or shown from Scryfall when not saved |
| Card and receipt reading | Tesseract.js with its English model, and pdf.js for PDF receipts. The Android app reads cards with Google ML Kit on the phone |
| Sign-in | Passwords and phone sign-ins are stored only as hashes |
| Notes | Markdown pages in the database, with their versions and pictures |
| Forge | A design editor that runs in the browser, with three.js and the Manifold geometry engine. Projects and your own symbols are kept in the same database and data folder as everything else |

## Forge limits

- Your own symbols are SVG files of up to 2 MB.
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
- Card pictures not downloaded to the server need internet access to Scryfall's image servers.
- The Magic rules in the Wiki need internet access to Wizards of the Coast's website to download and update.
- Prices are as old as the last card database update. Price history has one entry per day a price changed.
- Only English printings and Scryfall's unofficial languages are kept; official translations are not.
- The server update check reads GitHub's release list; installing an update is done in Dockhand.
- Trades are with accounts on the same server. A trade sent to another account cannot be undone once accepted.
- A copy fills one deck card at a time; decks from other accounts never use your copies.
- The scanner's live camera needs HTTPS or a local address (in the browser).
- In the Android app without a connection, searches by art tags and Oracle tags (`art:`, `otag:`) need the server.
- Notes pages hold up to 500,000 characters and pictures up to 20 MB; uploaded documents up to 100 MB each; an import takes up to 2,000 pages at a time. Two people editing the same page are asked which text to keep, rather than seeing each other type.
- Removed deck links are kept for 60 minutes, so undo of a remove can link the copies again; after that, undo puts the cards back as missing.
- The Android app reads English card text, checks for offers about every 15 minutes rather than at once, and signs in to one server and account at a time.

## Third-party components

| Component | Used for | License |
|---|---|---|
| React, React DOM | Interface | MIT |
| Vite | Building the interface | MIT |
| Tesseract.js, Tesseract.js core | Card text recognition | Apache 2.0 |
| pdf-lib | Making the proxy PDF | MIT |
| fflate | Making and reading zip files (MakePlayingCards pictures, notes import and export, Word files) | MIT |
| Tiptap (@tiptap/core, @tiptap/react, @tiptap/pm, @tiptap/starter-kit, @tiptap/markdown and extensions) and ProseMirror | The notes editor and its markdown | MIT |
| marked | Reading markdown in the notes editor | MIT |
| @mozilla/readability | Finding the main article of a web page for notes | Apache-2.0 |
| Tesseract English model (@tesseract.js-data/eng) | Card text recognition | Apache 2.0 |
| Capacitor (@capacitor/core, @capacitor/android, @capacitor/cli) | Android app | MIT |
| pdf.js (pdfjs-dist) | Showing PDFs in the Wiki and reading PDF receipts | Apache 2.0 |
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
| Magic: The Gathering Comprehensive Rules | The Magic rules in the Wiki, downloaded by the server from Wizards of the Coast | © Wizards of the Coast LLC; not included with Kartotek |
| csv-parse | Reading CSV files | MIT |
| stream-json, stream-chain | Reading the card catalog and MTGJSON's files one entry at a time | BSD 3-Clause |
| MTGJSON data | Card records, store prices and history, booster contents, sealed products and barcodes, decklists, TCGplayer SKUs, keyword and card type lists | MIT |
| Scryfall data | Card information and images | Scryfall data is provided under its own terms. ManaWorks Vault is not produced by or endorsed by Scryfall or Wizards of the Coast |
