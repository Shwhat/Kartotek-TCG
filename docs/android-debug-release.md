Android test build of Kartotek TCG 0.64.0, for Android 8.0 or newer.

## What's new since the last debug build

- **Card images over plain HTTP.** Card images, set symbols and note pictures now load when the server uses an `http://` address on your home network.
- **Every card section on the phone.** A card's page shows its full image and the same sections as the web app's Card panel, including Format legality, Printing, Store prices, Price history and Owned.
- Engine AI games and multiplayer tables are removed. Solo play stays for trying out a deck.

## Install

Download `Kartotek-debug.apk` below and open it on your phone. If Android refuses to install it over an older test build, sync any waiting changes first, then uninstall that build. Uninstalling removes the app's data from the phone.

## Limitations

- This is a debug-signed development build, not a stable release.
- The image and card page changes have not been confirmed on a physical phone.
- Passwords sent to a plain HTTP server are not encrypted. Use it only on a network you trust.
