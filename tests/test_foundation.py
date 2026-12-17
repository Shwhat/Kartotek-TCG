"""Foundation smoke checks; not application feature tests."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]



GUIDE_DIR = ROOT / "apps/vault/apps/web/src/about"
FORGE_GUIDE_DIR = ROOT / "apps/forge/ui/about"


def local_document_destination(path, dest, guide_dir=GUIDE_DIR):
    """Resolve application guide routes only within bundled guide documents."""
    if path.parent == guide_dir and dest.startswith("/about/"):
        slug = dest.removeprefix("/about/")
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            return False
        return any(p.is_file() and re.fullmatch(r"\d+-" + re.escape(slug) + r"\.md", p.name)
                   for p in guide_dir.glob("*.md"))
    return (path.parent / dest).exists()


def document_links(markdown):
    """Ignore inline code examples while validating actual Markdown links."""
    prose = re.sub(r"(?<!\x60)(\x60+)(?!\x60)(.*?)\1(?!\x60)", "", markdown, flags=re.DOTALL)
    return re.findall(r"\]\(([^)\s]+)\)", prose)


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

    def test_bundled_guide_route_validation(self):
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as directory:
            guide = Path(directory) / "about"
            guide.mkdir()
            origin = guide / "01-overview.md"
            origin.touch()
            (guide / "02-card-search.md").touch()
            self.assertTrue(local_document_destination(origin, "/about/card-search", guide))
            self.assertTrue(local_document_destination(origin, "02-card-search.md", guide))
            self.assertFalse(local_document_destination(origin, "/about/missing", guide))
            self.assertFalse(local_document_destination(origin, "/about/../card-search", guide))
            self.assertFalse(local_document_destination(origin, "/about/card-search/extra", guide))
            self.assertFalse(local_document_destination(Path(directory) / "README.md", "/about/card-search", guide))
            self.assertFalse(local_document_destination(origin, "missing.md", guide))

    def test_guide_namespaces_are_isolated(self):
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as directory:
            vault, forge = (Path(directory) / name for name in ("vault", "forge"))
            vault.mkdir()
            forge.mkdir()
            (vault / "01-only-vault.md").touch()
            (forge / "01-only-forge.md").touch()
            origin = forge / "02-overview.md"
            origin.touch()
            self.assertTrue(local_document_destination(origin, "/about/only-forge", forge))
            self.assertFalse(local_document_destination(origin, "/about/only-vault", forge))
            self.assertFalse(local_document_destination(vault / "01-only-vault.md", "/about/only-forge", vault))

    def test_inline_code_link_examples(self):
        self.assertEqual(document_links('Example `![text](path/name.png)` and [real](guide.md)'), ["guide.md"])
        self.assertEqual(document_links('[missing](missing.md) ``[x](example.md)``'), ["missing.md"])

    def test_local_document_links(self):
        for path in ROOT.rglob("*.md"):
            if ".git" in path.parts:
                continue
            for url in document_links(path.read_text()):
                if "://" in url or url.startswith("#"):
                    continue
                dest = url.split("#", 1)[0]
                if dest:
                    with self.subTest(file=path.name, link=dest):
                        guide_dir = FORGE_GUIDE_DIR if path.parent == FORGE_GUIDE_DIR else GUIDE_DIR
                        self.assertTrue(local_document_destination(path, dest, guide_dir))


if __name__ == "__main__":
    unittest.main()
