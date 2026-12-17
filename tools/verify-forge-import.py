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
    expected = {row["path"]: row["sha"] for row in manifest["files"]}
    assert len(expected) == len(manifest["files"]), "duplicate manifest entries"
    tracked = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z", "apps/forge"], text=True).split("\0")
    actual = {p.removeprefix("apps/forge/") for p in tracked if p} - DOCS
    assert actual == set(expected), f"unrecorded or missing Forge paths: {sorted(actual ^ set(expected))}"
    if args.baseline:
        baseline = args.baseline.resolve()
        assert baseline != ROOT and ROOT not in baseline.parents, "baseline must be outside target checkout"
        revision = subprocess.check_output(["git", "-C", str(baseline), "rev-parse", "HEAD"], text=True).strip()
        assert revision == manifest["source_commit"], "unexpected source revision"
    for path, sha in sorted(expected.items()):
        row = inventory[path]
        assert sha == row["blob_sha"], f"inventory mismatch: {path}"
        assert not row["triage_disposition"].startswith("exclude-"), f"excluded file: {path}"
        target = FORGE / path
        assert target.is_file() and not target.is_symlink() and blob(target) == sha, f"target mismatch: {path}"
        if args.baseline:
            original = baseline / path
            assert original.is_file() and not original.is_symlink() and blob(original) == sha, f"original mismatch: {path}"
            shutil.copyfile(target, original)
            assert blob(original) == sha
    print(f"Exact imported blobs: {len(expected)} / {len(inventory)} source inventory entries (not a feature completion percentage)")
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
