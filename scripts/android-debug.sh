#!/bin/sh
# Run from the isolated build root after scripts/build-verification.py.
# No publishing, release credentials or production signing configuration.
set -eu
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK root}"
tools="$ANDROID_HOME/build-tools/36.0.0"
cd apps/vault/apps/android/native
test -f ../../web/dist/forge/editor.json
test -f ../../../node_modules/@capacitor/android/capacitor/build.gradle
gradle --console plain assembleDebug
apk=build/outputs/apk/debug/Kartotek-debug.apk
"$tools/apksigner" verify --verbose "$apk"
"$tools/zipalign" -c 4 "$apk"
"$tools/aapt2" dump badging "$apk" > build/identity.txt
grep "^package: name='com.shwhat.kartotek'" build/identity.txt
grep "^application-label:'Kartotek TCG'" build/identity.txt
grep "^launchable-activity: name='com.shwhat.kartotek.MainActivity'" build/identity.txt
if [ -n "${KARTOTEK_VERSION:-}" ]; then grep "versionName='$KARTOTEK_VERSION'" build/identity.txt; fi
grep '^application-debuggable' build/identity.txt
grep "^minSdkVersion:'26'" build/identity.txt
grep "^targetSdkVersion:'36'" build/identity.txt
unzip -tq "$apk"
for file in index.html kartotek/tokens.css kartotek/logo-mark.svg icon.svg forge/editor.json forge/workspace.js; do
    unzip -p "$apk" "assets/public/$file" | cmp - "../../web/dist/$file"
done
sha256sum "$apk"
