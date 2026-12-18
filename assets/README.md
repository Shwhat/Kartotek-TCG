# Kartotek identity assets

The Phase 6 shared identity contract lives in [brand-tokens.json](brand-tokens.json). Run `node scripts/brand.mjs` to regenerate the browser identity and CSS, then `node --test tests/brand.test.mjs` to check drift, file hashes and semantic contrast. CSS uses the existing data-theme attribute. Vault consumes the generated CSS directly. The Forge workspace builder embeds it and the font notices in the hosted editor and standalone file. The application uses the reviewed SVG unchanged. The launcher PNGs are direct width renders of that mark, with renderer and SHA-256 recorded in the inventory.

## Asset decisions

All file names in the inventory resolve under apps/vault/apps/web/public/kartotek/. The project owner confirmed control of the five listed marks including contributions and authorized their public Kartotek app repository use on 2026-12-18. Rights reserved. This conveys no general logo or trademark license. Codex checked the original Git blobs against the Site guide inventory and extracted them unchanged. Use the primary lockup on light surfaces, the light lockup on dark surfaces, the drawer mark for compact icons and the simplified favicon below 24px. Preserve outlines, aspect ratio and clear space. No Site PNGs are bundled. The Android resource check uses the same 512px launcher derivative.

The six Latin WOFF2 files are unmodified Fontsource 5.3.1 package files. Each matches the corresponding Site font byte for byte. The source field on each font identifies its npm package and path. Each family's own SIL OFL 1.1 notice accompanies the files, including the separate Libre Caslon Display notice. Codex verified the package matches and notices for local UI use. Keep notices with redistributed files. Use Display for editorial headings, Text for reading and Courier Prime for catalog data where space allows. Preserve system fallbacks and manufacturing font choices.

## Verification scope

Guidance revision dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Phase 6 specification revision dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Base 19de60bd931b1e4b9023ea347914325190a002e3.

The SVG review found only static drawing and title elements. All five rendered at 16, 128 and 512 pixels wide. Offline Chromium 159 loaded all six font faces and decoded the five SVGs from local files. See [integration evidence](../docs/PHASE-6.md) for runtime checks and remaining limits.
