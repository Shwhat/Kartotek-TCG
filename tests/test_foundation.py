"""Foundation smoke checks; not application feature tests."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class FoundationTests(unittest.TestCase):
    def test_required_foundation(self):
        paths = [
            "README.md", "AGENTS.md", ".github/copilot-instructions.md",
            "apps/vault/README.md", "apps/forge/README.md",
            "packages/shared-ui/README.md", "packages/card-providers/README.md",
            "packages/shared-contracts/README.md", "assets/README.md",
            "docs/DEVELOPMENT.md", "docs/source-baseline.json",
            "deploy/README.md", ".github/workflows/ci.yml",
        ]
        for name in paths:
            with self.subTest(name=name):
                self.assertTrue((ROOT / name).is_file())

    def test_source_provenance(self):
        manifest = json.loads((ROOT / "docs/source-baseline.json").read_text())
        self.assertEqual({item["workspace"] for item in manifest["sources"]},
                         {"vault", "forge"})
        for item in manifest["sources"]:
            self.assertRegex(item["commit"], r"^[0-9a-f]{40}$")
            self.assertRegex(item["version"], r"^\d+\.\d+\.\d+$")
            self.assertTrue(item["repository"].startswith("https://github.com/Shwhat/"))

    def test_foundation_ci_read_only(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text()
        self.assertIn("permissions:\n  contents: read", workflow)
        self.assertIn("persist-credentials: false", workflow)
        self.assertIn("python3 -m unittest", workflow)
        self.assertNotRegex(workflow, r"(?m)^\s*(contents|packages|pages|id-token|statuses|actions):\s*write")
        self.assertNotRegex(workflow, r"(?i)docker/login-action|docker/build-push-action|gh release|git push|deploy-pages|secrets\.")
        self.assertNotRegex(workflow, r"(?m)^\s*(tags|release|schedule|pull_request_target):")

    def test_local_document_links(self):
        for path in ROOT.rglob("*.md"):
            if ".git" in path.parts:
                continue
            for url in re.findall(r"\]\(([^)\s]+)\)", path.read_text()):
                if "://" in url or url.startswith("#"):
                    continue
                dest = url.split("#", 1)[0]
                if dest:
                    with self.subTest(file=path.name, link=dest):
                        self.assertTrue((path.parent / dest).exists())


if __name__ == "__main__":
    unittest.main()
