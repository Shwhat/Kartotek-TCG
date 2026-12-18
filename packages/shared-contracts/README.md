# Kartotek shared contracts

Private dependency-free contract package, not a server or an activated workspace. Version 1
wire envelopes; existing Vault and Forge code is unchanged. The package lives outside the
legacy Vault npm workspace so its retained Phase 3 lock and original import checks are unchanged.
Future integration owns package registration, adapter and route wiring.

- Branded opaque identifiers, revision equality and explicit idempotency keys; generation,
  transactions, authorization and replay persistence belong to the server.
- Canonical error code/status/message and validated correlation token; never serialize exception stacks.
- Bounded JSON, strict request/response shapes, explicit mm units, version, source-aligned
  label/divider/drawers/project kinds; required injected geometry validator is fail-closed.
  A caller must implement actual per-kind domain validation in later assigned work; a wire envelope is
  not a proof of valid geometry. Never pass a permissive predicate in production.
- Scoped asset metadata and upload size/hash expectations; rights, actual binary validation,
  MIME inspection, server-generated storage and authorization remain server responsibilities.
- Minimal typed workspace preference subset (theme/view/side/guides), revisioned patches; other
  original Forge preferences remain in the legacy implementation until explicitly mapped.
- Typed ForgeHost and mode-discriminated MountContext; no implicit local fallback or transport.
  Actual lifecycle, session, save-before-leave and cancellation behavior must be implemented/tested.
- Token length, page, JSON depth/node/byte and asset size limits are initial reviewed contract
  choices, not measured production capacity. Wire parsers accept parsed data, not raw request bytes;
  transport must impose body limits before parsing. Metadata text is not HTML or an arbitrary fetch URL.

## Verification

Run `npm test` here on Node 24; CI uses the exact compiler already present in the retained
Vault candidate lock in an isolated temporary toolchain, then performs strict type checking
and declaration/JS emission. No new runtime dependency, package registry publication, or
workspace lockfile changes. The fixture predicate in tests is synthetic and not a geometry sanitizer.

## Provenance and scope

Assigned 4I-01 against Kartotek main 1c73035462311cf24516323689dd5805471d1ee9.
Owner accepted Phase 3 baseline evidence limitations in merged Agents PR #43.
See [Phase 4 plan](https://github.com/Shwhat/Agents/blob/main/specifications/Kartotek-TCG/PHASE-4-INTEGRATION-PLAN.md)
and [merged evidence](https://github.com/Shwhat/Agents/blob/main/specifications/Kartotek-TCG/PHASE-3-MERGED-EVIDENCE.md).
No waiver of security or third-party rights; no source asset imports, app activation or deployment.

## Contract review checkpoint

Initial PR #41 workflow 50141547681: all 12 runtime test groups and locked compiler installation passed; strict typecheck failed with three TS2322 errors in the preference patch literal types. The correction explicitly constrains the same enum parser to the declared preference types; no test or strict setting is relaxed. The security audit also found that invalid update IDs/revisions and invalid document metadata could invoke the geometry predicate before rejecting the envelope; now inexpensive metadata checks precede the domain predicate, with a focused call-count regression. Fresh CI is required for this revision.

| Boundary | Implemented evidence | Required later integration work |
| --- | --- | --- |
| P4-C1 identity | Display-only response and opaque IDs, rejects extra fields | Server-derived principal, session/device auth and grants in 4I-02 |
| P4-C2 host | Explicit mode, typed lifecycle and CRUD/read interfaces, compile-time negative tests | Actual mount/dispose/save-before-leave, cancellation and adapters in 4I-04/05 |
| P4-C3 designs | Strict version/unit envelope, required geometry predicate, revision/idempotency keys, bounded pagination | Per-kind geometry schema, transactions, authorization, replay and conflict behavior in 4I-03/04 |
| P4-C3 assets/prefs | Strict metadata and upload limits, allowlisted revisioned preference subset | Binary inspection, actual digest, rights, asset mutations, remaining preference/preset/layout mapping and API wiring in assigned packages |
| Transport/resource bounds | Bounded parsed JSON, canonical safe errors | Raw body limits before parse; no actual authorization or rate limiting in this package |

No protected assets or source changes. No claim that aggregate contract tests certify the hosted application. Owner acceptance of Phase 3 evidence gaps is recorded in merged Agents #43; it does not waive any listed security or rights requirements.

## Phase 5 storage contracts (5I-01)

Each snapshot page describes one authorized actual collection. Vault projects the
allowed rows and locations before serialization. Convert database counters to
opaque revision strings, including zero. The reader derives allocated and
unassigned counts from per-row allocations. Timestamps are UTC ISO strings with
milliseconds. The service enforces expiry, cursor scope and revocation.

A move identifies a row within the command collection. Each endpoint is a
location ID and revision, or null for unassigned stock. A snapshot reference
requires the taxonomy revision. Preview and confirmation have separate parsers.
Confirmation adds confirmed=true and an idempotency key. The server must still
authenticate, recheck grants, compare revisions, enforce aggregate stock limits
and persist the receipt atomically. Never accept a snapshot as inventory truth.

Provider references retain their namespace. Label suggestions may precede a
saved design. Export metadata identifies immutable design revisions and parts.
The exporter must hash actual bytes and validate geometry separately.
