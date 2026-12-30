"""Decision 0020: every repair boundary has a producer and a valid example."""
import ast
import inspect
import json
from pathlib import Path
import tempfile
import unittest

from anvil import craft, iteration, journey, repair, review_contract, runner
from anvil.model import WorkOrder


class ContractStatements(unittest.TestCase):
    def test_each_rejection_boundary_has_a_packet_statement(self):
        tree = ast.parse(inspect.getsource(runner._run_pipeline))
        builders = {f"{fn.__module__.split('.')[-1]}.{fn.__name__}": builder
                    for fn, builder in repair.STATEMENTS.items()}
        paired = set()
        for node in ast.walk(tree):
            if not isinstance(node, ast.Try):
                continue
            rejects = any(isinstance(n, ast.Name) and n.id == "rejection" and isinstance(n.ctx, ast.Store)
                          for handler in node.handlers for n in ast.walk(handler))
            if not rejects:
                continue
            calls = {ast.unparse(n.func) for stmt in node.body for n in ast.walk(stmt)
                     if isinstance(n, ast.Call)}
            matches = calls.intersection(builders)
            self.assertEqual(len(matches), 1, f"Missing or ambiguous statement for {calls}")
            paired.update(matches)
        producers = {ast.unparse(n.args[0]) for n in ast.walk(tree)
                     if isinstance(n, ast.Call) and ast.unparse(n.func) == "contract_section"}
        self.assertEqual(paired, set(builders))
        self.assertEqual(producers, paired)
        self.assertTrue(all(callable(fn) for fn in builders.values()))

    def test_examples_pass_the_actual_validators(self):
        def skeleton(statement):
            return statement.split("skeleton:", 1)[1].strip().splitlines()[0]

        order = WorkOrder("wo-example", "feature", "Example")
        repair.intake(skeleton(repair.intake_statement()), order, {}, [])
        journey.validate(json.loads(skeleton(journey.instructions(order.id))))
        for station in ("reviewer-design", "reviewer-tests", "reviewer-ux", "reviewer-spec"):
            for paths in ([], ["trace.json", "frame-pair.png"]):
                statement = review_contract.statement(station, paths)
                review_contract.validate(skeleton(statement), station, paths)
                self.assertEqual(review_contract.packet_paths(statement), paths)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "artifact.json"
            refs, parts = {"anchor.png": "hash"}, {"trees": "ink outlines"}
            path.write_text(skeleton(craft.instructions(order.id, refs, {}, parts)))
            craft.read_plan(path, refs, parts)
            previous = dict(trace="trace", frames=["frame"], references=refs, comparisons=[],
                            overview="overview", checks={"trees": {"component": "trees"}})
            path.write_text(skeleton(iteration.prompt(previous, 2, order.id)))
            iteration.read_inspection(path, previous, [])
