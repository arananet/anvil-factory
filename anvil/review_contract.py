"""Single review contract shared by the station wrapper and independent runner."""
import json

MARKER = "Required interaction artifacts: "


def unique_fields(items):
    fields = {}
    for key, value in items:
        if key in fields:
            raise ValueError("duplicate JSON field")
        fields[key] = value
    return fields


def decode(text):
    content = (text or "").strip()
    if content.startswith("```"):
        lines = content.splitlines()
        if len(lines) < 3 or lines[0].strip() not in ("```", "```json") or lines[-1].strip() != "```":
            raise ValueError("use exactly one complete JSON fence")
        content = "\n".join(lines[1:-1])
    obj = json.loads(content, object_pairs_hook=unique_fields)
    if not isinstance(obj, dict):
        raise ValueError("expected one JSON object")
    return obj


def _findings(section):
    values = section.get("findings")
    if not isinstance(values, list) or any(not isinstance(f, str) or not f.strip() for f in values):
        raise ValueError("findings must be an array of nonblank strings")
    return values


VERDICTS = {"pass": "acceptable", "changes_requested": "needs revision", "fail": "blocking defect"}
VISUAL = ("reviewer-design", "reviewer-ux")
SECTIONS = ("quality", "compliance")


def dimensions(station):
    from .excellence import RUBRICS
    return RUBRICS["visual"] if station == "reviewer-design" else ["controls", "pacing", "usability"]


def validate(text, station, required=()):
    obj = decode(text)
    if obj.get("station") != station:
        raise ValueError(f"station must equal {station}")
    if obj.get("verdict") not in tuple(VERDICTS):
        raise ValueError("verdict must be pass, fail or changes_requested")
    visual = required and station in VISUAL
    split = visual or "quality" in obj or "compliance" in obj
    findings = [] if split and "findings" not in obj else list(_findings(obj))
    if split:
        severity = tuple(VERDICTS)
        for key in SECTIONS:
            section = obj.get(key)
            if not isinstance(section, dict) or section.get("verdict") not in severity:
                raise ValueError(f"include a valid {key} verdict")
            if severity.index(section["verdict"]) > severity.index(obj["verdict"]):
                raise ValueError(f"overall verdict cannot be more favorable than {key}")
            findings.extend(_findings(section))
    obj["findings"] = findings
    gaps = obj.get("test_gaps", [])
    if not isinstance(gaps, list) or any(not isinstance(g, str) or not g.strip() for g in gaps):
        raise ValueError("test_gaps must be an array of nonblank strings")
    if required:
        if not findings:
            raise ValueError("describe the observed interaction in findings")
        evidence = obj.get("evidence")
        if not isinstance(evidence, list):
            raise ValueError("include the evidence array of path and observation objects")
        seen = set()
        for item in evidence:
            if not isinstance(item, dict):
                raise ValueError("each evidence item needs path and observation")
            path = item.get("path")
            observation = item.get("observation")
            if path not in required or path in seen:
                raise ValueError("cite each current interaction artifact exactly once")
            if not isinstance(observation, str) or not observation.strip():
                raise ValueError("each evidence item needs an observation")
            if visual and path.endswith("-pair.png"):
                keys = dimensions(station)
                scores = item.get("scores")
                if not isinstance(scores, dict) or any(type(scores.get(k)) is not int or
                                                       not 0 <= scores[k] <= 10 for k in keys):
                    raise ValueError("Each transition requires integer scores from 0 to 10")
                if any(scores[k] < 8 for k in keys) and obj["quality"]["verdict"] == "pass":
                    raise ValueError("Transition below 8 cannot pass quality")
            seen.add(path)
        if seen != set(required):
            raise ValueError("missing evidence: " + ", ".join(sorted(set(required) - seen)))
    return obj


def example(station, required=()):
    obj = dict(station=station, verdict="pass", findings=[])
    if required:
        obj["findings"] = ["Observed the transition"]
        visual = station in VISUAL
        if visual:
            for key in SECTIONS:
                obj[key] = dict(verdict="pass", findings=[])
        obj["evidence"] = []
        for path in required:
            item = dict(path=path, observation="Visible change")
            if visual and path.endswith("-pair.png"):
                item["scores"] = dict.fromkeys(dimensions(station), 8)
            obj["evidence"].append(item)
    return obj


def statement(station, required=()):
    text = (f"\nReturn one review JSON object without duplicate fields. station must equal {station}. "
            f"verdict (least to most severe): {json.dumps(VERDICTS)}. "
            "findings is an array of nonblank strings. If split, include both "
            + " and ".join(SECTIONS) + " objects, each with verdict and findings. "
            "Only split reviews may omit top-level findings. Overall verdict cannot be "
            "more favorable than either section. Use real observations, never copy example judgments.\n"
            "Valid skeleton: " + json.dumps(example(station, required), separators=(",", ":")) + "\n")
    return text + (instruction(required) if required else "")


def instruction(paths):
    from .excellence import RUBRICS
    return ("\nDesign and UX reviewers must include both quality and compliance objects, each "
            "with verdict and findings. Overall verdict must reflect the stricter judgment. "
            "Tests reviewers use top-level findings. "
            "Inspect the current trace and each paired image. Include nonempty findings "
            "and an evidence array in your review JSON. For each listed path include "
            '{"path":"exact relative path","observation":"what you observed in this artifact"}. '
            "For every -pair.png evidence item, design and UX must add a scores object. "
            "Grade both frames against the anchors and give the lower score per dimension "
            "as an integer 0 to 10. Below 8 requires a nonpassing quality verdict. "
            f"Design keys {json.dumps(RUBRICS['visual'])}. UX keys controls, pacing, usability. "
            "Report defects with the affected action and expected behavior.\n"
            + MARKER + json.dumps(paths) + "\n")


def packet_paths(packet):
    for line in packet.splitlines():
        if line.startswith(MARKER):
            paths = json.loads(line[len(MARKER):])
            if not isinstance(paths, list) or not all(isinstance(p, str) for p in paths):
                raise ValueError("invalid evidence manifest")
            return paths
    return []


def metrics(expected, counted, steps):
    completed = len(set(expected) & {r["station"] for r in counted})
    dispatched = [s for s in steps if s.get("review_dispatch")]
    corrected = [s for s in dispatched if s.get("correction_used")]
    recovered = sum(bool(s.get("review_valid")) for s in corrected)
    return {"required": len(expected), "completed": completed,
            "completion_rate": completed / len(expected) if expected else None,
            "dispatches": len(dispatched), "corrections": len(corrected),
            "correction_rate": len(corrected) / len(dispatched) if dispatched else None,
            "recovered": recovered, "recovery_rate": recovered / len(corrected) if corrected else None}
