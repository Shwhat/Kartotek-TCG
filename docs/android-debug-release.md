Android test build of Kartotek TCG, for Android 8.0 or newer.

## What's new since the last debug build

- **Cards load faster.** The app no longer stops for several seconds after opening while it saves a new card list.
- **Long collections open much faster** in the **List** layout.
- **Card pictures load several at a time** from a server on your home network.
- Collections, decks and search results arrive compressed, which helps on a slow connection.

Update your server first: the compressed answers come from it.

## Install

1. In the app you have now, wait until all changes are synced. Changes that are not synced are lost in the next step.
2. Uninstall that app. Every test build is signed with a different key, so Android does not install one over another. Your cards stay on the server.
3. Download `Kartotek-debug.apk` below on your phone, open it, and allow installing from this source if Android asks.
4. Sign in to your server again.

## Limitations

- This is a debug-signed development build, not a stable release.
- The faster loading was measured in a desktop browser set up like the app, not on a physical phone.
- Passwords sent to a plain HTTP server are not encrypted. Use it only on a network you trust.
