#!/usr/bin/env bash
# Runs scripts/android-sign.sh with the real Android tools and throwaway keys. Give a built APK; it is not changed.
# Two builds signed with one key must carry the same signature, and a different key must be refused.
set -euo pipefail
apk="${1:?Give the APK}"
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK root}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export ANDROID_SIGNING_PASSWORD=throwaway ANDROID_SIGNING_CERTIFICATE="$work/fingerprint"
for name in one two; do
  openssl req -x509 -newkey rsa:4096 -sha256 -nodes -days 2 -subj "/CN=Throwaway $name" -keyout "$work/$name.pem" -out "$work/$name.crt" 2>/dev/null
  openssl pkcs12 -export -name kartotek -inkey "$work/$name.pem" -in "$work/$name.crt" -passout env:ANDROID_SIGNING_PASSWORD -out "$work/$name.p12"
done
openssl x509 -in "$work/one.crt" -outform DER | sha256sum | cut -d ' ' -f 1 > "$work/fingerprint"
cp "$apk" "$work/first.apk"
cp "$apk" "$work/second.apk"
ANDROID_SIGNING_KEY="$(base64 -w0 "$work/one.p12")"
export ANDROID_SIGNING_KEY
bash scripts/android-sign.sh check
for build in first second; do
  bash scripts/android-sign.sh sign "$work/$build.apk"
  "$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs "$work/$build.apk" | grep 'certificate SHA-256' | tee "$work/$build.txt"
done
grep -qF "$(cat "$work/fingerprint")" "$work/first.txt"
cmp "$work/first.txt" "$work/second.txt"
unzip -tq "$work/first.apk"
ANDROID_SIGNING_KEY="$(base64 -w0 "$work/two.p12")"
if bash scripts/android-sign.sh sign "$work/second.apk"; then echo "A different key was accepted." >&2; exit 1; fi
echo "Release signing works."
