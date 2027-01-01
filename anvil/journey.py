"""Runner-owned browser replay for interactive submissions."""
from io import BytesIO
import json
import random
import re
import time
from urllib.parse import urlsplit

PHASES = ("entry", "changed", "failure", "recovery", "complete")
REVIEWERS = {"reviewer-design", "reviewer-tests", "reviewer-ux"}


PROGRESS = {"visible", "source", "current", "total"}
STATE = {"actions", "visible", "text"}
HOLD = {"keys", "touch", "ms"}
INPUTS = {"click": "selector (touch on narrow screens)", "tap": "touch selector", "press": "key"}
# play: inputs chosen by what is on the screen, again and again, until the phase shows its outcome.
PLAY = {"rules", "max_ms"}
MAX_RULES, MAX_RULE_ACTIONS, MAX_TURN, MIN_PLAY, MAX_PLAY = 12, 6, 1000, 1000, 180000
MAX_TEXT, MAX_ACTIONS, MAX_WAIT = 300, 24, 10000
MIN_HOLD, MAX_HOLD, MAX_CONTROLS = 50, 5000, 3


def example():
    plan = {"entry": "#home"}
    for phase, control, target, label in (
        ("changed", "#start", "#playing", "Playing"),
        ("failure", "#miss", "#lost", "Missed the landing"),
        ("recovery", "#retry", "#playing", "Playing"),
        ("complete", "#finish", "#won", "All moons collected"),
    ):
        plan[phase] = dict(actions=[{"click": control}], visible=target, text=label)
    return plan


def play_example():
    return {"play": {"rules": [
        {"when": "#danger", "do": [{"hold": {"keys": ["Space"], "touch": ["#jump"], "ms": 200}}]},
        {"do": [{"hold": {"keys": ["ArrowRight"], "touch": ["#right"], "ms": 400}}]}], "max_ms": 60000}}


def instructions(order_id):
    return f"""
## Mandatory interaction replay

Write tests/{order_id}.journey.json alongside the tests before implementation.
Exactly these required top-level keys: {", ".join(PHASES)}. Only optional keys:
progress, an object with exactly {", ".join(sorted(PROGRESS))} (strings), and
query, a page query such as "seed=7&pace=fast" that the product must honour, to
make a product with chance or long waits replayable. It may fix the seed and the
pace. It never skips, grants or forces an outcome.
Every string is nonblank, at most {MAX_TEXT} characters. entry is a CSS selector.
All other phases have exactly {", ".join(sorted(STATE))}. visible is a CSS selector,
text the exact visible status. actions is an array of 1–{MAX_ACTIONS} single-key objects:
{json.dumps(INPUTS)}, wait_ms (integer 1–{MAX_WAIT}) or hold (simultaneous input).
hold has exactly {", ".join(sorted(HOLD))}. ms is an integer {MIN_HOLD}–{MAX_HOLD}.
keys and touch are equal-length arrays of 1–{MAX_CONTROLS} distinct strings each,
one touch selector per key. Example: {{"hold":{{"keys":["ArrowRight","Space"],"touch":["#right","#jump"],"ms":350}}}}.
play, the last action of a phase, plays by what is on the screen until the phase
shows its outcome: {json.dumps(play_example(), separators=(",", ":"))}
Each turn runs the first rule whose when selector is visible. The last rule has no
when. do is 1–{MAX_RULE_ACTIONS} inputs or waits of at most {MAX_TURN} ms each, which the runner varies a
little every turn. max_ms is {MIN_PLAY}–{MAX_PLAY}. when may read visible text:
#hint:has-text("jump"). You write this before the product exists, so you cannot know
its distances or timings. Never script them. Use play for everything that depends on
position, aim, rhythm, chance or waiting, and plain actions only for menus and fixed controls.
Include real input in each action list. Follow the filed objective from normal entry:
change state, genuinely fail, recover, then finish. Targets must be hidden before
their phase. Failure and completion each need a distinct selector and outcome
(case and whitespace normalized). Never substitute pause, resume or navigation.
With progress, start at zero on entry. Actions may earn progress before failure.
Use visible UI even on canvas. No scripts, internal state or direct scene jumps.
Replace example selectors, labels and actions. Valid skeleton:
{json.dumps(example(), separators=(",", ":"))}
"""


def validate(plan):
    if not isinstance(plan, dict) or set(plan) - {"progress", "query"} != set(PHASES):
        raise ValueError("expected entry, changed, failure, recovery and complete")
    if "query" in plan and not re.fullmatch(r"[\w.,=&%-]{1,200}", str(plan["query"])):
        raise ValueError("query must be a plain page query such as seed=7&pace=fast")
    if "progress" in plan:
        cfg = plan["progress"]
        if (not isinstance(cfg, dict) or set(cfg) != PROGRESS
                or not all(_text(v) for v in cfg.values())):
            raise ValueError("Invalid progress contract")
    for phase in PHASES:
        state = plan[phase]
        if phase != "entry":
            if not isinstance(state, dict) or set(state) != STATE or not _text(state["text"]):
                raise ValueError(f"{phase} needs actions, visible and exact outcome text")
            actions = state["actions"]
            if not isinstance(actions, list) or not 1 <= len(actions) <= MAX_ACTIONS:
                raise ValueError(f"{phase} needs 1–{MAX_ACTIONS} actions")
            inputs = 0
            for action in actions:
                if not isinstance(action, dict) or len(action) != 1:
                    raise ValueError(f"invalid action in {phase}")
                op, arg = next(iter(action.items()))
                if op == "play":
                    if action is not actions[-1]:
                        raise ValueError(f"play must be the last action of {phase}")
                    validate_play(arg)
                    inputs += 1
                    continue
                if op == "wait_ms" and type(arg) is int and 1 <= arg <= MAX_WAIT:
                    continue
                if op == "hold":
                    validate_hold(arg)
                    inputs += 1
                    continue
                if op not in INPUTS or not _text(arg):
                    raise ValueError(f"invalid input in {phase}")
                inputs += 1
            if not inputs:
                raise ValueError(f"{phase} requires real input")
            state = state["visible"]
        if not _text(state):
            raise ValueError(f"{phase} requires a visible selector")

    labels = {key: normalized(plan[key]["text"]) for key in PHASES[1:]}
    for key in ("failure", "complete"):
        if list(labels.values()).count(labels[key]) != 1:
            raise ValueError(f"{key} needs a distinct outcome")
        if any(plan[key]["visible"] == plan[k]["visible"] for k in PHASES[1:] if k != key):
            raise ValueError(f"{key} needs a distinct target")
    if any(re.search(r"\b(pause[sd]?|resume|paused|pausa|pausado|reanudar)\b", labels[k])
           for k in ("failure", "complete")):
        raise ValueError("Pause is neither failure nor completion")


def _text(value):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= MAX_TEXT


def normalized(text):
    return " ".join(text.split()).casefold()


def validate_hold(arg):
    if not isinstance(arg, dict) or set(arg) != HOLD:
        raise ValueError("hold needs keys, touch and ms")
    if type(arg["ms"]) is not int or not MIN_HOLD <= arg["ms"] <= MAX_HOLD:
        raise ValueError("hold must last 50–5000 ms")
    for name in ("keys", "touch"):
        values = arg[name]
        if (not isinstance(values, list) or not 1 <= len(values) <= MAX_CONTROLS
                or not all(_text(v) for v in values) or len(set(values)) != len(values)):
            raise ValueError("Expected 1–3 distinct controls")
    if len(arg["keys"]) != len(arg["touch"]):
        raise ValueError("Provide a touch equivalent for each held key")


def validate_play(arg):
    if not isinstance(arg, dict) or set(arg) != PLAY or not isinstance(arg["rules"], list):
        raise ValueError("play needs rules and max_ms")
    if type(arg["max_ms"]) is not int or not MIN_PLAY <= arg["max_ms"] <= MAX_PLAY:
        raise ValueError(f"play max_ms must be {MIN_PLAY}–{MAX_PLAY}")
    rules = arg["rules"]
    if not 1 <= len(rules) <= MAX_RULES:
        raise ValueError(f"play needs 1–{MAX_RULES} rules")
    inputs = 0
    for rule in rules:
        last = rule is rules[-1]
        if not isinstance(rule, dict) or set(rule) != ({"do"} if last else {"when", "do"}):
            raise ValueError("every play rule needs when and do, except the last, which has only do")
        if not last and not _text(rule["when"]):
            raise ValueError("a play rule needs a when selector")
        if not isinstance(rule["do"], list) or not 1 <= len(rule["do"]) <= MAX_RULE_ACTIONS:
            raise ValueError(f"do needs 1–{MAX_RULE_ACTIONS} inputs or waits")
        for action in rule["do"]:
            if not isinstance(action, dict) or len(action) != 1:
                raise ValueError("invalid input in play")
            op, value = next(iter(action.items()))
            if op == "hold":
                validate_hold(value)
            elif op == "wait_ms":
                if type(value) is not int or value < 1:
                    raise ValueError("invalid wait in play")
            elif op not in INPUTS or not _text(value):
                raise ValueError("invalid input in play")
            if op in ("hold", "wait_ms") and (value if op == "wait_ms" else value["ms"]) > MAX_TURN:
                raise ValueError(f"play looks at the screen often: at most {MAX_TURN} ms per input")
            inputs += op != "wait_ms"
    if not inputs:
        raise ValueError("play requires real input")


def modality(op, width):
    """The input the replay really dispatches for an action at this width."""
    if op == "wait_ms":
        return None
    if op == "tap" or width <= 600 and op in ("click", "hold", "play"):
        return "touch"
    return "pointer" if op == "click" else "keyboard"


class UndeliveredInput(ValueError):
    """The browser could not deliver a click or a tap in time."""


# Reads what the page says about itself when a replay fails. Scalars only.
TELEMETRY = """source => {
    const data = window[source] || {};
    return {values: Object.fromEntries(Object.entries(data)
        .filter(([, v]) => ["number", "boolean"].includes(typeof v)).slice(0, 20))};
}"""
FRAME_TIME = """() => new Promise(done => {
    let last = performance.now(), times = [];
    const next = now => {
        times.push(now - last);
        last = now;
        times.length < 10 ? requestAnimationFrame(next) :
            done({ms: Math.round(times.reduce((a, b) => a + b) / times.length)});
    };
    requestAnimationFrame(next);
    setTimeout(() => done({}), 3000);
})"""


DIAGNOSIS = "\nDiagnosis: "


def ask(page, expression, arg=None):
    """Evaluate with a deadline. page.evaluate has none, and a page that never
    yields would hold the whole run."""
    return page.wait_for_function(expression, arg=arg, timeout=4000).json_value()


def diagnosis(page, plan):
    """Facts for the next attempt: live telemetry and the time of a frame."""
    facts = []
    try:
        if plan.get("progress"):
            values = ask(page, TELEMETRY, plan["progress"]["source"])["values"]
            facts.append("telemetry at the failure " + json.dumps(values))
        frame = ask(page, FRAME_TIME).get("ms")
        facts.append("ten frames took over 3 s, rendering keeps the main thread busy" if frame is None
                     else f"average frame {frame} ms")
    except Exception as exc:
        facts.append(f"the page did not answer within 4 s ({type(exc).__name__}), its main thread is blocked")
    return "; ".join(facts)[:600]


BOXES = """found => found.map(e => {
    const b = e.getBoundingClientRect();
    return b.width && b.height && e.checkVisibility({visibilityProperty: true})
        ? {x: b.x, y: b.y, width: b.width, height: b.height} : null;
})"""


def pause(page, ms, seen=None):
    """Wait, and stop waiting as soon as the outcome shows: some last one second."""
    end = time.monotonic() + ms / 1000
    while seen and (left := end - time.monotonic()) > 0:
        if seen():
            return
        page.wait_for_timeout(min(60, left * 1000))
    if not seen:
        page.wait_for_timeout(ms)


def hold(page, width, arg, timeout=5000, seen=None):
    validate_hold(arg)
    if width > 600:
        down = []
        try:
            for key in arg["keys"]:
                page.keyboard.down(key)
                down.append(key)
            pause(page, arg["ms"], seen)
        finally:
            for key in reversed(down):
                page.keyboard.up(key)
        return
    points = []
    for i, selector in enumerate(arg["touch"]):
        target = page.locator("css=" + selector)
        # One question to the page when the control is already there. Waiting for it costs a
        # quarter of a second per control, longer than the gap between two quick taps.
        boxes = target.evaluate_all(BOXES)
        if len(boxes) != 1 or not boxes[0]:
            target.wait_for(state="visible", timeout=timeout)
            boxes = [target.bounding_box()]
        box = boxes[0]
        points.append(dict(id=i, x=box["x"] + box["width"]/2, y=box["y"] + box["height"]/2))
    touch_hold(page, points, arg["ms"], seen)


def touch_hold(page, points, duration, seen=None):
    session = page.context.new_cdp_session(page)
    try:
        session.send("Input.dispatchTouchEvent", dict(type="touchStart", touchPoints=points))
        pause(page, duration, seen)
    finally:
        session.send("Input.dispatchTouchEvent", dict(type="touchEnd", touchPoints=[]))
        session.detach()


def play(page, width, state, arg):
    """Play until the phase shows its outcome. Returns what was done, for the record.

    It reads only what a person can see: visible elements and their text. The
    variation is seeded, so the same product gets the same player.
    """
    from playwright.sync_api import Error
    chance, used = random.Random(7), [0] * len(arg["rules"])
    target = page.locator("css=" + state["visible"])
    started = time.monotonic()

    def reached():
        try:
            return target.is_visible() and normalized(target.inner_text(timeout=500)) == normalized(state["text"])
        except Error:
            return False

    def vary(ms):
        return max(MIN_HOLD, min(MAX_TURN, int(ms * chance.uniform(.7, 1.3))))

    while not reached():
        if (time.monotonic() - started) * 1000 > arg["max_ms"]:
            shown = page.locator("body").inner_text(timeout=1000)
            seen = target.inner_text(timeout=1000) if target.is_visible() else None
            raise ValueError(f"played for {arg['max_ms']} ms without seeing {state['visible']} with the text "
                             f"{state['text']!r}" + (f", it says {normalized(seen)[:200]!r}" if seen is not None else "")
                             + f". Turns of each rule: {used}. On screen: {normalized(shown)[:200]!r}")
        for index, rule in enumerate(arg["rules"]):
            if "when" not in rule or page.locator("css=" + rule["when"]).locator("visible=true").count():
                break
        used[index] += 1
        for action in rule["do"]:
            op, value = next(iter(action.items()))
            try:
                if op == "wait_ms":
                    pause(page, vary(value), reached)
                elif op == "hold":
                    hold(page, width, {**value, "ms": vary(value["ms"])}, 1000, reached)
                elif op == "press":
                    page.keyboard.press(value)
                else:
                    control = page.locator("css=" + value)
                    control.tap(timeout=1000) if modality(op, width) == "touch" else control.click(timeout=1000)
            except Error:
                page.wait_for_timeout(50)  # the control left the screen: look again
            if reached():
                break
    return {"turns": used, "ms": round((time.monotonic() - started) * 1000)}


def _progress(page, cfg):
    return page.evaluate("""([source, current, total]) => {
            const data = window[source];
            return [data?.[current], data?.[total]];
        }""", [cfg["source"], cfg["current"], cfg["total"]])


def observe(page, plan, phase, history):
    """Read the rendered outcome independently of the input and the builder report."""
    state = plan[phase]
    if phase == "entry":
        current, total = _progress(page, plan["progress"])
        if type(current) is not int or current != 0 or type(total) is not int or total <= 0:
            raise ValueError("Start from zero progress with a positive goal")
        return dict(current=current, total=total)
    target = page.locator("css=" + state["visible"])
    text = target.inner_text(timeout=1000)
    if not target.is_visible() or normalized(text) != normalized(state["text"]):
        raise ValueError(f"{phase} visible outcome differs from filed text")
    observed = dict(text=text)
    if "progress" in plan:
        if not history:
            raise ValueError("Missing entry progress")
        cfg = plan["progress"]
        hud = page.locator("css=" + cfg["visible"])
        value = hud.inner_text(timeout=1000)
        match = re.fullmatch(r"\s*([0-9]+)\s*/\s*([0-9]+)\s*", value)
        if not hud.is_visible() or not match:
            raise ValueError("Expected a visible current / total counter")
        count, total = map(int, match.groups())
        actual = _progress(page, cfg)
        if (any(type(n) is not int for n in actual) or actual != [count, total]
                or total <= 0 or count > total or (count == total) != (phase == "complete")):
            raise ValueError(f"{phase} counter mismatch or premature completion")
        last = history[-1]
        if total != last["total"] or count < last["current"]:
            raise ValueError("Goal changed or checkpoint progress lost")
        if phase == "recovery" and total > 1 and count == 0:
            raise ValueError("Demonstrate progress before completion")
        observed.update(current=count, total=total)
    return observed


def replay(url, width, height, directory, plan, explorer=None):
    """Replay the filed journey. An input the browser could not deliver is
    tried once more from a fresh page: that costs seconds, not a dispatch."""
    try:
        return _replay(url, width, height, directory, plan, explorer)
    except UndeliveredInput as first:
        try:
            records = _replay(url, width, height, directory, plan, explorer)
        except UndeliveredInput as second:
            raise ValueError(f"{second} (twice in a row)") from second
        records[0]["replayed_after"] = str(first)[:600]
        return records


def _replay(url, width, height, directory, plan, explorer=None):
    validate(plan)
    from playwright.sync_api import Error, TimeoutError, sync_playwright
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
        observations = []
        for phase in PHASES:
            state = plan[phase]
            selector = state if phase == "entry" else state["visible"]
            target = page.locator("css=" + selector)
            actions = [] if phase == "entry" else state["actions"]
            input_started, played = False, None
            for action in actions:
                op, arg = next(iter(action.items()))
                if op == "wait_ms":
                    page.wait_for_timeout(arg)
                    continue
                if not input_started and target.is_visible():
                    raise ValueError(f"{phase} target already visible before input")
                input_started = True
                if op == "play":
                    try:
                        played = play(page, width, state, arg)
                    except ValueError as exc:
                        raise ValueError(f"{phase}: {exc}{DIAGNOSIS}{diagnosis(page, plan)}") from exc
                elif op == "hold":
                    hold(page, width, arg)
                elif op == "press":
                    page.keyboard.press(arg)
                else:
                    control = page.locator("css=" + arg)
                    try:
                        control.tap() if modality(op, width) == "touch" else control.click()
                    except TimeoutError as exc:
                        # Playwright's own log: the control was ready, the page never took the input.
                        kind = UndeliveredInput if "element is visible" in str(exc) else ValueError
                        raise kind(f"{phase}: {str(exc)[:700]}{DIAGNOSIS}{diagnosis(page, plan)}") from exc
            try:
                target.wait_for(state="visible")
            except Error as exc:
                raise ValueError(f"{phase}: {str(exc)[:700]}{DIAGNOSIS}{diagnosis(page, plan)}") from exc
            # An outcome reached by playing can be over before a slow picture of it is taken, so it is read first.
            outcome = observe(page, plan, phase, observations) if played else None
            raw = page.screenshot(animations="disabled")
            brief = bool(played) and not target.is_visible()
            if errors or not (brief or target.is_visible()) or origin(page.url) != origin(url):
                raise ValueError(f"{phase} unstable or page error: {errors[:1]}")
            frame = Image.open(BytesIO(raw)).convert("RGB")
            if frame.size != (width, height) or frame.getcolors(1):
                raise ValueError(f"{phase} blank or wrong-sized frame")
            name = f"{width}x{height}-{phase}.png"
            (directory / name).write_bytes(raw)
            record = {"phase": phase, "actions": actions, "visible": selector, "frame": name,
                      "dispatched": [modality(next(iter(a)), width) for a in actions]}
            if played:
                record["played"] = {**played, "brief": brief}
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
            if phase != "entry" or "progress" in plan:
                outcome = outcome or observe(page, plan, phase, observations)
                observations.append(outcome)
                record["outcome"] = outcome
            records.append(record)
            previous = frame
        if explorer:
            records[-1]["exploration"] = explore(browser, url, width, height, directory, plan, explorer)
        browser.close()
        return records


MOTION = {"viewport", "source", "start", "x", "y", "size", "poses", "reference"}
CELL, COLUMNS = 180, 5


def validate_motion(cfg):
    if not isinstance(cfg, dict) or set(cfg) != MOTION:
        raise ValueError("motion needs " + ", ".join(sorted(MOTION)))
    if not all(_text(cfg[k]) for k in ("source", "start", "x", "y", "reference")):
        raise ValueError("motion needs telemetry names and a reference")
    poses = cfg["poses"]
    if (not isinstance(poses, list) or not 1 <= len(poses) <= 8 or type(cfg["size"]) is not int
            or not 24 <= cfg["size"] <= 400):
        raise ValueError("motion needs 1 to 8 poses and a size of 24 to 400 pixels")
    for pose in poses:
        if (not isinstance(pose, dict) or set(pose) != {"keys", "frames", "ms"}
                or not isinstance(pose["keys"], list) or not all(_text(k) for k in pose["keys"])
                or type(pose["frames"]) is not int or not 1 <= pose["frames"] <= 10
                or type(pose["ms"]) is not int or not 16 <= pose["ms"] <= 2000):
            raise ValueError("a pose needs keys, frames and ms")
    if sum(p["frames"] for p in poses) > 20:
        raise ValueError("motion takes at most 20 frames")


def motion(url, project, directory, cfg):
    """How the character moves. Still screens cannot show a cape that never does.

    Close crops around the point the page reports, one per moment, under the
    same moments of the reference.
    """
    from PIL import Image
    from playwright.sync_api import TimeoutError, sync_playwright

    validate_motion(cfg)
    width, height = cfg["viewport"]
    size, cells = cfg["size"], []
    with sync_playwright() as runtime:
        browser = runtime.chromium.launch()
        page = browser.new_page(viewport=dict(width=width, height=height), device_scale_factor=3,
                                service_workers="block")
        page.set_default_timeout(5000)
        page.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url)[:2] == urlsplit(url)[:2] else r.abort())
        page.goto(url, wait_until="domcontentloaded", timeout=15000)
        try:
            page.wait_for_function("([s, f]) => typeof window[s]?.[f] === 'function'",
                                   arg=[cfg["source"], cfg["start"]])
        except TimeoutError as exc:
            raise ValueError(f"window.{cfg['source']}.{cfg['start']} is missing, the character cannot be filmed") from exc
        page.evaluate("([s, f]) => { window[s][f](); }", [cfg["source"], cfg["start"]])
        page.wait_for_timeout(800)
        for pose in cfg["poses"]:
            for key in pose["keys"]:
                page.keyboard.down(key)
            try:
                for _ in range(pose["frames"]):
                    page.wait_for_timeout(pose["ms"])
                    x, y = page.evaluate("([s, x, y]) => [window[s][x], window[s][y]]",
                                         [cfg["source"], cfg["x"], cfg["y"]])
                    if any(type(n) not in (int, float) for n in (x, y)) or not (0 <= x <= width and 0 <= y <= height):
                        raise ValueError(f"{cfg['source']}.{cfg['x']} and {cfg['y']} must be the feet of the figure "
                                         f"in CSS pixels of the window, got {x} and {y}")
                    left = min(max(0, x - size * .6), width - size)
                    top = min(max(0, y - size * .81), height - size)
                    raw = page.screenshot(clip=dict(x=left, y=top, width=size, height=size))
                    cells.append(Image.open(BytesIO(raw)).convert("RGB").resize((CELL, CELL)))
            finally:
                for key in reversed(pose["keys"]):
                    page.keyboard.up(key)
        browser.close()
    with Image.open(project / cfg["reference"]) as image:
        rows = -(-len(cells) // COLUMNS)
        if image.size != (CELL * COLUMNS, CELL * rows):
            raise ValueError("The motion reference must use the same grid as the capture")
        sheet = Image.new("RGB", (CELL * COLUMNS, CELL * rows * 2), "white")
        sheet.paste(image.convert("RGB"), (0, 0))
    for i, cell in enumerate(cells):
        sheet.paste(cell, (i % COLUMNS * CELL, (rows + i // COLUMNS) * CELL))
    sheet.save(directory / "scenes-motion.png")


def capture(project, directory, config, plan, explorer=None):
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
    if plan.get("query"):
        page = config.get("page_path", "/")
        config = {**config, "page_path": page + ("&" if "?" in page else "?") + plan["query"]}
    directory.mkdir(mode=0o700)
    traces = []

    def collect(url, width, height, output):
        try:
            records = replay(url, width, height, directory, plan, explorer)
        except Exception as exc:
            raise ValueError(f"{width}x{height}: {exc}") from exc
        if config.get("motion") and config["motion"].get("viewport") == [width, height]:
            motion(url, project, directory, config["motion"])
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


def explore(browser, url, width, height, directory, plan, policy):
    """The explorer sees pixels and its own actions. Only the harness sees the journey."""
    import base64
    import subprocess
    from .excellence import adapter

    cfg = policy.explorer
    context = browser.new_context(viewport=dict(width=width, height=height),
                                  has_touch=True, service_workers="block")
    origin = urlsplit(url)[:2]
    context.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url)[:2] == origin else r.abort())
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(url, wait_until="domcontentloaded", timeout=15000)
    actions, reached, frames = [], [], []
    observations = []
    if "progress" in plan:
        page.locator("css=" + plan["entry"]).wait_for(state="visible")
        observations.append(observe(page, plan, "entry", []))
    result = dict(actions=actions, reached=reached, frames=frames, passed=False, outcomes=observations)
    for i in range(cfg["steps"] + 1):
        raw = page.screenshot(animations="disabled")
        name = f"{width}x{height}-explore-{i}.png"
        (directory / name).write_bytes(raw)
        frames.append(name)
        if errors or urlsplit(page.url)[:2] != origin or len(context.pages) != 1:
            result["error"] = "Unexpected navigation or page error"
            break
        done = len(reached) == 4
        if not done and i == cfg["steps"]:
            result["error"] = "Goal not reached within input budget"
            break
        timeline = [base64.b64encode((directory / f).read_bytes()).decode() for f in frames[:-1]] if done else []
        if "explorer" in getattr(policy, "fees", {}) and policy.charge("explorer") is None:
            raise ValueError("Explorer budget exhausted")
        try:
            answer = adapter(policy.root, cfg["adapter"], dict(goal=cfg["goal"], actions=actions,
                             screenshot=base64.b64encode(raw).decode(), timeline=timeline, evaluate=done))
        except subprocess.SubprocessError as exc:
            raise ValueError("Explorer unavailable") from exc
        if done:
            scores = answer["scores"]
            keys = ("controls", "pacing", "usability")
            if (any(type(scores[k]) is not int or not 0 <= scores[k] <= 10 for k in keys)
                    or not isinstance(answer["feedback"], str) or not answer["feedback"].strip()):
                raise ValueError("Invalid experience verdict")
            result.update(scores={k: scores[k] for k in keys}, feedback=answer["feedback"][:1000],
                          passed=all(scores[k] >= cfg.get("minimum", 8) for k in keys))
            break
        phase = PHASES[1 + len(reached)]
        target = page.locator("css=" + plan[phase]["visible"])
        hidden = not target.is_visible()
        point, key = answer.get("point"), answer.get("key")
        if "hold" in answer:
            command = answer["hold"]
            if not isinstance(command, dict) or type(command.get("ms")) is not int or not 50 <= command["ms"] <= 5000:
                raise ValueError("Invalid explorer hold")
            if width <= 600:
                points = command.get("points")
                if (not isinstance(points, list) or not 1 <= len(points) <= 3 or
                        not all(isinstance(p, list) and len(p) == 2 and all(
                            type(n) is int and 0 <= n < limit for n, limit in zip(p, (width, height)))
                            for p in points)):
                    raise ValueError("Invalid explorer touch points")
                touch_hold(page, [dict(id=i, x=p[0], y=p[1]) for i, p in enumerate(points)], command["ms"])
            else:
                keys = command.get("keys")
                if (not isinstance(keys, list) or not 1 <= len(keys) <= 3 or not all(
                        isinstance(k, str) and re.fullmatch(r"Arrow(Up|Down|Left|Right)|Space|Enter|[a-z0-9]", k)
                        for k in keys)):
                    raise ValueError("Invalid explorer keys")
                hold(page, width, dict(keys=keys, touch=keys, ms=command["ms"]))
            actions.append(dict(hold=command))
        elif (isinstance(point, list) and len(point) == 2 and
                all(type(x) is int and 0 <= x < limit for x, limit in zip(point, (width, height)))):
            (page.touchscreen.tap if width <= 600 else page.mouse.click)(*point)
            actions.append(dict(point=point))
        elif isinstance(key, str) and re.fullmatch(r"Arrow(Up|Down|Left|Right)|Space|Enter|Tab|Escape|[a-z0-9]", key):
            page.keyboard.press(key)
            actions.append(dict(key=key))
        else:
            raise ValueError("Invalid explorer input")
        page.wait_for_timeout(250)
        if hidden and target.is_visible():
            observations.append(observe(page, plan, phase, observations))
            reached.append(phase)
    context.close()
    return result
