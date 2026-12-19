# Phase 7 clean-start verification

Use [the local package](../deploy/local/README.md) with synthetic data. The Docker workflow builds on Linux x64 and ARM64, starts Compose, checks health and runs `node tests/phase7-docker.mjs`. Node on the host is for the test driver only. For an upgrade drill, pass the candidate image and then an already built earlier Kartotek image. The driver uses random volume names, loopback ports and throwaway accounts. It never attaches a preview volume. The default exercises a same-image reinstall.

| Gate | Evidence and limits |
| --- | --- |
| K03, K04 | Vault dependency compilation and Forge verification workflows cover source modules. Run the original suites alongside hosted, offline and provider tests. Passing these does not establish manual parity for every workflow. |
| K05, K06 | Hosted desktop and mobile CRUD, navigation, theme, permission isolation, stale writes and revocation. Phone replay and Android sign-in exercise the browser layer. Physical device and owner UX review remain separate. |
| K07 | The container test signs up an administrator and invited member, seeds a synthetic reference printing offline, creates a collection of 12 copies, assigns eight to a box, adds a deck and note, saves a private project and SVG, exits an uncommitted SQLite transaction, kills the service and reopens the volume. It checks missing and truncated backups, damage before startup, record and allocation equality, distinct snapshots, named restore, portable restore on another volume, byte equality, ownership and recovery of the replaced installation. Use trusted backups only. |
| K08, K09 | Provider and catalog tests plus storage assignment and browser export tests cover identity, access, editable labels, explicit movement and downloads. |
| K10 | Browser comparison of standalone and mounted exports on Windows Chromium 159, 20 samples each. Baseline versus mounted total p95 in ms was 5 vs 4 for label, 29 vs 21 for divider and 6 vs 6 for drawers. Nine STL/3MF inputs including the fit coupon and storage exports produced G-code in offline PrusaSlicer. No physical fit claim. |
| K11 | Docker Desktop amd64 upgrade from the Phase 6 preview passed. Thirty loopback project reads returned median 15.30 ms and p95 16.15 ms. Small synthetic measurements are diagnostic only. No optional engine is bundled or exposed. |
| K12 | Brand checks and source identity checks run with the existing namespace decisions. No signing or distribution changes. |

The Docker test needs free disk for simultaneous snapshots. Stop writes during restore. A stopped or failed restore should be diagnosed against a volume copy. This phase does not exercise legacy migration, publication or production data.
