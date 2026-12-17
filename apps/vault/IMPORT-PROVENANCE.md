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
