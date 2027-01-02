"""A builder may propose a correction to a test. Its author decides, and the product is never thrown away (decision 0028)."""
import subprocess
import tempfile
import unittest
from pathlib import Path

from anvil.tree import Tree
from test_station_artifact_contract import Harness, healthy_plan, reviewers_run, steps_of

# What the test-writer does when the builder's correction reaches it.
AUTHOR = '''
if station == "test-writer" and "correction" in packet.name:
    (project_root / "seen.txt").unlink(missing_ok=True)
    assert "filed" in (project_root / "tests/test_a.py").read_text()
    assert "+corrected" in (run_dir / "test-correction.patch").read_text()
    MODE
    (run_dir / "test-writer.correction.output.md").write_text("judged")
'''
MODES = {"accept": '(project_root / "tests/test_a.py").write_text("corrected\\n")',
         "refuse": "pass",
         "meddle": '(project_root / "product.txt").write_text("sabotage")',
         "crash": '(project_root / "tests/test_a.py").write_text("half"); sys.exit(3)'}


class CorrectionTests(unittest.TestCase):
    def line(self, mode, git=True):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        plan = healthy_plan()
        plan["test-writer"] = {"project_files": {"tests/test_a.py": "filed\n", "tests/test_b.py": "filed\n"}}
        plan["builder"]["project_files"] = {"product.txt": "product", "tests/test_a.py": "corrected\n"}
        h = Harness(folder.name, plan)
        fake = h.plan_dir / "fake.py"
        # Before the plan is played, so the author acts on the filed tests, and instead of it.
        source = fake.read_text()
        fake.write_text(source.replace('plan = json', 'plan = json', 1) + AUTHOR.replace("MODE", MODES[mode]))
        if git:
            subprocess.run(["git", "init", "-q"], cwd=h.proj, check=True)
            (h.proj / ".gitignore").write_text("runs/\n")
        _, report = h.run("wo-test")
        return h, report

    def test_the_author_accepts(self):
        h, report = self.line("accept")
        self.assertEqual((h.proj / "tests/test_a.py").read_text(), "corrected\n")
        verdict = steps_of(report, "test-writer")[1]
        self.assertEqual((verdict["purpose"], verdict["accepted"]), ("test correction", ["tests/test_a.py"]))
        self.assertEqual(steps_of(report, "builder")[0]["test_writer_files_changed"], ["tests/test_a.py"])
        self.assertTrue(reviewers_run(h))

    def test_the_author_refuses_and_the_product_stays(self):
        h, report = self.line("refuse")
        self.assertEqual((h.proj / "tests/test_a.py").read_text(), "filed\n")
        self.assertEqual((h.proj / "product.txt").read_text(), "product")
        self.assertEqual(steps_of(report, "test-writer")[1]["accepted"], [])
        self.assertTrue(reviewers_run(h))

    def test_the_author_cannot_touch_the_product(self):
        h, report = self.line("meddle")
        self.assertEqual((h.proj / "product.txt").read_text(), "product")
        self.assertEqual(steps_of(report, "test-writer")[1]["undone"], ["product.txt"])

    def test_without_a_verdict_the_filed_tests_stand(self):
        h, report = self.line("crash")
        self.assertEqual((h.proj / "tests/test_a.py").read_text(), "filed\n")
        self.assertEqual(steps_of(report, "test-writer")[1]["status"], "failed")


class TreeTests(unittest.TestCase):
    def test_snapshots_work_when_runs_is_ignored_and_restore_only_what_is_named(self):
        for ignore in ("runs/\n", ""):
            with tempfile.TemporaryDirectory() as folder:
                root = Path(folder)
                subprocess.run(["git", "init", "-q"], cwd=root, check=True)
                (root / ".gitignore").write_text(ignore)
                (root / "runs").mkdir()
                (root / "runs/log").write_text("1")
                (root / "a").write_text("a")
                (root / "b").write_text("b")
                saved = Tree(root).snapshot()
                self.assertIsNotNone(saved)
                (root / "runs/log").write_text("2")
                self.assertEqual(Tree(root).snapshot(), saved)
                for name in "abc":
                    (root / name).write_text("new")
                Tree(root).restore(saved, {"a", "c"})
                self.assertEqual(((root / "a").read_text(), (root / "b").read_text()), ("a", "new"))
                self.assertFalse((root / "c").exists())
                Tree(root).restore(saved)
                self.assertEqual((root / "b").read_text(), "b")
                self.assertEqual((root / "runs/log").read_text(), "2")


if __name__ == "__main__":
    unittest.main()
