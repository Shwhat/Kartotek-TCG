#!/usr/bin/env python3
"""Collect exact Debian source packages and Node source for a distributable image.

The binary/source inventory comes from dpkg-query inside the actual candidate.
A snapshot source version must have exactly one matching .dsc; every listed
archive must match its SHA-256 and size as well as snapshot's content hash.
No unversioned substitute or missing source is accepted.
"""
import argparse
import concurrent.futures
import hashlib
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

SNAP = "https://snapshot.debian.org"
NODE_VERSION = "24.24.0"
NODE_SHA256 = "8ee4652b61182ed3770d20d2d2e3ac9cdab571328ebd3f0289359ae2392fbbdd"
NODE_RECIPE = "b2c4882ec26580c99b471818debd76e04aac40d7"


def request(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={
        "User-Agent": "Kartotek-TCG-corresponding-source/1.0"}), timeout=90)


def retry(fn):
    for attempt in range(4):
        try:
            return fn()
        except (OSError, ValueError) as exc:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)
    raise AssertionError("unreachable")


def metadata(url):
    def read():
        with request(url) as response:
            return json.load(response)
    return retry(read)


def download(url, path, expected, algorithm="sha256", size=None):
    def fetch():
        digest = hashlib.new(algorithm)
        total = 0
        with request(url) as response, path.open("wb") as output:
            while block := response.read(1024 * 1024):
                digest.update(block)
                output.write(block)
                total += len(block)
        if digest.hexdigest() != expected or (size is not None and total != size):
            raise ValueError(f"Integrity mismatch: {url}")
    retry(fetch)


def parse_dsc(data, package, version):
    if not re.search(rf"^Source: {re.escape(package)}\s*$", data, re.M):
        raise ValueError(f"Unexpected source: {package}")
    if not re.search(rf"^Version: {re.escape(version)}\s*$", data, re.M):
        raise ValueError(f"Unexpected version: {package} {version}")
    section = re.search(r"^Checksums-Sha256:\s*\n((?: [^\n]+\n)+)", data, re.M)
    if not section:
        raise ValueError(f"No SHA256 in {package} dsc")
    results = {}
    for line in section[1].splitlines():
        sha, size, name = line.split()
        if not re.fullmatch(r"[a-f0-9]{64}", sha) or not re.fullmatch(r"[A-Za-z0-9.+~_-]+", name):
            raise ValueError("Invalid source checksum entry")
        if name in results:
            raise ValueError("Duplicate source filename")
        results[name] = (sha, int(size))
    return results


def collect(package, version, root):
    quote = lambda value: urllib.parse.quote(value, safe="")
    files = metadata(f"{SNAP}/mr/package/{quote(package)}/{quote(version)}/srcfiles")["result"]
    # The version endpoint enumerates hashes of the actual Debian source files.
    # Determine filenames via the content-addressed snapshot metadata.
    names = {}
    for entry in files:
        h = entry["hash"]
        if not re.fullmatch(r"[a-f0-9]{40}", h):
            raise ValueError("Invalid snapshot hash")
        info = metadata(f"{SNAP}/mr/file/{h}/info")["result"]
        for item in info:
            if item["archive_name"] not in ("debian", "debian-security", "debian-archive"):
                continue
            name = item["name"]
            if not re.fullmatch(r"[A-Za-z0-9.+~_-]+", name):
                continue
            if name in names and names[name] != h:
                raise ValueError(f"Ambiguous source file {name}")
            names[name] = h
    dscs = [name for name in names if name.endswith(".dsc")]
    if len(dscs) != 1:
        raise ValueError(f"Expected one .dsc for {package} {version}: {dscs}")
    directory = root / "debian" / package / version.replace(":", "_")
    directory.mkdir(parents=True, exist_ok=True)
    dsc = directory / dscs[0]
    download(f"{SNAP}/file/{names[dsc.name]}", dsc, names[dsc.name], "sha1")
    checksums = parse_dsc(dsc.read_text(encoding="utf-8"), package, version)
    for name, (sha, size) in checksums.items():
        if name not in names:
            raise ValueError(f"Snapshot missing {name}")
        dest = directory / name
        download(f"{SNAP}/file/{names[name]}", dest, sha, size=size)
    print(f"Verified source {package} {version}: {len(checksums)} archives", flush=True)


def inventory(path):
    packages = set()
    for line in path.read_text().splitlines():
        _, _, package, version = line.split("\t")
        if not re.fullmatch(r"[a-z0-9][a-z0-9+.-]+", package) or not re.fullmatch(r"[a-zA-Z0-9.+~:_-]+", version):
            raise ValueError(f"Invalid dpkg source record: {line}")
        packages.add((package, version))
    if not packages:
        raise ValueError("Empty Debian package inventory")
    return sorted(packages)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("inventory", type=pathlib.Path)
    p.add_argument("output", type=pathlib.Path)
    p.add_argument("--node-version", required=True)
    args = p.parse_args()
    if args.node_version != NODE_VERSION:
        raise ValueError("Node version changed: re-review pinned source and recipe")
    root = args.output
    root.mkdir(parents=True, exist_ok=False)
    expected = inventory(args.inventory)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(lambda pv: collect(*pv, root), expected))
    # PDF.js 6.5.438 ships the unmodified GPLv2 Liberation Sans 1.07.4
    # fonts. Debian retains the exact upstream source tarball with SFDs.
    font = ("fonts-liberation", "1:1.07.4-11")
    if font not in expected:
        collect(*font, root)
    original = root / "debian/fonts-liberation/1_1.07.4-11/fonts-liberation_1.07.4.orig.tar.gz"
    with original.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != "ad98b7498dc2992f7f0868f79b65ce4a720a3acdb63ab3f1f1cb6881117a5406":
            raise ValueError("Liberation 1.07.4 upstream source changed")
    node = root / "node"
    node.mkdir()
    name = f"node-v{NODE_VERSION}.tar.xz"
    download(f"https://nodejs.org/dist/v{NODE_VERSION}/{name}", node / name, NODE_SHA256)
    (root / "README.txt").write_text(
        "Corresponding source archives for the Debian packages and Node runtime in this image.\n"
        "Debian .dsc files include checksums, original source and Debian packaging/patches.\n"
        f"Node upstream source: https://nodejs.org/dist/v{NODE_VERSION}/\n"
        f"Node image recipe: https://github.com/nodejs/docker-node/tree/{NODE_RECIPE}/24/bookworm-slim\n"
        "Yarn 1.22.22 (MIT) source: https://github.com/yarnpkg/yarn/tree/v1.22.22\n"
        "Debian sources: https://snapshot.debian.org/ (exact source versions from dpkg).\n"
    )
    (root / "PDF-Liberation-source.txt").write_text(
        "PDF.js 6.5.438 ships unmodified Liberation Sans 1.07.4 (GPLv2 with font exception).\n"
        "The verified upstream 1.07.4 original archive, including SFD files and build scripts, is in debian/fonts-liberation/1_1.07.4-11/.\n"
        "Upstream evidence: https://github.com/mozilla/pdf.js/blob/v6.5.438/external/standard_fonts/README.md\n"
    )
    (root / "debian-packages.tsv").write_bytes(args.inventory.read_bytes())
    manifest = []
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        with path.open("rb") as stream:
            sha = hashlib.file_digest(stream, "sha256").hexdigest()
        manifest.append(f"{sha}  {path.relative_to(root).as_posix()}")
    (root / "SHA256SUMS").write_text("\n".join(manifest) + "\n")
    print(f"Verified {len(expected)} exact Debian source packages plus Node {NODE_VERSION}")


if __name__ == "__main__":
    main()
