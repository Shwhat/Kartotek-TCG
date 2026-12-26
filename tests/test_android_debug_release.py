"""The debug release runs only by hand on main and publishes only a checked APK built from that commit."""
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import os
import shutil
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github/workflows/android-debug-release.yml"
NOTES = "docs/android-debug-release.md"


class DebugReleaseTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.repo = Path(temporary.name) / "repo"
        (self.repo / "docs").mkdir(parents=True)
        (self.repo / "scripts").mkdir()
        (self.repo / "apps/vault").mkdir(parents=True)
        for name in ("android-debug-release.sh", "app-version.py"):
            shutil.copy(ROOT / "scripts" / name, self.repo / "scripts")
        (self.repo / "apps/vault/package.json").write_text('{"version":"1.2.0"}')
        (self.repo / NOTES).write_text("First notes\n")
        self.git("init", "-q")
        self.commit("first")
        self.artifact = Path(temporary.name) / "apk"
        (self.artifact / "notices").mkdir(parents=True)
        (self.artifact / "notices/LICENSE").write_text("terms")
        (self.artifact / "Kartotek-debug.apk").write_text("apk")
        (self.artifact / "SHA256SUMS").write_text(sha256(b"apk").hexdigest() + "  Kartotek-debug.apk\n")
        tools = Path(temporary.name) / "bin"
        tools.mkdir()
        self.calls = Path(temporary.name) / "calls"
        (tools / "gh").write_text('#!/bin/sh\nprintf "%s\\n" "$@" > "' + str(self.calls) + '"\n')
        (tools / "gh").chmod(0o755)
        self.env = {**os.environ, "PATH": f"{tools}:{os.environ['PATH']}", "GITHUB_RUN_ID": "7",
                    "GITHUB_SERVER_URL": "https://github.com", "GITHUB_REPOSITORY": "owner/repo"}

    def git(self, *command):
        return run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
                    "-c", "tag.gpgsign=false", *command], cwd=self.repo, check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, message):
        self.git("add", "-A")
        self.git("commit", "-qm", message)

    def script(self, *command):
        return run(["bash", "scripts/android-debug-release.sh", *command], cwd=self.repo, env=self.env, capture_output=True, text=True)

    def test_tags_follow_the_version_and_unchanged_notes_stop(self):
        self.assertIn("Next release: debug-1.2.0 from", self.script("plan").stdout)
        self.git("tag", "debug-1.2.0")
        stopped = self.script("plan")
        self.assertNotEqual(stopped.returncode, 0)
        self.assertIn("has not changed since debug-1.2.0", stopped.stderr)
        (self.repo / NOTES).write_text("Second notes\n")
        self.commit("second")
        self.assertIn("Next release: debug-1.2.1 from", self.script("plan").stdout)

    def test_publishes_only_a_matching_checked_apk(self):
        info = self.artifact / "BUILD-INFO.txt"
        info.write_text("Source commit: " + "0" * 40 + "\n")
        self.assertNotEqual(self.script("publish", str(self.artifact)).returncode, 0)
        info.write_text("Source commit: " + self.git("rev-parse", "HEAD") + "\n")
        (self.artifact / "Kartotek-debug.apk").write_text("changed")
        self.assertNotEqual(self.script("publish", str(self.artifact)).returncode, 0)
        self.assertFalse(self.calls.exists())
        (self.artifact / "Kartotek-debug.apk").write_text("apk")
        done = self.script("publish", str(self.artifact))
        self.assertEqual(done.returncode, 0, done.stderr)
        calls = self.calls.read_text().splitlines()
        self.assertEqual(calls[:3], ["release", "create", "debug-1.2.0"])
        self.assertIn("--prerelease", calls)
        self.assertIn(self.git("rev-parse", "HEAD"), calls)
        self.assertEqual([Path(item).name for item in calls[-3:]], ["Kartotek-debug.apk", "SHA256SUMS", "third-party-notices.zip"])

    def test_runs_only_by_hand_with_write_access_in_the_last_job(self):
        text = WORKFLOW.read_text()
        self.assertNotRegex(text, r"(?m)^  (push|pull_request|pull_request_target|schedule|release|workflow_run|workflow_call):")
        self.assertIn("if: ${{ inputs.confirm && github.ref == 'refs/heads/main' }}", text)
        self.assertEqual(text.count("contents: write"), 1)
        self.assertLess(text.index("  publish:\n    needs: build"), text.index("contents: write"))
        self.assertNotIn("secrets.", text)


if __name__ == "__main__":
    unittest.main()
