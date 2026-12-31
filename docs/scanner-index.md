# Visual scanner setup

The existing Vault server serves the Magic index through its signed-in API. Choose one server configuration.

- Set KARTOTEK_DATA_TOKEN in the server environment with read-only Contents access to Shwhat/Kartotek-Data. The server reads the private scanner-mtg release. Keep this secret out of browser builds, Android packages and logs.
- For a disconnected server, set KARTOTEK_SCANNER_DIR to a directory containing scanner.json and its scanner-<sha256>.bin. Replace the binary first and the manifest last.

Restart Vault after changing its environment. With a signed-in account open Settings → Advanced on HTTPS or the Android app. Hybrid is the default. Verify the face count. Without a configured source, Hybrid retains the original scanner. Visual only needs the index. Sync the Android card catalog before disconnecting.

The server checks on demand at most hourly after success and retries after five minutes on failure. The scanner and Advanced page check on open, reconnect and hourly. Each face costs 561 bytes before browser overhead. Allow space for two saved snapshots and update staging. The browser keeps an account and server scoped copy in IndexedDB. Camera frames stay on the device for visual search. Existing text lookup and correction settings still apply.

Switch to Legacy to stop visual matching. Disable the server source to stop new downloads. Existing devices retain downloaded data until app or site storage is cleared. Export any saved tests and sync local changes before clearing storage.

Thresholds are provisional. Validate on labeled physical cards before claiming speed or accuracy improvements. Cards absent from the Default Cards mirror may need text scanning.
