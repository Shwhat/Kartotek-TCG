# Android debug build

The application uses com.shwhat.kartotek, the approved product name and the existing Vault web build. This is a development/debug build. Local compilation, debug APK generation, installation on the owner's or an approved test device, and emulator or physical-device testing are routine development activities; no release sign-off or independent attribution review is required to perform them. Never install this build over an existing Vault app or import its accounts. No stable release channel exists. The server no longer downloads or serves older Vault APKs.

## Native app

- MainActivity registers the plugin name used by the web bridge.
- The manifest keeps backups disabled. It permits cleartext because Android cannot limit that to private address ranges; `ServerAddress` and the sign-in screen accept plain HTTP only for home network addresses, and the web view allows mixed content only while such a server is selected. The launcher receives text, CSV, images and PDFs. A private FileProvider exposes only cache/exports. The plugin accepts content streams up to 20 MiB, excludes its own provider, and restricts exports to sanitized names.
- The server's pictures need a sign-in, which an image element in the app cannot send, and Chromium refuses images from an `http://` IP address on a secure page even when the web view allows mixed content. The page therefore loads every server picture from `https://localhost/_server/...`, and `ServerPictures` reads it from the server or Scryfall. It serves only the picture paths and image types, sends the phone's sign-in only to the server the phone is signed in to, never to Scryfall, and keeps card pictures in the app cache until sign-out. The web view asks for pictures on a few shared threads, so card pictures are answered with a stream at once and downloaded on threads of their own over connections that stay open.
- The card list for use without a connection holds every printing. The page downloads it, and a web worker (`catalog-worker.ts`) stores, reads and searches it, because that takes seconds on a phone. Reach it through `catalog-client.ts`, never through `catalog.ts`.
- Settings requires Android keystore-backed encrypted preferences. No plaintext credential fallback. Server, token or account changes invalidate queued work and notification cursors. Workers use session snapshots and disable HTTP redirects. A completed batch clears the queue only while its session and payload still match.
- The web bridge requires HTTPS except for home network addresses, accepts first-user and subsequent invitations and clears entered credentials when switching hosts. No automatic update downloads. The native client retains Vault mobile behavior. Forge is offered in the browser only.
- The build uses the reviewed Vault npm candidate, Capacitor Android, AndroidX WorkManager and Security Crypto, and the bundled Latin ML Kit text recognizer. Gradle resolves native dependencies during build. The SDK, third-party binaries and debug keys are excluded from Git. Dependency/notice review and physical-device acceptance are tracked for release readiness, not prerequisites for generating or testing a debug APK.

## Local build

Use a clean LF checkout with Node 24, Python, JDK 21, Gradle 8.14.3 and Android SDK 36 with build tools 35.0.0 and 36.0.0. The Gradle distribution SHA-256 is bd71102213493060956ec229d946beee57158dbd89d0e62b91bca0fa2c5f3531. Set ANDROID_HOME and put Gradle on PATH. The candidate workflow downloads Gradle and checks this digest.

1. Run `python scripts/build-verification.py` at the repository root. It assembles the reviewed dependencies, server, web files and Forge workspace in a temporary directory from the Git index (staged files).
2. In that isolated root run `sh scripts/android-debug.sh`. It checks the APK signature, alignment, package identity, launcher, SDK levels, archive integrity and bundled assets. Output is `apps/vault/apps/android/native/build/outputs/apk/debug/Kartotek-debug.apk`. It is available locally after the build. The owner-authorized, verified debug APK is also downloadable as an expiring GitHub Actions test artifact (see below).
3. For synthetic login verification copy `tests/android-signin.mjs` into the isolated apps/vault directory. There run `NODE_ENV=test node --import tsx android-signin.mjs` with Chromium installed. This uses the built UI, mock native bridge and actual Fastify signup and device routes. The separate phone journey tests offline replay.
4. Use a disposable emulator, the owner's test phone, or another approved test device with a current WebView and a trusted HTTPS test server or a plain HTTP server on the home network. Check sign-in, camera scan, airplane mode, reconnect, revocation, sharing and notifications as part of development and record any failures. A resource-only fixture is still available through scripts/verify-android-identity.sh.

## Download a debug APK from GitHub Actions

1. Open [Vault dependency candidate and compilation](https://github.com/Shwhat/Kartotek-TCG/actions/workflows/vault-dependency-compilation.yml). Run it manually on main, or open the successful run for a same-repository PR that triggers this workflow.
2. Under **Artifacts**, download `kartotek-debug-apk-RUN_ID-ATTEMPT` within seven days and extract the archive. It contains `Kartotek-debug.apk`, the checksum, source commit, identity verification and retained third-party notices. Verify the APK with `sha256sum -c SHA256SUMS` (or compare `Get-FileHash Kartotek-debug.apk -Algorithm SHA256` on Windows).
3. Sideload on an approved test device or emulator, e.g. `adb install Kartotek-debug.apk`. Do not overwrite a production or legacy installation, use production data, or distribute as a stable/preview release. These artifacts carry a temporary debug key that differs between runs, so they do not install over each other or over a published release. Only a published release gets the permanent key.

The artifact is uploaded only when the existing build, security, integration and package verification checks succeed, for same-repository PRs or manual main runs; fork PRs still validate but do not upload an APK. GitHub Actions artifacts in this public repository are not private. No GitHub Release, tag, public update channel, registry upload, version bump, production key or deployment is involved. Retained notices are included in the editor and alongside the test APK; dependency/notice review and definitive native attribution and physical-device verification remain outstanding for general distribution or production release. Do not claim they are complete.

## Publish a debug release

A debug release is a public GitHub pre-release with the APK, for testing. The owner runs it by hand. Nothing starts it on a merge or a tag, and it is not a stable release.

1. Describe what changed for testers in [android-debug-release.md](android-debug-release.md) and merge that to main. The workflow stops if this file has not changed since the last debug release.
2. Set up the signing key once, as described below.
3. Open [Publish Android debug release](https://github.com/Shwhat/Kartotek-TCG/actions/workflows/android-debug-release.yml), choose **Run workflow** on main and confirm.

It builds and checks main with the workflow above, signs the APK with the permanent key, then publishes `Kartotek-debug.apk`, `SHA256SUMS` and `third-party-notices.zip` under a `debug-VERSION` tag. If a check fails, nothing is published. A stable release still needs the release readiness work below.

### Signing key

Android installs an update over the old app only when both carry the same signature, so every published APK is signed with one permanent key. `scripts/android-sign.sh` does this in the last job of the release workflow, after the build, so no dependency or build step can read the key. The workflow stops before the build when the key is missing, does not open, or is not the one in `scripts/android-signing-certificate.txt`. That file is the public SHA-256 fingerprint of the certificate, not a secret. Changing the key means everyone has to uninstall once.

The owner keeps the key (`kartotek-signing.p12`) and its password, with a backup outside GitHub, because GitHub does not show a secret again. Never commit them, print them or attach them to a release.

The workflow reads them from the [environment](https://github.com/Shwhat/Kartotek-TCG/settings/environments) `android-release`, which only main may use:

| Secret | Value |
| --- | --- |
| `ANDROID_SIGNING_KEY` | `kartotek-signing.p12` as base64 on one line |
| `ANDROID_SIGNING_PASSWORD` | The password of that file |

`tests/android-signing.sh` checks the script with throwaway keys in the build workflow.

## Emulator observations

Android 11 with WebView 83 exposed a syntax error in the default web bundle. The Vault build now targets Chrome 83 syntax, avoids newer string and array helpers on the affected paths and falls back to JSON copying for cached JSON reads. That emulator reached native sign-in and rejected an HTTP address. The debug configuration disables Capacitor payload logging and WebView inspection. Keep credentials out of test evidence.

The Android 15 x86_64 system image with WebView 124 running without KVM showed a renderer SIGTRAP. The stock WebView tester also failed on about:blank with the same libwebviewchromium.so build and program counter. The native activity handles renderer loss by releasing the dead bridge and offering a manual retry. This does not establish successful Android 15 operation or physical-device compatibility.

## Release readiness (separate from development)

Track native dependency and notice review, physical-device compatibility and release authorization before public distribution. These items may remain open while debug builds, local testing, fixes and source delivery continue. A successful debug build is not evidence of a production-ready release. The explicitly authorized expiring Actions debug test artifact is separate from general redistribution and production release; do not publish other APKs or enable a production channel as part of ordinary development.
