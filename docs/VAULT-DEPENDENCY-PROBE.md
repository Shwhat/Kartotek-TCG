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

The [probe workflow](../.github/workflows/vault-dependency-probe.yml) creates an ephemeral checkout of the exact public source, verifies the proposed package versions exist, resolves a fresh experimental lockfile with the original direct dependencies pinned to their previously locked versions (except the targeted upgrades), reports all changed transitive paths, re-audits the candidate in both scopes, then runs typecheck, tests, build, browser tests and Android debug compilation. No source or target application code is committed. No live signing or external artifact publication. It fails closed on unavailable versions, unresolved audits, dependency resolution or test failures. A passing probe is only candidate evidence; inspect the actual lock diff, runtime/engine dependency tree, third-party rights, and source import approval before using any change. The optional engine has separate security and integration requirements. Do not treat this as acceptance of a major dependency override, current reachability or a complete software bill of materials.

The central specification and import gates remain authoritative.

## Resolver attempts and candidate limits

PR #3 was merged with two failed probe runs. [49910114590](https://github.com/Shwhat/Kartotek-TCG/actions/runs/49910114590) retained an unexpected cross-spawn version. [49910532151](https://github.com/Shwhat/Kartotek-TCG/actions/runs/49910532151) failed in npm 10.9.9 with `Cannot read properties of null (reading 'edgesOut')` during targeted update. Neither reached the new audit or regression steps. The revised probe uses a disposable fresh lockfile instead of npm update against the existing lock. Pinning original direct resolved versions minimizes direct-dependency drift; workspace links remain unchanged. Transitive re-resolution can change more packages than the five named candidates. The exact-version assertions remain, full lock delta and manifest changes are logged, both audits must pass, and original checks are retained. This is a compatibility experiment, not a production lockfile or approval to adopt broad dependency changes. Review changed packages, engine compatibility and tar major upgrade before actual import. No code or dependencies committed from the disposable checkout.

Fresh-lock attempt [49917251697](https://github.com/Shwhat/Kartotek-TCG/actions/runs/49917251697) also failed with npm 10.9.9's internal edgesOut exception, before audit or regression. The next attempt tests a runner-local, explicitly pinned npm 11.6.2 resolver, with the same fresh direct-pin method, exact assertions, audit and regression gates. The toolchain change applies only to the experiment; it is not a product runtime decision. No fix has yet been verified.

Pinned npm 11.6.2 run [49917535470](https://github.com/Shwhat/Kartotek-TCG/actions/runs/49917535470) resolved cross-spawn 7.1.1, glob 14.0.6, minimatch 11.0.8, tar 8.0.2 successfully. Vite was duplicated (web 8.3.7 and root peer 8.4.4), violating exact-version assertion. Revised candidate adds a root Vite override matching the web direct dependency pin. No audit or regression result yet. Do not interpret resolution alone as security clearance.
