"""Fetch exact MPL-covered Rust archives for a distribution image.

The verified upstream SBOM contains the Cargo archive checksums. These are
source packages, not executable build inputs. Nothing is extracted or run.
"""
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.request import urlopen

manifest = json.loads(Path("docs/distribution-notices/canvas-native-review.json").read_text())
out = Path("build/canvas-sources")
out.mkdir(parents=True, exist_ok=True)
for entry in manifest["mplSourceArchives"]:
    name = entry["filename"]
    url = entry["url"]
    if not re.fullmatch(r"[a-zA-Z0-9_.+-]+\.crate", name) or not url.startswith("https://static.crates.io/crates/") or not url.endswith("/" + name):
        raise ValueError("Invalid pinned source archive URL")
    with urlopen(url, timeout=45) as stream:
        data = stream.read(16 * 1024 * 1024)
    if sha256(data).hexdigest() != entry["sha256"]:
        raise ValueError("Canvas source archive checksum mismatch: " + name)
    (out / name).write_bytes(data)
    print("Verified exact MPL source archive", name)
