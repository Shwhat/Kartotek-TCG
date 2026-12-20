"""Fail a distribution candidate on missing notices or unreviewed dependencies; no registry writes."""
import hashlib
import json
from pathlib import Path
import sys

NATIVE = {
    "Clipper2-LICENSE.txt": "36b7cd93cdfbac762f5be4c6ce276df2ea6305c2",
    "Emscripten-LICENSE.txt": "70cabe388d27da221bd769c50b427a35354f4f1d",
    "Manifold-WASM-LICENSE.txt": "261eeb9e9f8b2b4b0d119366dda99c6fd7d35c64",
    "compiler-rt-LICENSE.txt": "5a79a1b9d5cb0af9a779751f07033e44ca3b14d8",
    "libcxx-LICENSE.txt": "e159d283443f92ac78b964d2bccebe8f95d5d445",
    "libcxxabi-LICENSE.txt": "b75c0441bcd5be32b5a07e2a1ffc7e67b6d99f16",
    "musl-COPYRIGHT.txt": "c1628e9ac84f927fe791124ec172fb61c760bb9b",
}


def verify(root, mode):
    root = root.resolve()
    report = json.loads((root / "report.json").read_text())
    if report["mode"] != mode or not report["packages"]:
        raise ValueError(f"{mode}: missing package inventory")
    if report["issues"]:
        raise ValueError(f"{mode}: unresolved attribution:\n" + "\n".join(report["issues"]))
    seen = set()
    for package in report["packages"]:
        if package["path"] in seen or not package["files"]:
            raise ValueError(f"{mode}: duplicate package or missing notices: {package['path']}")
        seen.add(package["path"])
        for notice in package["files"]:
            path = (root / notice["path"]).resolve()
            if root not in path.parents or hashlib.sha256(path.read_bytes()).hexdigest() != notice["sha256"]:
                raise ValueError(f"{mode}: notice integrity error: {path}")
    if mode == "forge":
        data = json.loads((root / "manifold-attribution.json").read_text())
        if len(data["wasmSHA256"]) != 64 or not data["inputs"]:
            raise ValueError("Missing WASM evidence")
        for name, expected in NATIVE.items():
            data = (root / name).read_bytes()
            actual = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
            if actual != expected:
                raise ValueError(f"Changed native attribution notice: {name}")
    print(f"{mode}: {len(seen)} packages and notice integrity verified")


if __name__ == "__main__":
    # Paths are extracted from the candidate image, not the source checkout.
    browser, native = map(Path, sys.argv[1:])
    for mode in ("web", "forge"):
        verify(browser / mode, mode)
    verify(native / "runtime", "runtime")
    if not (native / "debian-packages.tsv").read_text().strip():
        raise ValueError("Missing Debian package inventory")
