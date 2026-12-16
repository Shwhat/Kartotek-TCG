# Development reference

Current state: foundation only. There are no app manifests, buildable source modules, deployment files or version claims. The reserved folders are boundaries for future approved implementation, not a predetermined framework rewrite.

- Vault source: Node/TypeScript/Fastify/React, SQLite, Capacitor Android, optional isolated play engine. Forge source: Go server, browser geometry, JSON/files, existing export and standalone behavior. Keep separate data stores and existing stacks until an approved architecture decision.
- Source revisions in [source-baseline.json](source-baseline.json) are initial audit provenance. Approve exact import revisions, source licenses, attribution and feature parity before importing. Never copy old agent handoff instructions or release workflows. Do not expose real user records or private repository material in this public project.
- Follow [central self-contained dependency policy](https://github.com/Shwhat/Agents/blob/main/docs/self-contained-application-policy.md): runtimes belong in the application package/containers; developer tools are allowed. Retain offline, data compatibility and security requirements.
- Foundation CI is read-only and tests the foundation only. The separate [source baseline workflow](SOURCE-BASELINE.md) runs reviewed source test commands in disposable runners before any code import. Add equivalent upstream test suites when code arrives; do not disable security/engine/Android/export checks to make integration green. Do not publish images, APKs, tags, releases or Pages on routine integration. Future release automation is a separately approved task.
- Run `python3 -m unittest discover -s tests -p 'test_*.py' -v` from repository root. No language runtime needs to be installed by an end user because no application is shipped yet.

The canonical specification and audit live in private Agents; retrieve them at an approved revision once integrated. This document records technical context and does not authorize subsequent phases.
