#!/usr/bin/env bash
# Signs release APKs with the one permanent Kartotek key, so Android installs a new release over the old one.
#   check        checks that the key opens and is the permanent one
#   sign APK     signs APK in place and checks the result
# ANDROID_SIGNING_KEY is the PKCS #12 key file in base64, ANDROID_SIGNING_PASSWORD its password.
# android-signing-certificate.txt holds the public fingerprint of the certificate; never change it for a published app.
set -euo pipefail
: "${ANDROID_SIGNING_KEY:?The ANDROID_SIGNING_KEY secret is missing. See docs/android-build.md.}"
: "${ANDROID_SIGNING_PASSWORD:?The ANDROID_SIGNING_PASSWORD secret is missing. See docs/android-build.md.}"
expected="$(cat "${ANDROID_SIGNING_CERTIFICATE:-scripts/android-signing-certificate.txt}")"
umask 077
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
base64 -d <<< "$ANDROID_SIGNING_KEY" > "$work/key.p12" || { echo "ANDROID_SIGNING_KEY is not complete base64 text." >&2; exit 1; }
openssl pkcs12 -in "$work/key.p12" -passin env:ANDROID_SIGNING_PASSWORD -nokeys -out "$work/cert.pem" 2>/dev/null \
  || { echo "The signing key does not open with ANDROID_SIGNING_PASSWORD." >&2; exit 1; }
actual="$(openssl x509 -in "$work/cert.pem" -outform DER | sha256sum | cut -d ' ' -f 1)"
[ "$actual" = "$expected" ] || { echo "This is not the permanent Kartotek key. Updates would not install over the old app." >&2; exit 1; }
case "${1:-}" in
  check) echo "The permanent signing key is ready."; exit 0 ;;
  sign) apk="${2:?Give the APK}" ;;
  *) echo "Use check or sign APK" >&2; exit 2 ;;
esac
tools="${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK root}/build-tools/36.0.0"
"$tools/apksigner" sign --ks "$work/key.p12" --ks-type PKCS12 --ks-key-alias kartotek \
  --ks-pass env:ANDROID_SIGNING_PASSWORD --out "$work/signed.apk" "$apk"
"$tools/zipalign" -c 4 "$work/signed.apk"
"$tools/apksigner" verify --print-certs "$work/signed.apk" > "$work/certs.txt"
signer="$(sed -n 's/.*certificate SHA-256 digest: //p' "$work/certs.txt" | sort -u)"
[ "$signer" = "$expected" ] || { echo "The signed APK does not carry the permanent certificate." >&2; exit 1; }
cp "$work/signed.apk" "$apk"
echo "Signed with the permanent key."
