"""Decision 0020, including the wo-gh-1 failure from Umbral run 52622942682."""
import json
from pathlib import Path
import tempfile
import unittest

from anvil import repair, review_contract
from anvil.model import WorkOrder
from anvil.pipeline import Pipeline
from anvil.runner import run_pipeline
from anvil.scaffold import init_project
from anvil.telemetry import station_consumption

FOREST = "Monochrome ink bamboo forest and layered parallax"
TELEMETRY = "Live window.__umbral telemetry"
INVALID = json.dumps(dict(surfaces=[FOREST, TELEMETRY], risk="high"))
VALID = json.dumps(dict(surfaces=["ui", "data"], risk="low"))


class Script:
    name = "script"
    kind = "fake"

    def __init__(self, outputs):
        self.outputs = iter(outputs)
        self.calls = []

    def execute(self, packet, station, **kwargs):
        self.calls.append((station, packet))
        text = next(self.outputs)
        if station.startswith("reviewer"):
            kwargs["output_path"].with_name(station + ".review.json").write_text(text)
            text = "diagnostic channel"
        return dict(output=text, usage=dict(input_tokens=12, output_tokens=3))


class RepairTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        init_project(self.root, "Demo")
        self.spec = self.root / "spec.md"
        self.spec.write_text("# Umbral")
        self.order = WorkOrder("wo-gh-1", "feature", "Umbral", spec_path="spec.md")
        self.directory = self.root / "runs/wo-gh-1"

    def execute(self, outputs, stations=("intake", "writer")):
        self.script = outputs if isinstance(outputs, Script) else Script(outputs)
        pipeline = Pipeline("test", [dict(station=name) for name in stations])
        run_pipeline(self.root, pipeline, self.order, executor=self.script)
        return self.report()

    def report(self):
        return json.loads((self.directory / "report.json").read_text())

    def test_umbral_recovers(self):
        report = self.execute([INVALID, VALID, "done"])
        self.assertEqual(report["exit_status"], "completed")
        self.assertEqual(report["repair_counts"]["intake"], 1)
        self.assertEqual(self.order.surfaces, ["ui", "data"])
        self.assertEqual([c[0] for c in self.script.calls], ["intake", "intake", "writer"])
        self.assertIn("Invalid surface values", self.script.calls[1][1])
        self.assertNotIn(FOREST, self.script.calls[2][1])
        self.assertEqual(station_consumption(report["steps"], "intake")["consumed"], 30)
        self.assertEqual([s["contract_output"] for s in report["steps"][:2]], [INVALID, VALID])

    def approve(self):
        path = self.root / "anvil.yaml"
        path.write_text(json.dumps(dict(json.loads(path.read_text()), approved_scope=["wo-gh-1"])))

    def test_intake_cannot_cut_a_scope_the_owner_approved(self):
        """Umbral run 53192717959 asked for a whole game and intake kept one screen."""
        cut = json.dumps(dict(intake_outcome=dict(outcome="rescoped", rescoped_description="One screen",
                                                  reasons=["Too many features"]), risk="medium", surfaces=["ui"]))
        self.assertEqual(self.execute([cut, "done"])["repair_counts"]["intake"], 0)
        self.assertEqual(self.order.intake_outcome["outcome"], "rescoped")
        self.order = WorkOrder("wo-gh-1", "feature", "Umbral", spec_path="spec.md")
        self.approve()
        report = self.execute([cut, VALID[:-1] + ', "intake_outcome": {"outcome": "accepted"}}', "done"])
        self.assertEqual(report["exit_status"], "completed")
        self.assertEqual(self.order.intake_outcome["outcome"], "accepted")
        self.assertIn(repair.APPROVED_SCOPE, self.script.calls[0][1])
        self.assertNotIn("One screen", self.script.calls[2][1])
        report = self.execute([cut] * 3)
        self.assertEqual([c[0] for c in self.script.calls], ["intake"] * 3)
        self.assertEqual(report["exit_status"], "checks_stopped")

    def test_an_approved_scope_can_still_be_refused(self):
        self.approve()
        self.execute([json.dumps(dict(intake_outcome=dict(outcome="rejected", reasons=["Deceptive"])))])
        self.assertEqual(self.order.status, "rejected")
        with self.assertRaises(ValueError):
            repair.approved_scope(dict(approved_scope="wo-gh-1"), "wo-gh-1")

    def test_umbral_exhausted_without_mapping(self):
        report = self.execute([INVALID] * 3)
        self.assertEqual(report["exit_status"], "checks_stopped")
        self.assertIn("intake contract repair exhausted", report["termination_reason"])
        self.assertIn("Invalid surface values", report["termination_reason"])
        self.assertEqual(report["verdict"], "failed")
        self.assertEqual(report["repair_counts"]["intake"], 2)
        self.assertEqual(len(self.script.calls), 3)
        self.assertIsNone(self.order.risk)
        self.assertEqual(report["steps"][-1]["status"], "not_run")
        for step in report["steps"][:3]:
            self.assertEqual(step["contract_output"], INVALID)
            self.assertIn(TELEMETRY, step["validator_error"])
        self.assertFalse((self.directory / "intake.output.md").exists())

    def test_filed_table(self):
        table = {"surfaces": {FOREST: "ui", TELEMETRY: "data"}}
        self.spec.write_text("```anvil-equivalences\n" + json.dumps(table) + "\n```\n")
        report = self.execute([INVALID, "done"])
        self.assertEqual(report["repair_counts"]["intake"], 0)
        self.assertEqual(self.order.surfaces, ["ui", "data"])
        self.assertEqual(report["steps"][0]["contract_mappings"][0],
                         dict(field="surfaces", source=FOREST, target="ui"))
        self.assertNotIn(FOREST, (self.directory / "intake.output.md").read_text())

    def test_reviewer_revalidates_file(self):
        station = "reviewer-spec"
        good = dict(station=station, verdict="pass", findings=["OK"])
        bad = json.dumps(dict(good, verdict="maybe"))
        statement = review_contract.statement(station)

        class Reviewer(Script):
            def execute(self, packet, station, **kwargs):
                self.outputs = iter([json.dumps(good) if all(part in packet for part in
                    (bad, statement, "Correct only what the validator named", "Validator error:")) else bad])
                return super().execute(packet, station, **kwargs)

        report = self.execute(Reviewer([]), (station,))
        self.assertIn(statement, self.script.calls[0][1])
        self.assertEqual(report["repair_counts"][station], 1)
        self.assertTrue(report["steps"][-1]["review_valid"])
        self.assertIn("verdict must be", self.script.calls[1][1])

    def test_budget_refuses_repair(self):
        (self.root / "anvil.yaml").write_text(json.dumps(dict(efficiency=dict(max_agent_calls=1))))
        report = self.execute([INVALID])
        self.assertEqual(report["exit_status"], "budget_exceeded")
        self.assertEqual(report["repair_counts"]["intake"], 0)
        self.assertEqual(report["steps"][0]["contract_output"], INVALID)

    def test_partition_can_pay_for_one_repair_only(self):
        limits = dict(station_budgets={"intake": 30}, max_run_tokens=500)
        (self.root / "anvil.yaml").write_text(json.dumps(dict(efficiency=limits)))
        report = self.execute([INVALID, INVALID])
        self.assertEqual(report["exit_status"], "budget_exceeded")
        self.assertEqual(report["repair_counts"]["intake"], 1)
        self.assertEqual(report["steps"][2]["budget_outcome"], "refused")
        self.assertEqual(station_consumption(report["steps"], "intake")["calls"], 2)

    def test_wrong_shape_then_partial_mapping_requires_valid_replacement(self):
        table = {"surfaces": {FOREST: "ui"}}
        self.spec.write_text("```anvil-equivalences\n" + json.dumps(table) + "\n```\n")
        report = self.execute(['{"surfaces":[{}]}', INVALID, VALID, "done"])
        self.assertEqual(report["repair_counts"]["intake"], 2)
        self.assertIn(TELEMETRY, report["steps"][1]["validator_error"])
        self.assertEqual(self.order.risk, "low")
        self.assertEqual(report["exit_status"], "completed")

    def test_review_exhaustion_never_reaches_writer(self):
        report = self.execute(["{}"] * 3, ("reviewer-spec", "writer"))
        self.assertEqual(report["exit_status"], "checks_stopped")
        self.assertEqual(report["repair_counts"]["reviewer-spec"], 2)
        self.assertEqual(report["steps"][-1]["status"], "not_run")
        for step in report["steps"][:3]:
            self.assertFalse(step["review_valid"])
            self.assertEqual(step["contract_output"], "{}")

    def test_malformed_intake_cannot_be_repaired_with_empty_object(self):
        report = self.execute(["{bad", "{}", VALID, "done"])
        self.assertEqual(report["repair_counts"]["intake"], 2)
        self.assertIn("Expected a corrected", report["steps"][1]["validator_error"])
        self.assertEqual(self.order.surfaces, ["ui", "data"])

    def test_fixed_fee_repair_cannot_borrow_from_builder(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            control = Path(tmp)
            (control / "probe").touch()
            case = [dict(input="in", expected="out")]
            policy = dict(probe="probe", anchor="Example", builder_attempts=2,
                          examples=case, holdouts=case, cap_cents=25,
                          fixed_fee_cents=dict(intake=5, builder=5),
                          station_cents=dict(intake=10, builder=15))
            (control / "wo-gh-1.json").write_text(json.dumps(policy))
            with patch.dict("os.environ", ANVIL_POLICY_DIR=tmp):
                report = self.execute([INVALID, INVALID], ("intake", "builder"))
        self.assertEqual(report["exit_status"], "budget_exceeded")
        self.assertEqual(report["repair_counts"]["intake"], 1)
        self.assertEqual(report["outcome"]["order_spent_cents"], {"intake": 10})
        self.assertEqual(len(self.script.calls), 2)

    def test_bad_table_cannot_override_valid_enum(self):
        self.spec.write_text("```anvil-equivalences\n" + json.dumps({"risk": {"high": "low"}}) + "\n```")
        with self.assertRaisesRegex(ValueError, "Invalid equivalence"):
            self.execute([VALID])
        self.assertEqual(self.script.calls, [])

    def test_enum_definitions_stay_in_sync_with_intake_prompt(self):
        prompt = (Path(__file__).resolve().parents[1] / "stations/intake/PROMPT.md").read_text()
        for error, section in (("Invalid outcome value:", "Outcomes"),
                               ("Invalid risk value:", "Risk Ratings"),
                               ("Invalid surface values:", "Surfaces Vocabulary")):
            with self.subTest(section=section):
                definitions = prompt.split(f"## {section}\n")[1].split("\n## ")[0].strip()
                self.assertIn(definitions, repair.feedback(error, "{}", "intake"))

    def test_umbral_facet_repair_needs_definitions_and_verbatim_answer(self):
        previous = json.dumps(dict(intake_outcome={"outcome": "accepted"}, risk="medium",
                                   surfaces=["Player movement, jumping and platform collision",
                                             "Keyboard and touch controls", TELEMETRY]), indent=2)
        prompt = (Path(__file__).resolve().parents[1] / "stations/intake/PROMPT.md").read_text()
        vocabulary = prompt.split("## Surfaces Vocabulary\n", 1)[1].split("## Output Format")[0].strip()

        class Facets(Script):
            def execute(self, packet, station, **kwargs):
                self.calls.append((station, packet))
                answer = "done"
                if station == "intake":
                    answer = previous
                    if (vocabulary in packet and previous in packet and "Previous attempt to correct" in packet
                            and "closest vocabulary entry" in packet and "only vocabulary entries" in packet
                            and "every other field" in packet and "unchanged" in packet):
                        answer = json.dumps(dict(json.loads(previous), surfaces=["ui", "data"]))
                return dict(output=answer, usage=dict(input_tokens=12, output_tokens=3))

        report = self.execute(Facets([]))
        self.assertEqual([s for s, _ in self.script.calls], ["intake", "intake", "writer"])
        for _, packet in self.script.calls[:2]:
            self.assertIn(repair.intake_statement(), packet)
        self.assertNotIn(previous, self.script.calls[-1][1])
        self.assertEqual(self.order.risk, "medium")
        self.assertEqual(self.order.surfaces, ["ui", "data"])
        self.assertEqual(report["repair_counts"]["intake"], 1)

    def test_never_converges_uses_immediately_previous_answer(self):
        answers = [json.dumps(dict(surfaces=[f"Keyboard and touch controls {i}"])) for i in range(3)]
        report = self.execute(answers)
        self.assertEqual(report["verdict"], "failed")
        self.assertEqual(report["repair_counts"]["intake"], 2)
        self.assertEqual([s["contract_output"] for s in report["steps"][:3]], answers)
        self.assertEqual(report["steps"][-1]["status"], "not_run")
        for i in (1, 2):
            self.assertIn(answers[i-1], self.script.calls[i][1])
            self.assertEqual(report["steps"][i]["repair_feedback"], report["steps"][i-1]["validator_error"])
        self.assertNotIn(answers[0], self.script.calls[2][1])
        self.assertTrue((self.directory / "report.md").is_file())
