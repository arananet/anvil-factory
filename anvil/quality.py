"""Quality standard for visual deliverables.

Implements the quality charter system: a factory-level document defining
production quality per product type, reference anchors carrying owner's
quality bar, and station duties to compare outputs against anchors and
charter criteria.
"""

import json
import re
from pathlib import Path


def _sanitize_control_chars(text):
    """Sanitize control characters from text to prevent injection.

    Removes or replaces control characters that could be used for
    injection attacks (F3).
    """
    if not isinstance(text, str):
        return str(text)
    # Remove control characters (except tab and newline which are safe in markdown)
    # Keep \t (tab) and \n (newline), remove other control chars
    sanitized = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]', '', text)
    return sanitized


# Product types with different quality criteria
PRODUCT_TYPES = {
    "physical_product",  # Consumer products with photorealism criteria
    "game",             # Games with stated standard per project
    "illustration",     # Illustrations with stated standard per project
    "interface",        # Web pages, apps and dashboards: interface craft criteria
}

# Project declared product types (brain/project.md, design system) that are
# interfaces. The design knowledge base names its slices this way.
INTERFACE_PROJECT_TYPES = {
    "interface", "dashboard", "mobile-app", "marketing-site", "landing-page",
    "website", "web-app", "webapp", "web", "saas", "docs-site", "portfolio",
}

# Phrases in a work order title or description that mark interface work.
INTERFACE_KEYWORDS = (
    "landing page", "web page", "webpage", "website", "web site", "web app",
    "dashboard", "frontend", "front end", "user interface", "html", "css",
    "status page", "homepage", "home page", "single page",
)

# Phrases that mark imagery of a physical product.
PHYSICAL_KEYWORDS = (
    "product render", "product shot", "packshot", "photoreal", "product photo",
)


def load_quality_charter():
    """Load the factory-level quality charter document.

    Returns dict with version and criteria per product type, or None if
    charter doesn't exist yet.
    """
    # Charter is defined inline to match the docs/QUALITY_CHARTER.md structure
    # This is the source of truth loaded into every visual run packet
    return {
        "version": "1.0.0",
        "criteria": {
            "physical_product": {
                "materials": "Surfaces read as the materials the product is actually made of",
                "light": "One coherent light story, with shadows and reflections that agree with it",
                "contact": "Objects meet skin, surfaces and each other the way physical things do",
                "scale": "The object's size reads true against its context and human anatomy",
            },
            "game": {
                "stated_standard": "Project must state observable criteria in design system",
            },
            "illustration": {
                "stated_standard": "Project must state observable criteria in design system",
            },
            "interface": {
                "hierarchy": "One clear focal point per view; size, weight and space rank everything else beneath it",
                "typography": "A deliberate type scale and measure; body text reads comfortably and headings carry the voice",
                "layout": "A consistent spacing scale and alignment grid; nothing overflows or collides from 360 px to wide desktop",
                "color": "A restrained palette used with intent; text contrast of at least 4.5:1 and one accent that means something",
                "states": "Interactive elements show hover, focus, active and disabled states; empty, loading and error views are designed",
                "character": "The page has a point of view that fits its subject; it does not read as an unstyled template",
            },
        },
    }


def is_visual_run(work_order):
    """Determine if a work order produces visual deliverables.

    Visual work has 'ui' or 'content' in surfaces. API-only, data-only,
    security-only work is not visual.
    """
    # Defensive: handle missing or invalid surfaces attribute
    if not hasattr(work_order, "surfaces"):
        return False
    surfaces = work_order.surfaces
    if not isinstance(surfaces, (list, set, tuple)):
        return False
    visual_surfaces = {"ui", "content"}
    return bool(set(surfaces) & visual_surfaces)


def _declared_in_text(text):
    """An explicit "Product type: X" declaration, when X is a charter type."""
    match = re.search(r"product type:\s*([a-z_\-]+)", text)
    if match:
        declared = match.group(1).replace("-", "_")
        if declared in PRODUCT_TYPES:
            return declared
    return None


def detect_product_type(work_order, project=None, keywords=True):
    """The product type the evidence supports, or None when nothing says.

    Order: an explicit "Product type: X" in the work order, the type the
    project itself declares (brain/project.md or its design system), the
    game and illustration keywords, the physical imagery phrases, then
    interface phrases in the work order. No default is applied here.
    With keywords=False only the two declarations count, which is the
    strict signal skill resolution uses when the surfaces do not say the
    work is visual.
    """
    description = getattr(work_order, "description", "")
    title = getattr(work_order, "title", "")
    description_lower = description.lower() if isinstance(description, str) else ""
    text = description_lower + "\n" + (title.lower() if isinstance(title, str) else "")

    declared = _declared_in_text(description_lower)
    if declared:
        return declared
    if project is not None:
        from .knowledge import get_project_product_type
        try:
            project_type = get_project_product_type(Path(project))
        except OSError:
            project_type = None
        if project_type:
            normalized = project_type.strip().lower().strip(".,;")
            if normalized.replace("-", "_") in PRODUCT_TYPES:
                return normalized.replace("-", "_")
            if normalized in INTERFACE_PROJECT_TYPES:
                return "interface"

    if not keywords:
        return None
    if "game" in description_lower:
        return "game"
    if "illustration" in description_lower:
        return "illustration"
    if any(phrase in text for phrase in PHYSICAL_KEYWORDS):
        return "physical_product"
    if any(phrase in text for phrase in INTERFACE_KEYWORDS):
        return "interface"
    return None


def get_product_type(work_order, project=None):
    """Product type for the quality charter. Returns one of PRODUCT_TYPES.

    Uses detect_product_type. When nothing is detected and the project is
    known, a run on the ui surface alone is interface work; anything else
    keeps the historical default of 'physical_product'.
    """
    # Defensive: handle missing or invalid description attribute
    if not hasattr(work_order, "description"):
        return "physical_product"
    if not isinstance(work_order.description, str):
        return "physical_product"
    detected = detect_product_type(work_order, project)
    if detected:
        return detected
    if project is not None:
        surfaces = getattr(work_order, "surfaces", None) or []
        if "ui" in surfaces and "content" not in surfaces:
            return "interface"
    return "physical_product"


def packet_quality_charter_section(project, station_id, work_order):
    """Render the quality charter section for station packets.

    Injects charter criteria into packets for stations that generate or
    review imagery, but only on visual runs. Returns "" for non-visual
    runs or non-imagery stations.

    When the work order declares identity_reference or deliverable_set,
    also injects the same-subject test duty for reviewing stations.
    """
    # TODO: Implement charter injection logic
    # Only inject for visual runs
    if not is_visual_run(work_order):
        return ""

    # Only inject for imagery stations
    imagery_stations = {
        "builder",
        "media-producer",
        "reviewer-design",
        "reviewer-ux",
    }

    if station_id not in imagery_stations:
        return ""

    charter = load_quality_charter()
    if not charter:
        return ""

    product_type = get_product_type(work_order, project)
    criteria = charter["criteria"].get(product_type, {})

    lines = ["## Quality Charter", ""]
    lines.append(f"Product type: {product_type}")
    lines.append("")
    lines.append("Observable criteria:")
    lines.append("")

    for criterion, description in criteria.items():
        lines.append(f"- **{criterion.replace('_', ' ').title()}**: {description}")

    lines.append("")

    # Inject same-subject test duty when BOTH identity_reference AND deliverable_set present
    has_identity_ref = hasattr(work_order, "identity_reference") and work_order.identity_reference
    has_deliverable_set = hasattr(work_order, "deliverable_set") and work_order.deliverable_set

    if (has_identity_ref and has_deliverable_set) and station_id in {"reviewer-design", "reviewer-ux"}:
        lines.append("## Same-Subject Test Duty")
        lines.append("")
        lines.append("This run produces a set of related visual deliverables.")
        lines.append("")

        # Reference the canonical identity source
        safe_identity_ref = _sanitize_control_chars(work_order.identity_reference)
        lines.append(f"**Identity reference**: `{safe_identity_ref}`")
        lines.append("")

        # List identity traits to check
        if hasattr(work_order, "identity_traits") and work_order.identity_traits:
            lines.append("**Identity traits to verify** (must remain constant across all deliverables):")
            for trait in work_order.identity_traits:
                safe_trait = _sanitize_control_chars(trait)
                lines.append(f"- {safe_trait}")
            lines.append("")

        # State the duty
        lines.append("**Your duty**: Perform a same-subject comparison across the entire deliverable set.")
        lines.append("")
        lines.append("1. Compare every deliverable against the identity reference on each identity trait listed above")
        lines.append("2. Any divergence in identity traits is a quality failure, even when every asset individually passes the anchor comparison")
        lines.append("3. Record the same-subject test ruling and its evidence in the quality section of your review")
        lines.append("4. If divergence is found, name the specific divergent asset and trait in your findings")
        lines.append("")
        lines.append("This test is part of the quality section judgment, not a separate verdict.")
        lines.append("")

    return "\n".join(lines)


def packet_anchor_section(project, station_id, work_order):
    """Render the reference anchors section for station packets.

    Returns anchor paths and a warning if no anchors are available.
    Only for visual runs and imagery stations.
    """
    # Only inject for visual runs
    if not is_visual_run(work_order):
        return ""

    # Only inject for imagery stations
    imagery_stations = {
        "builder",
        "media-producer",
        "reviewer-design",
        "reviewer-ux",
    }

    if station_id not in imagery_stations:
        return ""

    project_path = Path(project)
    ref_dir = project_path / "design" / "reference"

    lines = ["## Reference Anchors", ""]

    # Check for anchors in work order or project
    anchors = getattr(work_order, "anchors", [])

    if not anchors and not ref_dir.exists():
        lines.append("⚠️ **WARNING**: This run has no reference anchors.")
        lines.append("")
        lines.append("The review will proceed under the charter floor alone.")
        lines.append("")
        return "\n".join(lines)

    if anchors:
        for anchor in anchors:
            safe_anchor = _sanitize_control_chars(anchor)
            lines.append(f"- {safe_anchor}")
        lines.append("")

    return "\n".join(lines)


def validate_generating_station_comparison(comparison):
    """Validate that a generating station's self-comparison has required fields.

    Required fields:
    - output: path to generated image
    - anchor_cited: anchor path
    - criteria_checked: list of criteria
    - gaps: list of gaps (or empty)
    - statement: explicit statement about gaps
    """
    required = ["output", "anchor_cited", "criteria_checked", "gaps", "statement"]

    for field in required:
        if field not in comparison:
            return False

    # Statement must not be empty
    if not comparison["statement"]:
        return False

    # Gaps must be a list
    if not isinstance(comparison["gaps"], list):
        return False

    # Each gap must have criterion and description
    for gap in comparison["gaps"]:
        if "criterion" not in gap or "description" not in gap:
            return False

    return True


def validate_reviewer_quality_section(review):
    """Validate that a reviewer's quality section has proper structure.

    Quality section should be separate from compliance, cite anchors,
    and name specific criteria in findings.
    """
    if "quality" not in review:
        return False

    quality = review["quality"]

    # Must have verdict
    if "verdict" not in quality:
        return False

    # Must have findings (can be empty list)
    if "findings" not in quality:
        return False

    # If there are findings, at least one should reference an anchor or be explicit about floor
    if quality["findings"] and "anchor" not in quality:
        # Check if it's a floor gap explicitly named
        has_floor_gap = any("floor gap" in f.lower() for f in quality["findings"])
        if not has_floor_gap:
            return False

    return True


# ---------------------------------------------------------------- verification surface
# verification-surface R4, R7 to R9. Plain code only: run the declared surface
# twice with the same seed, then once in bite mode, and judge the three results.
# The verify block comes from anvil.config.parse_verification_surface; this
# module never reads the raw anvil.yaml keys.

VERIFY_SEED_ENV = "ANVIL_VERIFY_SEED"
VERIFY_BITE_ENV = "ANVIL_VERIFY_BITE"
VERIFY_OUTPUT_TAIL = 2000


def read_verify_result(path, seed):
    """R4: return (parsed result, None) or (None, unreadable reason)."""
    path = Path(path)
    if not path.is_file():
        return None, f"result file missing: {path.name} was not written"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        return None, f"result is not valid JSON: {exc}"
    if not isinstance(data, dict):
        return None, "result JSON is not an object"
    if data.get("status") not in ("pass", "fail"):
        return None, f"result status must be 'pass' or 'fail', got {data.get('status')!r}"
    if "seed" not in data or isinstance(data["seed"], bool) or data["seed"] != seed:
        return None, f"result seed {data.get('seed')!r} does not match declared seed {seed}"
    return data, None


def _result_path(project_dir, relative):
    root = Path(project_dir).resolve()
    target = (root / relative).resolve()
    if target != root and root not in target.parents:
        raise ValueError(f"verify.result {relative!r} resolves outside the project root")
    return target


def _invoke_surface(project_dir, command, seed, budget_seconds, result_path, bite):
    import os
    import signal
    import subprocess
    import time

    if result_path.is_file() or result_path.is_symlink():
        result_path.unlink()
    env = dict(os.environ)
    env[VERIFY_SEED_ENV] = str(seed)
    env.pop(VERIFY_BITE_ENV, None)
    if bite:
        env[VERIFY_BITE_ENV] = "1"
    started = time.monotonic()
    # The command is the project's own declared shell command (R1), run from its root.
    proc = subprocess.Popen(command, shell=True, cwd=str(project_dir), env=env,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            start_new_session=True)
    budget_exceeded = False
    try:
        output, _ = proc.communicate(timeout=budget_seconds)
    except subprocess.TimeoutExpired:
        budget_exceeded = True
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            proc.kill()
        output, _ = proc.communicate()
    elapsed = round(time.monotonic() - started, 3)
    if budget_exceeded:
        result, unreadable = None, f"killed at budget_seconds={budget_seconds}"
    else:
        result, unreadable = read_verify_result(result_path, seed)
    text = (output or b"").decode("utf-8", errors="replace")
    return {"bite": bite, "exit_code": proc.returncode, "elapsed_seconds": elapsed,
            "result": result, "unreadable": unreadable, "budget_exceeded": budget_exceeded,
            "output_tail": _sanitize_control_chars(text[-VERIFY_OUTPUT_TAIL:])}


def _invocation_problem(label, inv):
    if inv["budget_exceeded"]:
        return f"{label} exceeded its budget ({inv['unreadable']})"
    if inv["unreadable"]:
        return f"{label} produced an unreadable result ({inv['unreadable']})"
    return None


def run_verification_step(project_dir, verify_block):
    """R7 to R9: normal run, determinism re-run, bite run; returns the step record."""
    command = verify_block["command"]
    seed = verify_block["seed"]
    budget = verify_block["budget_seconds"]
    result_path = _result_path(project_dir, verify_block["result"])
    result_path.parent.mkdir(parents=True, exist_ok=True)
    first = _invoke_surface(project_dir, command, seed, budget, result_path, bite=False)
    second = _invoke_surface(project_dir, command, seed, budget, result_path, bite=False)
    bite = _invoke_surface(project_dir, command, seed, budget, result_path, bite=True)

    determinism_ok = (first["result"] is not None and second["result"] is not None
                      and first["result"] == second["result"])
    bite_ok = bite["result"] is not None and bite["result"]["status"] == "fail"

    # R9: the reason names the first failing condition, checked in spec order.
    reason = None
    if first["result"] is None or first["result"]["status"] != "pass":
        reason = (_invocation_problem("first invocation", first)
                  or "first invocation reported status 'fail'")
    elif not determinism_ok:
        reason = (_invocation_problem("determinism re-run", second)
                  or "determinism failed: the two runs with the same seed produced different results")
    elif not bite_ok:
        reason = (_invocation_problem("bite run", bite)
                  or "surface cannot fail: bite mode reported status 'pass'")
    # When all three conditions hold, every invocation was readable and in budget
    # (a killed invocation is always unreadable), so the fourth condition holds too.
    return {"command": command, "seed": seed, "budget_seconds": budget,
            "invocations": [first, second, bite],
            "determinism": "pass" if determinism_ok else "fail",
            "bite": "pass" if bite_ok else "fail",
            "verdict": "fail" if reason else "pass", "reason": reason}


def render_verification_log(step):
    """A plain text log of one verification step, for builder loopback feedback (R9)."""
    lines = [f"Verification step: {step['verdict']}" + (f" ({step['reason']})" if step["reason"] else ""),
             f"command: {step['command']}  seed: {step['seed']}",
             f"determinism: {step['determinism']}  bite: {step['bite']}"]
    for label, inv in zip(("run 1", "run 2", "bite run"), step["invocations"]):
        outcome = inv["unreadable"] or json.dumps(inv["result"], sort_keys=True)
        lines.append(f"- {label}: exit {inv['exit_code']}, {inv['elapsed_seconds']}s, "
                     f"budget_exceeded={inv['budget_exceeded']}: {outcome}")
    return "\n".join(lines)
