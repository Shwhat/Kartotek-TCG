# Forge editor

This folder holds the design editor behind the **Forge** tab of Vault: the browser geometry, previews and manufacturing exports. It is not a program of its own. Vault draws the menus, keeps the projects and asks about unsaved edits.

- `ui/` is the editor page. `scripts/assemble-forge.py` joins it into one page, and `scripts/build-forge-workspace.mjs` builds the files Vault loads from `/forge/`.
- `workspace.ts` runs in Vault. It opens the editor in a sandboxed frame and talks to it over a private message port.
- `bridge.js` is the other end of that port, inside the frame. Keep the sandbox strict: the editor gets no account, cookies or server access.
- `tests/` holds the editor suites; see [verification](../../../docs/VERIFICATION.md).

Its guide pages are in the [Vault guide](../apps/web/src/about/26-forge.md). Preserve saved projects when changing it. See [licenses](../../../docs/LICENSES.md).
