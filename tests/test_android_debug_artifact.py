"""Regression checks for the explicitly authorized debug-only artifact path."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github/workflows/vault-dependency-compilation.yml"


class DebugArtifactTests(unittest.TestCase):
    def test_debug_artifact_is_after_verified_build_and_success_gated(self):
        text = WORKFLOW.read_text()
        build = text.index("sh scripts/android-debug.sh")
        prepare = text.index("name: Prepare verified debug APK test artifact")
        upload = text.index("name: Upload verified Kartotek debug APK")
        self.assertLess(build, prepare)
        self.assertLess(prepare, upload)
        gate = "success() && ((github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository) || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'))"
        self.assertIn(gate, text[prepare:upload])
        self.assertIn(gate, text[upload:])
        self.assertIn("retention-days: 7", text[upload:])
        self.assertIn("if-no-files-found: error", text[upload:])
        self.assertIn("path: ${{ runner.temp }}/kartotek-debug-artifact/", text[upload:])
        self.assertIn("SHA256SUMS", text[prepare:upload])
        self.assertIn("notices/", text[prepare:upload])
        self.assertIn("identity.txt", text[prepare:upload])

    def test_no_release_or_production_credentials(self):
        text = WORKFLOW.read_text()
        self.assertIn("permissions:\n  contents: read", text)
        self.assertNotRegex(text, r"(?m)^\s*(contents|packages|pages|id-token|statuses|actions):\s*write")
        self.assertNotRegex(text, r"(?i)gh release|git push|docker/login-action|deploy-pages|secrets\.|pull_request_target")
        self.assertIn("workflow_dispatch:", text)
        self.assertIn("persist-credentials: false", text)


if __name__ == "__main__":
    unittest.main()
