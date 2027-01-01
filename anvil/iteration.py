"""Builder inspection of runner-rendered work before independent review."""
import hashlib
import json
import re
from pathlib import Path

from . import journey
from .review_contract import unique_fields


def references(project, order):
    names = [*order.anchors, *order.evidence_images]
    if order.identity_reference:
        names.append(order.identity_reference)
    if not all(isinstance(name, str) and name.strip() for name in names):
        raise ValueError("expected reference paths")
    names = list(dict.fromkeys(names))
    if not names:
        folder = project / "design" / "reference"
        names = [str(p.relative_to(project)) for p in sorted(folder.glob("*"))
                 if p.suffix.lower() in IMAGES]
    result = {}
    for name in names:
        path = (project / name).resolve(strict=True)
        if Path(name).is_absolute() or not path.is_relative_to(project.resolve()) or not path.is_file():
            raise ValueError("invalid reference path")
        result[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    return result


IMAGES = (".png", ".jpg", ".jpeg", ".webp")


def scenes(project):
    """A reference per viewport and phase: design/reference/scenes/1280x800-entry.jpg.

    One image cannot judge a title, a fight and an ending. Files for other
    moments may stay in the folder, they are not graded.
    """
    folder = project / "design" / "reference" / "scenes"
    result = {}
    for path in sorted(folder.glob("*")):
        size, _, phase = path.stem.partition("-")
        if path.suffix.lower() not in IMAGES or phase not in journey.PHASES:
            continue
        if path.is_symlink() or not re.fullmatch(r"[1-9][0-9]*x[1-9][0-9]*", size) or f"{size}/{phase}" in result:
            raise ValueError(f"Invalid or repeated reference scene {path.name}")
        result[f"{size}/{phase}"] = str(path.relative_to(project))
    return result


def scene_sheet(project, directory, trial, found):
    """Every phase of a viewport beside its reference scene, reference first."""
    from PIL import Image

    width, height = trial["viewport"]
    pairs = [(found[f"{width}x{height}/{s['phase']}"], directory / s["frame"]) for s in trial["states"]
             if f"{width}x{height}/{s['phase']}" in found]
    if not pairs:
        return None
    tall = height > width
    w = 256 if tall else 640
    h = round(height * w / width)
    sheet = Image.new("RGB", (w * len(pairs), h * 2) if tall else (w * 2, h * len(pairs)), "white")
    for i, pair in enumerate(pairs):
        for side, source in enumerate(pair):
            with Image.open(project / source) as image:
                if image.size != (width, height):
                    raise ValueError(f"Scene {source} is not {width}x{height}")
                sheet.paste(image.convert("RGB").resize((w, h)), (i * w, side * h) if tall else (side * w, i * h))
    target = directory / f"scenes-{width}x{height}.png"
    sheet.save(target)
    return target


def attempt_limit(settings, order_id, policy):
    limits = settings.get("builder_attempts", {})
    if not isinstance(limits, dict):
        raise ValueError("builder_attempts must map order IDs to limits")
    limit = limits.get(order_id, policy.limit if policy else 3)
    if type(limit) is not int or limit < 2:
        raise ValueError("allow at least two builder attempts for inspection")
    return min(limit, policy.limit) if policy else limit


def correction_reserve(total, max_loopbacks):
    """Attempts held for the corrections the checks or the panel request.

    The first pass keeps at least two: build the journey, then inspect it.
    A larger order holds two per loopback, so that one correction that breaks
    the replay does not end the round that asked for it.
    """
    return 0 if total is None else max(0, min(max_loopbacks * attempts_per_loopback(total, max_loopbacks), total - 2))


def attempts_per_loopback(total, max_loopbacks):
    return 2 if total is not None and total - 2 * max_loopbacks >= 4 else 1


OBSERVATIONS = ("frames", "references")
LISTS = ("gaps", "changes", "remaining")


def example(previous):
    data = dict(source=previous["trace"])
    for key in OBSERVATIONS:
        data[key] = dict.fromkeys(previous[key], "observation")
    for key in LISTS:
        data[key] = []
    if previous.get("checks"):
        data["checks"] = {k: dict(status="pass", evidence="observation", frame=next(iter(data["frames"])))
                          for k in previous["checks"]}
    return data


def prompt(previous, limit, order_id):
    text = f"\n## Builder inspection (maximum {limit} total builder dispatches)\n"
    if not previous:
        return text + "Build the filed journey. The harness will return fresh frames before review.\n"
    manifest = {"source": previous["trace"], "frames": previous["frames"],
                "references": previous["references"]}
    if previous.get("checks"):
        manifest["checks"] = previous["checks"]
        text += ("For each supplied checks key replace its value with an object containing "
                 "status (pass, fixed or open), evidence describing the observation, frame "
                 "(one of the listed frames), and for fixed items file (changed project path). "
                 "Open checks force another attempt.\n")
    return text + (
        "Open each prior frame and reference. Compare craft, controls and recovery. Inspect "
        "the overview and trace for the whole journey. Correct observed defects in the product. "
        "If references are empty, use the filed spec and quality charter. "
        f"Write runs/{order_id}/builder.inspection.json as one JSON object. "
        "Copy source, use frames and references as maps from EACH listed path to a nonblank "
        "observation. Include gaps, changes and remaining as arrays of specific strings. "
        "Empty arrays are allowed for a clean result. Report any unresolved gaps in remaining. "
        "An unresolved gap needs another attempt. Do not edit evidence.\n"
        "Use unique keys, nonblank strings and at most 65536 bytes. Gaps require changes or "
        "remaining items. List changes exactly when files changed. Valid clean skeleton: "
        + json.dumps(example(previous), separators=(",", ":")) + "\n"
        "Inspection inputs: " + json.dumps(manifest) + "\n"
        "Previous overview: " + previous["overview"] + "\n"
        "Comparison sheets: " + json.dumps(previous["comparisons"]) + "\n"
        "A sheet named scenes- shows each phase beside its own reference scene, reference first "
        "(on the left, or on top when the screen is tall). Close the largest difference in every pair.\n"
        "scenes-motion.png, when listed, shows the character moment by moment, the reference above and yours "
        "below: compare how cloth, hair, legs and weapon react to rest, running, jumping and striking.\n"
        "Inspect largest brightness deviations (cells 1-9, row-major, render minus reference) "
        "and edge density. Explain intentional differences. These measurements are advisory. "
        + json.dumps(previous.get("diagnostics", [])) + "\n"
        "Repair each failed dimension at its component and rerender. Required fixes: "
        + json.dumps(previous.get("repairs", [])) + "\n"
        "Previous unresolved gaps: " + json.dumps(previous.get("remaining", [])) + "\n")


def read_inspection(path, previous, changed):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 65536:
        raise ValueError("missing or invalid builder.inspection.json")
    data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
    if not isinstance(data, dict) or data.get("source") != previous["trace"]:
        raise ValueError("inspection must cite the previous replay")
    for key in OBSERVATIONS:
        values = data.get(key)
        if (not isinstance(values, dict) or set(values) != set(previous[key])
                or not all(isinstance(v, str) and v.strip() for v in values.values())):
            raise ValueError(f"inspection must compare all {key}")
    for key in LISTS:
        items = data.get(key)
        if not isinstance(items, list) or not all(isinstance(v, str) and v.strip() for v in items):
            raise ValueError(f"inspection needs a {key} list")
    if data["gaps"] and not (data["changes"] or data["remaining"]):
        raise ValueError("reported gaps need fixes or unresolved findings")
    if bool(changed) != bool(data["changes"]):
        raise ValueError("reported changes disagree with the product delta")
    if previous.get("checks"):
        from .craft import check_fixes
        check_fixes(data, previous["checks"], changed)
    return data


def comparisons(project, directory, traces, refs, previous):
    """Produce public reference and before/after pairs for each viewport."""
    from PIL import Image, ImageOps

    frames, pairs = [], []
    found = scenes(project)
    for trial in traces:
        state = next(s for s in trial["states"] if s["phase"] == "changed")
        path = directory / state["frame"]
        frames.append(str(path.relative_to(project)))
        sheet = scene_sheet(project, directory, trial, found)
        if sheet:
            pairs.append(str(sheet.relative_to(project)))
        sources = [] if sheet else [(f"anchor-{i}", project / name) for i, name in enumerate(refs)
                                    if Path(name).suffix.lower() in IMAGES]
        if previous and "trace" in previous:
            sources.append(("before", (project / previous["trace"]).parent / path.name))
        for tag, source in sources:
            target = directory / f"{tag}-{path.name}"
            with Image.open(source) as left, Image.open(path) as right:
                sheet = Image.new("RGB", (1600, 600), "white")
                for x, image in ((0, left), (800, right)):
                    tile = ImageOps.contain(image.convert("RGB"), (800, 600))
                    sheet.paste(tile, (x + (800-tile.width)//2, (600-tile.height)//2))
                sheet.save(target)
            pairs.append(str(target.relative_to(project)))
    moving = directory / "scenes-motion.png"
    if moving.is_file():
        pairs.append(str(moving.relative_to(project)))
    return frames, pairs


def verify_prior(run_dir, previous):
    if previous and not journey.verify_evidence(run_dir, previous):
        raise ValueError("previous builder evidence changed")
