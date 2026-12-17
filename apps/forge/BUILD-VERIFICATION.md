# Forge Phase 3 isolated build verification

Source: TopLabel 0.39.0 at 419e2e081c33d29c2dab1d0fba8aca16f56d81df. Target base: 44b90a6a0c32d7cb93d26371fac6f63ed0899d90. Fresh Agents guidance: 553a65c3c045e7c11d0d66c2d4c69616762703d6; assigned Phase 3 scope; architecture approval 327d6c10ed75a92e3fc79849e47d51e30ef3d33a. Skills: autonomous-development, software-audit.

## Source closure

The previous 13 exact source files plus 28 newly staged originals are recorded in the dedicated exact-blob manifest in docs/forge-build-import.json. The original 360-row triage inventory is retained without silently reclassifying held assets. The new manifest identifies this batch's preliminary first-party staging decision; existing local README and provenance notes are not original source. Go authentication, data storage, library and upload handlers, baseline server UI, Go and npm manifests, browser assembly tooling, original harness and selected original regression suites are staged with original bytes. First-party rights reserved; no license change. Synthetic test credentials are not production credentials.

Remaining content includes legacy presentation modules with dynamic HTML sinks, generated About/brand data, original test suites and fixtures, vendored JS/WASM, font files and associated attribution, provider content and protected card backs. Do not copy those blindly. Review SVG upload validation, shared upload permissions, remote library download/extraction and UI rendering before runtime activation. The legacy server is for baseline verification only, not the unified Kartotek account service. Original fixtures/assets remain in the disposable checkout; no third-party binary, artwork, production data, source publishing workflow or private Agents content is added. No full target-only browser build or parity claim.

## Verification

The dedicated Forge workflow runs two distinct jobs:
- Committed-target Go vet/build with a synthetic embed placeholder in a temporary copy; does not test complete embedded assets or launch the server.
- Exact source-equivalent overlay in a separate disposable TopLabel checkout, using the target's committed original bytes plus the held original source-only dependencies and fixtures. Executes original Go tests, Go binary build, locked npm install/audit, all original browser regressions including geometry, project saving and export, standalone assembly, and an additional offline local storage smoke test. Original test assertions are unchanged. Outputs remain runner-local and are deleted; no packages, release, Pages, or deployment.

Passing overlay tests demonstrate source-equivalent behavior, not an independently complete Kartotek workspace. Failed tests, missing dependencies and asset rights are blockers, not reasons to weaken assertions. CI results and independent review must be recorded before any merge. No subsequent phases or releases.

## Continuation evidence (2026-12-17)

PR #39 initial commit 35f8119d43139afe5e3e552dcf99bffe1f37c928: source-equivalent [run 50102355387](https://github.com/Shwhat/Kartotek-TCG/actions/runs/50102355387) passed 8 Go tests, 368 browser tests (zero failed), npm audit reported zero vulnerabilities in the original npm lock, Go build, standalone assembly and offline startup/persistence. Target compile with synthetic embed placeholder passed. Existing three focused Forge workflows passed. Foundation [run 50102355337](https://github.com/Shwhat/Kartotek-TCG/actions/runs/50102355337) failed 89 legacy document-link assertions associated with the Vault guide routes; shared route fix remains in parallel PR #38, not duplicated here.

This continuation stages 52 more exact original blobs (93 total), including remaining baseline browser logic, bundled first-party guide data and 40 original browser suite files. Preliminary screening of HTML sinks, URL schemes and credential patterns is not complete runtime security clearance. No assertions changed. The original Markdown guide sources are still held to avoid duplicating route-validation changes; the source-equivalent job retains them unchanged. Original generated brand data and protected card imagery/provider fixtures are not imported.

### Vendored dependency evidence

| Component | Upstream evidence | License |
| --- | --- | --- |
| Three.js r147, OrbitControls, SVGLoader | Exact original Git blob matches upstream mrdoob/three.js revision 309b00afb6dcbc5e6c58e72f10eaa8d2e8888c83, tag r147; original LICENSE also exact | MIT |
| Clipper JS 6.4.2.2 | Exact original Git blob matches junmer/clipper-lib revision 97a4d5e79671973b457c13432d8e8c4107f8a51d; original header names Angus Johnson, Timo and embedded JSBN attribution | Boost 1.0 and embedded JSBN notice |
| OpenType.js 1.3.4 | Upstream opentypejs/opentype.js revision 10563b50d0dcd25cd78f6ea16287b810dd9f7523; compared text, original differs only by removed trailing source-map directive; original MIT LICENSE exact | MIT |
| Manifold 3.5.5 | Existing lock and original esbuild recipe; retain Apache notice, rebuild in disposable target workspace and fail closed on original blob mismatch; transitive notice review remains | Apache 2.0, transitive notices pending |

No new outbound license; matching original notices accompany staged components. Original npm audit does not cover all vendored code; a separate registry-equivalent advisory probe now checks these versions, without altering the original lock. Registry package identity and source provenance are not substitutes for review of reachable vulnerabilities, embedded dependency notices or redistribution rights. Keep the older vendor versions for baseline parity until reviewed remediation; no production runtime activation.

The new target-only standalone job does not fetch TopLabel. It builds the locked Manifold bundle, checks exact source identity, uses a synthetic empty asset catalog and neutral synthetic brand only on the runner, assembles and compiles, then exercises offline startup and persistence. It does not claim actual brand/font/provider/card-back or original full-suite parity; those require separate evidence. The original 368-test source-equivalent run remains unchanged. Independent review and Foundation CI still gate merge.

## Cross-workstream reconciliation

PR #38 snapshot 2adcd641fe0448d1b80f8ed8b682faf4c258ccc6; PR #39 snapshot 600ab5a8f9be44895fcb453af43ca51c62ff10af. Fifteen common paths, fourteen identical. Retain PR #38's sole intentional difference, explicit POST /login fallback, with original and remediated blob identities and exact-diff verification. Preserve unique changes from both branches, original Go and browser test assertions, and Foundation checks. Baseline-only brand data and configuration from PR #38 are retained, not approved for rollout. No new artwork imported. Source-equivalent rerun on PR #39 passed all checks; target standalone independently passed and reproduced Manifold exactly. Combined CI adds pinned Fontsource package reconstruction, exact catalog/33 license notices, exact WOFF hashes and original Go regression execution, plus no-JavaScript login fallback regression. WOFF binaries remain runner-local until exact package provenance is demonstrated. No protected provider fixtures or card backs added. Independent review and actual combined CI results remain required. Current Agents SHA 553a65c3c045e7c11d0d66c2d4c69616762703d6; skills autonomous-development and software-audit.
