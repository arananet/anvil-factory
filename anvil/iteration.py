"""Builder inspection of runner-rendered work before independent review."""
import hashlib
import json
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
                 if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}]
    result = {}
    for name in names:
        path = (project / name).resolve(strict=True)
        if Path(name).is_absolute() or not path.is_relative_to(project.resolve()) or not path.is_file():
            raise ValueError("invalid reference path")
        result[name] = hashlib.sha256(path.read_bytes()).hexdigest()
    return result


def attempt_limit(settings, order_id, policy):
    limits = settings.get("builder_attempts", {})
    if not isinstance(limits, dict):
        raise ValueError("builder_attempts must map order IDs to limits")
    limit = limits.get(order_id, policy.limit if policy else 3)
    if type(limit) is not int or limit < 2:
        raise ValueError("allow at least two builder attempts for inspection")
    return min(limit, policy.limit) if policy else limit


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


def repair_brief(tasks, checks):
    """Group identical fixes and retain every per-frame score and target."""
    if not tasks:
        return []
    frames, groups, rows, comments = [], [], [], {}
    for task in tasks:
        frame = task["frame"]
        if frame not in frames:
            frames.append(frame)
        feedback = task.get("feedback", "")
        fixes = []
        for fix in task["fixes"]:
            fix = dict(fix)
            if "observed" in fix and " / " in fix["observed"]:
                prefix, detail = fix["observed"].split(" / ", 1)
                if not feedback or feedback == prefix:
                    feedback = prefix
                    fix["observed"] = detail
            for name, check in checks.items():
                if (check["component"] == fix.get("component") and
                        any(field in fix and fix[field] == check.get(field)
                            for field in ("check", "criterion"))):
                    fix = {k: v for k, v in fix.items() if k not in check or check[k] != v}
                    fix["inspection_key"] = name
                    break
            fixes.append(fix)
        key = dict(dimension=task["dimension"], fixes=fixes)
        if "facet" in task:
            key["facet"] = task["facet"]
        if key not in groups:
            groups.append(key)
        row = (frames.index(frame), groups.index(key), task["score"], task["target"])
        rows.append(row)
        if feedback:
            notes = comments.setdefault(row[0], [])
            if feedback not in notes:
                notes.append(feedback)
    return dict(frames=frames, feedback_by_frame=comments, fixes=groups,
                columns=["frame_index_0", "fix_index_0", "score", "target"], rows=rows)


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
        "Inspect largest brightness deviations (cells 1-9, row-major, render minus reference) "
        "and edge density. Explain intentional differences. These measurements are advisory. "
        + json.dumps(previous.get("diagnostics", [])) + "\n"
        "Repair each failed dimension at its component and rerender. Required fixes: "
        + json.dumps(repair_brief(previous.get("repairs", []), previous.get("checks", {})), separators=(",", ":")) + "\n"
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
    for trial in traces:
        state = next(s for s in trial["states"] if s["phase"] == "changed")
        path = directory / state["frame"]
        frames.append(str(path.relative_to(project)))
        sources = [(f"anchor-{i}", project / name) for i, name in enumerate(refs)
                   if Path(name).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}]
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
    return frames, pairs


def verify_prior(run_dir, previous):
    if previous and not journey.verify_evidence(run_dir, previous):
        raise ValueError("previous builder evidence changed")
