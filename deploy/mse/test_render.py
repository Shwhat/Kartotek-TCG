import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile
import render


class RendererTests(unittest.TestCase):
    def test_fields_and_boundaries(self):
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder)
            game = data / "magic.mse-game"
            game.mkdir()
            (game / "game").write_text("version: 2026-01-01\n")
            package = "magic-m15-planeswalker.mse-style"
            (data / package).mkdir()
            (data / package / "style").write_text("short name: Example\nversion: 2026-01-02\n")
            styles = render.inventory(data)
            path = data / "card.mse-set"
            with patch.object(render, "DATA", data):
                render.write_set(path, dict(style=package, setCode="abc",
                    face=dict(name="Test\ncard:\n\tinclude file: unwanted", typeLine="Planeswalker — Test",
                              manaCost="{2}{G}", loyalty="3", rulesText="+1: Add {G}.\n-2: Draw two cards."),
                    second=dict(name="Other", typeLine="Land")), styles)
                with self.assertRaises(KeyError):
                    render.write_set(path, dict(style="../bad"), styles)
            with ZipFile(path) as archive:
                body = archive.read("set").decode("utf-8-sig")
            self.assertEqual(body.count("\ncard:\n"), 1)
            self.assertIn("stylesheet: m15-planeswalker\n", body)
            self.assertIn("\tname 2: Other", body)
            self.assertIn("\tloyalty cost 2: -2", body)
            self.assertIn("\tlevel 1 text: Add <sym>G</sym>.", body)
            self.assertIn("\tcasting cost: 2G", body)
            self.assertIn("\tsub type: Test", body)

    def test_only_explicit_options(self):
        config = ("styling field:\n\ttype: choice\n\tname: tint\n\tchoice: blue\n\tchoice: gold\n"
                  "styling field:\n\ttype: boolean\n\tname: alternate\n"
                  "styling field:\n\ttype: text\n\tname: override\n")
        self.assertEqual(render.options(config), {"tint": ["blue", "gold"], "alternate": ["yes", "no"]})

    def test_bad_art(self):
        with self.assertRaises(ValueError):
            render.art("https://example.org/image")
        with self.assertRaises(ValueError):
            render.art("data:image/png;base64,invalid!")


if __name__ == "__main__":
    unittest.main()
