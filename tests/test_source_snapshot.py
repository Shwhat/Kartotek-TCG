"""Test snapshot provenance and redacted scanner without real source or secrets."""
import contextlib
import csv
import hashlib
import importlib.util
import io
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("review", ROOT / "tools/review_source_snapshot.py")
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)

class SnapshotTests(unittest.TestCase):
    def make_fixture(self, source, manifest, data):
        subprocess.run(["git", "init", "-q", str(source)], check=True)
        (source / "sample.txt").write_bytes(data)
        subprocess.run(["git", "-C", str(source), "add", "sample.txt"], check=True)
        subprocess.run(["git", "-C", str(source), "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture"], check=True)
        sha = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        with manifest.open("w", newline="") as stream:
            writer = csv.writer(stream, delimiter="\t")
            writer.writerow(["path", "blob_sha", "bytes", "mode", "disposition"])
            writer.writerow(["sample.txt", sha, len(data), "100644", "candidate-content-review"])
        return review.git(source, "rev-parse", "HEAD").decode().strip()

    def test_exact_blob_and_revision(self):
        with tempfile.TemporaryDirectory() as d:
            source, manifest = Path(d) / "source", Path(d) / "manifest.tsv"
            revision = self.make_fixture(source, manifest, b"ordinary fixture\n")
            with contextlib.redirect_stdout(io.StringIO()):
                review.verify(source, manifest, revision)
            with self.assertRaises(ValueError):
                review.verify(source, manifest, "0" * 40)
            manifest.write_text(manifest.read_text().replace("100644", "100755"))
            with self.assertRaises(ValueError):
                review.verify(source, manifest, revision)

    def test_redacts_credential_candidate(self):
        with tempfile.TemporaryDirectory() as d:
            source, manifest = Path(d) / "source", Path(d) / "manifest.tsv"
            fake = b"ghp_" + b"x" * 36
            revision = self.make_fixture(source, manifest, fake)
            output = io.StringIO()
            with contextlib.redirect_stdout(output), self.assertRaises(SystemExit) as ex:
                review.verify(source, manifest, revision)
            self.assertEqual(ex.exception.code, 2)
            self.assertNotIn(fake.decode(), output.getvalue())
            self.assertIn("sample.txt:1 github-token", output.getvalue())
