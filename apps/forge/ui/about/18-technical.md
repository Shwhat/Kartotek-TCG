# Technical

## Architecture

| Part | Technology |
|---|---|
| Server | Go, standard library only, one static binary with the interface, fonts and sign-in page built in |
| Interface | HTML, CSS and JavaScript in the browser, no build step |
| Label and drawer geometry | Built in the browser: SVG and font outlines are turned into polygons, combined, fitted and extruded; drawer meshes use dimension-driven geometry and the bundled Manifold WebAssembly engine for solid operations |
| 3D preview | three.js |
| Exports | Written in the browser (3MF, STL, OBJ, AMF, SVG, DXF, PNG and zip) |
| Data | JSON files in the data folder; uploads as files in `shared/uploads` |
| Container | `FROM scratch` image, runs as user 65532, data in `/data`, built-in health check |

Drawer preview geometry is reused when only drawer filament slots, assigned label or divider base, symbol or grid slots, text or mana group slots that preserve membership, unused default text colors, or card appearance change. Splitting or merging groups still rebuilds the assembly. Legacy layouts retain their default text color dependency. Identical label designs assigned to multiple drawers share outline and mesh generation within the same assembly build, while each placed mesh remains independent. One matching label template and one project-divider template are retained across builds and invalidated by changes to their documents, short names or available assets. A tray template and shaped-front and handle results are reused when their inputs match, including after edits to embedded or project labels. Row, column and pull-out changes also reuse the tray template.

Assigned row-based layout names and preset identities do not affect assembly geometry; their rows still do. Legacy layouts retain those fields in the key because normalization uses them.
Shaping includes housing meshes as inputs only when it rounds a framed recessed housing. Other housing changes, including magnet cavities, do not invalidate unchanged fronts and handles; changes to actual shaping inputs still do.
When housing shaping is not needed, front and handle results are also retained per drawer for the previous build. A group is reused only when its shape descriptor, handle settings and input meshes match exactly. Framed recessed housings keep the whole-set path.
Assembly preview and tray template keys omit magnet dimensions when the magnet count is zero. Settings remain validated, and enabling magnets or changing active dimensions invalidates the relevant geometry.
Perforated tray outlines and construction, detailed tray construction, tray front-wall trimming and front and handle shaping use cancellable background workers.
The 3D preview keeps indexed geometry with flat shading when the browser supports the required WebGL features; other browsers retain the previous non-indexed path. Printable and export meshes are unchanged.
Matching tray previews share one geometry with independent scene transforms and materials. Sharing is limited to unchanged template-derived trays whose preview coordinates agree within 0.0001 mm after float32 offset rounding; cut or otherwise replaced trays use their own buffers. Preview placement rechecks this bound, and printable mesh arrays remain independent.
Matching label parts in a drawer assembly can also share preview geometry when their independently placed coordinates meet the same bound. Different label templates retain independent geometry, and each placement keeps its own material.
Label and divider preview caches retain meshes for unchanged documents, base, symbol and grid filament changes, and text or mana filament changes that preserve grouping. Changes that alter text or mana grouping and other slot changes still rebuild geometry. Text and mana changes also rebuild if existing warnings name an old slot. A bounded preview-only part cache reuses meshes when their exact solid and slab inputs match, including after returning to an earlier edit. Other meshes are regenerated and compared byte-for-byte with matching previous meshes so identical meshes retain their preview buffers. Bounded text and SVG outline caches also reuse unchanged work during geometry edits.
Within each label or divider model, ring trees constructed while checking outline contacts are reused for meshing only when all path coordinates and lengths still match. The model-scoped cache does not change the printable geometry.
When a set is selected, label and divider preview keys exclude the document title, since name-sourced text uses the set name. Without a set the title remains a geometry dependency.
For optional developer measurements, append `?geometryDiagnostics=1` to the URL and call `window.forgeGeometryDiagnostics.snapshot()` in the browser console. The output includes mesh counts, cache decisions, worker and generation durations, selected 2D Boolean durations, render calls and resource estimates. The Manifold evaluation and extraction timing includes lazy solid evaluation and mesh extraction together, including in workers; it is not Boolean-only time. Label and assembly preview cache misses identify up to eight changed dependency paths, as well as changed asset references. `reset()` clears counters. Paint rate is an estimate based on application paints, not display FPS; GPU memory is unavailable.

## Installation

ManaWorks Forge runs as a Docker Compose stack, normally deployed with Dockhand as a Git stack from github.com/Shwhat/TopLabel (compose file `docker-compose.yml`). The README has the full steps for Dockhand and for the command line. In short:

1. On the Docker host: `sudo mkdir -p /opt/toplabel/data` and `sudo chown -R 65532:65532 /opt/toplabel/data`.
2. Check that the port is free: `sudo ss -ltnp | grep ':8431 '`.
3. Deploy the stack, then check `curl -I http://127.0.0.1:8431`.
4. Open ManaWorks Forge and create the first account. The library downloads by itself.

## Updates

- New versions are published as images by GitHub Actions. Dockhand pulls them on its schedule (automatic image updates) or when the stack is pulled and redeployed.
- Updates never change the data folder layout in a way that needs a migration, and never require deleting the data folder.
- The version is shown at the top of this guide.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `TOPLABEL_PORT` | `8431` | Host port the app is published on (compose file) |
| `TOPLABEL_DATA_DIR` | `/opt/toplabel/data` | Host folder for the data (compose file) |
| `TOPLABEL_SIGNUP` | `false` | Allow new accounts to sign up; the first account can always be created |
| `TOPLABEL_SECURE_COOKIE` | `auto` | `auto` marks the sign-in cookie secure when the request arrives over HTTPS (directly or through a proxy that sets X-Forwarded-Proto, such as Cloudflare Tunnel); `always` or `never` force it |
| `TOPLABEL_VECTORS_REPO` | `Investigamer/mtg-vectors` | GitHub repository the symbols are downloaded from |
| `TOPLABEL_AUTO_REFRESH` | `true` | Download the library when the server starts with none |
| `TOPLABEL_ADDR` | `:8080` | Address the server listens on inside the container |
| `TOPLABEL_DATA` | `/data` | Data folder inside the container |
| `TOPLABEL_GITHUB_API` | `https://api.github.com` | GitHub API address (used by the tests) |
| `TOPLABEL_SCRYFALL_API` | `https://api.scryfall.com` | Scryfall API address (used by the tests) |

## Network

The server contacts api.github.com and codeload.github.com (symbols), api.scryfall.com (set list and mana symbols) and svgs.scryfall.io (icons and mana symbols), only during a library refresh. The browser talks only to the ManaWorks Forge server.

## Limits

- Uploaded SVGs up to 2 MB and fonts up to 8 MB; WOFF2 fonts cannot be read. Uploaded fonts have one style.
- Text uses the characters of the chosen font; the built-in fonts cover Latin characters.
- The top edge is rounded or chamfered on the top face only; the face on the bed stays square.
- The SVG and DXF exports show the front of the label; the PNG of a batch export is not offered.
- Panels move between three docks or float individually. Named workspaces are stored in per-user preferences.
- Items move within the label; parts moved outside it are cut off.
- The 3D preview needs WebGL; without it the 2D layout and exports still work.
- Drawer-system splitting is limited to supported tray and housing solids with capped flat butt faces and adhesive assembly. Housings with screw joints or magnet pockets, labels, handles and holders are not cut; physical fit and joint strength need print testing.

## Third-party components

| Component | Used for | License |
|---|---|---|
| three.js 0.147 | 3D preview, SVG reading, triangulation | MIT |
| opentype.js 1.3.4 | Reading fonts and turning text into outlines | MIT |
| Clipper 6.4.2 (JavaScript port) | Combining and offsetting outlines | Boost Software License 1.0 |
| Manifold 3.5.5 | Drawer solid trimming and union | Apache License 2.0 |
| Fontsource font files (33 families) | Built-in fonts | SIL Open Font License 1.1 |
| mtg-vectors | Set symbols and watermarks (downloaded, not bundled) | Mozilla Public License 2.0 |
| Scryfall API | Set list and set icons (downloaded, not bundled) | Scryfall terms of use |
| Go standard library | Server | BSD-style |
