"""One quality answer per run, for any kind of product (decision 0022).

The line used to detect poor quality and go on. This module turns what it
already measures into three rules that need no setup in a project: the brief
and the reference must ask for the same thing, attempts that stop improving
change approach once and then end, and no review can call a product approved
when the independent grading says it is not there.
"""
import json
from pathlib import Path
import re

IMAGES = {".png", ".jpg", ".jpeg", ".webp"}
AUTHORITIES = ("reference", "brief")
CONFLICT_FIELDS = ("trait", "reference", "brief")
# Attempts without improvement before the builder changes approach. One more
# without improvement ends the run.
PATIENCE = 2
# The judge moves a point here and there between equal builds. In run 27 of
# Umbral the mean of 120 scores went 5.98, 6.87, 7.28, then 7.33, 7.34, 7.35.
MEAN_STEP = 0.15
_NEUTRAL_ONLY = re.compile(
    r"(?<!not )(?<!never )(?<!non-)(?<!no es )\bmonoc(?:hrom|rom)\w*|\bno colou?rs?\b|\bsin colou?r(?:es)?\b"
    r"|\bblack,? (?:and )?white(?:,? and gr[ae]ys?)? only\b|\bblack and white only\b|\bonly neutral gr[ae]ys?\b"
    r"|\bsolo (?:en )?blanco y negro\b", re.I)


def channel_spread(path):
    """Mean distance between colour channels. A grey image measures 0."""
    from PIL import Image
    with Image.open(path) as raw:
        raw.draft("RGB", (256, 256))
        image = raw.convert("RGB").resize((96, 96))
    data = image.tobytes()
    return sum(max(data[i:i + 3]) - min(data[i:i + 3]) for i in range(0, len(data), 3)) / (len(data) // 3)


def authority(order):
    return order.reference_authority or "reference"


def filing_conflicts(project, order, refs):
    """What can be proved wrong before the first paid call, without a model."""
    if order.reference_authority:
        return []  # the order already says which one rules
    text = order.description or ""
    if order.spec_path and (project / order.spec_path).is_file():
        text += "\n" + (project / order.spec_path).read_text(encoding="utf-8", errors="replace")
    claim = _NEUTRAL_ONLY.search(text)
    if not claim:
        return []
    return [f'the brief says "{claim[0]}" and {name} has colour' for name in refs
            if Path(name).suffix.lower() in IMAGES and channel_spread(project / name) > 4]


def require_agreement(project, order, refs):
    found = filing_conflicts(project, order, refs)
    if found:
        raise ValueError("The brief and its reference ask for different things: " + "; ".join(found) + ". Correct "
                         'the brief, or set "reference_authority" in the work order to "reference" or "brief"')


def read_conflicts(raw, refs):
    """The planner names every trait where the brief and the reference disagree."""
    items = raw.get("conflicts")
    if not refs and items is None:
        return []
    if not isinstance(items, list) or len(items) > 12:
        raise ValueError("List the conflicts between brief and reference, or an empty array")
    for item in items:
        if (not isinstance(item, dict) or set(item) != {*CONFLICT_FIELDS, "enforced_by"}
                or any(not isinstance(item[k], str) or not item[k].strip() for k in CONFLICT_FIELDS)
                or not isinstance(item["enforced_by"], str)):
            raise ValueError("Each conflict needs trait, reference, brief and enforced_by strings")
    return items


def blocked(project, order, conflicts):
    """Conflicts the line cannot settle: a check of the project enforces the side that loses."""
    if authority(order) == "brief":
        return []
    root = project.resolve()
    return [item for item in conflicts if item["enforced_by"].strip()
            and (root / item["enforced_by"]).resolve().is_relative_to(root)
            and (root / item["enforced_by"]).is_file()]


def ruling(order, conflicts):
    """The same answer for every station, so that nobody asks the owner again."""
    if not conflicts:
        return ""
    wins = authority(order)
    return (f"\nThe brief and the reference disagree on the traits below. The {wins} rules on each of them. "
            "Build and judge against that side, and do not report the other side as a defect: "
            + json.dumps([{k: item[k] for k in CONFLICT_FIELDS} for item in conflicts], ensure_ascii=False) + "\n")


def scores(record):
    return [(state, key, value) for item in (record or {}).get("observations", [])
            for state in (item.get("visual") or {}).get("states", [])
            for key, value in state.get("scores", {}).items()]


def stalled(history):
    """Graded attempts since the last one that improved the worst or the mean score."""
    worst = mean = None
    count = 0
    for record in history:
        values = [value for _, _, value in scores(record)]
        if not values:
            continue
        low, average = min(values), sum(values) / len(values)
        if worst is None or low > worst or average >= mean + MEAN_STEP:
            count = 0
        else:
            count += 1
        worst = low if worst is None else max(worst, low)
        mean = average if mean is None else max(mean, average)
    return count


def rethink(plan):
    """One change of approach, instead of a third polish of the same one."""
    others = [o["name"] for o in (plan or {}).get("approaches", []) if o["name"] != plan.get("selected")]
    return (f"The last {PATIENCE} graded attempts did not improve. Small corrections of this build do not reach the "
            "reference. Rebuild the components with the lowest scores from the reference, with another technique"
            + (f" (the filed plan also offers: {', '.join(others)})" if others else "")
            + ". Keep the controls, the journey and the tests. This is the last attempt if it does not improve either.")


def worst(record, minimum, limit=5):
    below = sorted(((value, key, state["frame"].rsplit("/", 1)[-1], state) for state, key, value in scores(record)
                    if value < minimum), key=lambda item: item[:3])
    seen, result = set(), []
    for value, key, frame, state in below:
        if key in seen:
            continue
        seen.add(key)
        name = key.removeprefix("component/")
        part = (state.get("components") or {}).get(name) or {}
        result.append(dict(dimension=name, score=value, frame=frame,
                           missing=(part.get("correction") or state.get("feedback") or "")[:300]))
        if len(result) == limit:
            break
    return result


def visible(order, interactive):
    return bool(interactive or "ui" in (order.surfaces or []) or order.anchors or order.deliverable_set)


def assess(order, policy, interactive, built):
    """met, below_reference, not_measured or not_applicable. Never silence."""
    if not built:
        return None
    record = policy.judged() if policy and policy.history else None
    if record is not None:
        result = dict(status="met" if policy.passed else "below_reference", reference=policy.anchor)
        values = [value for _, _, value in scores(record)]
        if values:
            minimum = policy.visual.get("minimum", 8)
            result.update(minimum=minimum, lowest=min(values), mean=round(sum(values) / len(values), 1),
                          worst=worst(record, minimum))
        if not policy.passed and values and min(values) >= result["minimum"]:
            result["reason"] = ("every visual score passes and another independent check does not: "
                                + ("the hidden scenarios" if record.get("holdouts") == "fail" else "the examples"))
        return result
    if not visible(order, interactive):
        return dict(status="not_applicable", reason="The order delivers nothing a person looks at")
    return dict(status="not_measured",
                reason="No independent grader compared the product with a reference in this run. The reviewers "
                       "read it, which does not prove how it looks or feels")


def describe(result):
    if result["status"] == "below_reference":
        if result.get("reason"):
            return result["reason"]
        text = "the product does not reach its reference"
        if "lowest" in result:
            text += f": lowest score {result['lowest']} and {result['minimum']} is required"
            text += "".join(f"; {w['dimension']} {w['score']}" for w in result["worst"])
        return text
    return result.get("reason") or "the product reaches its reference"


def captured(project, trace):
    """Every frame the runner recorded of the delivered product."""
    path = (project / trace).resolve(strict=True)
    if not path.is_relative_to(project.resolve()):
        raise ValueError("Trace outside the project")
    return {f"{w}x{h}-{state['phase']}": path.parent / state["frame"]
            for trial in json.loads(path.read_text(encoding="utf-8"))
            for w, h in [trial["viewport"]] for state in trial["states"]}


def sheet(frames, references, target, height=720, scenes=None):
    """What was delivered, every phase at every size, beside what was asked for."""
    from PIL import Image, ImageDraw, ImageOps
    rows = {}
    for name, path in frames.items():
        rows.setdefault(name.split("-", 1)[0], []).append((name, path))
    if not rows:
        return None
    lead = [("reference", path) for path in references if Path(path).suffix.lower() in IMAGES][:2]
    lines = []
    shown = []
    for items in rows.values():
        # With a scene per moment, the row above is the reference in the same order.
        asked = [(f"reference {name}", scenes[name.replace("-", "/", 1)]) for name, _ in items
                 if name.replace("-", "/", 1) in (scenes or {})]
        shown.extend([asked, items] if asked else [[*lead, *items]])
    for items in shown:
        tiles = []
        for name, path in items:
            with Image.open(path) as image:
                tiles.append((name, ImageOps.contain(image.convert("RGB"), (1000, height))))
        lines.append(tiles)
    gap, label = 16, 24
    canvas = Image.new("RGB", (max(sum(t.width + gap for _, t in line) for line in lines) + gap,
                               len(lines) * (height + label + gap) + gap), "white")
    draw, y = ImageDraw.Draw(canvas), gap
    for line in lines:
        x = gap
        for name, tile in line:
            draw.text((x, y), name, fill="black")
            canvas.paste(tile, (x, y + label))
            x += tile.width + gap
        y += height + label + gap
    canvas.save(target)
    return target


def changed_since_accepted(project, order, frames, limit=5):
    """Percent of each screen that differs from the one the owner accepted.

    Blurred and tolerant, because drifting leaves are not a change of design.
    A number for the owner and the next builder, never a verdict.
    """
    from PIL import Image, ImageChops, ImageFilter
    result = {}
    for name, path in frames.items():
        old = accepted(project, order) / (name + ".png")
        if not old.is_file():
            continue
        with Image.open(old) as before, Image.open(path) as after:
            if before.size != after.size:
                result[name] = 100.0
                continue
            pair = [im.convert("RGB").resize((160, max(1, 160 * im.height // im.width))).filter(
                ImageFilter.GaussianBlur(2)) for im in (before, after)]
        delta = ImageChops.difference(*pair).convert("L").histogram()
        share = round(100 * sum(delta[24:]) / sum(delta), 1)
        if share >= limit:
            result[name] = share
    return result


def accepted(project, order):
    from .model import validate_path_component
    validate_path_component(order, "work_order_id")
    return project / "quality" / "accepted" / order


def save_answer(project, order, owner, note=""):
    """Keep the owner's yes or no with its evidence, so that it is asked once.

    A yes makes these screens the pattern later runs are compared with. Yes
    and no both become cases the judge has to agree with.
    """
    import shutil
    folder = accepted(project, order)
    report = json.loads((project / "runs" / order / "report.json").read_text(encoding="utf-8"))
    graded = report.get("quality") or {}
    if not graded.get("trace"):
        raise ValueError("That run recorded no screens of the product")
    frames = captured(project, graded["trace"])
    attempts = (report.get("outcome") or {}).get("attempts") or []
    record = attempts[graded["attempt"] - 1] if attempts else {}
    written = []
    if owner:
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*.png"):
            old.unlink()
        for name, path in frames.items():
            shutil.copyfile(path, folder / (name + ".png"))
        written.append(folder)
    states = [dict(id=state["id"], frame=state["frame"], scores=state["scores"])
              for item in record.get("observations", [])
              for state in (item.get("visual") or {}).get("states", []) if state.get("scores")]
    if states:
        case = dict(id=report["run_id"], work_order_id=order, owner=owner, note=note, trace=graded["trace"],
                    minimum=graded.get("minimum", 8), states=states)
        target = project / "quality" / "cases" / (report["run_id"] + ".json")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(case, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        written.append(target)
    return [str(path.relative_to(project)) for path in written]


def regrade(project, policy):
    """Ask the configured judge about stored frames again. Every case is a judge call."""
    from types import SimpleNamespace
    from .excellence import grade_states

    def judge(case):
        trace = (project / case["trace"]).resolve(strict=True)
        blank = SimpleNamespace(root=policy.root, project=project, visual=policy.visual, history=[], fees={})
        return grade_states(blank, trace.parent, json.loads(trace.read_text(encoding="utf-8")))["states"]
    return judge


def check_cases(folder, judge=None):
    """Compare the judge with what the owner said. A false approval is an alarm.

    judge, when given, grades the stored frames again: it receives the case
    and returns its states. Without it the stored scores are used.
    """
    from .excellence import calibration
    labels, wrong = [], []
    for path in sorted(Path(folder).glob("*.json")):
        case = json.loads(path.read_text(encoding="utf-8"))
        states = judge(case) if judge else case["states"]
        values = [v for s in states for v in s["scores"].values()]
        verdict = bool(values) and min(values) >= case["minimum"]
        labels.append(dict(owner=case["owner"], judge=verdict))
        if verdict != case["owner"]:
            wrong.append(dict(id=case["id"], owner=case["owner"], judge=verdict, lowest=min(values, default=None)))
    return dict(calibration(labels), disagreements=wrong)
