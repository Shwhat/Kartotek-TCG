import hashlib
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

SPEC = importlib.util.spec_from_file_location("verify", Path(__file__).resolve().parents[1] / "scripts/verify-distribution-notices.py")
verify = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(verify)


class NoticeTests(unittest.TestCase):
    def test_missing_or_changed_notices_and_findings_fail_closed(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            notice = root / "LICENSE"
            notice.write_bytes(b"synthetic notice")
            report = {"mode": "web", "packages": [{"path": "node_modules/example", "files": [
                {"path": "LICENSE", "sha256": hashlib.sha256(notice.read_bytes()).hexdigest()}
            ]}], "issues": []}
            def save():
                (root / "report.json").write_text(json.dumps(report))
            save()
            verify.verify(root, "web")
            notice.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                verify.verify(root, "web")
            report["issues"] = ["unreviewed package"]
            save()
            with self.assertRaisesRegex(ValueError, "unresolved attribution"):
                verify.verify(root, "web")
