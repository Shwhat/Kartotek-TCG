#!/usr/bin/env bash
# Used by .github/workflows/android-debug-release.yml, from a full checkout of main.
#   plan             checks the notes and prints the next tag
#   publish FOLDER   checks the built artifact in FOLDER and publishes it as a GitHub pre-release
set -euo pipefail
notes=docs/android-debug-release.md
version="$(python3 -c 'import json; print(json.load(open("apps/vault/package.json"))["version"])')"
last="$(git tag --list 'debug-*' --sort=-creatordate | head -n 1)"
if [ -n "$last" ] && git cat-file -e "$last:$notes" 2>/dev/null && git diff --quiet "$last" HEAD -- "$notes"; then
  echo "Update $notes first: it has not changed since $last." >&2
  exit 1
fi
# The first build of a version is debug-VERSION, then debug-VERSION-2, -3 and so on.
tag="debug-$version"
number=2
while git rev-parse -q --verify "refs/tags/$tag" >/dev/null; do
  tag="debug-$version-$number"
  number=$((number + 1))
done
commit="$(git rev-parse HEAD)"
echo "Next release: $tag from $commit"
case "${1:-}" in
  plan) exit 0 ;;
  publish) folder="${2:?Give the artifact folder}" ;;
  *) echo "Use plan or publish FOLDER" >&2; exit 2 ;;
esac
grep -qx "Source commit: $commit" "$folder/BUILD-INFO.txt" || { echo "The APK was not built from $commit." >&2; exit 1; }
(cd "$folder" && sha256sum --strict --check SHA256SUMS && zip -qr third-party-notices.zip notices)
body="$(mktemp)"
{
  cat "$notes"
  printf '\nBuilt from main at %s in [Actions run %s](%s/%s/actions/runs/%s). `SHA256SUMS` has the checksum of the APK, and `third-party-notices.zip` has the license notices.\n' \
    "${commit:0:7}" "$GITHUB_RUN_ID" "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$GITHUB_RUN_ID"
} > "$body"
gh release create "$tag" --repo "$GITHUB_REPOSITORY" --target "$commit" --prerelease --latest=false \
  --title "Debug build ${tag#debug-}" --notes-file "$body" \
  "$folder/Kartotek-debug.apk" "$folder/SHA256SUMS" "$folder/third-party-notices.zip"
