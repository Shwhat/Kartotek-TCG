# Shared Magic templates in Card maker

Use the standard Kartotek image and existing library volume. On a Linux AMD64 server, an administrator opens **Proxies → Card maker**, starts an editable card and chooses **Add Magic templates** once. Kartotek retrieves the [Full Magic Pack](https://github.com/MagicSetEditorPacks/Full-Magic-Pack/tree/3bea27c52485bc697ba0d8441e83f4ab98f10bab) directly from GitHub. Allow several GB of disk space. Only add it if you have permission to use its fonts, software and graphics.

The download continues if you leave Card maker. Kartotek checks the revision and prepares all 370 thumbnails and template choices before making them available together. If the download fails or is interrupted, check the server's connection and free disk space and choose **Add Magic templates** again.

## Make a card

1. Open **MSE template**. Search by name, group or package. Pick a thumbnail. Each signed-in account sees the same list.
2. Add text and artwork. **Template options** offers the choices the style declares. Use **Split card** for two parts on one layout or **Double-faced card** for separate front and back pictures.
3. The preview updates automatically after a pause in editing. Choose **Save** or **Export PNG** once it has updated. **Kartotek layout** switches back to the built-in designs.

The template sets the fonts, frame, picture placement and output dimensions. Kartotek’s local fonts and zoom controls apply to its own layouts. Check combined or oversized layouts before printing. Some specialized fields are unavailable. The 6 MB saved picture limit applies per face.

## Server behavior

- The normal AMD64 image includes the tools to run the pack’s Windows x64 exporter on demand. There is no separate container, port, Compose override, pack mount or per-user setup. The ARM64 image retains Kartotek’s own layouts and can display saved pictures. It cannot run this x64 exporter.
- The server keeps the pack, fonts and thumbnail index in `/data/mse/pack` across normal image updates. Kartotek creates a private temporary Wine environment in `/data/mse/work` for each export. Allow several seconds for a changed card to update. A database-only restore on a new server may require adding the pack once again. Saved card pictures remain available independently.
- The fixed Git revision is verified during sync. Kartotek accepts no client-specified installer URL, executable, project archive or template script. Do not allow untrusted writes to the library volume. The upstream resources are downloaded by the operator’s server and are excluded from Kartotek’s image.
- Exports run as the unprivileged application user with a separate environment, Linux Landlock filesystem rules and a seccomp filter for network sockets and process inspection. They require a host kernel with Landlock enabled. A missing sandbox causes export to fail closed. A temporary one-card project contains the supported fields and decoded artwork. The server serializes exports and accepts one pending preview per account and four total.
- Browsing, opening and printing saved pictures require no export. After sync, editing works without outbound access to GitHub. The browser or phone still needs access to the Kartotek server.
