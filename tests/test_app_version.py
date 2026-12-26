"""Every merge gets its own version, and every part of the app takes the same one."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import json
import re
import shutil
import unittest

ROOT = Path(__file__).resolve().parents[1]
VAULT = ROOT / "apps/vault"


class AppVersionTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.repo = self.folder / "repo"
        (self.repo / "scripts").mkdir(parents=True)
        (self.repo / "apps/vault").mkdir(parents=True)
        shutil.copy(ROOT / "scripts/app-version.py", self.repo / "scripts")
        self.git("init", "-q", "-b", "main")
        self.set_version("1.2.0")

    def git(self, *command):
        run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", *command],
            cwd=self.repo, check=True, capture_output=True)

    def set_version(self, version, extra=""):
        (self.repo / "apps/vault/package.json").write_text('{\n  "name": "x' + extra + '",\n  "version": "' + version + '"\n}\n')
        self.git("add", "-A")
        self.git("commit", "-qm", version + extra)

    def merge(self, change):
        self.git("checkout", "-qb", "work")
        change()
        self.git("commit", "-q", "--allow-empty", "-m", "more work")
        self.git("checkout", "-q", "main")
        self.git("merge", "-q", "--no-ff", "-m", "merge", "work")
        self.git("branch", "-qD", "work")

    def version(self, repo=None):
        return run(["python3", "scripts/app-version.py"], cwd=repo or self.repo, capture_output=True, text=True)

    def test_each_merge_counts_once_and_a_bigger_step_starts_again(self):
        self.assertEqual(self.version().stdout, "1.2.0\n")
        self.merge(lambda: None)
        self.assertEqual(self.version().stdout, "1.2.1\n")
        self.merge(lambda: self.set_version("1.2.0", "other field"))
        self.assertEqual(self.version().stdout, "1.2.2\n")
        self.merge(lambda: self.set_version("1.3.0"))
        self.assertEqual(self.version().stdout, "1.3.0\n")
        self.merge(lambda: None)
        self.assertEqual(self.version().stdout, "1.3.1\n")

    def test_a_typed_last_number_or_missing_history_stops(self):
        self.merge(lambda: None)
        run(["git", "clone", "-q", "--depth", "1", self.repo.as_uri(), "shallow"], cwd=self.folder, check=True)
        self.assertIn("fetch-depth: 0", self.version(self.folder / "shallow").stderr)
        self.set_version("1.2.4")
        stopped = self.version()
        self.assertNotEqual(stopped.returncode, 0)
        self.assertIn("MAJOR.MINOR.0", stopped.stderr)

    def test_manifests_and_release_notes_agree(self):
        version = json.loads((VAULT / "package.json").read_text())["version"]
        for base in (VAULT, VAULT / "dependencies"):
            for name in ("package.json", "apps/server/package.json", "apps/web/package.json", "apps/android/package.json"):
                self.assertEqual(json.loads((base / name).read_text())["version"], version, base / name)
        self.assertEqual(json.loads((VAULT / "dependencies/package-lock.json").read_text())["version"], version)
        notes = (VAULT / "apps/web/src/about/27-release-notes.md").read_text()
        self.assertEqual(re.search(r"(?m)^## (\S+)", notes).group(1), version.removesuffix(".0"))


if __name__ == "__main__":
    unittest.main()
