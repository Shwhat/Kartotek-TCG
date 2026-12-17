# Forge partial source import

Source: https://github.com/Shwhat/TopLabel/tree/419e2e081c33d29c2dab1d0fba8aca16f56d81df
Original path: ui/js/drawer-stops.js
Target path: apps/forge/ui/js/drawer-stops.js
Original and verified target blob: 71529c2f0bd678b9742868065a1944a5186cf7e1

Owner-authorized first-party source, rights reserved; no new license granted. No bundled third-party assets in this file. The geometry implementation was inspected in the preceding review; it references other Forge functions and the Manifold engine, not yet imported. This is a partial source staging change, not a runnable Forge application or final import gate approval. Full runtime, dependency, asset, geometry parity and independent review remain required. No release or deployment.

## Geometry and export staging batch

Same original revision and path prefix `ui/js/`; target prefix `apps/forge/ui/js/`. Verified all target blobs against original manifest. Preliminary content/pattern screening, not full security clearance. Drawer card-back references remain but no protected files are copied; generic fallback requires integrated verification. External Three.js, Clipper, Manifold and other dependencies remain unapproved for this batch. No runtime entry point activated.

- mesh.js: 2da238b5d8ea76f1931d37e5ffc6a05653e33d13
- geom.js: 05287a304642f33213a1af6595c95d6350db5a7d
- drawers.js: 96f612fd911ea3a91951817dcc29fa9335825ab6
- export.js: 2b054076a0a99e072ea6b30e2c91921dde5da95e

## Go build and original regression source staging

Pinned original 419e2e081c33d29c2dab1d0fba8aca16f56d81df; preliminary screening only. Hosted runtime auth, uploads, provider rights and embedded assets require review before activation.

- go.mod: 94c04fed20f7609aa616a0c01a0bdd5f8645aa26
- auth.go: 3f946558bcdd97b1ad38d6166f301e886b0cd73c
- store.go: d4fcb4e6064d1b73417ea014c8092d5d28d61ec3
- uploads.go: 49a2417f63b6a546f572f38460fc2eb0d743f68c
- library.go: c6413e6a9a96acd922023d34c8679a62d10d9098
- main.go: c7dccf433f77c2a62a39f6e742e52c4c02737434
- server_test.go: a25a90e27d0834654bbc77d0b12da1f55116a383

## Embedded build resources

Original entry, manifest, core and stylesheet staged for partial Go verification. Login explicit POST fallback prevents URL credential exposure on script failure; original source identity retained below. Brand tokens are original configuration only; public rollout and artwork clearance still gated. No placeholder assets. Full browser assembly not yet complete.

- ui/index.html: original 5f1116902b9d96122b621157739ad31eab4c7252; exact commit 94803671f826a2c8caab4c8480a79cb756193f74
- ui/manifest.txt: original 51148da5b0c80ba541c1b7dfa19fc00c1f082176; exact commit 5caf6c4ec727d300379634e221c53a8644acecb8
- web/manifest.webmanifest: original cbd099741adf6a4103ed31d2498a6e2270ce60e9; exact commit e641a89b8cedc1b7287cb876550d417bbd159edc
- web/login.html: original 2a88011a1b260516307760fb33f27f41717275b4; remediated commit 120dc928fea37b3f8b3f4e40462942a1e89a32df
- ui/js/core.js: original 46543c6d449fcd8ed005811499d3db2bfd953d7f; exact commit 8cb270cc889b98bc5c600a367b48515db3d39767
- ui/style.css: original fa07e7bb9762c6f66b824fdd5c476878e8fdd422; exact commit 901d86e867343053d0f7fa2e903786fbe8366c53
- assets/brand/brand-tokens.json: original 35e0440665a2b1f51c91d1e556d701a30df48fc9; exact commit 61ae1174c4823391d2fa9d56ec494f71aa4729b6

## Browser resource continuation

Go CI 50110187932: executable compiled; six original server tests passed; two failed because font catalog and font resources are absent, with full page assembly still incomplete. Existing identical sources retained; modified existing files preserved. Preliminary source screening, no runtime activation.

- ui/js/preview.js: 2b6277daadf069318b42f518375c8f13ea826708
- ui/js/brand-data.js: 8d7e4a0e1904e44c228a40698356f0dff70ba962
- ui/js/brand.js: 8ff849b1672432f82448bd8f59c9da44010bba58
