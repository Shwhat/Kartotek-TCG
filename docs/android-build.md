# Android debug build

The application uses com.shwhat.kartotek, the approved product name and the existing Vault web build. This is a debug candidate. Keep release signing, registration and distribution separate. Never install this build over an existing Vault app or import its accounts. No signed production channel exists. The server no longer downloads or serves older Vault APKs.

## Native app

- MainActivity registers the plugin name used by the web bridge.
- The manifest keeps cleartext and backups disabled. The launcher receives text, CSV, images and PDFs. A private FileProvider exposes only cache/exports. The plugin accepts content streams up to 20 MiB, excludes its own provider, and restricts exports to sanitized names.
- Settings requires Android keystore-backed encrypted preferences. No plaintext credential fallback. Server, token or account changes invalidate queued work and notification cursors. Workers use session snapshots and disable HTTP redirects. A completed batch clears the queue only while its session and payload still match.
- The web bridge requires HTTPS, accepts first-user and subsequent invitations and clears entered credentials when switching hosts. No automatic update downloads. The native client retains Vault mobile behavior. Standalone Forge and the hosted browser editor remain separate entry points.
- The build uses the reviewed Vault npm candidate, Capacitor Android, AndroidX WorkManager and Security Crypto, and the bundled Latin ML Kit text recognizer. Gradle resolves native dependencies during build. The SDK, third-party binaries and debug keys are excluded from Git. A release still needs dependency and notice review, device testing and independent approval.

## Local build

Use a clean LF checkout with Node 24, Python, JDK 21, Gradle 8.14.3 and Android SDK 36 with build tools 35.0.0 and 36.0.0. The Gradle distribution SHA-256 is bd71102213493060956ec229d946beee57158dbd89d0e62b91bca0fa2c5f3531. Set ANDROID_HOME and put Gradle on PATH. The candidate workflow downloads Gradle and checks this digest.

1. Run `python scripts/build-verification.py` at the repository root. It assembles the reviewed dependencies, server, web files and Forge workspace in a temporary directory from the Git index (staged files).
2. In that isolated root run `sh scripts/android-debug.sh`. It checks the APK signature, alignment, package identity, launcher, SDK levels, archive integrity and bundled assets. Output is `apps/vault/apps/android/native/build/outputs/apk/debug/Kartotek-debug.apk`. It is excluded from workflow artifacts.
3. For synthetic login verification copy `tests/android-signin.mjs` into the isolated apps/vault directory. There run `NODE_ENV=test node --import tsx android-signin.mjs` with Chromium installed. This uses the built UI, mock native bridge and actual Fastify signup and device routes. The separate phone journey tests offline replay.
4. Use only a disposable emulator or an approved test device with a current WebView and a trusted HTTPS test server. Check sign-in, camera scan, airplane mode, reconnect, revocation, sharing and notifications before release. A resource-only fixture is still available through scripts/verify-android-identity.sh.

## Emulator observations

Android 11 with WebView 83 exposed a syntax error in the default web bundle. The Vault build now targets Chrome 83 syntax, avoids newer string and array helpers on the affected paths and falls back to JSON copying for cached JSON reads. That emulator reached native sign-in and rejected an HTTP address. The debug configuration disables Capacitor payload logging and WebView inspection. Keep credentials out of test evidence.

The Android 15 x86_64 system image with WebView 124 running without KVM showed a renderer SIGTRAP. The stock WebView tester also failed on about:blank with the same libwebviewchromium.so build and program counter. The native activity handles renderer loss by releasing the dead bridge and offering a manual retry. This does not establish successful Android 15 operation or physical-device compatibility.
