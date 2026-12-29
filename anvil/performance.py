"""Operator-side outcome cohorts, pricing and adaptive selection."""
import ast
from contextlib import closing
import json
import math
import sqlite3
from statistics import median


def interval(wins, n):
    if not n:
        return {"n": 0, "rate": None, "wilson95": None}
    p, z = wins / n, 1.96
    center = p + z*z/(2*n)
    delta = z * math.sqrt((p*(1-p) + z*z/(4*n))/n)
    return {"n": n, "rate": p, "wilson95": [max(0, (center-delta)/(1+z*z/n)),
                                             min(1, (center+delta)/(1+z*z/n))]}


def architecture(project):
    """Refresh the module map from source. Do not import or execute it."""
    modules = {}
    for path in sorted(project.rglob("*.py")):
        rel = path.relative_to(project)
        if path.is_symlink() or any(p.startswith(".") or p in ("runs", "node_modules") for p in rel.parts):
            continue
        if path.stat().st_size > 300000:
            continue
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except (SyntaxError, UnicodeError, OSError):
            continue
        modules[str(rel)] = dict(
            imports=sorted({x.module for x in tree.body if isinstance(x, ast.ImportFrom) and x.module}
                           | {a.name for x in tree.body if isinstance(x, ast.Import) for a in x.names})[:12],
            api=[x.name for x in tree.body if isinstance(x, (ast.FunctionDef, ast.ClassDef, ast.AsyncFunctionDef))
                 and not x.name.startswith("_")][:12])
    return modules


def record(policy, report):
    from .operations import atomic, now
    run = report["run_id"]
    attempts = report["outcome"]["attempts"]
    stations = {}
    for s in report["steps"]:
        if s.get("executed_model") and s.get("cost") is not None:
            key = s["station"]
            entry = stations.setdefault(key, {"model": s["executed_model"], "usd": 0})
            if entry["model"] != s["executed_model"]:
                entry["model"] = None
            entry["usd"] += s["cost"]
    row = dict(run=run, domain=policy.domain, order=policy.order, at=now(), stations=stations,
               passed=report["outcome"]["passed"], verdict=report["verdict"],
               practices=sorted({p for ids in report["practices"]["resolved"].values() for p in ids}),
               samples=[a["satisfaction"] for a in attempts if a.get("satisfaction")])
    atomic(policy.root / (run + ".sample"), row)


def history(root):
    rows = []
    for path in root.glob("*.sample"):
        row = json.loads(path.read_text())
        receipt = path.with_suffix(".release")
        state = json.loads(receipt.read_text()) if receipt.exists() else {}
        row["production"] = list(state.get("actions", {}).values())
        row.update(settled="delivered" in state or row["verdict"] in
                   {"failed", "gate_failed", "budget_exceeded", "rejected", "changes_requested"},
                   delivered=state.get("delivered") is True and row["passed"],
                   gate=state.get("gate_seconds"), owner=state.get("owner_minutes"))
        rows.append(row)
    return sorted(rows, key=lambda r: r["at"])


def choose(rows, station, candidates, minimum=5):
    scores = {}
    for model in candidates:
        cohort = [r for r in rows if r["stations"].get(station, {}).get("model") == model]
        if len(cohort) < minimum:
            return None
        wins = sum(r["delivered"] for r in cohort)
        if wins:
            lower = interval(wins, len(cohort))["wilson95"][0]
            cost = sum(r["stations"][station]["usd"] for r in cohort)
            scores[model] = lower * len(cohort) / max(cost, 0.01)
    return max(scores, key=scores.get) if scores else None


def review_practices(rows, ids, window):
    """Flag prompt practices with no uplift against comparable orders."""
    if type(window) is not int or window < 2:
        raise ValueError("A practice window needs at least two runs per cohort")
    decisions = {}
    for key in ids:
        treated = [r for r in rows if key in r["practices"]][-window:]
        control = [r for r in rows if key not in r["practices"]][-window:]
        if min(len(control), len(treated)) < window:
            continue
        delta = (sum(r["delivered"] for r in treated) - sum(r["delivered"] for r in control))/window
        decisions[key] = {"delta": delta, "recommendation": "inbox" if delta <= 0 else "keep"}
    return decisions


def metrics(root):
    rows = history(root)
    by_type = {}
    for domain in sorted({r["domain"] for r in rows}):
        cohort = [r for r in rows if r["domain"] == domain]
        samples = [s for r in cohort for s in r["samples"]]
        resolved = [r for r in cohort if r["settled"]]
        signals = [a for row in cohort for a in row["production"]]
        latency = [a["latency_ms"] for a in signals if "latency_ms" in a]
        by_type[domain] = dict(failed_actions=sum(not a["ok"] for a in signals),
                               feedback_count=sum("feedback" in a for a in signals),
                               median_latency_ms=median(latency) if latency else None,
                               pending=len(cohort)-len(resolved),
                               delivery=interval(sum(r["delivered"] for r in resolved), len(resolved)),
                               satisfaction=interval(sum(s["wins"] for s in samples), sum(s["n"] for s in samples)))
    n = len({r["order"] for r in rows if r["delivered"]})
    usd = None
    if (root / "charges.sqlite").exists():
        with closing(sqlite3.connect(root / "charges.sqlite")) as db:
            total = db.execute("SELECT sum(cents) FROM charges").fetchone()[0]
            usd = total / 100 if total is not None else None
    gates = sorted(r["gate"] for r in rows if r["gate"] is not None)
    minutes = [r["owner"] for r in rows if r["owner"] is not None]
    return dict(delivered=n, usd=usd, usd_per_delivery=usd/n if n and usd is not None else None,
                owner_minutes_per_delivery=sum(minutes)/n if n and len(minutes) == len(rows) else None,
                missing_owner_times=len(rows)-len(minutes), median_seconds=median(gates) if gates else None,
                p90_seconds=gates[math.ceil(.9*len(gates))-1] if gates else None, by_type=by_type)
