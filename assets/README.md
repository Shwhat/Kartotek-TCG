# Kartotek identity assets

The Phase 6 shared identity contract lives in [brand-tokens.json](brand-tokens.json). Run `node scripts/brand.mjs` to regenerate the browser identity and CSS, then `node --test tests/brand.test.mjs` to check drift, file hashes and semantic contrast. CSS uses the existing data-theme attribute. The shell and standalone Forge have separate adoption and visual review steps. Existing import snapshots remain intact.

## Asset decisions

All file names in the inventory resolve under apps/vault/apps/web/public/kartotek/. The project owner confirmed control of the five listed marks including contributions and authorized their public Kartotek app repository use on 2026-12-18. Rights reserved. This conveys no general logo or trademark license. Codex checked the original Git blobs against the Site guide inventory and extracted them unchanged. Use the primary lockup on light surfaces, the light lockup on dark surfaces, the drawer mark for compact icons and the simplified favicon below 24px. Preserve outlines, aspect ratio and clear space. No Site PNGs are bundled.

The six Latin WOFF2 files are unmodified Fontsource 5.3.1 package files. Each matches the corresponding Site font byte for byte. The source field on each font identifies its npm package and path. Each family's own SIL OFL 1.1 notice accompanies the files, including the separate Libre Caslon Display notice. Codex verified the package matches and notices for local UI use. Keep notices with redistributed files. Use Display for editorial headings, Text for reading and Courier Prime for catalog data where space allows. Preserve system fallbacks and manufacturing font choices.

## Verification scope

Guidance revision dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Phase 6 specification revision dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Base 19de60bd931b1e4b9023ea347914325190a002e3.

The SVG review found only static drawing and title elements. All five rendered at 16, 128 and 512 pixels wide. Offline Chromium 159 loaded all six font faces and decoded the five SVGs from local files. This exercise covers asset loading only. Installed app caching, actual component contrast, fallback layout, owner visual review and Android remain open.
