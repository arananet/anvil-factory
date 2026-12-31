"""Operator-owned acceptance examples, independent grading and dispatch accounting."""
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import subprocess

from .excellence import visual_review, grade_states
from . import craft
from .controls import policy_digest
from .performance import history, architecture, interval, review_practices


class OutcomePolicy:
    @classmethod
    def load(cls, project, order):
        root = os.environ.get("ANVIL_POLICY_DIR")
        if root is None:
            from .production import required
            if required():
                raise ValueError("Production requires ANVIL_POLICY_DIR before execution")
            return None
        root = Path(root)
        if not root.is_absolute() or not root.is_dir():
            raise ValueError("ANVIL_POLICY_DIR must be an absolute directory")
        return cls(project.resolve(), root.resolve(), order)

    def __init__(self, project, root, order):
        self.project = project
        self.order = order
        self.ledger = root / "charges.sqlite"
        path = root / (order + ".json")
        if (root.is_relative_to(project) or path.is_symlink() or self.ledger.is_symlink()
                or Path(order).name != order):
            raise ValueError("Keep operator policy and ledger outside the project")
        cfg = json.loads(path.read_text(encoding="utf-8"))
        self.config = cfg
        self.probe = (root / cfg["probe"]).resolve(strict=True)
        if not self.probe.is_relative_to(root) or self.probe.is_relative_to(project):
            raise ValueError("Probe must be in the operator directory outside the project")
        self.boundary = root / (order + ".checkpoint")
        self.digest = policy_digest(path)
        self.isolated = cfg.get("isolated_runtime")
        self.metered = cfg.get("metered_gateway")
        self.root = root
        self.release = cfg.get("release_adapter")
        for key in ("visual", "isolated_runtime", "metered_gateway"):
            if key in cfg and (not isinstance(cfg[key], dict) or not cfg[key]):
                raise ValueError(f"Invalid {key} configuration")
        self.owner_budget = cfg.get("owner_minutes")
        if self.release and not self.owner_budget:
            raise ValueError("Release requires a time budget")
        if self.owner_budget is not None and (type(self.owner_budget) is not int or self.owner_budget <= 0):
            raise ValueError("Invalid owner minutes")
        self.replay = None
        self.rendered = None
        self.visual = cfg.get("visual")
        self.preference = cfg.get("preference")
        if "preference" in cfg:
            craft.require_text(self.preference, ("judge", "baseline", "sha256", "goal"))
            if not self.visual or (root / self.preference["judge"]).resolve() == (root / self.visual["judge"]).resolve():
                raise ValueError("Use a separate preference judge with interactive visual grading")
            craft.baseline(root, self.preference)
        self.explorer = cfg.get("explorer")
        if "explorer" in cfg:
            e = self.explorer
            if (not self.visual or not isinstance(e, dict) or not e.get("adapter")
                    or not isinstance(e.get("goal"), str) or not e["goal"].strip()
                    or type(e.get("steps")) is not int or not 4 <= e["steps"] <= 30
                    or type(e.get("minimum", 8)) is not int or not 1 <= e.get("minimum", 8) <= 10):
                raise ValueError("Explorer needs visual policy, goal, adapter and 4–30 steps")
        self.lesson = cfg.get("lesson")
        self.domain = cfg.get("domain", "general")
        self.repeats = cfg.get("repeats", 1)
        self.threshold = cfg.get("satisfaction", 1)
        if (type(self.repeats) is not int or not 1 <= self.repeats <= 100
                or type(self.threshold) not in (int, float) or not 0 < self.threshold <= 1):
            raise ValueError("Invalid repeat count or satisfaction rate")
        self.routes = cfg.get("benchmark_routes", {})
        self.models = cfg.get("model_candidates", {})
        self.rows = [r for r in history(root) if r["domain"] == self.domain and r["settled"]]
        self.context = ""
        if cfg.get("architecture"):
            from .operations import atomic
            modules = architecture(project)
            atomic(root / "architecture.json", modules)
            self.context = "\nProject module map: " + json.dumps(modules)[:4000]
        self.practice_review = review_practices(self.rows, cfg.get("review_prompts", []),
                                                cfg.get("practice_window", 10))
        self.public = cfg["examples"]
        self.private = cfg["holdouts"]
        self.anchor = cfg["anchor"]
        if not isinstance(self.anchor, str) or not self.anchor.strip():
            raise ValueError("Missing reference anchor")
        for suite in (self.public, self.private):
            if not isinstance(suite, list) or not suite:
                raise ValueError("Both public examples and private holdouts are required")
            for case in suite:
                if not all(isinstance(case[k], str) for k in ("input", "expected")):
                    raise ValueError("Expected text inputs and outputs")
        self.limit = cfg["builder_attempts"]
        self.cap = cfg["cap_cents"]
        self.fees = cfg["max_call_cents"] if self.metered else cfg["fixed_fee_cents"]
        self.partitions = cfg["station_cents"]
        values = [self.limit, self.cap, *self.fees.values(), *self.partitions.values()]
        if any(type(n) is not int or n <= 0 for n in values) or self.limit < 2:
            raise ValueError("Use positive integers and at least two builder attempts")
        if sum(self.partitions.values()) > self.cap or self.partitions.keys() != self.fees.keys():
            raise ValueError("Invalid station partitions")
        self.order_spent = {}
        if self.ledger.exists():
            with closing(sqlite3.connect(self.ledger)) as db:
                if db.execute("SELECT 1 FROM sqlite_master WHERE name='charges'").fetchone():
                    self.order_spent = self._spent(db)
        self.history = []
        self.passed = False
        self.selected = None  # index of the attempt a restored build was judged in

    def select(self, index):
        """The product under review was judged in this attempt, not in the last one."""
        self.selected = index

    def judged(self):
        return self.history[-1 if self.selected is None else self.selected]

    def funded(self, station):
        """Whether one more dispatch fits, without charging it."""
        fee = self.fees.get(station)
        return (fee is not None and sum(self.order_spent.values()) + fee <= self.cap
                and self.order_spent.get(station, 0) + fee <= self.partitions[station])

    def check_assessment_budget(self):
        for station, config in (("visual_judge", self.visual), ("explorer", self.explorer),
                                ("preference", self.preference)):
            if config and station not in self.fees and config.get("free") is not True:
                raise ValueError(f"Declare a fee and partition for {station} or explicitly attest free execution")

    def _spent(self, db):
        return dict(db.execute("SELECT station, sum(cents) FROM charges WHERE wo=? GROUP BY station",
                               (self.order,)))

    def charge(self, station):
        """Commit a contractual dispatch charge before handing control to an executor."""
        fee = self.fees.get(station)
        if fee is None:
            return None
        with closing(sqlite3.connect(self.ledger)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS charges (wo TEXT, station TEXT, cents INTEGER)")
            self.order_spent = self._spent(db)
            total = sum(self.order_spent.values())
            spent = self.order_spent.get(station, 0)
            if total + fee > self.cap or spent + fee > self.partitions[station]:
                return None
            db.execute("INSERT INTO charges VALUES (?,?,?)", (self.order, station, fee))
        self.order_spent[station] = spent + fee
        return fee

    def settle(self, station, reserved, actual):
        if type(actual) is not int or not 0 <= actual <= reserved:
            raise ValueError("Invalid gateway charge. Retaining full reservation")
        if actual < reserved:
            with closing(sqlite3.connect(self.ledger)) as db, db:
                db.execute("INSERT INTO charges VALUES (?,?,?)", (self.order, station, actual - reserved))
                self.order_spent = self._spent(db)
        return actual

    def prompt(self, station):
        if station not in ("intake", "spec-writer", "builder") and not station.startswith("reviewer"):
            return ""
        text = ("\n## Executable acceptance criteria\nReference: " + self.anchor +
                "\nExamples (stdin and expected stdout): " + json.dumps(self.public))
        if station in ("intake", "spec-writer"):
            text += "\nTranslate intent into domain terms, constraints and measurable criteria tied to this reference."
        if self.history and station == "builder":
            text += ("\nInspect the previous execution against the reference. Correct gaps and record "
                     "what you observed and changed in your builder report.\n" +
                     json.dumps(self.history[-1]["observations"]))
        return text + self.context

    def observe(self, case):
        # Only the input crosses the probe boundary. Never expose the answer key.
        result = subprocess.run([str(self.probe), str(self.project)], cwd=self.probe.parent,
                                input=case["input"], text=True, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, timeout=30,
                                env={"PATH": os.defpath, "LANG": "C.UTF-8"})
        return result.returncode == 0 and result.stdout == case["expected"], result.stdout[:2000]

    def inspect(self, builder_report, captures=()):
        self.passed = False
        self.selected = None
        record = {"attempt": len(self.history) + 1, "observations": [],
                  "builder_report": builder_report[:4000], "excellence": "pending", "holdouts": "pending"}
        self.history.append(record)
        try:
            for case in self.public:
                ok, output = self.observe(case)
                record["observations"].append({"actual": output, "match": ok})
            if self.explorer:
                if not self.rendered:
                    raise ValueError("Missing exploration")
                for trace in self.rendered[1]:
                    result = trace["states"][-1]["exploration"]
                    record["observations"].append(dict(exploration=result, match=result["passed"]))
            if self.visual:
                if self.replay:
                    comparison = grade_states(self, *self.rendered)
                else:
                    comparison = visual_review(self.root, self.visual, captures, self.project,
                                               len(self.history), review=len(self.history) > 1)
                record["observations"].append({"visual": comparison, "match": comparison.get("passed", False)})
            if self.preference:
                if not self.replay:
                    raise ValueError("Preference requires interactive replay")
                result = craft.preference(self, self.rendered[0])
                record["observations"].append(dict(preference=result, match=result["passed"]))
            if len(self.history) > 1:
                record["excellence"] = "pass" if all(x["match"] for x in record["observations"]) else "fail"
                # Evaluate every scenario without publishing individual results.
                stats = self.suite()
                record["satisfaction"] = stats
                record["holdouts"] = "pass" if stats["rate"] >= self.threshold else "fail"
                self.passed = record["excellence"] == record["holdouts"] == "pass"
        except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, ImportError):
            record["error"] = "Missing or invalid execution or visual evidence"
        return self.passed

    def suite(self):
        results = [self.observe(case)[0] for _ in range(self.repeats) for case in self.private]
        return dict(interval(sum(results), len(results)), wins=sum(results))

    def restore_replay(self, run):
        if not self.visual:
            return
        if len(run) != 32 or any(c not in "0123456789abcdef" for c in run):
            raise ValueError("Invalid run")
        packet = json.loads((self.root / (run + ".ready")).read_text())
        if packet["policy_digest"] != self.digest or packet["work_order_id"] != self.order:
            raise ValueError("Wrong replay policy")
        self.replay = packet.get("replay")
        if self.replay:
            self.history = [{"observations": packet["evidence"]}]

    def verify(self):
        if self.replay:
            self.check_assessment_budget()
            import uuid
            from .journey import capture
            directory = self.project / "runs" / self.order / ("journey-" + uuid.uuid4().hex)
            _, traces = capture(self.project, directory, explorer=self if self.explorer else None, **self.replay)
            if self.explorer and not all(t["states"][-1]["exploration"]["passed"] for t in traces):
                return False
            if not grade_states(self, directory, traces)["passed"]:
                return False
            if self.preference and not craft.preference(self, directory)["passed"]:
                return False
        elif self.preference:
            return False
        elif self.visual:
            from .capture import capture_breakpoints
            capture = capture_breakpoints(self.project, self.project / "runs" / self.order / "evidence")
            if not capture["success"] or not visual_review(
                    self.root, self.visual, capture["captures"], self.project, "verify")["passed"]:
                return False
        return all(self.observe(case)[0] for case in self.public) and self.suite()["rate"] >= self.threshold

    def summary(self):
        return {"practice_review": self.practice_review, "release_controlled": bool(self.release), "policy_digest": self.digest, "metered": bool(self.metered), "domain": self.domain, "anchor": self.anchor, "examples": self.public, "attempts": self.history,
                "order_spent_cents": dict(self.order_spent), "station_cents": self.partitions,
                "attempt_limit": self.limit, "cap_cents": self.cap, "passed": self.passed}


def delivery_state(report):
    checks = report.get("verify_results") or []
    if (report.get("deployment_status") in ("deployed_verified", "deployed_and_healthy")
            and checks and all(c.get("status") == "pass" for c in checks)):
        return "verified_deployment"
    if report.get("verdict") in ("packet_ready", "approved", "human_required"):
        return "awaiting_delivery_evidence"
    return "unverified"
