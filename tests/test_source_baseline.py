"""Static checks for the pre-import verification workflow, not app tests."""
import csv
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class SourceBaselineTests(unittest.TestCase):
    def test_exact_public_source_revisions(self):
        baseline = json.loads((ROOT / "docs/source-baseline.json").read_text())
        workflow = (ROOT / ".github/workflows/source-baseline.yml").read_text()
        for item in baseline["sources"]:
            repo = item["repository"].removeprefix("https://github.com/")
            self.assertIn(repo, ("Shwhat/mana-vault", "Shwhat/TopLabel"))
            self.assertIn(repo, workflow)
            self.assertIn(item["commit"], workflow)
            self.assertRegex(item["commit"], r"^[a-f0-9]{40}$")

    def test_read_only_workflow(self):
        workflow = (ROOT / ".github/workflows/source-baseline.yml").read_text()
        self.assertIn("permissions:\n  contents: read", workflow)
        self.assertEqual(workflow.count("uses: actions/checkout@"), workflow.count("persist-credentials: false"))
        self.assertNotRegex(workflow, r"(?m)^\s*\w[\w-]*:\s*write\b")
        self.assertNotRegex(workflow, r"(?im)^\s*(push|tags|release|schedule|pull_request_target):")
        self.assertNotRegex(workflow, r"(?i)docker/login-action|docker/build-push-action|gh release|git push|deploy-pages|secrets\.|npm publish|docker push")
        self.assertIn("npm audit --package-lock-only --ignore-scripts --json", workflow)
        self.assertIn("--omit=dev", workflow)
        self.assertNotIn("npm audit fix", workflow)
        self.assertIn("down --volumes", workflow)

    def test_manifest_review_queue(self):
        for key, count in (("vault", 443), ("forge", 360)):
            with (ROOT / f"docs/import-{key}.tsv").open(newline="") as stream:
                rows = list(csv.DictReader(stream, delimiter="\t"))
            self.assertEqual(len(rows), count)
            self.assertEqual(len({r["path"] for r in rows}), count)
            for row in rows:
                self.assertRegex(row["blob_sha"], r"^[a-f0-9]{40}$")
                self.assertNotIn("approved", row["disposition"])
                self.assertFalse(row["path"].startswith("/"))
                self.assertNotIn("..", Path(row["path"]).parts)
                if row["path"].startswith(".github/workflows/"):
                    self.assertEqual(row["disposition"], "exclude-legacy-instructions-or-automation")


if __name__ == "__main__":
    unittest.main()
