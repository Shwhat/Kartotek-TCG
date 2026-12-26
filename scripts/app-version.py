"""Print the version of this checkout, such as 0.65.12. Nobody types the last number.

apps/vault/package.json holds MAJOR.MINOR.0. The last number counts the merges on main since that line was set, so every
merge has its own version and the same commit always gives the same one. On a pull request it is the number the merge would get.
"""
from pathlib import Path
from subprocess import run
import json
import re
import sys

FILE = "apps/vault/package.json"
root = Path(__file__).resolve().parents[1]


def git(*command):
    return run(["git", *command], cwd=root, check=True, capture_output=True, text=True).stdout.strip()


def app_version():
    base = json.loads((root / FILE).read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.0", base):
        raise ValueError(f"{FILE} must hold MAJOR.MINOR.0, not {base}. The last number is counted.")
    if git("rev-parse", "--is-shallow-repository") == "true":
        raise ValueError("The version needs the full history. Check out with fetch-depth: 0.")
    # --first-parent follows main itself, so commits inside a merged branch do not count.
    start = git("log", "-1", "--first-parent", "-m", "--format=%H", '-G^ *[{]? *"version":', "--", FILE)
    if not start:
        raise ValueError(f"The version in {FILE} is not committed yet.")
    count = git("rev-list", "--first-parent", "--count", f"{start}..HEAD")
    return base[:-1] + count


if __name__ == "__main__":
    try:
        print(app_version())
    except ValueError as error:
        sys.exit(str(error))
