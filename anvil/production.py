"""Pre-dispatch requirements for the operator-controlled production line."""
import hashlib
import os

from . import iteration, standard


ASSESSORS = ("visual_judge", "explorer", "preference")
DETERMINISTIC = {"checks-gate", "approver", "triage-human", "deployer", "observer"}


def required():
    return os.environ.get("ANVIL_PRODUCTION") == "1"


def validate_change(change):
    if (not isinstance(change, dict) or change.get("metric") not in
            ("delivery_rate", "usd_per_delivery", "owner_minutes_per_delivery", "excellence_rate")
            or type(change.get("improvement")) not in (int, float)
            or not 0 < change["improvement"] < float("inf")
            or not isinstance(change.get("verify"), str) or not change["verify"].strip()):
        raise ValueError("Declare a measurable outcome improvement and a real-run verification plan")


def dispatches(config, stations=None, sizes=None, attempts=None):
    """How many paid dispatches each station of an order needs. The only place
    that decides it: preflight, the visual budget, the published envelope and
    an operator's broker all read this number (issue #103)."""
    from .capture import DEFAULT_BREAKPOINTS
    from .journey import PHASES
    attempts = attempts or config["builder_attempts"]
    if stations is None:
        stations = [s for s in config["fixed_fee_cents"] if s not in ASSESSORS]
    counts = {name: attempts if name == "builder" else 1 for name in stations}
    visual = config.get("visual")
    if visual:
        # Every build is judged, and again before approval and at release.
        rounds = attempts + 2
        sizes = DEFAULT_BREAKPOINTS if sizes is None else sizes
        counts["visual_judge"] = rounds * (1 if visual.get("batch_frames") is True else len(PHASES) * len(sizes))
        if config.get("preference"):
            counts["preference"] = 2 * rounds
        if config.get("explorer"):
            counts["explorer"] = (config["explorer"]["steps"] + 1) * len(sizes) * rounds
    return counts


def shape(policy):
    """What sizes an order, read from a loaded policy."""
    return dict(builder_attempts=policy.limit, visual=policy.visual, explorer=policy.explorer,
                preference=policy.preference)


def funding(fees, partitions, counts, spent=None):
    """Compare what each station needs with what its partition holds."""
    result = {}
    for name, calls in counts.items():
        if name in ASSESSORS and name not in fees:
            continue  # attested free by the operator, checked by check_assessment_budget
        fee, held = fees.get(name), partitions.get(name, 0)
        needed = None if fee is None else fee * calls + (spent or {}).get(name, 0)
        result[name] = dict(dispatches=calls, fee_cents=fee, required_cents=needed, partition_cents=held,
                            funded=needed is not None and needed <= held)
    return result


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
        scenes = {key: hashlib.sha256((policy.project / name).read_bytes()).hexdigest()
                  for key, name in iteration.scenes(policy.project).items()}
        if (not image.is_relative_to(policy.root) or visual.get("sha256") not in {*refs.values(), *scenes.values()}
                or hashlib.sha256(image.read_bytes()).hexdigest() != visual["sha256"]):
            raise ValueError("Builder and judge must share the frozen anchor")
        agree_scenes(policy, scenes)
        standard.require_agreement(policy.project, order, refs)
        programs.append(policy.root / visual["judge"])
    for config, key in ((policy.explorer, "adapter"), (policy.preference, "judge")):
        if config:
            programs.append(policy.root / config[key])
    for path in programs:
        if not path.resolve().is_relative_to(policy.root) or not path.is_file() or not os.access(path, os.X_OK):
            raise ValueError("Missing trusted operator executable")
    policy.check_assessment_budget()
    plan = funding(policy.fees, policy.partitions, dispatches(shape(policy), set(stages) - DETERMINISTIC),
                   None if recovering else policy.order_spent)
    for name in set(stages) - DETERMINISTIC:
        if not plan[name]["funded"]:
            raise ValueError("Insufficient production partition for " + name)


def agree_scenes(policy, scenes):
    """The builder sees the same scenes the judge compares with, no more and no fewer."""
    private = policy.visual.get("scenes") or {}
    if {key: item.get("sha256") for key, item in private.items()} != scenes:
        raise ValueError("Builder and judge must share every reference scene")
    for item in private.values():
        image = (policy.root / item["reference"]).resolve(strict=True)
        if not image.is_relative_to(policy.root) or hashlib.sha256(image.read_bytes()).hexdigest() != item["sha256"]:
            raise ValueError("Reference scene changed after filing")


def visual_budget(policy, serving):
    from .capture import DEFAULT_BREAKPOINTS
    if not isinstance(serving, dict) or not (serving.get("static_root") or serving.get("serve_command")):
        raise ValueError("Production needs a runnable preview")
    sizes = serving.get("breakpoints", DEFAULT_BREAKPOINTS)
    if not any(all(size[k] == policy.visual[k] for k in ("width", "height")) for size in sizes):
        raise ValueError("No configured viewport matches the reference")
    if policy.visual.get("scenes"):
        from .journey import PHASES
        if set(policy.visual["scenes"]) != {f"{s['width']}x{s['height']}/{p}" for s in sizes for p in PHASES}:
            raise ValueError("Every viewport and phase needs its reference scene")
    counts = {k: v for k, v in dispatches(shape(policy), (), sizes).items() if k in ASSESSORS}
    for station, item in funding(policy.fees, policy.partitions, counts).items():
        if not item["funded"]:
            raise ValueError("Insufficient evaluation budget for " + station)


def published(policy, stages, serving=None, max_loopbacks=0):
    """The same plan for the run's envelope, with what a correction round adds."""
    sizes = serving.get("breakpoints") if isinstance(serving, dict) else None
    plan = funding(policy.fees, policy.partitions, dispatches(shape(policy), set(stages) - DETERMINISTIC, sizes))
    warnings = []
    for name, item in sorted(plan.items()):
        if name.startswith("reviewer") and item["fee_cents"]:
            item["affordable_dispatches"] = item["partition_cents"] // item["fee_cents"]
            if item["affordable_dispatches"] < 1 + max_loopbacks:
                warnings.append(f"{name} is funded for {item['affordable_dispatches']} dispatches, fewer than the "
                                f"{1 + max_loopbacks} rounds this run allows")
        elif not item["funded"]:
            warnings.append(f"{name} needs {item['dispatches']} dispatches and its partition does not hold them")
    return plan, warnings
