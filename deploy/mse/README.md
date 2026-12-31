# Rendering with Magic Set Editor

Use this optional Docker service when you want Card maker to use an installed Magic Set Editor template. The service calls the pack’s own Windows image exporter under Wine on a Linux AMD64 host. The web app, including a phone browser, uses the same server. The usual Kartotek install continues to work on its own.

## Installation

1. Use a checkout of Kartotek-TCG that includes `compose.mse.yaml`. Keep your existing Compose project name and library volume. Back up the library before changing the installation.
2. Extract your trusted [Full Magic Pack](https://github.com/MagicSetEditorPacks/Full-Magic-Pack) outside the checkout. The directory must contain the 64-bit `mse.exe`, `data/magic.mse-game`, the template directories under `data`, and the appropriate fonts in `Magic - Fonts`. Only install resources you have rights to use. The pack includes executable software and scripts. The operator controls this directory. Never mount a user upload directory here.
3. In the checkout’s `.env` file, set `MSE_PACK_PATH=/absolute/path/to/Full-Magic-Pack` to the extracted folder. The renderer runs as UID 1000 and needs read access to the files.
4. From the repository root, build and start the local version.

```sh
docker compose -f compose.local.yaml -f compose.mse.yaml up -d --build
docker compose -f compose.local.yaml -f compose.mse.yaml logs mse
```

If your installed Kartotek image already contains this feature, use `compose.yaml` in place of `compose.local.yaml`. Keep both files on subsequent updates. Allow time for the first Wine startup and font scan. To replace the pack, stop the renderer, replace the trusted files and recreate the service. Keep the exact pack version if you want to reproduce previous renders.

## Card maker

1. Open **Proxies → Card maker**. Create a card in a custom set or duplicate an imported picture.
2. Search **MSE template** for a package name. Choose any available **Template options** or leave them at their defaults. Enter the card details, upload artwork and choose **Render with MSE**. Pick **Split card** for two parts on one layout. For separate front and back pictures, choose an individual template on each face.
3. Check the result. Choose **Export PNG** for a picture or **Save** to store the design, artwork and rendered faces. Render again after any edit. To switch back, choose **Kartotek layout**.

The installed style controls fonts, masks, picture placement and output dimensions. Kartotek’s local font choices and zoom apply to its built-in layouts. A catalog file is optional. The list of renderable templates comes directly from the mounted installation. Existing pictures are still available without the renderer. Re-rendering them needs the original template and its dependencies.

## Operation and limits

- The separate service has no network, no access to the library and no published port. The pack is mounted read-only. A dedicated Docker volume passes short-lived jobs. Anyone with access to the server’s Docker volumes could read intermediate card data. Keep those volumes private.
- All signed-in users can request renders when the service is enabled. The server accepts one outstanding request per account and two in total. A failed render leaves the saved card untouched. Check `docker compose -f compose.local.yaml -f compose.mse.yaml logs mse` and retry after the renderer is ready.
- The worker creates a temporary one-card set from the supported Card maker fields. It does not accept arbitrary uploaded scripts or complete MSE projects. Special layouts may need extra fields or manual adjustments in MSE. Check printed sizes, glyphs and positioning, especially for combined cards, packaging and oversize templates. The existing 6 MB limit per saved face applies.
- To remove the service, run `docker compose -f compose.local.yaml -f compose.mse.yaml stop mse`, then run the usual single-file Compose command for Kartotek. Keep the library volume intact.
