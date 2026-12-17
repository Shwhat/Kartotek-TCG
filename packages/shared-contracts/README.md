# Kartotek shared contracts — Phase 4 / 4I-01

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
