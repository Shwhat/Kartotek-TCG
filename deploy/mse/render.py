"""Local export for a single card or a verification batch. Never evaluate client scripts."""
import base64
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
import shutil
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from PIL import Image, ImageDraw

PACK = Path("/data/mse/pack")
DATA = PACK / "data"
Image.MAX_IMAGE_PIXELS = 25_000_000


def attribute(source, key):
    match = re.search("^" + re.escape(key) + r":[ \t]*(.*)$", source, re.MULTILINE)
    return match[1].strip() if match else ""


def options(body):
    """Offer only enumerated choices declared directly by the installed package."""
    result = {}
    for block in re.split(r"^styling field:[ \t]*$", body, flags=re.M)[1:]:
        section = re.split(r"^[^\s#]", block, maxsplit=1, flags=re.M)[0]
        name = attribute(section, "\tname")
        kind = attribute(section, "\ttype")
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9 ()_-]{0,70}", name) or name == "constructor":
            continue
        choices = []
        if kind == "boolean":
            choices = ["yes", "no"]
        elif kind == "choice":
            choices = re.findall(r"^\tchoice:[ \t]*([^\n\r{}]{1,100})$", section, re.M)
        if choices:
            result[name] = list(dict.fromkeys(v.strip() for v in choices if v.strip()))[:80]
    return result


def inventory(data):
    result = {}
    for path in sorted(data.glob("magic-*.mse-style/style")):
        package = path.parent.name
        if not re.fullmatch(r"magic-[a-zA-Z0-9_-]+\.mse-style", package):
            continue
        body = path.read_text(encoding="utf-8-sig", errors="replace")
        result[package] = dict(options=options(body), name=attribute(body, "short name") or package,
                               version=attribute(body, "version"),
                               group=attribute(body, "installer group"),
                               width=attribute(body, "card width"), height=attribute(body, "card height"))
    return result


def text(value):
    # User text stays inside a single indented MSE value, including continuation lines.
    if not isinstance(value, str) or len(value) > 16000:
        raise ValueError("Invalid field")
    value = re.sub(r"[\x00-\x09\x0b-\x1f\x7f\u0085\u2028\u2029]", " ", value.replace("\r\n", "\n"))
    return value.replace("<", "‹").replace(">", "›").strip()


def field(name, value, indent=1):
    if not value:
        return ""
    tab = "\t" * indent
    if "\n" in value:
        return tab + name + ":\n" + "".join(tab + "\t" + line + "\n" for line in value.split("\n"))
    return tab + name + ": " + value + "\n"


def rules(value):
    return re.sub(r"\{([A-Za-z0-9/+-]{1,8})\}", r"<sym>\1</sym>", text(value))


def art(image):
    if not isinstance(image, str) or not image.startswith("data:image/"):
        raise ValueError("Bad illustration")
    raw = base64.b64decode(image.partition(",")[2], validate=True)
    with Image.open(BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as source:
        if source.width * source.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError("Oversized illustration")
        buf = BytesIO()
        source.convert("RGB").save(buf, "PNG")
        return buf.getvalue()


def write_set(target, job, styles):
    package = job["style"]
    style = styles[package]
    name = package.removeprefix("magic-").removesuffix(".mse-style")
    body = "mse version: 2.6.0\ngame: magic\n"
    body += field("game version", attribute((DATA / "magic.mse-game/game").read_text(encoding="utf-8-sig"), "version"), 0)
    body += field("stylesheet", name, 0) + field("stylesheet version", style["version"], 0)
    body += "set info:\n" + field("title", text(job.get("setName", "")) or "Kartotek")
    body += field("set code", text(job.get("setCode", "")).upper())
    body += "card:\n" + field("rarity", "mythic rare" if job.get("rarity") == "mythic" else text(job.get("rarity", "common")))
    body += field("illustrator", text(job.get("artist", ""))) + field("custom card number", text(job.get("number", "")))
    settings = job.get("options", {})
    if settings:
        body += "\thas styling: true\n\tstyling data:\n"
        for key, choice in settings.items():
            if choice not in style["options"].get(key, []):
                raise ValueError("Unknown template option")
            body += field(key, choice, 2)
    files = {}
    for side, suffix in (("face", ""), ("second", " 2")):
        face = job.get(side)
        if not face:
            continue
        types = re.split(r"\s+(?:—|–|--|-)\s+", text(face.get("typeLine", "")), maxsplit=1)
        for source, dest in (("name", "name"), ("nickname", "alias"), ("power", "power"),
                             ("toughness", "toughness"), ("loyalty", "loyalty")):
            body += field(dest + suffix, text(face.get(source, "")))
        body += field("super type" + suffix, types[0])
        if len(types) > 1:
            body += field("sub type" + suffix, types[1])
        cost = re.sub(r"[{}\s]", "", text(face.get("manaCost", "")))
        body += field("casting cost" + suffix, cost)
        lines = rules(face.get("rulesText", ""))
        body += field("rule text" + suffix, lines)
        # The M15 and other multipart layouts use individual ability fields.
        if not suffix and ("planeswalker" in package.lower() or "saga" in package.lower()
                           or face.get("kind") in ("saga", "planeswalker")):
            for index, line in enumerate(lines.splitlines()[:6], 1):
                match = re.match(r"^([+−-]?(?:[0-9]+|X)):\s*(.*)$", line)
                if match:
                    body += field(f"loyalty cost {index}", match[1].replace("−", "-"))
                    line = match[2]
                else:
                    line = re.sub(r"^[IVX]+(?:, *[IVX]+)*:\s*", "", line)
                body += field(f"level {index} text", line)
        body += field("flavor text" + suffix, rules(face.get("flavorText", "")))
        if face.get("art"):
            filename = side + ".png"
            files[filename] = art(face["art"])
            body += field("image" + suffix, filename)
    with ZipFile(target, "w") as archive:
        archive.writestr("set", body.encode("utf-8-sig"))
        for filename, content in files.items():
            archive.writestr(filename, content)


def render(job, styles, check=False):
    # MSE remembers paths to its most recent project and export. Each job uses a
    # temporary project, so never reuse its per-user settings on the next edit.
    users = Path.home() / "wine/drive_c/users"
    for settings in users.glob("*/AppData/*/*/mse.config"):
        settings.unlink()

    with TemporaryDirectory() as folder:
        root = Path(folder)
        write_set(root / "card.mse-set", job, styles)
        # Wine child processes can keep a pipe open after the exporter has exited.
        # Wait for the exporter itself and keep diagnostics only for synthetic tests.
        with (root / "diagnostics").open("w+b") as log:
            run = subprocess.run(["wine", str(PACK / "mse.exe"), "--export-images", "card.mse-set", "result.png"],
                                 cwd=root, stdin=subprocess.DEVNULL, stdout=log if check else subprocess.DEVNULL,
                                 stderr=subprocess.STDOUT, timeout=45)
            result = root / "result.png"
            if check and (run.returncode or not result.exists()):
                log.seek(0)
                print(log.read().decode(errors="replace")[-1200:], flush=True)
        if run.returncode or not result.is_file():
            raise ValueError("MSE did not return an image")
        with Image.open(result, formats=["PNG"]) as picture:
            if picture.width * picture.height > Image.MAX_IMAGE_PIXELS or not picture.getbbox():
                raise ValueError("Empty or oversized image")
            picture.load()
            size = picture.size
        return result.read_bytes(), size


def check_all(styles):
    if len(styles) != 370:
        raise ValueError("Expected all 370 templates")
    if "--shard" in sys.argv:
        index = sys.argv.index("--shard")
        shard, count = map(int, sys.argv[index + 1:index + 3])
        if not 0 <= shard < count:
            raise ValueError("Invalid test shard")
        styles = dict(list(styles.items())[shard::count])
    sample = Image.new("RGB", (500, 340), "#206988")
    ImageDraw.Draw(sample).ellipse((45, 35, 305, 295), fill="#ddd495")
    buf = BytesIO()
    sample.save(buf, "PNG")
    image = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    face = dict(name="Dawn", typeLine="Creature — Bird", manaCost="{1}{W}", power="2", toughness="1",
                rulesText="Flying\n{T}: Draw a card.", art=image)
    failures = []
    prints = set()
    for index, (package, style) in enumerate(styles.items()):
        try:
            data, size = render(dict(style=package, face=face, second=dict(face, name="Dusk"),
                                     setCode="ABC", number="17", rarity="rare", artist="Sample"), styles, True)
            digest = hashlib.sha256(data).hexdigest()[:12]
            prints.add(digest)
            print(index + 1, package, size, digest)
        except Exception as error:
            if isinstance(error, subprocess.TimeoutExpired):
                print((error.stdout or b"")[-500:])
            print("FAIL", package, error)
            failures.append(package)
            if len(failures) >= 3 and not prints:
                break
    print("Styles:", len(styles), "Distinct pictures:", len(prints), "Failures:", failures)
    if failures or len(prints) != len(styles):
        sys.exit(1)


if __name__ == "__main__":
    # A burst of edits uses one private display and a fresh temporary prefix.
    subprocess.run(["wineserver", "-p300"], check=True)
    try:
        subprocess.run(["wine", "wineboot.exe", "-i"], stdin=subprocess.DEVNULL,
                       stdout=subprocess.DEVNULL, check=True, timeout=55)
        catalog = json.loads((PACK / "styles.json").read_bytes())
        if "--check" in sys.argv:
            check_all(catalog)
        elif "--session" in sys.argv:
            for line in sys.stdin.buffer:
                try:
                    picture, _ = render(json.loads(line), catalog)
                    if len(picture) > 6 * 1024 * 1024:
                        raise ValueError("Oversize picture")
                    print(base64.b64encode(picture).decode(), flush=True)
                except Exception as error:
                    print(type(error).__name__, file=sys.stderr)
                    print("", flush=True)
        else:
            picture, _ = render(json.load(sys.stdin), catalog)
            sys.stdout.buffer.write(picture)
    finally:
        subprocess.run(["wineserver", "-k"], check=False, timeout=10)
        subprocess.run(["wineserver", "-w"], check=True, timeout=10)
        home = Path.home()
        if home.parent == PACK.parent / "work" and home.name.startswith("session-"):
            shutil.rmtree(home, ignore_errors=True)
