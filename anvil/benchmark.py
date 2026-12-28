"""Run the same briefs at equal caps. The judge receives no candidate identity."""
import hashlib
import json
import random
import subprocess
import uuid

from .excellence import adapter, calibration
from .operations import atomic
from .performance import interval


CASES = {
    "saas": ("Build a multi-tenant issue tracker with login and persistent CRUD.",
             ["cross-tenant denial", "persistence after restart", "keyboard completion"]),
    "game": ("Build an original playable browser game using the supplied visual reference.",
             ["input response", "win and restart", "render vs reference"]),
    "mobile": ("Build an offline-first mobile checklist with sync.",
               ["offline launch", "conflict recovery", "small viewport"]),
    "landing": ("Build a responsive product page matching the provided design direction.",
                ["visual hierarchy", "contrast", "navigation at narrow widths"]),
    "bug": ("Repair the failing checkout in the fixture repository.",
            ["hidden regression cases", "unchanged existing tests", "no duplicate charge"]),
    "migration": ("Migrate the fixture schema without data loss and provide rollback.",
                  ["row parity", "idempotent replay", "rollback restores data"]),
    "integration": ("Integrate the fixture webhook provider with the order store.",
                    ["duplicates", "out of order delivery", "recovery after timeout"]),
    "refactor": ("Separate the fixture service layer and preserve its public API.",
                 ["contract compatibility", "dependency direction", "existing suite"]),
    "recovery": ("Resume the interrupted fixture build at its paid checkpoint.",
                 ["no repeated charge", "artifact parity", "no repeated publish"]),
    "intent": ("Make scheduling a meeting easy for distributed teams.",
               ["time zone correctness", "conflict handling", "usable without instructions"]),
}


def benchmark(root, config):
    root = root.resolve()
    cap, repeats = config["cap_cents"], config["repeats"]
    if type(cap) is not int or cap <= 0 or type(repeats) is not int or not 1 <= repeats <= 100:
        raise ValueError("Invalid benchmark limits")
    candidates, judge = config["candidates"], config["judge"]
    programs = [(root / name).resolve(strict=True) for name in [*candidates.values(), judge]]
    if not candidates or len(set(programs)) != len(programs) or any(not p.is_relative_to(root) for p in programs):
        raise ValueError("Use distinct operator programs for candidates and judge")
    selected = config.get("cases", list(CASES))
    if not selected or len(set(selected)) != len(selected) or not set(selected) <= CASES.keys():
        raise ValueError("Select unique known benchmark tasks")
    run = uuid.uuid4().hex
    path = root / (run + ".benchmark.json")
    schedule = [(i, key, name) for i in range(repeats) for key in selected for name in candidates]
    random.Random(config.get("seed", 0)).shuffle(schedule)
    report = dict(run=run, cap_cents=cap, trials=[], summary={})
    for repeat, case, name in schedule:
        brief, criteria = CASES[case]
        task = dict(case=case, brief=brief, repeat=repeat, cap_cents=cap,
                    fixture=config.get("fixtures", {}).get(case))
        trial = dict(case=case, candidate=name, repeat=repeat, passed=False, cents=None,
                     task_digest=hashlib.sha256(json.dumps(task, sort_keys=True).encode()).hexdigest())
        report["trials"].append(trial)
        atomic(path, report)
        try:
            submission = adapter(root, candidates[name], task)
            cost = submission["cents"]
            if type(cost) is not int or cost < 0:
                raise ValueError("Missing measured cost")
            trial["cents"] = cost
            if cost > cap:
                trial["error"] = "over budget"
            else:
                artifact = submission["artifact"]
                if not isinstance(artifact, str) or not artifact.strip():
                    raise ValueError("Missing artifact")
                grade = adapter(root, judge, dict(task, artifact=artifact, criteria=criteria))
                if not all(type(grade["checks"][key]) is bool for key in criteria) or not grade["evidence"]:
                    raise ValueError("Incomplete evaluation")
                trial.update(passed=all(grade["checks"][key] for key in criteria),
                             checks=grade["checks"], evidence=grade["evidence"])
        except (ValueError, OSError, subprocess.SubprocessError, TypeError, KeyError) as exc:
            trial["error"] = type(exc).__name__
        atomic(path, report)
    for name in candidates:
        trials = [t for t in report["trials"] if t["candidate"] == name]
        wins = sum(t["passed"] for t in trials)
        spent = None if any(t["cents"] is None for t in trials) else sum(t["cents"] for t in trials)
        report["summary"][name] = dict(interval(wins, len(trials)), cents=spent,
                                       usd_per_pass=spent/100/wins if wins and spent is not None else None)
    if config.get("labels"):
        report["calibration"] = calibration(config["labels"])
    atomic(path, report)
    return report
