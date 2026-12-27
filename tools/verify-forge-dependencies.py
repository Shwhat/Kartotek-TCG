#!/usr/bin/env python3
"""Verify the bundled Forge dependencies against their recorded identities."""
import csv
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
FORGE = ROOT / "apps" / "vault" / "forge"
INVENTORY = ROOT / "docs" / "forge-dependency-integrity.tsv"
DEPENDENCY_PREFIXES = ("assets/fonts/", "ui/vendor/")
GENERATED = {"ui/vendor/manifold.js"}


def blob(path):
    return subprocess.check_output(
        ["git", "hash-object", "--", str(path.resolve())], cwd=path.parent, text=True
    ).strip()


def main():
    with INVENTORY.open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter="\t"))
    expected = {row["path"]: row for row in rows}
    if len(expected) != len(rows) or any(not path.startswith(DEPENDENCY_PREFIXES) for path in expected):
        raise ValueError("Invalid dependency inventory")
    expected_tracked = set(expected) - GENERATED
    tracked = subprocess.check_output(
        ["git", "-C", str(ROOT), "ls-files", "-z", "apps/vault/forge"], text=True
    ).split("\0")
    actual = {p.removeprefix("apps/vault/forge/") for p in tracked if p}
    actual_dependencies = {path for path in actual if path.startswith(DEPENDENCY_PREFIXES)}
    if actual_dependencies != expected_tracked:
        raise ValueError(f"Unrecorded or missing dependencies: {sorted(actual_dependencies ^ expected_tracked)}")
    for path in sorted(expected_tracked):
        target = FORGE / path
        if not target.is_file() or target.is_symlink() or blob(target) != expected[path]["blob_sha"]:
            raise ValueError(f"Dependency mismatch: {path}")
    print(f"Verified {len(expected_tracked)} bundled dependency files")
    for path in (FORGE / "ui/manifest.txt").read_text(encoding="utf-8").splitlines():
        path = path.strip()
        if path and not path.startswith("#") and not (FORGE / "ui" / path).is_file():
            print(f"Missing committed browser dependency: ui/{path}")


if __name__ == "__main__":
    main()
