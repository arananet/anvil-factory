"""Pre-dispatch requirements for the operator-controlled production line."""
import hashlib
import os

from . import iteration


def required():
    return os.environ.get("ANVIL_PRODUCTION") == "1"


def validate_change(change):
    if (not isinstance(change, dict) or change.get("metric") not in
            ("delivery_rate", "usd_per_delivery", "owner_minutes_per_delivery", "excellence_rate")
            or type(change.get("improvement")) not in (int, float)
            or not 0 < change["improvement"] < float("inf")
            or not isinstance(change.get("verify"), str) or not change["verify"].strip()):
        raise ValueError("Declare a measurable outcome improvement and a real-run verification plan")


def preflight(policy, stages, interactive, order, recovering=False):
    if not policy.release or not policy.owner_budget or not (policy.isolated or policy.metered):
        raise ValueError("Production needs a release adapter, owner budget and isolated or remote executor")
    if policy.metered and policy.config.get("remote_isolation_verified") is not True:
        raise ValueError("Remote builder isolation must be verified by the operator")
    if not any(s.startswith("reviewer-") for s in stages):
        raise ValueError("Production needs an independent reviewer")
    if {c["input"] for c in policy.private} & {c["input"] for c in policy.public}:
        raise ValueError("Private checks must use distinct inputs")
    if type(policy.config.get("repeatable")) is not bool:
        raise ValueError("Declare whether the work is repeatable")
    if policy.config["repeatable"] and policy.repeats < 2:
        raise ValueError("Repeatable work needs multiple scenario executions")
    if policy.config.get("changes_factory") is True or policy.config.get("mechanism") is not None:
        validate_change(policy.config.get("mechanism"))
    lesson = policy.lesson or {}
    if not all(lesson.get(k) for k in ("references", "criteria", "vocabulary")):
        raise ValueError("Enrich the intent with references, vocabulary and acceptance criteria")
    programs = [policy.probe, policy.root / policy.release]
    if interactive or policy.domain == "visual":
        if not interactive or not policy.visual or "spec-writer" not in stages:
            raise ValueError("Interactive work requires a journey and independent visual grading")
        visual = policy.visual
        image = (policy.root / visual["reference"]).resolve(strict=True)
        refs = iteration.references(policy.project, order)
        if (not image.is_relative_to(policy.root) or visual.get("sha256") not in refs.values()
                or hashlib.sha256(image.read_bytes()).hexdigest() != visual["sha256"]):
            raise ValueError("Builder and judge must share the frozen anchor")
        programs.append(policy.root / visual["judge"])
    for config, key in ((policy.explorer, "adapter"), (policy.preference, "judge")):
        if config:
            programs.append(policy.root / config[key])
    for path in programs:
        if not path.resolve().is_relative_to(policy.root) or not path.is_file() or not os.access(path, os.X_OK):
            raise ValueError("Missing trusted operator executable")
    policy.check_assessment_budget()
    deterministic = {"checks-gate", "approver", "triage-human", "deployer", "observer"}
    for name in set(stages) - deterministic:
        calls = policy.limit if name == "builder" else 1
        spent = policy.order_spent.get(name, 0)
        if name not in policy.fees or policy.partitions[name] < policy.fees[name] * calls + (0 if recovering else spent):
            raise ValueError("Insufficient production partition for " + name)


def visual_budget(policy, serving):
    from .capture import DEFAULT_BREAKPOINTS
    from .journey import PHASES
    if not isinstance(serving, dict) or not (serving.get("static_root") or serving.get("serve_command")):
        raise ValueError("Production needs a runnable preview")
    sizes = serving.get("breakpoints", DEFAULT_BREAKPOINTS)
    if not any(all(size[k] == policy.visual[k] for k in ("width", "height")) for size in sizes):
        raise ValueError("No configured viewport matches the reference")
    # Fund each attempt plus rechecks before approval and at release.
    rounds = policy.limit + 2
    calls = 1 if policy.visual.get("batch_frames") is True else len(PHASES) * len(sizes)
    counts = {"visual_judge": calls * rounds}
    if policy.preference:
        counts["preference"] = 2 * rounds
    if policy.explorer:
        counts["explorer"] = (policy.explorer["steps"] + 1) * len(sizes) * rounds
    for station, count in counts.items():
        if station in policy.fees and count * policy.fees[station] > policy.partitions[station]:
            raise ValueError("Insufficient evaluation budget for " + station)
