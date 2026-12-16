# Source baseline and import readiness

Phase 3 preparation only. No Vault or Forge implementation has been imported. Kartotek starts with fresh accounts and data; no legacy account or saved-project migration is required.

The [source baseline manifest](source-baseline.json) records candidate revisions. Both source repositories are public; use exact commit checkouts in disposable GitHub-hosted runners, not real installations. [Source baseline workflow](../.github/workflows/source-baseline.yml) executes existing source test commands without copying source workflows into the product, pushing source commits, publishing packages, deploying, signing production APKs, or exposing an engine port. Debug APK remains on runner; its checksum is logged. The engine job runs only a disposable internal test service and removes its volumes. No source credentials or private Agents access tokens are used.

## Baseline checks

| Job | Evidence |
| --- | --- |
| vault | Node 22, npm ci, release-tool verification, typecheck, unit, build, Chromium browser tests |
| forge | Go 1.24, Node 24, Go vet/test, npm ci, Chromium browser suite, standalone HTML build |
| vault-android | Java 21, web build, Capacitor sync, debug APK hash |
| vault-engine | Exact source Compose test profile, private engine, hidden state, real browser, spoof rejection |
| dependency-audit | Lockfile-only full and production npm audit JSON for both candidates; high/critical findings fail job; no automatic fixes |

Runs on changes to its workflow, candidate manifest or its safety test in a PR, or manual dispatch. Not on ordinary main pushes or tags. Original foundation CI remains intact. Do not run the legacy Forge image publication workflow. This is a source verification workflow, not target feature parity or a full runtime SBOM. Tests may legitimately fail; do not weaken checks to mark gates passed. Inspect actual runs, skip reasons and audit advisory details before approving import. Full audit includes tooling, production-only audit is a classification aid rather than proof of exploitability; engine image and native/Gradle dependencies need separate review. No production data is accessed.

## Import decisions

[Vault file manifest](import-vault.tsv) and [Forge file manifest](import-forge.tsv) are a preliminary, conservative path-based review queue, with exact source blob identifiers and disposition. Candidate does not mean approved: all included files require content/rights/security review and approved import SHA. Excluded root legacy agent entry points, workflows, handoffs and obvious generated/private/data/key files must not be copied blindly. Asset, vendor, binary, fixture and license rows need explicit review; retain applicable license and attribution text. Review referenced assets and actual build dependencies before exclusions; do not break verified behavior. No application files are present. Keep original repositories and their histories intact; use reviewed snapshots with source attribution, not unfiltered full Git history.

## Outstanding gates

- First-party authorization and project license selection; confirm rights for third-party fonts, symbols, art, card data, bundled libraries and optional engine. No root project license identified at the candidates. The source owner requested consolidation; this is not a declaration of rights to redistribute every asset or a new license.
- Audit advisories and reachability/mitigation decisions. GitHub connector could not access Dependabot alerts. Historical Vault CI reported 1 critical, 2 high, 1 moderate; current audit results need review. Historical Forge audit reported zero findings.
- Fresh baseline results, feature-relevant effective schemas, per-endpoint permissions, source content and secret review, Android real-device and manufacturing evidence as applicable. No legacy migration verification required.
- Candidate revision approval and architecture choices are recorded in the authorized central project plan. Only proceed with reviewed inclusion/exclusion decisions and required approvals. This PR does not import or release code.

The detailed phase plan and audit live in the authorized central Agents library; do not mirror them into the consuming checkout.
