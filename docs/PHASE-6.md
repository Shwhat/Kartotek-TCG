# Phase 6 application identity

Base 19de60bd931b1e4b9023ea347914325190a002e3. Agents guidance dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Phase 6 specification dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. The [asset inventory](../assets/README.md) records permissions and reproduction details.

## Boundaries

| Surface | Choice and compatibility |
| --- | --- |
| Identity | Kartotek TCG for the product, Kartotek for the compact installed name and Kartotek Forge for the editor. The approved Card Library lockup stays intact on sign-in. Final visual acceptance remains with the owner. |
| Hosted | Existing Fastify routes, SQLite schema, backup layout, account IDs, mana_vault_session cookie and x-mana-vault headers remain compatible. Display aliases recognize both older built-in About titles without rewriting user content. |
| Web | The install ID, scope and start URL stay at /. The kartotek-shell-v1 cache replaces stale shell artwork only. It excludes API data and signed-in pages. Theme preferences still use Vault settings. |
| Forge | The mounted and standalone editors share UI styling. Standalone storage remains kartotek.forge.local.v1. The approved embedded design fonts and drawing metadata remain independent of UI fonts. Keep the original Forge build input and import tests as parity references. |
| Android | The proposed com.shwhat.kartotek namespace is unregistered. No legacy keys, app update or migration. A future release needs a new signing key, channel and verified update endpoints. Existing native wrapper and plugin sources remain on content-review hold. The unsigned SDK fixture contains resources only. |
| Delivery | CI runs tests without release or deployment changes. No Site push, package publication, Android distribution or production image. |

## Capability and copy review

| Claim | Verified scope |
| --- | --- |
| No account or cloud | The standalone Forge file needs no account. Hosted Vault and Forge use an account and a user-controlled server. No cloud subscription required. |
| Offline and privacy | Local Forge can reopen and export offline. The browser shell caches install metadata and artwork. Live prices, pictures and catalog updates may use the network. No blanket offline or tracking guarantee. |
| Catalog and stock | Magic: The Gathering only. A printing, language, finish, condition or proxy can distinguish two copies. A display call number can collide. Preserve unknown acquisition dates and manual classes. Only an explicit assignment changes location. |
| Manufacturing | A suggested label is editable. Slicing checks geometry only. Physical clearance, strength and peg fit require a test print. |
| Rights | Independent fan application. No endorsement by Wizards of the Coast. No card images or provider assets added. |

## Verification

Use Node 24 and a clean Git checkout with LF source bytes. Run the following at the repository root before installing dependencies.

```sh
node --test tests/brand.test.mjs tests/vault-navigation-query-import.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
python scripts/build-phase4.py
docker run --rm --network none -v "$PWD:/src:ro" ghcr.io/cirruslabs/android-sdk:36 sh /src/scripts/verify-android-identity.sh
```

In the isolated build, use the browser versions installed by the candidate workflow. The optional KARTOTEK_EVIDENCE directory receives synthetic screenshots. Run from the isolated root with an empty evidence directory.

```sh
node tests/forge-local.mjs
node tests/forge-parity.mjs
cp tests/phase*.mjs apps/vault/
cd apps/vault
export NODE_ENV=test
for test in phase3-vault-browser-security phase4-catalog phase4-hosted phase4-phone phase5-storage phase6-brand
do
  node --import tsx "$test.mjs" || exit 1
done
```

| Tests | Local evidence and limits |
| --- | --- |
| T01–T03 | Verified asset hashes, license hashes, generated outputs and both palettes. Chromium 159 loaded all six UI faces offline. Light, dark, system changes and reload passed. Owner lockup review pending. |
| T04–T06 | Sign-in, validation errors, keyboard traversal, setup, About, missing fonts, 320px reflow, 390px phone, desktop, hosted editing and the CAD theme bridge exercised. Sampled contrast only. Full zoom, accessibility and non-Latin platform coverage remain open. |
| T07–T08 | Synthetic stock move, preview, label save, downloads, manifest, icons, notices, About aliases and custom note preservation passed. No change to taxonomy, date handling or variant identifiers. |
| T09 | SDK 36 compiled and linked the launcher and splash fixture. The browser bridge queued, replayed and denied revoked changes. No connected Android device, native app run or physical scan. |
| T10 | Offline local save, reopen and 3MF export passed. Label, divider and drawer parity compared mesh, slots and drawing outputs. PrusaSlicer generated nonempty G-code for nine synthetic samples. No physical print. |
| T11–T12 | Site corrections prepared as a separate offline patch. Verified account isolation, service worker isolation and clean dependency build. Site remains unchanged. |

This is implementation evidence. Independent review, owner visual acceptance and real Android verification remain open.
