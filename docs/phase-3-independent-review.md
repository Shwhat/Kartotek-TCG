# Phase 3 independent-review checklist

Review scope: combined PR #40; no review approval is implied by implementation or green CI. Parent PRs #38 and #39 remain unmerged.

- [ ] Confirm latest main/Agents guidance, branch identities and no new divergence.
- [ ] Review all exact source identities and intentional security diffs in docs/forge-build-import.json, including unchanged original Go assertions and explicit collaborative test fixture.
- [ ] Confirm default owner-only deletion and whether trusted collaborative mode is acceptable; shared read is retained. Confirm server configuration is not enabled by default.
- [ ] Review SVG XML allowlist, local reference handling, resource amplification, font parsing, CSP, dynamic attribute escaping and safe guide links; inspect focused and original regression outcomes.
- [ ] Review bounded archive entry/byte limits, configured origin trust, redirects, provider download budgets and rollback on failure.
- [ ] Review package-to-font identity and notices; confirm protected artwork/provider fixtures remain excluded. Confirm Manifold/Clipper2/Emscripten notices, esbuild input evidence and remaining native link attribution.
- [ ] Confirm current Foundation, Vault and Forge CI runs completed; original browser suites use isolated source fixtures, not target-only full parity.
- [ ] Confirm Vault browser security regressions and both login fallbacks, no production data, no publishing actions, and no later phase changes.
- [ ] Independent reviewer records findings and approval or blockers. Owner separately authorizes integration; no merge is implied.

## Evidence checkpoint, 2026-12-17

| Gate | Evidence | Status |
| --- | --- | --- |
| Current guidance | Agents 553a65c3c045e7c11d0d66c2d4c69616762703d6, unchanged source PR heads #38/#39 | Refreshed |
| Source provenance | 237 original inventory entries, 227 exact and 10 remediated; target and source hashes | CI verified on parent; rerun |
| Original Go and security tests | Prior all 11 passed; added resource budget regression | New CI required |
| Original Forge browser | 367/368, exact error contract mismatch in 17-design | Fixed in code; full rerun required |
| Vault and Foundation | Parent workflows passed, 71+65 unit/backend and Chromium worker/login | New CI required |
| Resource budgets | SVG expansion, font table/size checks and provider counts/bytes | Implemented; focused CI required |
| License and protected assets | Exact Manifold JS/WASM inputs, 89 fonts/33 OFL notices, Clipper2 and SDK runtime notices | Native object attribution pending |
| Review and authorization | No independent approval, no merge authority | Outstanding |

Retain draft pending verification. Reviewers must not check off unverified gates on the basis of source inspection alone.
