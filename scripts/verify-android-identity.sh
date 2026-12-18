#!/bin/sh
# Build a resource-only debug fixture. No signing keys or app code.
set -eu
tools="$ANDROID_HOME/build-tools/36.0.0"
stage=$(mktemp -d)
cd "$stage"
cp -R /src/apps/vault/apps/android/identity/res .
mkdir res/drawable-nodpi
cp /src/apps/vault/apps/web/public/icon-512.png res/drawable-nodpi/drawer_mark.png
"$tools/aapt2" compile --dir res -o res.zip
"$tools/aapt2" link -I "$ANDROID_HOME/platforms/android-36/android.jar" \
  --manifest /src/apps/vault/apps/android/identity/AndroidManifest.xml -o identity.apk res.zip
"$tools/aapt2" dump badging identity.apk > badging
grep "package: name='com.shwhat.kartotek'" badging
grep "application-label:'Kartotek TCG'" badging
grep 'application-debuggable' badging
"$tools/aapt2" dump resources identity.apk > resources
grep 'mipmap/launcher' resources
grep 'drawable/splash' resources
# Framework attribute windowSplashScreenAnimatedIcon in the compiled API 36 table.
grep '0x0101062d=@mipmap/launcher' resources
