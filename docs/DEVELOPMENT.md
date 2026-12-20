# Development reference

The repository contains Vault, Forge, shared packages and a local Docker installation. See the [quick start](../README.md) and [deployment guide](../deploy/local/README.md). The Docker build uses the dependency manifests under `apps/vault/dependencies/` and Forge license-review material; those files are build inputs.

- Vault uses Node, TypeScript, Fastify, React and SQLite. Forge includes a Go server and browser geometry and export code. The local installation serves Vault and Forge together; it does not bundle the optional play engine or distribute Android builds. See the [Android debug build guide](android-build.md).
- Keep [third-party licenses and notices](LICENSES.md) and verify asset rights before distribution. Do not expose real user records or private repository material.
- Follow the [self-contained dependency policy](https://github.com/Shwhat/Agents/blob/main/docs/self-contained-application-policy.md). Preserve offline behavior, data compatibility, security and applicable licenses.
- Run `python3 -m unittest discover -s tests -p 'test_*.py' -v` from the repository root for repository and build-preparation checks. Application and integration checks are defined in the [workflows](../.github/workflows/); the Python checks alone do not verify application behavior.
- Local Android debug builds, owner-device sideloading, emulator testing, local Docker builds, nonpublishing CI and scoped source delivery may proceed while release-readiness items remain open. The [Android build guide](android-build.md) and [Forge attribution review](forge-license-review/README.md) are factual development and release-readiness references, not approval gates for routine development.
- CI is nonpublishing. Do not disable security, engine, Android or export checks to make integration green. Publishing images, APKs, tags, releases or Pages requires separate authorization.
