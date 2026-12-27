#!/usr/bin/env python3
"""Materialize only the approved, exact Fontsource WOFFs; no source checkout, scripts or publishing."""
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "apps/vault/forge/assets/fonts"
with (ROOT / "docs/forge-dependency-integrity.tsv").open() as stream:
    inv = {r["path"]: r for r in csv.DictReader(stream, delimiter="\t")}

def verify(name, data):
    row = inv["assets/fonts/" + name]
    digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
    if digest != row["blob_sha"] or len(data) != int(row["bytes"]):
        raise ValueError("Font integrity mismatch: " + name)

def member(archive, name):
    entry = archive.getmember(name)
    if not entry.isfile() or entry.size > 2_000_000:
        raise ValueError("Invalid package member: " + name)
    return archive.extractfile(entry).read()

def main():
    catalog_bytes = (OUT / "fonts.json").read_bytes()
    verify("fonts.json", catalog_bytes)
    catalog = json.loads(catalog_bytes)
    assert len(catalog) == 33 and len({f["id"] for f in catalog}) == 33
    verified = {}
    with tempfile.TemporaryDirectory(prefix="forge-fonts-") as tmp:
        for f in catalog:
            name, version = f["id"], f["version"]
            assert re.fullmatch(r"[a-z0-9-]+", name) and re.fullmatch(r"\d+\.\d+\.\d+", version)
            assert f["license"] == "OFL-1.1"
            spec = "@fontsource/" + name + "@" + version
            result = subprocess.check_output(["npm", "pack", spec, "--ignore-scripts", "--json", "--registry=https://registry.npmjs.org"], cwd=tmp, text=True)
            package = json.loads(result)[0]
            assert package["name"] == "@fontsource/" + name and package["version"] == version
            tgz = Path(tmp) / Path(package["filename"]).name
            with tarfile.open(tgz, "r:gz") as archive:
                meta = json.loads(member(archive, "package/package.json"))
                assert meta["name"] == "@fontsource/" + name and meta["version"] == version and meta["license"] == "OFL-1.1"
                license_bytes = member(archive, "package/LICENSE")
                verify(name + "/LICENSE", license_bytes)
                assert license_bytes == (OUT / name / "LICENSE").read_bytes()
                for key, file in f["files"].items():
                    assert key in {"400", "700", "400i", "700i"} and file == key + ".woff"
                    style = "italic" if key.endswith("i") else "normal"
                    src = "package/files/" + name + "-latin-" + key[:3] + "-" + style + ".woff"
                    if key == "400" and src not in archive.getnames():
                        matches = sorted(n for n in archive.getnames() if re.fullmatch(r"package/files/" + re.escape(name) + r"-latin-\d+-normal\.woff", n))
                        src = matches[0]
                    data = member(archive, src)
                    assert data.startswith(b"wOFF")
                    verify(name + "/" + file, data)
                    verified[name + "/" + file] = data
            print(spec + ": exact WOFF and license identities; " + package["integrity"], flush=True)
            tgz.unlink()
    expected = {p.removeprefix("assets/fonts/") for p in inv if p.startswith("assets/fonts/") and p.endswith(".woff")}
    assert set(verified) == expected
    for name, data in verified.items():
        target = OUT / name
        assert not target.is_symlink() and not target.parent.is_symlink()
        if target.exists():
            assert target.read_bytes() == data
        else:
            target.write_bytes(data)
    print(f"Verified and materialized {len(verified)} original WOFFs, 33 exact OFL notices")

if __name__ == "__main__":
    main()
