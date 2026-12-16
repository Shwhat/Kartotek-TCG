# Vault dependency remediation probe

Status: experimental Phase 3 verification only. Source candidate: [Vault 0.64.0](https://github.com/Shwhat/mana-vault/tree/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7). Original source remains unchanged. No application import, data migration, package publication or deployment.

[Baseline audit job](https://github.com/Shwhat/Kartotek-TCG/actions/runs/49909505412/job/153818545533) reported five vulnerable package entries. Full: 2 critical, 2 high, 1 moderate. Production-only: 1 high, 1 moderate.

| Dependency | Locked | Candidate to test | Reason / scope |
| --- | --- | --- | --- |
| cross-spawn | 7.0.6 | 7.1.1 | Dev, through @ionic/utils-subprocess / Capacitor CLI; GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f |
| glob | 14.0.4 | 14.0.6 | Production @fastify/static and dev rimraf; GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g |
| minimatch | 11.0.5 | 11.0.8 | Production via glob; GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75 |
| tar | 7.5.23 | 8.0.2 | Dev via Capacitor CLI ^7.5.3; multiple advisories, including GHSA-7c32-79xj-j3jp |
| vite | 8.3.6 | 8.3.7 | Dev direct web workspace; GHSA-p4f5-76q4-ffq7 |

Candidate versions are hypotheses just above reported vulnerable ranges, not claims of package availability or security. Registry availability and engine compatibility are checked on the runner. Prefer a compatible upstream Capacitor CLI update if available; the tar major override is an explicit experiment outside its declared range, not an approved production decision. Check API, lockfile and native build behavior before choosing a fix. Other overrides are within the observed existing parent dependency ranges.

The [probe workflow](../.github/workflows/vault-dependency-probe.yml) creates an ephemeral checkout of the exact public source, verifies the proposed package versions exist, resolves only targeted changes, re-audits the candidate in both scopes, then runs typecheck, tests, build, browser tests and Android debug compilation. No source or target application code is committed. No live signing or external artifact publication. It fails closed on unavailable versions, unresolved audits, dependency resolution or test failures. A passing probe is only candidate evidence; inspect the actual lock diff, runtime/engine dependency tree, third-party rights, and source import approval before using any change. The optional engine has separate security and integration requirements. Do not treat this as acceptance of a major dependency override, current reachability or a complete software bill of materials.

The central specification and import gates remain authoritative.
