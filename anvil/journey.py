"""Runner-owned browser replay for interactive submissions."""
from io import BytesIO
import json
from urllib.parse import urlsplit

PHASES = ("entry", "changed", "failure", "recovery", "complete")
REVIEWERS = {"reviewer-design", "reviewer-tests", "reviewer-ux"}


def instructions(order_id):
    return f"""
## Mandatory interaction replay

Write tests/{order_id}.journey.json before implementation, alongside the tests.
Use the filed spec and normal entry point. Use this shape, replacing each
example with an observable state and the corresponding user actions:
{{"entry":"#home","changed":{{"actions":[{{"click":"#start"}}],"visible":"#playing"}},
 "failure":{{"actions":[{{"press":"ArrowLeft"}}],"visible":"#lost"}},
 "recovery":{{"actions":[{{"click":"#retry"}}],"visible":"#playing"}},
 "complete":{{"actions":[{{"click":"#finish"}}],"visible":"#won"}}}}
Each phase accepts 1–12 click, tap, press or wait_ms steps including a real input.
Use CSS selectors for visible UI. Every target must be hidden or absent before
its phase. Exercise a genuine mistake and recovery, then finish. Use wait_ms
(1–10000) to outlast temporary hints. For canvas games use visible status UI.
Click uses touch on narrow screens. No scripts, internal state or direct scene jumps.
"""


def validate(plan):
    if not isinstance(plan, dict) or set(plan) != set(PHASES):
        raise ValueError("expected entry, changed, failure, recovery and complete")
    for phase in PHASES:
        state = plan[phase]
        if phase != "entry":
            if not isinstance(state, dict) or set(state) != {"actions", "visible"}:
                raise ValueError(f"{phase} needs actions and visible")
            actions = state["actions"]
            if not isinstance(actions, list) or not 1 <= len(actions) <= 12:
                raise ValueError(f"{phase} needs 1–12 actions")
            inputs = 0
            for action in actions:
                if not isinstance(action, dict) or len(action) != 1:
                    raise ValueError(f"invalid action in {phase}")
                op, arg = next(iter(action.items()))
                if op == "wait_ms" and type(arg) is int and 1 <= arg <= 10000:
                    continue
                if op not in ("click", "tap", "press") or not _text(arg):
                    raise ValueError(f"invalid input in {phase}")
                inputs += 1
            if not inputs:
                raise ValueError(f"{phase} requires real input")
            state = state["visible"]
        if not _text(state):
            raise ValueError(f"{phase} requires a visible selector")


def _text(value):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= 300


def replay(url, width, height, directory, plan):
    from playwright.sync_api import sync_playwright
    from PIL import Image, ImageChops

    def origin(address):
        parts = urlsplit(address)
        return parts.scheme, parts.netloc

    with sync_playwright() as runtime:
        browser = runtime.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": height},
                                has_touch=True, service_workers="block")
        page.set_default_timeout(5000)
        page.route("**/*", lambda r: r.continue_() if origin(r.request.url) == origin(url)
                   else r.abort())
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        response = page.goto(url, wait_until="domcontentloaded", timeout=15000)
        if not response or not response.ok:
            raise ValueError("entry page unavailable")
        previous = None
        records = []
        for phase in PHASES:
            state = plan[phase]
            selector = state if phase == "entry" else state["visible"]
            target = page.locator("css=" + selector)
            actions = [] if phase == "entry" else state["actions"]
            input_started = False
            for action in actions:
                op, arg = next(iter(action.items()))
                if op == "wait_ms":
                    page.wait_for_timeout(arg)
                    continue
                if not input_started and target.is_visible():
                    raise ValueError(f"{phase} target already visible before input")
                input_started = True
                if op == "press":
                    page.keyboard.press(arg)
                elif op == "tap" or width <= 600:
                    page.locator("css=" + arg).tap()
                else:
                    page.locator("css=" + arg).click()
            target.wait_for(state="visible")
            raw = page.screenshot(animations="disabled")
            if errors or not target.is_visible() or origin(page.url) != origin(url):
                raise ValueError(f"{phase} unstable or page error: {errors[:1]}")
            frame = Image.open(BytesIO(raw)).convert("RGB")
            if frame.size != (width, height) or frame.getcolors(1):
                raise ValueError(f"{phase} blank or wrong-sized frame")
            name = f"{width}x{height}-{phase}.png"
            (directory / name).write_bytes(raw)
            record = {"phase": phase, "actions": actions, "visible": selector, "frame": name}
            if previous is not None:
                diff = ImageChops.difference(previous, frame).getbbox()
                if not diff:
                    raise ValueError(f"{phase} unchanged render")
                pair = Image.new("RGB", (width * 2, height))
                pair.paste(previous)
                pair.paste(frame, (width, 0))
                record["comparison"] = name.replace(".png", "-pair.png")
                record["changed_bounds"] = diff
                pair.save(directory / record["comparison"])
            records.append(record)
            previous = frame
        browser.close()
        return records


def capture(project, directory, config, plan):
    from .capture import capture_breakpoints, DEFAULT_BREAKPOINTS

    validate(plan)
    if not isinstance(config, dict) or not config.get("breakpoints", DEFAULT_BREAKPOINTS):
        raise ValueError("missing servable configuration or breakpoints")
    if directory.parent.resolve() != project.resolve() / directory.parent.relative_to(project):
        raise ValueError("unsafe evidence directory")
    sizes = config.get("breakpoints", DEFAULT_BREAKPOINTS)
    if not isinstance(sizes, list) or len(sizes) > 6:
        raise ValueError("expected 1–6 breakpoints")
    for bp in sizes:
        if not isinstance(bp, dict) or any(type(bp.get(k)) is not int for k in ("width", "height")):
            raise ValueError("invalid breakpoint dimensions")
        if bp["width"] * bp["height"] > 8_500_000:
            raise ValueError("journey frame exceeds 8.5 megapixels")
    directory.mkdir(mode=0o700)
    traces = []

    def collect(url, width, height, output):
        try:
            records = replay(url, width, height, directory, plan)
        except Exception as exc:
            raise ValueError(f"{width}x{height}: {exc}") from exc
        traces.append({"viewport": [width, height], "states": records})
        output.write_bytes((directory / records[0]["frame"]).read_bytes())

    result = capture_breakpoints(project, directory, config, capture_impl=collect)
    if not result["success"] or len(traces) != len(sizes):
        raise ValueError(result.get("error") or "no journey captures")
    contact_sheet(directory, traces)
    (directory / "trace.json").write_text(json.dumps(traces, indent=2), encoding="utf-8")
    return result, traces


def contact_sheet(directory, traces):
    """Keep the overview bounded. Full resolution pairs remain available separately."""
    from PIL import Image

    thumbnails = []
    for trial in traces:
        for state in trial["states"][1:]:
            with Image.open(directory / state["comparison"]) as pair:
                pair.thumbnail((960, 440))
                thumbnails.append(pair.copy())
    sheet = Image.new("RGB", (max(im.width for im in thumbnails),
                              sum(im.height for im in thumbnails)), "white")
    y = 0
    for image in thumbnails:
        sheet.paste(image, (0, y))
        y += image.height
    sheet.save(directory / "overview.png")


def evidence_digest(directory):
    """Bind approval to the exact frames and trace produced by replay."""
    import hashlib

    digest = hashlib.sha256()
    for path in sorted(directory.iterdir()):
        if path.is_symlink() or not path.is_file():
            raise ValueError("unexpected journey evidence entry")
        digest.update(path.name.encode("utf-8"))
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def verify_evidence(run_dir, gate):
    from pathlib import Path

    folder = Path(gate.get("trace", "")).parent.name
    directory = run_dir / folder
    if not gate.get("passed") or not folder.startswith("journey-") or directory.is_symlink():
        return False
    try:
        return gate.get("digest") == evidence_digest(directory)
    except (OSError, ValueError):
        return False
