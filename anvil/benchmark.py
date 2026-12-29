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
             ["input response", "win and restart", "render vs reference",
              "continuity with original game across scenes", "forced failure, retry and playable recovery"]),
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
    baselines = config.get("baselines", {})
    for case, baseline in baselines.items():
        if case not in selected or not all(isinstance(baseline.get(k), str) and baseline[k].strip()
                                            for k in ("product", "version", "artifact")):
            raise ValueError("Expected product, version and reference artifact for selected case")
    run = uuid.uuid4().hex
    path = root / (run + ".benchmark.json")
    schedule = [(i, key, name) for i in range(repeats) for key in selected for name in candidates]
    random.Random(config.get("seed", 0)).shuffle(schedule)
    report = dict(run=run, cap_cents=cap, trials=[], summary={})
    report["baselines"] = baselines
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
                grading = dict(task, artifact=artifact, criteria=criteria)
                if case in baselines:
                    grading["baseline"] = baselines[case]
                    criteria = [*criteria, "meets or exceeds baseline"]
                    grading["criteria"] = criteria
                grade = adapter(root, judge, grading)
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
    report["by_case"] = {case: rank([t for t in report["trials"] if t["case"] == case])
                         for case in selected}
    if config.get("labels"):
        report["calibration"] = calibration(config["labels"])
    atomic(path, report)
    return report


def rank(trials):
    """Compare equal-budget candidates within one task, including failures."""
    rows = {}
    for name in sorted({t["candidate"] for t in trials}):
        cohort = [t for t in trials if t["candidate"] == name]
        wins = sum(t["passed"] for t in cohort)
        stats = interval(wins, len(cohort))
        known = all(t["cents"] is not None for t in cohort)
        cost = sum(t["cents"] for t in cohort) if known else None
        efficiency = stats["wilson95"][0] * len(cohort) * 100 / cost if cost and wins else None
        rows[name] = dict(stats, cents=cost, usd_per_pass=cost/100/wins if known and wins else None,
                          lower_passes_per_usd=efficiency)
    return rows


def recommendation(root, route, candidates):
    """Use an explicitly selected completed comparison only for cold starts."""
    path = (root / route["report"]).resolve(strict=True)
    if not path.is_relative_to(root) or not path.name.endswith(".benchmark.json"):
        raise ValueError("Invalid operator benchmark")
    report = json.loads(path.read_text())
    case = route["case"]
    if report["baselines"][case]["version"] != route["version"]:
        raise ValueError("Benchmark version changed")
    rows = report["by_case"][case]
    if not candidates or any(m not in rows or rows[m]["n"] < 5 or
                             rows[m]["cents"] is None for m in candidates):
        return None
    eligible = {m: rows[m]["lower_passes_per_usd"] for m in candidates if rows[m]["lower_passes_per_usd"]}
    return max(eligible, key=eligible.get) if eligible else None
