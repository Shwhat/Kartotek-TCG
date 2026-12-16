"""Read-only source snapshot review. Never copies source into the destination."""
import argparse
import csv
import hashlib
import re
import subprocess
from pathlib import Path, PurePosixPath

RULES = {
    "private-key": re.compile(rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----"),
    "github-token": re.compile(rb"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b"),
    "aws-access-key": re.compile(rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    "credential-assignment": re.compile(rb"""(?i)\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)\s*[:=]\s*["'][A-Za-z0-9_./+=-]{20,}["']"""),
}

def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args])

def verify(root, manifest, revision):
    if git(root, "rev-parse", "HEAD").decode().strip() != revision:
        raise ValueError("Source revision mismatch")
    expected = {}
    with manifest.open(newline="", encoding="utf-8") as stream:
        for row in csv.DictReader(stream, delimiter="\t"):
            p = PurePosixPath(row["path"])
            if p.is_absolute() or ".." in p.parts or row["path"] in expected:
                raise ValueError("Unsafe or duplicate manifest path")
            expected[row["path"]] = row
    actual = {}
    for raw in git(root, "ls-tree", "-r", "-z", "HEAD").split(b"\0"):
        if not raw:
            continue
        metadata, path = raw.split(b"\t", 1)
        mode, kind, sha = metadata.decode().split()
        path = path.decode("utf-8")
        if kind != "blob" or mode not in {"100644", "100755"}:
            raise ValueError("Unsupported tracked object or link: " + path)
        actual[path] = (sha, mode)
    if set(actual) != set(expected):
        raise ValueError("Source tree paths differ from manifest")
    counts = {}
    flags = []
    binary = 0
    for path, row in sorted(expected.items()):
        sha, mode = actual[path]
        if sha != row["blob_sha"] or mode != row["mode"]:
            raise ValueError("Blob or mode mismatch: " + path)
        data = git(root, "cat-file", "blob", sha)
        computed = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        if computed != sha or len(data) != int(row["bytes"]):
            raise ValueError("Blob content mismatch: " + path)
        disposition = row["disposition"]
        counts[disposition] = counts.get(disposition, 0) + 1
        if disposition.startswith("exclude-"):
            continue
        if b"\0" in data[:8192]:
            binary += 1
            continue
        for label, pattern in RULES.items():
            for match in pattern.finditer(data):
                flags.append((path, data.count(b"\n", 0, match.start()) + 1, label))
    print("Verified tracked blobs:", len(actual))
    print("Path dispositions:", sorted(counts.items()))
    print("Binary blobs requiring manual review:", binary)
    print("Credential-pattern review candidates:", len(flags))
    for path, line, label in flags:
        print(f"REVIEW {path}:{line} {label} (value redacted)")
    print("No automatic rights, security or import approval. No source copied.")
    if flags:
        raise SystemExit(2)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--source", required=True, type=Path)
    p.add_argument("--manifest", required=True, type=Path)
    p.add_argument("--revision", required=True)
    a = p.parse_args()
    verify(a.source, a.manifest, a.revision)
