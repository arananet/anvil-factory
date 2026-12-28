"""Compile intent and curated or researched exemplars into an executable order."""
import json
from pathlib import Path
import re
import subprocess

from .model import WorkOrder, validate_path_component


RUBRICS = {
    "visual": ["composition and hierarchy", "palette and contrast", "texture and detail", "responsive layout"],
    "service": ["observable behaviour", "error handling", "latency", "data integrity"],
    "migration": ["row parity", "rollback", "idempotence", "downtime"],
    "product": ["task completion", "accessibility", "state transitions", "failure recovery"],
}


def adapter(root, name, payload):
    """Only operator-owned programs can supply research or assessments."""
    program = (root / name).resolve(strict=True)
    if not program.is_relative_to(root):
        raise ValueError("Adapter must belong to the operator directory")
    response = subprocess.run([str(program)], input=json.dumps(payload), text=True,
                              capture_output=True, cwd=root, timeout=90, check=True)
    return json.loads(response.stdout)


def words(text):
    return set(re.findall(r"\w+", text.casefold()))


def prepare(project, root, order, intent):
    project, root = project.resolve(), root.resolve()
    validate_path_component(order, "order")
    if root.is_relative_to(project) or not intent.strip():
        raise ValueError("Provide an external operator directory and a nonempty intent")
    settings = json.loads((root / "factory.json").read_text())
    refs = list(settings.get("references", []))
    if settings.get("research"):
        refs.extend(adapter(root, settings["research"], {"intent": intent, "domains": list(RUBRICS)}))
    def score(ref):
        return len(words(intent) & words(" ".join(ref["tags"])))
    ranked = sorted((r for r in refs if score(r)), key=score, reverse=True)
    if not ranked:
        raise ValueError("No matching reference. Add an exemplar or research adapter before filing")
    best = ranked[0]
    domains = {r["domain"] for r in ranked if score(r) == score(best)}
    if len(domains) > 1:
        raise ValueError("Clarify the intended domain with a distinguishing term: " + ", ".join(sorted(domains)))
    domain = best["domain"]
    chosen = [r for r in ranked if r["domain"] == domain][:3]
    anchors = [{"source": r["source"], "standard": r["standard"]} for r in chosen]
    brief = {"intent": intent, "domain": domain, "rubric": RUBRICS[domain], "references": anchors,
             "architecture": best["architecture"], "criteria": best["criteria"]}
    policy = dict(settings["policy"])
    if settings.get("specify"):
        # Untrusted generated text cannot choose executables or change budgets.
        scenarios = adapter(root, settings["specify"], brief)
    else:
        scenarios = best
    for key in ("examples", "holdouts"):
        cases = scenarios[key]
        if not cases or not all(isinstance(c[k], str) for c in cases for k in ("input", "expected")):
            raise ValueError("Need executable text scenarios")
        policy[key] = [{"input": c["input"], "expected": c["expected"]} for c in cases]
    if {c["input"] for c in policy["examples"]} & {c["input"] for c in policy["holdouts"]}:
        raise ValueError("Private scenarios must use different inputs")
    if domain == "visual" and not policy.get("visual"):
        raise ValueError("Visual work requires a configured reference image and judge")
    policy.update(anchor=json.dumps(brief, ensure_ascii=False), domain=domain)
    data = dict(id=order, title=intent, kind="feature", description=policy["anchor"],
                surfaces=["ui"] if domain == "visual" else [])
    WorkOrder.from_dict(data)
    target = project / "work-orders" / (order + ".json")
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        raise FileExistsError(target)
    private = root / (order + ".json")
    with private.open("x") as f:
        json.dump(policy, f, indent=2)
    try:
        with target.open("x") as f:
            json.dump(data, f, indent=2)
    except Exception:
        private.unlink()
        raise
    return {"work_order": str(target), "spec": brief, "examples": policy["examples"]}
