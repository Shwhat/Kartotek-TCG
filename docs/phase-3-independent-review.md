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
