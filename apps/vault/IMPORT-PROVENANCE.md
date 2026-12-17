# Vault navigation and query foundation — partial source staging

Original repository: https://github.com/Shwhat/mana-vault/tree/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7

Original prefix `apps/web/src/`; target prefix `apps/vault/apps/web/src/`. First-party rights reserved. Eight exact original Git blobs verified after writing. Preliminary inspection and secret-pattern screening only; no claim of full review or runtime parity. No data, accounts, assets, vendor code or legacy workflows imported. Source files and original tests remain unchanged. The original Vitest suites require reviewed dependency closure (React, API, types, branding, search expression/visibility, Android catalog); do not substitute mocks merely to report parity. Candidate dependency workflow 49939382026 passed all stages, including Android and zero audit findings, but final 32-path dependency adoption and license review remain outstanding. No runtime activation, release or deployment.

- navigation.ts: 0be4eb17e578a93bfbb07f2da5a0ae6fb5df79ee
- navigation.test.ts: 55d33de9574f8307fde60f26255c77af3fab48f1
- filters.ts: 108306283057520435c68be3c965147731be4523
- filters.test.ts: 21b4b2ed4a92f2bdbc9d562bdf848845480f21e8
- formats.ts: d68e8665a208fbcc431e4ce17f175a6e744fab6b
- query-match.ts: 3657aaa7657bc58683697ff58605bd85da0f88c1
- query-match.test.ts: dd129dbbdea41500c18928d17eadeeba6c412004
- request-cache.ts: ccc5d9e363167d80c7fbe9585d4569434d45eb23

## Dependency source batch

Original paths below are relative to the same pinned ManaVault revision; target prefix `apps/vault/`. Six exact source blob matches. API and catalog remain unactivated; review transport, credentials, offline data scope, and outstanding imports before runtime use. Preliminary content/pattern screening only.

- apps/web/src/types.ts: c7f2bcaf7a75c88b038ad615031ce03047575024
- apps/web/src/brand.ts: 7f111545a5f9e20b26a5fb0bc788eba5f430b1ce
- apps/server/src/search-expression.ts: f154ae62c3021bcdf96f4608c2115f344bc23b5b
- apps/server/src/search-visibility.ts: 869d4f3eba4fabb2e641416b8b206b73e86cc64f
- apps/web/src/api.ts: a1c728df7b8278cb5e6fcc45d8c54c8ea2c70e5b
- apps/web/src/android/catalog.ts: 013ff3fce66ccffdb3744152a831f8cca74a6ee4

## Offline dependency batch

Same original revision and target prefix as above. Seven exact blob matches after commit; preliminary inspection only. No runtime activation. Remaining notes/deck/platform dependencies and device-token transport, server address validation, account-scoped IndexedDB and sync security review are outstanding. Original test suites remain unchanged; syntax/integrity checks are not functional parity.

- apps/server/src/foil-types.ts: 89ed7bb1e81e6c7b68b0bf76331e231302549cb3
- apps/server/src/scan-core.ts: 4e4865e174ad2973fdec7faf060925c24ca49cb8
- apps/web/src/search-sort.ts: 5afe5a50e9a3564b7d9b43c3186015164f6f01eb
- apps/web/src/android/idb.ts: ae064a8cac148ccfd389044ba8ef84ac5f9ae488
- apps/web/src/android/net.ts: 57bd9bff8f30449529ecd274d86a4a418116349b
- apps/web/src/android/offline.ts: 1f05f33d8f607beed5439d85d4a2ddfe6a50d009
- apps/web/src/android/platform.ts: 7fdbf57270788a0914e208ab09aa49e9619b0471

## Vault React shell batch

Ten exact blobs from the same pinned source, original paths below. Preliminary screening only; shell, preferences and entry point remain inactive. Missing views, CSS, shared components and state dependencies must be imported before browser execution. TSX integrity checks do not parse JSX; full compiler/browser tests remain pending dependency adoption. Original UUID test retained.

- apps/web/src/components/Shell.tsx: 775d5bfc12ea8f214a20f129586658e8b37032fc
- apps/web/src/components/Dock.tsx: 51a5f9ff4695fff198f4e3290ed14bc2437211c4
- apps/web/src/components/Dialog.tsx: 80578c2d1488dbda20324326b6c31b851dd13f2f
- apps/web/src/main.tsx: a6314d60e1fd536cc9f1117099819b246dcff8f1
- apps/web/src/dock.ts: 31cb0fa02254bb613e36263cd66b022d6ea0c7a5
- apps/web/src/prefs.ts: c385a3d6b99265b35861af03ffee15e98c315b13
- apps/web/src/polling.ts: 91d47e8d2a7e0b3799ca0e587d315f80ab72cc8c
- apps/web/src/uuid.ts: 7bca517f3e2b570328e482bd01d678cf21003689
- apps/web/src/uuid.test.ts: 9a6f1937dfdc0335e5a0ebe0802097ca8b8ad5c1
- apps/server/src/deck-profile.ts: 2276eabe7b0db7b555c3b6f52be68d3f38ee52f3

## UI and state foundation

Eleven original source blobs from the pinned candidate; preliminary screening only. No runtime activation. CSS/TSX integrity only, TS syntax checks. Icons held pending SVG rights and markup review. Full compilation and security checks pending.

- apps/web/src/style.css: 93914cc72ac26da6bb21807fb50132a99256fc75
- apps/web/src/menus.ts: af638164f2157fbedd4ea9f056b521ad58bd360d
- apps/web/src/store.tsx: 240d4ef8e951d70657908e4819a0da253b4ccf37
- apps/web/src/actions.tsx: c596c5dbddaf8ec60c799b0c04889b8c5ba2e095
- apps/web/src/narrow.ts: f667b027269e533360a33d30650918061500127d
- apps/web/src/components/Picker.tsx: cb375d2c4b1db96dd2dc41eceec671e6bb1bb165
- apps/web/src/components/MenuBar.tsx: 4702e43cf25b28deb6b5fa68189c333e4bb956f3
- apps/web/src/components/StatusBar.tsx: d23aa6be9fa897d31d9ee3eb5edef6d1a6a739d4
- apps/web/src/components/ContextMenu.tsx: 5710e9e7e20566ba9e7ba6ea9d455c19517c1e2f
- apps/web/src/views/HomeView.tsx: 62ee3517e1c634cedb8bab431fb907148d9427b4
- apps/web/src/views/Views.tsx: 701b1279b8555d5592f2da862febc768a8bace6c

## Backend application and domain services

Ten original source and test blobs from the pinned candidate. Exact target blob identity confirmed at staging. Preliminary screening only; no startup, authentication, database initialization or legacy account/data migration enabled. Full review of security-sensitive operations and dependency closure required before activation. Original tests retained but not yet executed in target.

- apps/server/src/database.ts: 914fb0496341018a36063a51fcc39efdecdbe5f5
- apps/server/src/app.ts: 791e9be0e3c487907609e3c35aeb622347bf685a
- apps/server/src/auth.ts: 7f4fe883b929200258885a2d63706eda03c89bfa
- apps/server/src/index.ts: 2bdb9276c6a9087404d8766e7a3191704daa358e
- apps/server/src/card-search.ts: 2613a120fc5122999cb243911329657e28a583fe
- apps/server/src/deck-builder.ts: 62ee46cf0cdd227d5a3cceb46164dc383823b1bd
- apps/server/src/deck-builder.test.ts: 5cb9751808e6fd8c6863a76fbeb733412f979457
- apps/server/src/search-visibility.test.ts: 2eb9f477230ba037ff95abb28a00ec3d580facd2
- apps/server/src/price-context.ts: 9321099c78ed907ffded18f08840f2a568bb0b88
- apps/server/src/copies.ts: ad68c73c7cf8a642acc04aa390ae55426a37f6c7

### Deck services, settings and auth test extension

Seven additional exact original blobs verified after writing. Preliminary screening only, no activation. Deck library permissions, notes and CSV dependencies still require closure and review. Auth tests use original synthetic credentials; not executed in target.

- apps/server/src/brand.ts: 7f111545a5f9e20b26a5fb0bc788eba5f430b1ce
- apps/server/src/deck-import.ts: fe4c8be6877456694f7cd01862ffa5e609fd0d91
- apps/server/src/decks.ts: b94706b2e87c2e8334b3c6ed7ff0d5d7fab086f6
- apps/server/src/links.ts: b189ad9457dd88a8e49b60c78472760538fb498c
- apps/server/src/copy-events.ts: 141b09898ffb103ac6d28037510ab33e06b7ac73
- apps/server/src/settings.ts: 656ff875e4f577b8ced95bd45f960825518d838d
- apps/server/src/auth.test.ts: 1a55f7d034f7d125401a46a6862d1e877778597c

## Verification correction

PR 18 workflow 49968510184 failed because Node strip-only parsing rejects valid TypeScript constructor parameter properties in auth/settings. Use transform mode for syntax checks without executing source; exact blob checks remain unchanged. Full type checking, original tests and runtime security review are still required.

## Library, collections, purchases, trading, notes and catalog services

Seven additional exact original blobs from the same pinned candidate, verified after commit. Preliminary pattern screening only; source staged without activation. Sharing permissions, purchasing and trading authorization, notes content handling and catalog network ingestion need full security review. Original library tests retained but not yet executed in target. Remaining imports and dependency adoption outstanding.

- apps/server/src/library.ts: 0d7252e96ea17579ceb93d85ea35784a20b8a090
- apps/server/src/library.test.ts: baf5370fcbe359a87fce49c8c96bfbb274fd16a9
- apps/server/src/collection-import.ts: 26db3a005d28f928111b767c379af2af2252f87b
- apps/server/src/purchases.ts: 49246d565d582952a1f9f54e235db341f463e87b
- apps/server/src/trades.ts: 97dd7664d9d94c6b4f9992fbbda73606e4aaefe4
- apps/server/src/notes.ts: b38ca0ff1837c91f0835e426d25874d0ad1f5632
- apps/server/src/catalog-updater.ts: 6e7882a98049e9c26e146e3caa7d00577abcc42d

## Catalog ingestion batch

Seven exact original source and test blobs from the pinned candidate; destination identity verified. Preliminary screening only. No network ingestion or provider assets activated or imported. Provider terms, endpoint/redirect validation, resource limits, dependency closure and original test execution remain outstanding.

- apps/server/src/import-cards.ts: 40f8ea1c19af3310db9591bb30ba542e1d93fdfd
- apps/server/src/import-bulk.ts: fc134b6d74d7966c971f49ac687062de781397dc
- apps/server/src/mtgjson.ts: 4ed3e310537b2090d53080894db7849e86af4655
- apps/server/src/sets.ts: e38d83a9d99e4062c7aa832855cf783eeb9ed7f0
- apps/server/src/catalog-updater.test.ts: c93c4f9100bd6d867815959752f90dfd8542f85e
- apps/server/src/import-cards.test.ts: 0a728eeb953f9e9a9bb9603421cdb9883f8a7ca4
- apps/server/src/import-bulk.test.ts: acad06495a1dd21742f59785ae14841ab85c47fc

## Original workspace and compiler configuration

Fourteen exact original JSON blobs from the pinned candidate, verified after commit. Manifests staged without installation or execution; original build/start/import/release scripts are not authorized for activation. Remediated lockfile, dependency licenses and internal source closure remain required.

- package.json: b096120325f08c7e3c5923afa10acee7cd1d0b49
- apps/server/package.json: de65ce235e76aaa38d0d618e1639e8b82ef54c80
- apps/web/package.json: 2bd98d33813b8a5f7e6bbbd09c3c73c5cee7f73e
- apps/android/package.json: c3e84b00fe082f2694a4afb8803067983d3cbf00
- packages/play-core/package.json: 6c3778741fb7f83e4f20f4deb4f517641096967d
- packages/playmat-protocol/package.json: b89be2b240ff73c4ccf919086857ca188dfa7b33
- tsconfig.base.json: 84abf4e2432c6805f7111c712d3a5f0867e7f159
- apps/server/tsconfig.json: c7b37a21a9c0ee0b8c236dddb56c914ceba3a66f
- apps/server/tsconfig.build.json: 9261c82731792145a1bfc7e6be259b3413d3f542
- apps/web/tsconfig.json: 0729f658759b2e6d2d485bd2b75e1d5c55707a70
- packages/play-core/tsconfig.json: 32a1de5174fe173a86557ac35623794a6b4fdd14
- packages/play-core/tsconfig.build.json: 79b70be330f058dcbb97ac5f700516507b4a68ab
- packages/playmat-protocol/tsconfig.json: 32a1de5174fe173a86557ac35623794a6b4fdd14
- packages/playmat-protocol/tsconfig.build.json: 79b70be330f058dcbb97ac5f700516507b4a68ab

## Internal workspace implementation and Vite configuration

Nine exact original blobs verified at destination. Original tests preserved, not yet executed. Vite configuration staged without execution; OCR worker, WASM and language model asset license and redistribution review required before packaging. Playmat external engine remains subject to its own gate.

- packages/play-core/src/engine.test.ts: 7f52d7d879970f99eb135ac4ad6b459c2a055d9d
- packages/play-core/src/engine.ts: 25de864e778ffccb134a8aaf3401acfc6b991d8d
- packages/play-core/src/index.ts: ec05a083fcddeda091dcbc340b0a512f43c2a119
- packages/play-core/src/types.ts: f05ae00d59c19b588b4c750707703df294893340
- packages/playmat-protocol/src/events.ts: 6930ad314d80e113329d0a86092c1f37ef5925a5
- packages/playmat-protocol/src/index.ts: 8b18e86fd66e9e5cc4fd5f7d3353b63c8781da07
- packages/playmat-protocol/src/protocol.test.ts: 4e626aabba08cabdff7b4532864ca9e340edce16
- packages/playmat-protocol/src/rpc.ts: cc9b5e95793e6b8ff313ce43b3d3cc0fa48d269d
- apps/web/vite.config.ts: a4595275c866b8cd915c678cb14bb543918f1544

## Compiler-driven closure batch

Seven original blobs verified at destination; identified by run 49975487739. Preliminary staging only, no runtime activation. Update download and logging security review required.

- apps/server/src/scan.ts: d0b116e78f3a90e72f306e5362e55ba0f5438519
- apps/server/src/insights.ts: d68546cab451c9a7f72cd8dac7d2f5d4f5fba26e
- apps/server/src/events.ts: 67a8542717a37146072ab94f6fdc766cd5731b71
- apps/server/src/app-updates.ts: da3b5999231f1bc36a4d9a49dcb0bdc096b58fb9
- apps/server/src/logs.ts: 2e97eb854d0d8a146f2f5aba2615b1832c337ec0
- apps/web/src/vite-env.d.ts: d5337f4c1962dcb72982418da386113eef3e29fe
- apps/web/src/card-search.ts: bfb1169793e1bb2b1e472f63001f599026222dda

## Sealed inventory and layout dependency closure

Original pinned blobs matched before staging. Preliminary screening only; runtime and provider licensing/security review remain gated. Destination identity checked by CI.

- apps/server/src/boosters.ts: 67039294c6b0b0bd6712abd17905e272e14e9de3
- apps/server/src/sealed.ts: a069e9537eb8584d47c7346bc48526a9502023cf
- apps/server/src/sealed-inventory.ts: 91616d33d88d6f3c5939ed4a8cf5a58eede85fc2
- apps/server/src/physical-library-model.ts: 2875cacc3a0e7cd15369e1b821fc774f65060045
- apps/server/src/physical-library.ts: 6b3e24e8dda803f2da50e4737aa962440010cef9
- apps/web/src/card-layout.ts: 96160580b0fb42314e9cb987fe2b79099376ddf5
- apps/web/src/list-groups.ts: d0097642a545c26120296615fce82c25953a68cc

## Frontend compiler closure

Original pinned blobs matched before staging. Preliminary screening only; runtime security and licensing review remain gated. Destination identity checked by CI.

- apps/web/src/components/AddButtons.tsx: 484a79d58a300f0fbf61e3335d371cc2e75633a4
- apps/web/src/components/CardFrame.tsx: 9c386b1e0c2c2571594287ce0ae492af2fdc9f23
- apps/web/src/components/CardMarks.tsx: 22b356beb36773dc22faedb89d4ca32904e6ba3a
- apps/web/src/components/CardResults.tsx: e988998b199ee1dd28401d67ce33cf5bdf03c42a
- apps/web/src/components/GroupedList.tsx: 6e545903611ff3afe50d6dfb716259a8ad85d4c3
- apps/web/src/components/GuideSearch.tsx: 8172f9ac20e90202e523ebb3afd64e84dfb96241
- apps/web/src/components/Options.tsx: 64c46dda54696c2bdca03a2a0ad128afaa473c34
- apps/web/src/components/Suggest.tsx: 23277452851964c32a1157b9ecb3e2ccbc728fd3

## Frontend view closure

Pinned source identities matched before staging; preliminary screening only. Full runtime security, provider licensing and functional verification remain gated.

- apps/web/src/views/CardPage.tsx: 6c679abae7a12479801981dc4f5b80892c6d0192
- apps/web/src/views/CollectionView.tsx: 79459f0827eb024ee5b30dc9659917d4880c954f
- apps/web/src/views/DeckView.tsx: e6117c93037c02aab7061aff1f27eb58a1dba93d
- apps/web/src/views/StatsView.tsx: 15ef78326c34f21ac4dbd621529fbfa5a66e1a6a
- apps/web/src/views/TradeView.tsx: cfaeca1d68fd436dcf0907a872adfda2bafce92e

## Catalog, custom cards and frontend rules closure

Compiler diagnostics from 49977285906. Pinned source identities verified before staging; preliminary pattern screening only. Provider access, receipt parsing and runtime security remain gated.

- apps/server/src/custom.ts: a850bc00903d8fdc4098219254ffe9362030a4d4
- apps/server/src/extras.ts: 1a78cd4a2e6bb8a4bdcd698983650313c88ded07
- apps/server/src/mtgjson-routes.ts: 79f963131a92e4b55feee1f9fd92a81a6f4e516f
- apps/server/src/scryfall-search.ts: 834f3bc96b70fca16f9291fc95bf979cf7d96420
- apps/server/src/scryfall-extras.ts: c14aabfd19ccd06878e3b479ef55e8cac614c2aa
- apps/server/src/receipts.ts: eee29019027b070a6ad4b9d550ec8b258e3516c2
- apps/web/src/guide-search.ts: 316b7cd35741641dbd75a2c60b9ab8edfb436ea8
- apps/web/src/deck-rules.ts: 890014e4898a8d818ccfcf1f0154d3ab4dda7f9e

## Frontend state dependency closure

Compiler diagnostics from 49979635495. Exact pinned original identities checked before staging. Preliminary screening only; live connections and runtime behavior are not activated or approved. Destination hashes checked by CI.

- apps/web/src/library-state.tsx: 7264dd89f8cf606fbcf237ba416155ed6fd5e30f
- apps/web/src/purchase-state.ts: 08f1ab03c00b86bee44eb81bc3e47105116411cf
- apps/web/src/trade-state.tsx: 8e5109eafbb4a0cd5e6438b6af8bda201daff04b
- apps/web/src/proxy-state.tsx: fd014c604c98629b391fd4bf89958a799ce6c11a
- apps/web/src/scan-state.tsx: 0cd541427cdcc45adcb7812881b60b389eac7180
- apps/web/src/kept.ts: ebfcf923f66445877f95a5c93dc0421aef619eab
- apps/web/src/zones.ts: 878e8861d60937c3f1cdce169fb2f953da1fd5b9
- apps/web/src/live.ts: e0d865e1f38b383571e294dd172a10ccd32d8356

## Backend service closure

Original pinned source identities verified before staging. Preliminary pattern screening is not a full security review. Admin authorization, backup/restore, mobile credentials, remote proxy and notes fetch SSRF, SVG sanitization and filesystem isolation remain gated before activation. No real data or network services activated.

- apps/server/src/admin.ts: f85dacad054309656dea07ce117811572096d4bf
- apps/server/src/backup.ts: 338eb227e6c79a622fbc60ea09d0906680746f62
- apps/server/src/proxies.ts: a7f7f094d21809aafde476823acd73334ebcc791
- apps/server/src/mobile.ts: 108829f406c834fd1d2269ca4fda68ec2f0974cf
- apps/server/src/svg.ts: 57d0e9427271de33cae7c21cf83c9cdb198b45a1
- apps/server/src/notes-web.ts: e5f6204cc7b83f84cf5be0d3058e6a6248985d6c
- apps/server/src/pictures.ts: 8f55a9f58451587539fb23bb18efd6951dea3c6f

## Dialog and printing component closure

Pinned original blobs matched before staging. SymbolPicker uses encoded same-origin symbol requests and canvas drawImage, not raw HTML insertion. PrintingDialog uses React text and image attributes. Security of card-render loadPicture, SVG server sanitization, image URLs and provider rights still requires end-to-end verification; no provider assets or runtime activation authorized.

- apps/web/src/components/TradeDialogs.tsx: 82c58e146a09549948481b8519931d2a5b38d16a
- apps/web/src/components/LibraryDialogs.tsx: 7005bd7d6531594c778a03dc0ba3cfb8f113d118
- apps/web/src/components/FileWindows.tsx: 08b73a17a605552e22755f9b50572dcfca70d656
- apps/web/src/components/ItemMenus.tsx: c4d0544a9a4aee68d52de04e105ca5e9bc6085e4
- apps/web/src/components/Precons.tsx: 7f8ca609156dfa1ad2db43075fb8f9a79df54245
- apps/web/src/components/PurchaseDialogs.tsx: 708130a9bc96238d28cc7f17c2d73d933e4d7872
- apps/web/src/components/DeckDialogs.tsx: 0dace409b287ff0d2c784eeeb764845a75e3a8c0
- apps/web/src/components/NotesPane.tsx: 9227d963451713058d7d4f5d4b390342fd62e745
- apps/web/src/components/PrintingDialog.tsx: 213f61150f25bbce62f99d76c5d2a75c1d2fc595
- apps/web/src/components/SymbolPicker.tsx: 24a4000ae7ef672faedcc7a42dd544b465d91f8d

## Additional application views

Pinned original source identities matched before staging; preliminary screening only. Runtime authorization, provider rights and security remain gated.

- apps/web/src/views/ProxiesView.tsx: 77468eaad445271ad3e9a4191c067d96012faeed
- apps/web/src/views/PurchasesView.tsx: 1ea581f2b5a221415f129784b8b61b1043c99c37
- apps/web/src/views/AdminView.tsx: de93ab489601ec462ed73f64b23c88320e1097b3
- apps/web/src/views/PhysicalLibraryView.tsx: 7533663ccdc6129bd1cf3d715922c0f9d67210d6

## Playmat backend closure

Seven implementation modules and one original unit test from the pinned Vault source, matched against inventory before staging. Preliminary pattern screening only. Engine peer identity, resource authorization, hidden game state, reconnect/revocation, WebSocket endpoint configuration and provider rights remain review gates. No engine activation or network deployment.

- apps/server/src/play/deck-converter.ts: 8c489e456544e31323507a340dd753f6e7c3dce3
- apps/server/src/play/deck-snapshot.ts: 46dbf03c49c640bc12ec129163e61126af99561b
- apps/server/src/play/engine-identity.ts: 8fda9a33e5d044eb0953346aedd78b0d227e2bac
- apps/server/src/play/manual-routes.ts: 3494d98e3bf12ffcd4edd9450f6e5c6a3876a898
- apps/server/src/play/play-sessions.ts: 9fc73c6fbb9e5637092d2e33f506aee74f254c8a
- apps/server/src/play/playmat-connection.ts: fa3d3faa909df21bb7e3225dc192fdd6b898964c
- apps/server/src/play/routes.ts: 89319493ffeed5d4a2fb918b8c91ace856a67e56
- apps/server/src/play/deck-converter.test.ts: d34e53c1748a473ebd98a92899252cb8db2ab0a8

## Notes, rendering and physical library closure

Eight pinned original files. Icons use fixed source-defined SVG strings; runtime review must verify own-property lookup and exported table integrity. Image loaders use Image/blob URLs; URL lifecycle, remote image policy, content validation and asset rights remain gated. notes-html.ts remains excluded: simplifyDocument does not strip all event-handler attributes on non-image elements and does not comprehensively allowlist image URL schemes. Downstream editor protections unverified; require malicious-input regressions and remediation before runtime approval. No provider assets imported or application activated.

- apps/web/src/note-files.ts: 292db4c65d9389b51b71e883f5b9e2ca6b645a00
- apps/web/src/notes-io.ts: 5f9f4a20029d184d8455c9ff7607047a402ba3d4
- apps/web/src/notes-state.ts: 8ff31fb2fec9a78a72c2927032cd57f282fd5467
- apps/web/src/physical-library.ts: 3a15eced60e97c91b062000bb1892dacc64fe796
- apps/web/src/physical-library.test.ts: 0906e51694aaed7df8474a30bb7d47f044060c7a
- apps/web/src/card-render.ts: e780f3b42d16ef1da119cc7ad26df7630bd3a3ef
- apps/web/src/proxy-print.ts: feb61cc4c878bcb9b7412a9b4807107f7fa1e990
- apps/web/src/icons.tsx: fae155a468a123b509934a11190187fdd6e7b95a

## Shared components and offline notes

Compiler-driven staging, exact source identities matched before import. Preliminary screening only; offline account isolation and reconnect authorization remain gated.

- apps/web/src/components/CollectionPicker.tsx: 25439ec548730c6a8dbde43f142bf0b9fffcdd18
- apps/web/src/components/Switcher.tsx: 037665529f69e9cb66b2a140bd9f6733f7b95743
- apps/web/src/components/WishlistAsk.tsx: 724d2bf2029404986e784638605b621aae7cbd6c
- apps/web/src/components/SealedInventory.tsx: 876d047492d306ad55c55eda1d69d16f82f227e9
- apps/web/src/components/Picks.tsx: 83153b8b9c878087ec45aec4d433d277bd5aacd4
- apps/web/src/android/notes-offline.ts: a659644b4470151eac138da919ebb1d88d5798a0

## Frontend dependency closure

Pinned source identities matched before import. Font configuration only, no font assets. Markdown editor, Android credential handling, scanner image processing and provider rights remain runtime review gates. About.tsx held pending Markdown raw HTML review. notes-html.ts remains held pending remediation and negative tests.

- apps/web/src/card-fonts.ts: 439e53583573fe5bdbbbc2fbb8e27006f23603ec
- apps/web/src/notes-md.ts: 88ca53c415c98228cc0f4af9baacd8b3edf1e4c7
- apps/web/src/panels/Panels.tsx: 615ad2c014ee5380319abebc440bfc55ca595f37
- apps/web/src/android/AppScreens.tsx: 091f1375b59f04a58ec17a6561c4414996f82057
- apps/web/src/components/CardScanner.tsx: f970769ba32d9086f87829438647ef2617546a59
- apps/web/src/components/DeckProfile.tsx: 7b50cf033e26b2a1a8a10797356fcb1c34c8570a
- apps/web/src/views/PriceHistory.tsx: 88f5a7903c9af1857f148ede4684625c011a3995

## Editor and play view closure

Pinned source identities matched before staging. Runtime editor, OCR assets, image handling and multiplayer security remain gated. About original fe28e5e425cbd6111cd679b0bde8e154fbdf1e9e remains held: inline formatting substitutions precede link interpolation, requiring context-safe attribute escaping and URL validation; paragraph loop also fails to advance for a non-table pipe-prefixed line. Notes HTML sanitization remains held.

- apps/web/src/components/NoteEditor.tsx: 22f14e7d721e3b69bb361daad184991faae5809b
- apps/web/src/components/CustomSets.tsx: 895bdb2f1eba7e270468af10cec298d5b65480e3
- apps/web/src/components/CardMaker.tsx: e3bf8533ba6bf3b870b604e26d303f32faa2c3fe
- apps/web/src/views/WikiView.tsx: 21b4d92d241bad6b991b765eb1c156fa193c3e0e
- apps/web/src/views/PlayView.tsx: 9d9e1194c1ea80232aba28fcb1833a0c1fc78275
- apps/web/src/recognize.ts: 9b64042495a66234e5c3514a55e0d2834ed82a88
- apps/web/src/components/PickOpen.tsx: aa0625d38d916c87a1399928a35bce0d274c4821

## Rendering remediation (not exact original blobs)

Pinned Vault revision 68c2f05a0ac5f6a495cb6c2acb3689998f3978d7. About.tsx original fe28e5e425cbd6111cd679b0bde8e154fbdf1e9e; notes-html.ts original 795cb5a8d0dc80781a43e12b9c5afbfbd098373a. Extracted Markdown renderer with destination validation, attribute escaping, selector validation and parser progress. Notes policy introduces tag/attribute allowlists, image scheme and local path validation. New tests are Kartotek-authored. Browser policy test does not certify full editor integration or SSRF prevention. Runtime and independent review remain gated.

- apps/web/src/components/About.tsx: remediated/new blob 152a0f6d36b41a76c7c166f728c15f4d65e1652f
- apps/web/src/guide-markdown.ts: remediated/new blob 508da42abc3ad22afe0f948ab1e465c8f94023dd
- apps/web/src/notes-html-policy.ts: remediated/new blob 2ab28da889b520a02ba64dde634de63f8a3b7c68
- apps/web/src/notes-html.ts: remediated/new blob 2565436fe5e1132873addb28a76c47f443812b12

## Final compiler dependency batch

Pinned original blob identifiers matched before staging; art rights and gameplay runtime security remain gated. PR 34 workflow 49993076749: 15 Vitest cases passed, Chromium initialization failed on TypeScript default import; harness now uses createRequire, assertions unchanged. No runtime activation.

- apps/web/src/components/ArtLibrary.tsx: d9b8139fefd9bfe309147e31316bbc3e600c8c2b
- apps/web/src/manual-play.ts: 94f9c2f28cdc454e4757b32bb953d7699225e7cf
- apps/web/src/manual-play.test.ts: 2da19ab7e8c236643cf5e315a6d1a8176739cd69

## Full TypeScript compilation and regression expansion

PR35 workflow 49993359440: all four TypeScript configurations passed, 27 Vitest cases passed; Chromium initialization failed on import.meta in CommonJS. Harness now resolves TypeScript from the disposable workspace package.json without import.meta. No assertion changes. Production build and runtime/licensing review remain gated.

- apps/web/src/deck-rules.test.ts: 045f1f2bf54b7e43cd2998993fdf532423fddfea
- apps/web/src/guide-search.test.ts: 44e4a2556d27a2e89381411ca994e755310d155d
- apps/web/src/card-layout.test.ts: e5451434fa5c021174c32bc0103efcd121d57c9a
- apps/web/src/purchase-state.test.ts: b8cdaafd1818a164145e8abbb0f7e8545acd2d90
- apps/web/src/proxy-print.test.ts: 7427dde291c544b33fc7a7be9f36339f74e5b98b

## Build verification resources

Original static entry and eligible text resources staged; remaining guide pages, login, service worker, manifest and brand assets are not certified complete. Vite runs only in disposable runner with original OCR plugin and candidate dependencies; only logs and checksums retained, not distributable bundle. No license clearance inferred.

- apps/web/index.html: 8fd253831e1ee66012bfe4441ce3a6d6ede3215b
- apps/web/src/about/01-overview.md: 7263547832c7d07bc5cf3d4bf26a989754f15bcb
- apps/web/src/about/03-getting-started.md: 7e7a3cdc6dc9dfe07d9f4ea577509c5b8884724c
- apps/web/src/about/24-glossary.md: b023cc5abb309bb1c37ab3fe0d5021a6cfe0148a
- apps/web/public/brand.css: f9efad9fea8798680996d2b554442c187bfcd8db

## Guide completeness and verification

PR36 workflow 50047292992: 71 Vitest cases across 15 suites and one Chromium security regression passed, all four TypeScript configurations and Vite production build passed. Foundation route validation remains outstanding. Pinned original guide resources staged after preliminary content screening; not final branding or complete content rights review.

- apps/web/src/about/02-capabilities.md: 88e4ea0b5a2e917d47989a7e8aab0818579058b5
- apps/web/src/about/04-screen-layout.md: 54a2cd909d63896551439085064f8402ec4bed4c
- apps/web/src/about/05-card-search.md: 06ecf0c1172065f5bad5e2350909cf81c2af9250
- apps/web/src/about/06-collections.md: d3995c2690297b12707e791127989aa21c0c95b1
- apps/web/src/about/07-set-completion.md: 6bd23749905b30cfe55b7dc6fd097dc1880df875
- apps/web/src/about/08-decks.md: 63b2b83bf7d1ab1c8c2e7a9626998a373beea2c3

## Additional guide resources

Pinned identities matched; preliminary content screening only, final content rights and branding not approved.

- apps/web/src/about/09-prices-and-statistics.md: 74e34c8a04e3f736ed30b35d5fe344f5f96e30f0
- apps/web/src/about/10-wishlists-and-trading.md: c8a4eeed99637493f7a95cd7a5df7b62f0e2cb24
- apps/web/src/about/11-proxies.md: 7c0d4b15facbf97ada7daaa2dee27b9d24b90ed7
- apps/web/src/about/12-purchases.md: cce911f7bc7856caf22d5ae8427a4c87ca763848
- apps/web/src/about/14-sending-and-sharing.md: b0ecf1a9821a6a418c4629a4b71e8ba8d02484f1
- apps/web/src/about/15-import-and-export.md: fdca1f8309dcf34fe793df194160c997a528a8e2

## Route-aware guide closure

PR37 merged; application CI 50069886789 passed, foundation failed. Route checks now resolve only bundled guide slugs and retain strict missing destination checks. Remaining guides not yet complete.

- apps/web/src/about/16-scanning-cards.md: 1d41277cee197a27e697c3aa059e11c5f9216945
- apps/web/src/about/17-card-database.md: 41e29e1b14d863a99f2d909cf8156218945af675
- apps/web/src/about/18-accounts.md: 0cf00fffb3f7e02737c268186e290e07f62e5d42
- apps/web/src/about/19-administration.md: b9cd413a04add05a90f6c8eeff0b3fe38268543d

## Final guide resource batch

PR38 initial CI 50088853077 passed 71 Vitest cases and one Chromium security test, compilation and Vite build. Foundation 50088853299 route fixtures passed; remaining 25 references target missing guide pages. Guide 13 specifically reviewed inline-code image examples (no executable HTML); exception limited to the identified original instructional line, not a general screening relaxation. Final content rights and branding review remains gated.

- apps/web/src/about/13-notes-and-the-wiki.md: a20c443e9f09235cf2cb9c1c0d0d8b9e1fbe5997
- apps/web/src/about/20-android-app.md: 2eb3c34529d431aa462e36ea71236ef2aeca3be9
- apps/web/src/about/21-storage-and-backups.md: 5c13813cfbfac9f1afcdfd7dc79cf8619096eac2
- apps/web/src/about/22-settings-and-shortcuts.md: 1e1dacd50607805136a7b900386982938abf54a3
- apps/web/src/about/23-messages.md: a5f40d18b44856fc2c2f98fc444a3ce2471b3f2b
- apps/web/src/about/25-play-table.md: 341080de31d1f10f7a3b2fe8bd1e6b125fc61fac
- apps/web/src/about/26-technical.md: 2974774b0c3fe108127d3c289d95309d40cdecdd
- apps/web/src/about/27-release-notes.md: 93e57951269dd4e3a62a18d3f8179bbc9ad3af63

## Static resource review

PR38 CI 50089994273 passed 71 Vitest cases, one Chromium security regression, all TypeScript configurations and Vite build. Foundation 50089994359 has one false positive inline-code image example; validator now distinguishes inline code. Login original uses same-origin JSON POST, textContent and origin-checked redirects; added explicit POST form fallback to prevent password in URL if script fails. Server auth/CSRF, CSP and fallback behavior still require runtime tests. Worker restricts cache cleanup to original application namespace and refuses query-bearing static requests; cache only approved static path allowlist, no API or document interception. Missing icons prevent complete worker installation; runtime activation not approved. Manifest exact original with legacy identity pending later authorized branding. No asset rights approval inferred.

- apps/web/public/manifest.webmanifest: original a736fceeaf703ba749db1f9fc29558c4830a25be; exact commit a80081b7c517f1c7ab15b8447ee4ffba4306cb43
- apps/web/public/login.html: original 0d4b93e7aa2d57086ef5b6a5f0bb059d7ba2c231; remediated commit 39401b7159106f74a8a4707ebafee93e42208f45
- apps/web/public/sw.js: original d52be07c88034d0279c3334568e6ede6847dc818; remediated commit 37c000d51c2d2519ae183e1bfaef11d181d8b179

## Backend regression expansion

PR38 verified 50091328504 foundation 11 passed; 50091328256 application 71 Vitest and one Chromium case passed, compilation and Vite build passed. Additional original backend suites staged for isolated synthetic verification; results pending.

- apps/server/src/insights.test.ts: 158da2cac21618c80d09f4b1ded2be1f9718380d
- apps/server/src/physical-library.test.ts: bceeb515caabe3ef4c6ebcf8d3b2694784f45b5a
- apps/server/src/scan.test.ts: fdfc955d7756bc8497c8f8aa0b482654c0defcc8
- apps/server/src/scryfall-search.test.ts: c3054e96a343bbb3304cbedb3590f6e99af38d78
- apps/server/src/sealed-inventory.test.ts: 135393f3e44f6e83c391c53037e23914cb7f69ff

## Reconciliation verification

PR #40 combined candidate run 50115384254 passed 71 original unit tests and 65 expanded backend tests, notes Chromium security regression, TypeScript compilation and Vite build. The original login and worker remediations retain their source identity records above. Added a real Chromium synthetic-origin regression for the worker's exact static allowlist, namespace-scoped cleanup, foreign cache preservation, query and API bypass, non-GET bypass and no-JavaScript login POST fallback. Test is pending at new commit; synthetic responses are not approved brand/icon assets and do not establish production PWA installability. No server activation or deployment.
