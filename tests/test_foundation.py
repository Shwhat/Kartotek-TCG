"""Foundation smoke checks; not application feature tests."""
from pathlib import Path
import re
import unittest
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]



GUIDE_DIR = ROOT / "apps/vault/apps/web/src/about"
WIKI_DIR = ROOT / "apps/vault/apps/web/src/wiki"


def local_document_destination(path, dest, guide_dir=GUIDE_DIR, wiki_dir=WIKI_DIR):
    """Resolve application guide routes only within bundled guide documents."""
    if path.parent == wiki_dir and dest.startswith("/app/wiki?item="):
        kind, _, slug = unquote(dest.removeprefix("/app/wiki?item=")).partition(":")
        if kind == "guide":
            return any(re.fullmatch(r"\d+-" + re.escape(slug) + r"\.md", p.name) for p in wiki_dir.glob("*.md"))
        # wiki-guide.test.ts checks that the format or bracket page exists
        return kind in ("formats", "brackets")
    if path.parent in (guide_dir, wiki_dir) and dest.startswith("/about/"):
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
            "apps/vault/README.md", "apps/vault/forge/README.md",
            "packages/shared-ui/README.md", "packages/card-providers/README.md",
            "packages/shared-contracts/README.md", "assets/README.md",
            "docs/DEVELOPMENT.md",
            "deploy/README.md", ".github/workflows/ci.yml",
        ]
        for name in paths:
            with self.subTest(name=name):
                self.assertTrue((ROOT / name).is_file())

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

    def test_guide_lists_every_page(self):
        pages = sorted(GUIDE_DIR.glob("*.md"))
        self.assertEqual([int(page.name[:2]) for page in pages], list(range(1, len(pages) + 1)))
        self.assertEqual([page.name[3:] for page in pages[-2:]], ["technical.md", "release-notes.md"])
        overview = pages[0].read_text()
        for page in pages[1:]:
            with self.subTest(page=page.name):
                self.assertIn("(/about/" + page.stem[3:] + ")", overview)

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
                        self.assertTrue(local_document_destination(path, dest))


if __name__ == "__main__":
    unittest.main()
