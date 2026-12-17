#!/usr/bin/env python3
"""Compare committed Forge files with the approved source inventory; optionally overlay only exact originals."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
FORGE = ROOT / "apps" / "forge"
MANIFEST = ROOT / "docs" / "forge-build-import.json"
DOCS = {"README.md", "DRAWING-LABEL-IMPORT.md", "IMPORT-PROVENANCE.md", "PRESET-PROJECT-IMPORT.md", "BUILD-VERIFICATION.md"}

def blob(path):
    data = path.read_bytes()
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--baseline", type=Path)
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text())
    with (ROOT / manifest["source_inventory"]).open() as f:
        inventory = {row["path"]: row for row in csv.DictReader(f, delimiter="\t")}
    expected = {row["path"]: row for row in manifest["files"]}
    assert len(expected) == len(manifest["files"]), "duplicate manifest entries"
    tracked = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z", "apps/forge"], text=True).split("\0")
    actual = {p.removeprefix("apps/forge/") for p in tracked if p} - DOCS
    # First-party integration code is verified separately and never copied into the source overlay.
    workspace = json.loads((ROOT / "docs" / "forge-workspace.json").read_text())
    assert set(workspace) == {"bridge.js", "workspace.ts", "workspace.test.mjs"}
    assert set(workspace).isdisjoint(inventory) and set(workspace) <= actual
    for path, digest in workspace.items():
        target = FORGE / path
        assert target.is_file() and not target.is_symlink() and blob(target) == digest, path
    actual -= set(workspace)
    assert actual == set(expected), f"unrecorded or missing Forge paths: {sorted(actual ^ set(expected))}"
    if args.baseline:
        baseline = args.baseline.resolve()
        assert baseline != ROOT and ROOT not in baseline.parents, "baseline must be outside target checkout"
        revision = subprocess.check_output(["git", "-C", str(baseline), "rev-parse", "HEAD"], text=True).strip()
        assert revision == manifest["source_commit"], "unexpected source revision"
    for path, entry in sorted(expected.items()):
        sha = entry["sha"]
        target_sha = entry.get("target_sha", sha)
        if target_sha != sha:
            allowed = {"main.go":"secure-upload-default-and-svg-csp","uploads.go":"geometry-svg-validation-and-owner-deletion","library.go":"provider-origin-and-archive-budget","server_test.go":"preserve-collaborative-fixture-add-security-regressions","ui/js/dialogs.js":"escape-dynamic-fields-and-owner-delete-control","ui/js/labels.js":"escape-saved-label-ids","ui/js/sets.js":"escape-provider-year","ui/js/about.js":"safe-markdown-links","ui/js/rows.js":"escape-item-label","web/login.html":"explicit-post-login-fallback"}
            assert path in allowed and entry.get("remediation") == allowed[path], f"unapproved remediation: {path}"
        row = inventory[path]
        assert sha == row["blob_sha"], f"inventory mismatch: {path}"
        assert not row["triage_disposition"].startswith("exclude-"), f"excluded file: {path}"
        target = FORGE / path
        assert target.is_file() and not target.is_symlink() and blob(target) == target_sha, f"target mismatch: {path}"
        if args.baseline:
            original = baseline / path
            assert original.is_file() and not original.is_symlink() and blob(original) == sha, f"original mismatch: {path}"
            if target_sha != sha and path == "web/login.html":
                before = b'<form class="card" id="f" autocomplete="on">'
                after = b'<form class="card" id="f" autocomplete="on" method="post" action="/login">'
                original_bytes = original.read_bytes()
                assert original_bytes.count(before) == 1 and original_bytes.replace(before, after, 1) == target.read_bytes(), "login fallback differs beyond approved remediation"
            if path == "server_test.go" and target_sha != sha:
                before = original.read_bytes()
                after = target.read_bytes()
                anchor = b"cfg := config{Data: t.TempDir(), Signup: signup,"
                changed = b"// Original collaborative suite explicitly opts into trusted shared deletion.\n\tcfg := config{Data: t.TempDir(), Signup: signup, SharedUploadDeletion: true,"
                assert before.count(anchor) == 1 and after.startswith(before.replace(anchor, changed, 1)), "original Go assertions changed"
            shutil.copyfile(target, original)
            assert blob(original) == target_sha
    print(f"Imported inventory entries: {len(expected)} / {len(inventory)}; exact: {sum(e.get('target_sha', e['sha']) == e['sha'] for e in expected.values())}; remediated: {sum(e.get('target_sha', e['sha']) != e['sha'] for e in expected.values())} (not feature completion)")
    remaining = [row for path, row in inventory.items() if path not in expected]
    for disposition in sorted({row["triage_disposition"] for row in remaining}):
        group = [row for row in remaining if row["triage_disposition"] == disposition]
        print(f"{disposition}: {len(group)} not imported")
    for path in (FORGE / "ui/manifest.txt").read_text().splitlines():
        path = path.strip()
        if path and not path.startswith("#") and not (FORGE / "ui" / path).is_file():
            print(f"Missing committed browser dependency: ui/{path}")
    print("Mode: source-equivalent overlay; held assets remain only in disposable source checkout" if args.baseline else "Mode: committed target identity only")

if __name__ == "__main__":
    main()
