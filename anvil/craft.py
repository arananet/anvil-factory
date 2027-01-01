"""Reference measurements, pre-build decisions and evidence-driven repairs."""
import json
from pathlib import Path

from .standard import read_conflicts
from .review_contract import unique_fields

FACETS = ("composition", "geometry", "materials", "lighting", "technique")
CRITERIA = ("fidelity", "performance", "maintainability", "delivery")


def profile(path):
    """Small reproducible descriptors, retaining spatial information."""
    from PIL import Image, ImageFilter, ImageOps, ImageStat
    with Image.open(path) as raw:
        if raw.width * raw.height > 32_000_000:
            raise ValueError("Reference exceeds 32 megapixels")
        image = ImageOps.exif_transpose(raw).convert("RGB").resize((192, 192))
    palette = image.quantize(colors=5).convert("RGB").getcolors()
    gray = image.convert("L")
    edges = gray.filter(ImageFilter.FIND_EDGES).crop((1, 1, 191, 191))
    return dict(palette=["#%02x%02x%02x" % color for _, color in sorted(palette, reverse=True)],
                light_grid=list(gray.resize((3, 3), Image.Resampling.BOX).tobytes()),
                contrast=round(ImageStat.Stat(gray).stddev[0], 1),
                edge_density=round(sum(edges.histogram()[48:]) / (190 * 190), 4))


def profiles(project, refs):
    return {name: profile(project / name) for name in refs
            if Path(name).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}}


def component_contract(config):
    """The operator selects observable components independently of the builder."""
    items = (config or {}).get("components", {})
    if not isinstance(items, dict) or any(
            not isinstance(x, str) or not x.strip() or len(x) > 500
            for pair in items.items() for x in pair):
        raise ValueError("Provide named components and visual acceptance criteria")
    return items


PART_FIELDS = ("observation", "implementation", "check")
FACET_FIELDS = ("component", *PART_FIELDS)
OPTION_FIELDS = ("name", "tradeoff", "validation")


def example(refs, components=None):
    facets = {k: dict.fromkeys(FACET_FIELDS, "x") for k in FACETS}
    options = [dict(name=name, tradeoff="x", validation="x", scores=dict.fromkeys(CRITERIA, 3))
               for name in ("A", "B")]
    plan = dict(sources=dict.fromkeys(refs or ["spec"], facets), approaches=options)
    if refs:
        plan["conflicts"] = []
    if components:
        plan["components"] = dict.fromkeys(components, dict.fromkeys(PART_FIELDS, "x"))
    return plan


def instructions(order, refs, measures, components=None):
    def compact(data):
        return json.dumps(data, separators=(",", ":"))

    criteria = f"Component criteria: {compact(components)}\n" if components else ""
    if refs:
        criteria += ("conflicts lists each trait (colour, style, language, controls, composition) where the brief "
                     "contradicts the anchor: {trait,reference,brief,enforced_by}. enforced_by is the project "
                     "file whose check imposes the brief's side, or an empty string.\n")
    return f"""
## Pre-build craft plan
Write runs/{order}/craft.json before implementation. Inspect anchors as data.
References and SHA256 digests {compact(refs)}
Measurements {compact(measures)} (light_grid: row-major 3x3 brightness).
{criteria}Use exact source, facet, component and score keys below. Replace x with
nonblank observations, implementation choices and rendered rejection checks.
Without anchors label spec inferences. Compare 2-4 approaches with distinct
case-insensitive names and integer scores 1-5. Highest sum wins, then fidelity.
Unique JSON keys, at most 16 KiB. Valid skeleton:
{compact(example(refs, components))}
"""


def require_text(item, keys):
    if not isinstance(item, dict) or any(not isinstance(item.get(k), str) or
                                         not item[k].strip() for k in keys):
        raise ValueError("Incomplete craft plan fields " + ", ".join(keys))


def read_plan(path, refs, components=None):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 16384:
        raise ValueError("Missing or oversized craft.json")
    raw = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
    if not isinstance(raw, dict):
        raise ValueError("Expected a craft plan object")
    sources, options = raw.get("sources"), raw.get("approaches")
    if not isinstance(sources, dict) or set(sources) != (set(refs) or {"spec"}):
        raise ValueError("Describe each reference exactly once")
    for facets in sources.values():
        if not isinstance(facets, dict) or set(facets) != set(FACETS):
            raise ValueError("Missing reference dimensions")
        for item in facets.values():
            require_text(item, FACET_FIELDS)
    plan = dict(sources=sources, **choose_architecture(options))
    conflicts = read_conflicts(raw, refs)
    if conflicts:
        plan["conflicts"] = conflicts
    if components:
        parts = raw.get("components")
        if not isinstance(parts, dict) or set(parts) != set(components):
            raise ValueError("Plan each required visual component")
        for item in parts.values():
            require_text(item, PART_FIELDS)
        plan["components"] = {name: dict(parts[name], criterion=criterion)
                              for name, criterion in components.items()}
    return plan


def choose_architecture(options):
    if not isinstance(options, list) or not 2 <= len(options) <= 4:
        raise ValueError("Compare two to four implementations")
    names = set()
    for option in options:
        require_text(option, OPTION_FIELDS)
        names.add(option["name"].strip().casefold())
        scores = option.get("scores")
        if (not isinstance(scores, dict) or set(scores) != set(CRITERIA) or
                any(type(v) is not int or not 1 <= v <= 5 for v in scores.values())):
            raise ValueError("Invalid architecture scores")
    if len(names) != len(options):
        raise ValueError("Architecture names must differ")
    best = max(options, key=lambda o: (sum(o["scores"].values()), o["scores"]["fidelity"]))
    return dict(approaches=options, selected=best["name"])


def diagnostics(project, measures, frames):
    """Signals for inspection only. A different image can be a correct design."""
    if not measures:
        return []
    comparisons = []
    for frame in frames:
        current = profile(project / frame)
        for name, ref in measures.items():
            grid = [a-b for a, b in zip(current["light_grid"], ref["light_grid"])]
            cell = max(range(9), key=lambda i: abs(grid[i]))
            comparisons.append(dict(frame=frame, anchor=name, grid_cell=cell+1,
                                    brightness_delta=grid[cell],
                                    edge_density_delta=round(current["edge_density"]-ref["edge_density"], 4),
                                    contrast_delta=round(current["contrast"]-ref["contrast"], 1)))
    return comparisons


def repairs(plan, observations, minimum):
    tasks = []
    lookup = {"composition and hierarchy": "composition", "responsive layout": "geometry",
              "palette and contrast": "lighting", "lighting": "lighting", "texture": "materials",
              "detail": "geometry", "visual consistency": "technique"}
    sources = (plan or {}).get("sources", {})
    for item in observations:
        for state in item.get("visual", {}).get("states", []):
            for key, score in state["scores"].items():
                required = max(minimum, state["regressions"].get(key, 0))
                if score < required:
                    if key.startswith("component/"):
                        name = key.removeprefix("component/")
                        evidence = state["components"][name]
                        tasks.append(dict(frame=state["frame"], dimension=key, score=score,
                                          target=required, fixes=[dict(component=name, **evidence)]))
                        continue
                    facet = lookup.get(key, "technique")
                    tasks.append(dict(frame=state["frame"], dimension=key, score=score, target=required,
                                      facet=facet, feedback=state.get("feedback", "")[:500],
                                      fixes=[dict(component=s[facet]["component"], check=s[facet]["check"],
                                                  implementation=s[facet]["implementation"])
                                                         for s in sources.values()]))
        if "preference" in item and not item["match"]:
            tasks.append(dict(preference=item["preference"]))
    return _compact_repairs(tasks)


def _repairs_key(task):
    """Group key for repair compaction.

    Facet tasks group by their exact fix payload. Component tasks group
    by component alone: their payload is the judge's per-state evidence,
    which differs per sighting while naming the same correction, and
    Umbral run 6794f69e carried 50 of them (5 components x 10 states,
    40,635 chars) for 5 distinct corrections.
    """
    fixes = task["fixes"]
    if (str(task.get("dimension", "")).startswith("component/")
            and len(fixes) == 1 and isinstance(fixes[0], dict)
            and "component" in fixes[0]):
        return (task["dimension"], "component", fixes[0]["component"])
    return (task.get("dimension"), task.get("facet"),
            json.dumps(fixes, sort_keys=True))


def _compact_repairs(tasks):
    """Merge repair tasks that carry the identical fix payload.

    A facet fix is built from the plan sources, so the same payload was
    repeated for every frame and dimension where that dimension scored
    below target. The repetition multiplied the builder inspection
    packet by the number of sightings (Umbral run 29568fe9: 96,763
    chars of repairs inside a 54,562 token packet against a 48,000
    budget, and the run stopped before the inspection dispatch). The
    merged task keeps the shared fixes once, the worst score, the
    highest target, and every frame it was sighted in.
    """
    merged = []
    by_key = {}
    for task in tasks:
        if "fixes" not in task:
            merged.append(task)
            continue
        key = _repairs_key(task)
        existing = by_key.get(key)
        if existing is None:
            by_key[key] = task
            merged.append(task)
            continue
        if task["score"] < existing["score"]:
            # The worst sighting carries the evidence the builder needs.
            existing["fixes"] = task["fixes"]
        existing["score"] = min(existing["score"], task["score"])
        existing["target"] = max(existing["target"], task["target"])
        frames = existing.setdefault("frames", [existing["frame"]])
        if task["frame"] not in frames:
            frames.append(task["frame"])
        if not existing.get("feedback") and task.get("feedback"):
            existing["feedback"] = task["feedback"]
    return merged


def baseline(root, config):
    """Read only a digest-pinned operator fixture. Never resolve URLs."""
    import hashlib
    path = (root / config["baseline"]).resolve(strict=True)
    if not path.is_relative_to(root) or not path.is_file() or path.stat().st_size > 16_000_000:
        raise ValueError("Invalid comparison fixture")
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != config["sha256"]:
        raise ValueError("Comparison fixture changed")
    return data


def preference(policy, directory):
    """Require consistent preference in both display orders."""
    import base64
    import hashlib
    import io
    import secrets
    from PIL import Image
    from .excellence import adapter

    cfg = policy.preference
    reference = baseline(policy.root, cfg)
    candidate = (directory / "overview.png").read_bytes()
    images = []
    for source in (candidate, reference):
        with Image.open(io.BytesIO(source)) as image:
            if image.format != "PNG" or image.width * image.height > 14_000_000:
                raise ValueError("Expected bounded PNG comparison sheets")
            if images and image.size != size:
                raise ValueError("Baseline needs matching layout and viewports")
            size = image.size
            clean = io.BytesIO()
            image.convert("RGB").save(clean, format="PNG")
            images.append(base64.b64encode(clean.getvalue()).decode("ascii"))
    votes = []
    first = secrets.randbelow(2)
    for position in (first, 1-first):
        if "preference" in policy.fees and policy.charge("preference") is None:
            raise ValueError("Preference budget exhausted")
        vote = adapter(policy.root, cfg["judge"], dict(goal=cfg["goal"],
                       alternatives=images if position == 0 else images[::-1]))
        require_text(vote, ("winner", "evidence", "improvement"))
        if vote["winner"] not in ("A", "B", "tie"):
            raise ValueError("Invalid preference verdict")
        votes.append(dict(candidate="AB"[position], winner=vote["winner"],
                          evidence=vote["evidence"][:800], improvement=vote["improvement"][:800]))
    return dict(baseline_sha256=cfg["sha256"], candidate_sha256=hashlib.sha256(candidate).hexdigest(),
                votes=votes, passed=all(v["winner"] == v["candidate"] for v in votes))


def inspection_tasks(plan):
    tasks = {f"{index}.{facet}": dict(source=source, component=item["component"], check=item["check"])
            for index, (source, facets) in enumerate(plan["sources"].items(), 1)
            for facet, item in facets.items()}
    for name, item in plan.get("components", {}).items():
        tasks["component/" + name] = dict(component=name, check=item["check"],
                                           criterion=item["criterion"])
    return tasks


def check_fixes(data, tasks, changed):
    """Bind a builder's claimed fixes to actual product deltas."""
    checks = data.get("checks")
    if not isinstance(checks, dict) or set(checks) != set(tasks):
        raise ValueError("Inspect each filed reference check")
    for key, item in checks.items():
        require_text(item, ("status", "evidence", "frame"))
        if item["frame"] not in data["frames"]:
            raise ValueError("Inspect a frame from the previous attempt")
        if item["status"] == "fixed":
            if item.get("file") not in changed or not data["changes"]:
                raise ValueError("A claimed correction needs a changed file")
        elif item["status"] == "open":
            data["remaining"].append(f'{tasks[key]["component"]}: {item["evidence"]}')
        elif item["status"] != "pass":
            raise ValueError("Expected pass, fixed or open")
