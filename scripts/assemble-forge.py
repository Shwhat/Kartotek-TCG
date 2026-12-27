"""Assemble the reviewed Forge sources without logos or card art for local verification."""
from pathlib import Path
import json
import runpy
import shutil
import tempfile

root = Path(__file__).resolve().parents[1] / "apps" / "vault" / "forge"
# Keep the import checkout pristine. The original assembler reads ui/ and
# assets/Cardbacks relative to itself, so stage only those reviewed inputs.
with tempfile.TemporaryDirectory() as temp:
    stage = Path(temp)
    shutil.copytree(root / "ui", stage / "ui", ignore=shutil.ignore_patterns("brand-data.js"))
    (stage / "assets" / "Cardbacks").mkdir(parents=True)
    (stage / "tools").mkdir()
    assembler = stage / "tools" / "assemble.py"
    shutil.copyfile(root / "tools" / "assemble.py", assembler)
    neutral = {
        "name": "Forge", "workspace": "Forge", "tagline": "Synthetic fixture",
        "colors": {"obsidian": "#101D2B", "teal": "#83DFCA", "gold": "#F1BE72",
                   "blue": "#9CB9EF", "white": "#F4FAF9"},
        "icon": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
        "symbols": {}
    }
    (stage / "ui" / "js" / "brand-data.js").write_text(
        "const BRAND = " + json.dumps(neutral) + ";", encoding="utf-8")
    page = runpy.run_path(str(assembler))["assemble"]()
    (root / "build").mkdir(exist_ok=True)
    (root / "build" / "toplabel.html").write_text(page, encoding="utf-8")
