# Verification and limitations

The [local installation](../deploy/local/README.md) is intended for synthetic data on the local machine. CI definitions are in [workflows](../.github/workflows/). The repository and build-preparation checks can be run from the root:

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
```

These checks do not establish application functionality. The container recovery workflow builds and tests the application on Linux AMD64 and ARM64, using isolated volumes and synthetic accounts. Its test driver is `tests/container-recovery.mjs`; it needs free disk space for simultaneous snapshots. Stop writes during restore and diagnose failed restores against a volume copy. Use trusted backups only.

Earlier verification exercised hosted and offline workflows, access isolation, stock movements, recovery and Forge exports. Those results do not prove complete feature parity or production readiness. Physical print fit, real Android devices, broader accessibility and owner visual acceptance need separate verification for readiness claims; these open items do not block unrelated implementation, debug builds or local tests. Slicer output is not proof of physical fit.

Run the Forge editor suites with `npm test` in `apps/vault/forge` after `npm ci`, `npm run build:manifold` and `python3 scripts/assemble-forge.py`. Tests that need set, land, mana or brand symbols or card back pictures are skipped and counted, because those files are not in this repository. CI runs the editor smoke check, the export comparison, the workspace test, the 3D mouse test and the application's Forge journey.

## Authentication notes

The local installation generates its first administrator setup code inside its data volume; follow the [quick start](../README.md#create-the-first-administrator-account). When running the server directly, first signup requires a private `KARTOTEK_BOOTSTRAP_TOKEN` of 32 to 128 URL-safe characters. Without it, initial signup is closed outside explicitly enabled test mode.

For hosted traffic use HTTPS. `KARTOTEK_TRUSTED_PROXIES` accepts comma-separated exact proxy IP addresses; a trusted proxy must overwrite the forwarded protocol and preserve the public host. Device tokens expire after 30 days and may require signing in again. These notes do not establish security or proxy deployment readiness.
