import importlib.util
import pathlib
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "collect-debian-sources.py"
spec = importlib.util.spec_from_file_location("collect_debian_sources", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SourceChecks(unittest.TestCase):
    def test_dsc_exact_version_and_checksum(self):
        sha = "a" * 64
        dsc = f"Source: bash\nVersion: 1:2\nChecksums-Sha256:\n {sha} 10 bash.tar.xz\nFiles:\n"
        self.assertEqual(module.parse_dsc(dsc, "bash", "1:2"), {"bash.tar.xz": (sha, 10)})
        with self.assertRaises(ValueError):
            module.parse_dsc(dsc, "bash", "1:3")
        with self.assertRaises(ValueError):
            module.parse_dsc(dsc.replace("bash.tar.xz", "../bash.tar.xz"), "bash", "1:2")

    def test_inventory_deduplicates_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = pathlib.Path(tmp) / "packages.tsv"
            p.write_text("a\t1\tbash\t1:2\nb\t2\tbash\t1:2\n")
            self.assertEqual(module.inventory(p), [("bash", "1:2")])
            p.write_text("")
            with self.assertRaises(ValueError):
                module.inventory(p)
