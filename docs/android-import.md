# Android debug build and native import review

The application uses com.shwhat.kartotek, the approved product name and the existing Vault web build. This is a debug candidate. Keep release signing, registration and distribution separate. Never install this build over an existing Vault app or import its accounts. No signed production channel exists. The server no longer downloads or serves older Vault APKs.

## Source review

Base 2e010a0d245494766f946812a244fa523a6902d6. Agents guidance dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Phase 6 specification dcd040df53c3b7cc7d5b7cee372727c5ccb128d8. Original Vault source 68c2f05a0ac5f6a495cb6c2acb3689998f3978d7. First-party rights reserved under the [existing import decision](IMPORT-RIGHTS.md). The following decisions apply only to the listed files. The original triage snapshot remains historical.

| Reviewed original | Original Git blob | Adapted Git blob |
| --- | --- | --- |
| [AndroidManifest.xml](https://github.com/Shwhat/mana-vault/blob/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7/apps/android/android/app/src/main/AndroidManifest.xml) | f027bf45b13015c8f4f2db0bd39a4803e83374e7 | 1d8bf9ab08a64695802a1e3ef5f38734740d84dd |
| [InboxWorker.java](https://github.com/Shwhat/mana-vault/blob/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7/apps/android/android/app/src/main/java/com/shwhat/manavault/InboxWorker.java) | 9670e503921db77b5a106ebd9639de1f4c359f81 | 136eeafd63fe343e9a23a7723093227e0b567970 |
| [MainActivity.java](https://github.com/Shwhat/mana-vault/blob/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7/apps/android/android/app/src/main/java/com/shwhat/manavault/MainActivity.java) | d9374238bfe51ca6cf08dbacb3a397d43d624dd5 | d33608af87ef0fefe822b9a71efb759aaae5bd51 |
| [ManaVaultPlugin.java](https://github.com/Shwhat/mana-vault/blob/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7/apps/android/android/app/src/main/java/com/shwhat/manavault/ManaVaultPlugin.java) | a1de86280f19a4bc8b700ea074b1d8306ee70c29 | ab141f00d4c3901baed4d88b1e8a2e396422a20c |
| [Settings.java](https://github.com/Shwhat/mana-vault/blob/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7/apps/android/android/app/src/main/java/com/shwhat/manavault/Settings.java) | 7da6d024924a0a06342e591037697c473db9c1ef | c68fa1f2ddf6c3ac1b61b158564990664364a54e |
| [SyncWorker.java](https://github.com/Shwhat/mana-vault/blob/68c2f05a0ac5f6a495cb6c2acb3689998f3978d7/apps/android/android/app/src/main/java/com/shwhat/manavault/SyncWorker.java) | 2a5436626b62da1ff18e83fcfeadb151f4e8d704 | ff89859d3a321a3caa79290ba1c478f95d32e4e8 |

- MainActivity registers the existing plugin name used by the web bridge. Only the Android package and internal intent prefix change. No legacy signing material, binary wrapper, logos, projects or data were imported.
- The manifest keeps cleartext and backups disabled. The launcher receives text, CSV, images and PDFs. A private FileProvider exposes only cache/exports. The plugin accepts content streams up to 20 MiB, excludes its own provider, and restricts exports to sanitized names.
- Settings requires Android keystore-backed encrypted preferences. No plaintext credential fallback. Server, token or account changes invalidate queued work and notification cursors. Workers use session snapshots and disable HTTP redirects. A completed batch clears the queue only while its session and payload still match.
- The web bridge requires HTTPS, accepts first-user and subsequent invitations and clears entered credentials when switching hosts. No automatic update downloads. The native client retains Vault mobile behavior. Standalone Forge and the hosted browser editor remain separate entry points.
- The build uses the reviewed Vault npm candidate, Capacitor Android, AndroidX WorkManager and Security Crypto, and the bundled Latin ML Kit text recognizer. Gradle resolves native dependencies during build. The SDK, third-party binaries and debug keys are excluded from Git. A release still needs dependency and notice review, device testing and independent approval.

## Local build

Use a clean LF checkout with Node 24, Python, JDK 21, Gradle 8.14.3 and Android SDK 36 with build tools 35.0.0 and 36.0.0. The Gradle distribution SHA-256 is bd71102213493060956ec229d946beee57158dbd89d0e62b91bca0fa2c5f3531. Set ANDROID_HOME and put Gradle on PATH. The candidate workflow downloads Gradle and checks this digest.

1. Run `python scripts/build-phase4.py` at the repository root. It assembles the reviewed dependencies, server, web files and Forge workspace in a temporary directory.
2. In that isolated root run `sh scripts/android-debug.sh`. It checks the APK signature, alignment, package identity, launcher, SDK levels, archive integrity and bundled assets. Output is `apps/vault/apps/android/native/build/outputs/apk/debug/Kartotek-debug.apk`. It is excluded from workflow artifacts.
3. For synthetic login verification copy `tests/android-signin.mjs` into the isolated apps/vault directory. There run `NODE_ENV=test node --import tsx android-signin.mjs` with Chromium installed. This uses the built UI, mock native bridge and actual Fastify signup and device routes. The separate phone journey tests offline replay.
4. Use only a disposable emulator or an approved test device with a current WebView and a trusted HTTPS test server. Check sign-in, camera scan, airplane mode, reconnect, revocation, sharing and notifications before release. A resource-only fixture is still available through scripts/verify-android-identity.sh.

## Emulator observations

Android 11 with WebView 83 exposed a syntax error in the default web bundle. The Vault build now targets Chrome 83 syntax, avoids newer string and array helpers on the affected paths and falls back to JSON copying for cached JSON reads. That emulator reached native sign-in and rejected an HTTP address. The debug configuration disables Capacitor payload logging and WebView inspection. Keep credentials out of test evidence.

The Android 15 x86_64 system image with WebView 124 running without KVM showed a renderer SIGTRAP. The stock WebView tester also failed on about:blank with the same libwebviewchromium.so build and program counter. The native activity handles renderer loss by releasing the dead bridge and offering a manual retry. This does not establish successful Android 15 operation or physical-device compatibility.
