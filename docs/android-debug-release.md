Android test build of Kartotek TCG, for Android 8.0 or newer.

## What's new since the last debug build

- **Card scanner.** Fewer wrong cards and fewer questions about which printing you have. **Wrong card?** beside the last scan puts the right one in its place.
- **Settings in the Menu.** Account, appearance and prices are in one place, with **Light**, **Dark** or **System** and a **Kartotek colors** switch.
- **Card pictures** show the count, finish and price on every card.
- **Decks** show their Commander bracket.
- **OWNED** on a card search result lists your copies.
- **Magic rules** in the Wiki.
- **Library** cards are filed by call number, and **Show where cards are stored** is on the Library tab.
- **Pick several cards** and add them to a deck or move them together.
- Signing in through an https address no longer shows "Origin not allowed".

Update your server first: the app needs the matching server version for the new features.

## Install

1. In the app you have now, wait until all changes are synced. Changes that are not synced are lost in the next step.
2. Uninstall that app. Every test build is signed with a different key, so Android does not install one over another. Your cards stay on the server.
3. Download `Kartotek-debug.apk` below on your phone, open it, and allow installing from this source if Android asks.
4. Sign in to your server again.

## Limitations

- This is a debug-signed development build, not a stable release.
- The scanner, theme and page changes have not been confirmed on a physical phone.
- Passwords sent to a plain HTTP server are not encrypted. Use it only on a network you trust.
