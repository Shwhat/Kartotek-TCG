"""Acquire one fixed upstream revision, build the shared picker, then publish atomically."""
import base64
from io import BytesIO
import json
import os
from pathlib import Path
import shutil
import subprocess

from PIL import Image
from render import PACK, inventory, attribute

UPSTREAM = "https://github.com/MagicSetEditorPacks/Full-Magic-Pack.git"
REVISION = "3bea27c52485bc697ba0d8441e83f4ab98f10bab"


def preview(folder):
    body = (folder / "style").read_text(encoding="utf-8-sig", errors="replace")
    icon = attribute(body, "icon")
    for name in (icon, "card-sample.png"):
        if not name or Path(name).name != name:
            continue
        try:
            with Image.open(folder / name, formats=["PNG", "JPEG"]) as picture:
                picture.thumbnail((54, 72))
                output = BytesIO()
                picture.convert("RGBA").save(output, format="PNG")
                return "data:image/png;base64," + base64.b64encode(output.getvalue()).decode()
        except (OSError, ValueError):
            continue
    return ""


def install():
    os.umask(0o077)
    PACK.parent.mkdir(exist_ok=True)
    if PACK.exists():
        if (PACK / "revision").read_text() == REVISION:
            return
        raise RuntimeError("Unexpected template version")
    stage = PACK.parent / "incoming"
    if stage.exists():
        shutil.rmtree(stage)
    stage.mkdir()

    def git(*args):
        return subprocess.check_output(["git", "-c", "fetch.fsckObjects=true", *args], cwd=stage,
                                       stdin=subprocess.DEVNULL, text=True).strip()

    try:
        git("init", "-q")
        git("fetch", "-q", "--depth=1", "--no-tags", UPSTREAM, REVISION)
        if git("rev-parse", "FETCH_HEAD") != REVISION:
            raise ValueError("Unexpected pack revision")
        git("checkout", "-q", "--detach", REVISION)
        shutil.rmtree(stage / ".git")
        if any(p.is_symlink() for p in stage.rglob("*")):
            raise ValueError("Unexpected link in template pack")
        if not (stage / "mse.exe").is_file() or not (stage / "data/magic.mse-game/game").is_file():
            raise ValueError("Incomplete template pack")
        styles = inventory(stage / "data")
        if len(styles) != 370:
            raise ValueError("Incomplete template list")
        for name, style in styles.items():
            style["preview"] = preview(stage / "data" / name)
        if not all(s["preview"] for s in styles.values()):
            raise ValueError("Missing template preview")
        print("Shared previews:", len(styles), flush=True)
        (stage / "styles.json").write_text(json.dumps(styles))
        (stage / "revision").write_text(REVISION)
        stage.rename(PACK)
    finally:
        if stage.exists():
            shutil.rmtree(stage)


if __name__ == "__main__":
    install()
