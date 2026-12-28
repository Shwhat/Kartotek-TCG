Android test build of Kartotek TCG, for Android 8.0 or newer.

## What's new since the last debug build

- **A faster card scanner.** Cards are recognized much sooner than in debug-0.65.7.
- **Magic rules without a connection.** The app downloads the rules when you open it, so you can read and search them in the **Wiki** anywhere.
- **A Wiki page for every format**, with deck size, starting life, legal cards and what is special about it.
- **Commander brackets** are explained in the Wiki, and you can choose a deck's bracket in **Deck settings...**.
- The Wiki no longer asks the server for the Magic rules over and over.

Update your server first: the app needs the matching server version for the new features.

## Install

1. In the app you have now, wait until all changes are synced. Changes that are not synced are lost in the next step.
2. Uninstall that app. Every test build is signed with a different key, so Android does not install one over another. Your cards stay on the server.
3. Download `Kartotek-debug.apk` below on your phone, open it, and allow installing from this source if Android asks.
4. Sign in to your server again.

## Limitations

- This is a debug-signed development build, not a stable release.
- The faster scanner has not been confirmed on a physical phone. The camera now runs at a smaller size than in debug-0.65.7, so watch whether small set codes and numbers are still read well.
- Passwords sent to a plain HTTP server are not encrypted. Use it only on a network you trust.
