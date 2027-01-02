# Offline data installation and verification

## Operator instructions

Keep the existing single container and persistent volumes. Before upgrading, stop writes, sync paired devices, take a consistent backup of the database (including any live journal), settings, picture directories, custom assets and Forge assets. Keep the previous application image and verify a restore in isolation. Do not replace a working volume with a blank one. Reopen the existing database with the new application. Existing picture choices stay in effect until an administrator saves a change.

1. While connected, open **Administration → Card database → Data Manager** or use setup. Essential selects small images. Recommended adds normal. Complete selects all sizes and language pictures. Custom uses your existing picture choices. Review Card languages separately. Select 90 days of price history only if needed. Check space on both drives, including temporary storage and the SQLite journal. Estimates are approximate.
2. Choose **Install or repair selected data**. Wait for the background tasks and picture queue. Pause and resume pictures in Administration. Review errors, counts and the last price date. Run **Verify installed pictures** after completing downloads or remounting storage. Missing faces show a placeholder or another installed size. Choose PNG for full-quality proxies. Check the print warning before continuing.
3. The scanner is optional. Use the local scanner directory or an already authorized source and install the visual index separately. Leave unconfigured to use text recognition. Never put a token in a pack. Ordinary catalog installation needs no GitHub account.
4. Enable **Server offline mode** before disconnecting the internet. Restart the server and test from a fresh browser over the LAN. The server is still required for web access. Explicit online searches, upstream updates and external sites need a connection. To retry an update, restore connectivity and turn offline mode off. Use **Repair precons** after a catalog update if required. Do not replace an unresolved printing with another edition. A previous usable list may be older than the current source.
5. For Android, pair and sync, then choose **Settings → Account → Offline data on this phone**. Download the core data and optionally the configured scanner. Enter each set code to add pictures, price history or virtual boosters. Compare installed counts before leaving the LAN. Repeat downloads after device storage is cleared. Physical Library and sealed inventory require live access and completed sync. Reconnect and sync pending decks before sign-out. If a changed list prevents sync, save the local JSON from Settings before signing out. This is a recovery copy for inspection. Sign-out clears device storage.

### Offline transfer

In a trusted maintenance workspace with Vault dependencies and shared contracts built, stop other writers. Use a fresh destination and a new, private output path. Run from the Vault directory with authorized material only.

```sh
DATABASE_PATH=/path/source.sqlite node --import tsx apps/server/src/reference-pack.ts export /path/facts.pack
DATABASE_PATH=/path/clean.sqlite node --import tsx apps/server/src/reference-pack.ts import /path/facts.pack
```

The versioned line format carries public printing facts and verified precons only. No archive extraction, images, licensed rules, scanner binaries, account data, custom designs or private mirror are needed. The digest detects corruption. Authenticate the sender separately. Check counts after opening the new database. Install other resources separately. If space is low, stop the update and add storage or move the picture folder through Administration. Keep the previous working data and full backups. Discard incomplete transfer files only.

## Assignment and evidence

- Application baseline `9b15c2922ff2d2ca8e20ba289a80812c0dde7219`. Only Kartotek-TCG changed. No gameplay, scanner recognition model, mirror or release workflow changes.
- [Assigned plan](https://github.com/Shwhat/Agents/blob/19a0c788fa17e90d69d9c267ad33c4c020ac431b/specifications/Kartotek-TCG/OFFLINE-DATA-PLAN.md) at commit `19a0c788fa17e90d69d9c267ad33c4c020ac431b`, file blob `81b456ad83de501bdb9dfebb71bd9ff592431c98`. Linked execution prompt and assignment index reviewed. The plan blob stayed unchanged. The later index separates Play and does not expand this work.
- Authenticated guidance reconciled at `38ab7e9ab3d3cc60c100c99b0af95bbf8c5d3042`. Reviewed central and local instructions, freshness, self-contained application, development, audit, shared UI, screenshot, documentation, Android and user-facing text guidance. Review in order [#107](https://github.com/Shwhat/Kartotek-TCG/pull/107), [#108](https://github.com/Shwhat/Kartotek-TCG/pull/108), [#109](https://github.com/Shwhat/Kartotek-TCG/pull/109). Later server fixes were also applied to the phone branch. Recheck branch bases, guidance, checks and approvals before any follow-up PR action.

### OD-1 · Bulk installation

Server files include precon-install.ts, mtgjson.ts, sealed.ts, purchases.ts and mtgjson-routes.ts. The first regression in offline-data.test.ts failed when an unseen deck tried to download a file. After the fix it passed using a file-backed restart, duplicate names across sets, cross-set foil, six zones, changed quantity at the same filename, repeated import, rejected unresolved inventory writes and preserved prior copies. DeckList supplies file identity. The streamed AllPrintings set decks supply the contents. A separate full archive was used for comparison only.

MTGJSON DeckList 5.3.0+20270101 had 3,175 entries. All 3,175 matched the archive on UUID, quantity, foil flag and zone. The default printing catalog resolved 3,136 (98.77%). All 114,666 installed lines passed the independent archive and database comparison. The other 39 lists have 115 unmatched printing references, one finish conflict and five lists without playable cards. [Missing UUIDs and affected lists](offline-precon-issues.json) include repeated occurrences. Verified list payloads totaled 20,940,191 bytes. Do not claim full playable coverage. Recheck those IDs after a newer catalog or an authorized language import.

**Rollback** — stop updates and restore the previous application against a validated copy. Retain added columns and saved decks. Do not recreate the database.

### OD-2 · Server installation and first use

AdminView.tsx, app.ts, settings.ts, index.ts, admin.ts, rules.ts and the MTGJSON and picture routes handle setup, scheduling and local reads. After a restart the clean Chromium setup screen showed 3,175 listed, 3,136 installed and verified, 121 unresolved. Browser requests created a 20-card P15A deck and added 20 cards to a collection, searched Forest (40 results), read stored rules and four store price rows for a priced printing dated January 1, 2027, and opened a DMU booster. An unconfigured scanner returned 503. A separate printing had no Scryfall history. Recorded external attempts were zero. The shell and setup counts were inspected in Chromium. Other actions used the browser's API, not a manual walkthrough of every control. Server fetch guards and browser routing enforced the test boundary, without an OS-level firewall.

**Gaps and rollback** — verify every language, large media preset and live scheduler on a provisioned instance. Dataset revision, byte, freshness, failure and expected-count reporting varies by source. Picture verification checks file size and source stamp, not decoded image integrity. Keep the installation offline while checking saved preferences. Restore the previous application with outbound access restricted independently since the old version lacks the switch.

### OD-3 · Durable resources and failure handling

pictures.ts, proxies.ts, extras.ts, scanner-index.ts, reference-pack.ts and mtgjson.ts. offline-resources.test.ts covers both local face responses, quality headers, placeholder without redirect, persisted scanner pair across restart, rejected replacement, blocked manual updates, damaged transfer and custom-card exclusion. These are synthetic face bytes, not a rendered print comparison. Imported a 34,949,488-byte pack into a second clean database with 120,243 printings and 3,136 decks. The final AllPrintings staging pass against a copy of that database took 124.224 seconds and retained the same counts. SQLite temporary tables stage the set group before activation. A page limit triggered SQLITE_FULL across 41 sets. Prior indexes, booster and precon survived. A truncated stream was rejected. Full filesystem exhaustion, hard process kill, rendered proxy output, all Forge media paths and every independent upstream data group remain unverified.

**Rollback** — keep the previous scanner pair, mounted media and the original database. Switch back to the prior instance after verifying backups. Never overwrite newer user edits with a reference pack. The upgrade test reopened the same disposable database with baseline code and compared collection, quantity, deck, custom card, picture bytes and Forge document plus integrity and foreign-key checks. Full production backup recovery and external asset files still require a separate rehearsal.

### OD-4 · Paired phone

phone-data.ts, mobile.ts, virtual-pack.ts, boosters.ts, android/PhoneData.tsx, installed.ts, catalog.ts, catalog-client.ts, rules-offline.ts, idb.ts, offline.ts, SettingsView.tsx and visual-scanner.ts. The Chromium bridge simulation used real IndexedDB and a real paired test server. After disconnect and page teardown it opened an unseen card, local picture and precon, saved a two-card deck and blocked both protected operations. A lost acknowledgement followed by two syncs left one deck and one receipt. A changed source was rejected and the original deck retained for export. Changing the account hid the installation and recovery data. Wiping storage cleared metadata. Android rules and synthetic OCR scanner journeys also passed locally.

**Gaps and rollback** — no Android SDK, adb, emulator, KVM or attached device was available. Chromium reload is not a native force-stop. Verify full-size catalogs, scanner, boosters, eviction, low storage, editor changes and two actual accounts on different servers. Before downgrading, sync queued edits, save recovery copies and preserve app storage. Roll back the paired client and server together.

### OD-5 · Reproduction and handoff

Local runs used Node 24, retrieved sources from the pinned application graph, locally installed dependencies, Vite and Chromium with adapted executable and workspace paths. Repository CI is authoritative for the complete locked build. The initial import included 658,703,255 bytes of default cards, 660,532 bytes of DeckList and 186,298,031 bytes of compressed AllPrintings. The comparison archive was 264,534,469 bytes. Today's prices used 5,673,547 compressed bytes and produced 368,242 rows for 114,441 cards. The local Wizards text was 985,613 bytes. The core import yielded 120,243 default printings, 125,868 MTGJSON records, 1,032 boosters and 4,457 sealed products. Before the final staging change it took 257.652 seconds, then 287.822 seconds on a blocked repeat with zero fetch attempts. Sampled database plus WAL/journal peaks were 1,328,191,744 and 1,581,626,656 bytes. Process peak RSS was 1,776,000 and 1,776,444 KiB. Sampling can miss synchronous writes and excludes source files, SQLite temporary files, media and browser memory. These are server measurements only.

The final offline-lan.mjs run with staging enabled passed. Core ingestion took 150.468 seconds excluding prices, rules and browser startup. The sampled database and journal peak was 1,510,475,640 bytes and peak Node RSS was 1,858,028 KiB. The restarted server and clean browser used local inputs and recorded zero external attempts.

Run in disposable workspaces with enough temporary space. Place the browser scripts from tests in the Vault workspace, as in the existing browser journeys. Use an isolated prior Vault checkout for BASE_VAULT. Supply the bulk files locally and never check them in.

```sh
# From Vault
npx tsc -p apps/server --noEmit
npx tsc -p apps/web --noEmit
(cd apps/server && npx vitest run --maxWorkers=2 src/{offline-resources,offline-data,pictures,rules,sealed-inventory,release-090,hosted-identity}.test.ts)
NODE_ENV=test node --import tsx offline-phone.mjs
NODE_ENV=test BASE_VAULT=/path/previous/apps/vault node --import tsx offline-upgrade.mjs
NODE_ENV=test node --import tsx offline-lan.mjs cards.jsonl DeckList.json AllPrintings.json.gz AllPricesToday.json.gz rules.html rules.txt
for journey in android-rules android-scan wiki-rules wiki-formats wiki-guides cards-and-pictures
do
  NODE_ENV=test node --import tsx "$journey.mjs" || exit 1
done
# From repository root, with a disposable installed database
python3 tests/compare-offline-decks.py test.db DeckList.json AllDeckFiles.tar.gz
```

70 tests in seven files passed, both TypeScript checks passed on available sources, and the six listed local browser journeys passed. The full browser suite and any outstanding checks must be evaluated at the current PR heads. Earlier CI failures required explicitly installing rules and scanner pictures in fixtures. No recognition assertions were removed. No sign-off, merge, release or deployment is implied.

**Next verification** — repeat the LAN run on a quota-controlled data volume with the selected languages and media. Compare the device's downloaded counts to the paired server, force-stop while disconnected and save a new deck. Restore connectivity twice, verify one receipt, then sign out and pair a different server. Record hardware, Android version, storage, elapsed time and network traces. Preserve logs outside application volumes. Roll back the test by closing its disposable instances only.
