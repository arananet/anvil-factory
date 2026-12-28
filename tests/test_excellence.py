import json
from pathlib import Path
import tempfile
import unittest

from anvil.excellence import prepare


class Factory(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.project = self.root / "project"
        self.control = self.root / "control"
        self.control.mkdir()
        self.ref = dict(tags=["sku"], source="catalog v1", domain="service", standard="uppercase",
                        architecture="pure function", criteria=["preserve zeros"],
                        examples=[dict(input="a", expected="A")], holdouts=[dict(input="secret", expected="SECRET")])
        self.cfg = dict(references=[self.ref], policy={})

    def file(self):
        (self.control / "factory.json").write_text(json.dumps(self.cfg))
        return prepare(self.project, self.control, "wo-test", "normalize SKU")

    def test_enrich(self):
        result = self.file()
        self.assertNotIn("secret", Path(result["work_order"]).read_text())
        self.assertIn("secret", (self.control / "wo-test.json").read_text())
        self.assertEqual(result["spec"]["domain"], "service")
        with self.assertRaises(FileExistsError):
            self.file()

    def test_ambiguity(self):
        self.cfg["references"].append(dict(self.ref, domain="migration"))
        with self.assertRaisesRegex(ValueError, "Clarify"):
            self.file()
