import csv
import hashlib
import importlib.util
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("verify_forge_dependencies", ROOT / "tools/verify-forge-dependencies.py")
verify = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(verify)


class ForgeDependencyTests(unittest.TestCase):
    def setUp(self):
        self.temporary = TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.forge = self.root / "apps/vault/forge"
        self.docs = self.root / "docs"
        self.docs.mkdir()
        self.current = {
            "ui/manifest.txt": b"",
            "ui/vendor/library.js": b"vendor",
            "src/feature.js": b"first-party",
        }
        for name, contents in self.current.items():
            path = self.forge / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(contents)
        data = self.current["ui/vendor/library.js"]
        digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        with (self.docs / "inventory.tsv").open("w", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=["path", "blob_sha", "bytes"], delimiter="\t")
            writer.writeheader()
            writer.writerow({"path": "ui/vendor/library.js", "blob_sha": digest, "bytes": len(data)})

    def run_verification(self):
        tracked = "\0".join("apps/vault/forge/" + name for name in self.current) + "\0"

        def git(command, **kwargs):
            if "hash-object" in command:
                data = Path(command[-1]).read_bytes()
                return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() + "\n"
            return tracked

        with (patch.object(verify, "ROOT", self.root),
              patch.object(verify, "FORGE", self.forge),
              patch.object(verify, "INVENTORY", self.docs / "inventory.tsv"),
              patch.object(verify.subprocess, "check_output", side_effect=git)):
            verify.main()

    def test_first_party_changes_are_not_frozen(self):
        (self.forge / "src/feature.js").write_bytes(b"updated")
        self.run_verification()

    def test_changed_dependency_is_rejected(self):
        (self.forge / "ui/vendor/library.js").write_bytes(b"modified")
        with self.assertRaisesRegex(ValueError, "Dependency mismatch"):
            self.run_verification()

    def test_missing_dependency_is_rejected(self):
        (self.forge / "ui/vendor/library.js").unlink()
        with self.assertRaisesRegex(ValueError, "Dependency mismatch"):
            self.run_verification()

    def test_unrecorded_dependency_is_rejected(self):
        self.current["ui/vendor/extra.js"] = b"unreviewed"
        with self.assertRaisesRegex(ValueError, "Unrecorded or missing dependencies"):
            self.run_verification()

    def test_blob_uses_git_line_ending_rules(self):
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        (self.root / ".gitattributes").write_text("apps/vault/forge/ui/vendor/*.js text eol=lf\n")
        vendor = self.forge / "ui/vendor/library.js"
        vendor.write_bytes(b"line one\r\nline two\r\n")
        data = b"line one\nline two\n"
        expected = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        self.assertEqual(verify.blob(vendor), expected)


if __name__ == "__main__":
    unittest.main()
