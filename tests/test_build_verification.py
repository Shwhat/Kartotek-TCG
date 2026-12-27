import hashlib
from pathlib import Path
import runpy
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]


class VerificationBuildTests(unittest.TestCase):
    def test_build_uses_relocated_inputs_and_copies_named_suites(self):
        with TemporaryDirectory() as directory:
            root = Path(directory) / "repository"
            target = Path(directory) / "workspace"
            root.mkdir()
            target.mkdir()
            script = root / "scripts/build-verification.py"
            script.parent.mkdir()
            shutil.copyfile(ROOT / "scripts/build-verification.py", script)
            files = {
                "apps/vault/package.json": b"old root",
                "apps/vault/apps/server/package.json": b"old server",
                "apps/vault/apps/web/dist/placeholder": b"",
                "apps/vault/forge/build/workspace/placeholder": b"",
                "tests/catalog-integration.mjs": b"catalog",
                "tests/hosted-forge.mjs": b"hosted",
                "tests/android-offline.mjs": b"android",
                "apps/vault/dependencies/package.json": b"new root",
                "apps/vault/dependencies/apps/server/package.json": b"new server",
            }
            for name, contents in files.items():
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(contents)
            dependencies = root / "apps/vault/dependencies"
            checksums = []
            for name in ("package.json", "apps/server/package.json"):
                digest = hashlib.sha256((dependencies / name).read_bytes()).hexdigest()
                checksums.append(f"{digest}  {name}\n")
            (dependencies / "SHA256SUMS").write_bytes("".join(checksums).encode())
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            subprocess.run(["git", "-C", str(root), "config", "core.autocrlf", "false"], check=True)
            subprocess.run(["git", "-C", str(root), "add", "-f", "-A"], check=True)
            run = subprocess.run

            def execute(command, **kwargs):
                if command[0] == "git":
                    return run(command, **kwargs)
                return subprocess.CompletedProcess(command, 0)

            with (patch("tempfile.mkdtemp", return_value=str(target)),
                  patch("shutil.which", return_value="npm"),
                  patch("subprocess.run", side_effect=execute)):
                runpy.run_path(str(script), run_name="__main__")

            vault = target / "apps/vault"
            self.assertEqual((vault / "package.json").read_bytes(), b"new root")
            self.assertEqual((vault / "apps/server/package.json").read_bytes(), b"new server")
            for name, contents in (("catalog-integration.mjs", b"catalog"),
                                   ("hosted-forge.mjs", b"hosted"),
                                   ("android-offline.mjs", b"android")):
                self.assertEqual((vault / name).read_bytes(), contents)
            self.assertTrue((vault / "apps/web/dist/forge/placeholder").is_file())


if __name__ == "__main__":
    unittest.main()
