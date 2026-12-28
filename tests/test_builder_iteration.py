import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

from anvil import iteration
from anvil.model import WorkOrder


class IterationTests(unittest.TestCase):
    def test_limit_is_specific_and_cannot_expand_operator_budget(self):
        settings = {"builder_attempts": {"wo-1": 5, "wo-2": 2}}
        self.assertEqual(iteration.attempt_limit(settings, "wo-1", SimpleNamespace(limit=4)), 4)
        self.assertEqual(iteration.attempt_limit(settings, "wo-2", None), 2)
        self.assertEqual(iteration.attempt_limit(settings, "wo-3", None), 3)
        for value in (True, "3", 0, 1):
            with self.assertRaises(ValueError):
                iteration.attempt_limit({"builder_attempts": {"wo": value}}, "wo", None)

    def test_compare_every_viewport_and_reference_from_last_attempt(self):
        previous = {"trace": "current/trace.json", "frames": ["desktop.png", "mobile.png"],
                    "references": ["style.png"]}
        data = dict(source=previous["trace"], frames={"desktop.png": "clear", "mobile.png": "too small"},
                    references={"style.png": "denser detail"}, gaps=["small controls"],
                    changes=["increase controls"], remaining=[])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "inspection.json"
            path.write_text(json.dumps(data))
            self.assertEqual(iteration.read_inspection(path, previous, ["game.js"]), data)
            with self.assertRaises(ValueError):
                iteration.read_inspection(path, previous, [])
            for bad in (dict(source="stale/trace.json"), dict(frames={"mobile.png": "ok"}),
                        dict(references={}), dict(changes=[]), dict(remaining="none")):
                path.write_text(json.dumps(dict(data, **bad)))
                with self.assertRaises(ValueError):
                    iteration.read_inspection(path, previous, ["game.js"])

    def test_anchor_changes_and_missing_reference(self):
        wo = WorkOrder(id="wo-1", kind="feature", title="Scene", anchors=["reference.png"])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(FileNotFoundError):
                iteration.references(root, wo)
            (root / "reference.png").write_bytes(b"first")
            before = iteration.references(root, wo)
            (root / "reference.png").write_bytes(b"second")
            self.assertNotEqual(iteration.references(root, wo), before)
