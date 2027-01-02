"""`anvil look`: open the product, see several moments of it and measure them.

The builder's own eyes while it works. It serves the product the way the
replay does (servable in anvil.yaml), captures the moments it is asked for at
each size, and writes the frames, one sheet and report.json in a numbered
folder under runs/<order>/looks/. The numbers are facts for the builder. They
never pass or fail anything.
"""
import json
from pathlib import Path

MAX_MOMENTS = 24
FRAMES = """() => new Promise(done => {
    const times = []; let last = performance.now();
    const next = now => { times.push(now - last); last = now;
        times.length < 30 ? requestAnimationFrame(next) : done(times.sort((a, b) => a - b)); };
    requestAnimationFrame(next);
    setTimeout(() => done(times.sort((a, b) => a - b)), 5000);
})"""


def parse_sizes(text):
    return [dict(zip(("width", "height"), map(int, item.split("x")))) for item in text.split(",")]


def parse_step(text):
    """SECONDS:ACTION[:VALUE]. Actions: click, tap, press, hold (KEY+KEY/ms) and eval."""
    at, action, value = (text.split(":", 2) + [""])[:3]
    if action not in ("click", "tap", "press", "hold", "eval") or not value:
        raise ValueError(f"step {text!r}: use SECONDS:click|tap|press|hold|eval:VALUE")
    if action == "hold" and not value.rpartition("/")[2].isdigit():
        raise ValueError(f"step {text!r}: hold takes KEYS/MILLISECONDS, for example ArrowRight+Space/800")
    return float(at), action, value


def perform(page, action, value):
    if action == "click":
        page.click(value, timeout=5000)
    elif action == "tap":
        page.tap(value, timeout=5000)
    elif action == "press":
        page.keyboard.press(value)
    elif action == "hold":
        keys, _, ms = value.rpartition("/")
        for key in keys.split("+"):
            page.keyboard.down(key)
        page.wait_for_timeout(int(ms))
        for key in keys.split("+"):
            page.keyboard.up(key)
    else:
        return page.evaluate(value)
    return None


def measure(path, previous=None):
    """Brightness, contrast and how much the picture changed since the last moment."""
    from PIL import Image, ImageChops, ImageStat
    image = Image.open(path).convert("L").resize((320, 200))
    histogram, total = image.histogram(), 320 * 200
    result = {"brightness": round(ImageStat.Stat(image).mean[0] / 255, 3),
              "contrast": round(ImageStat.Stat(image).stddev[0] / 255, 3),
              "near_black": round(sum(histogram[:13]) / total, 3),
              "near_white": round(sum(histogram[243:]) / total, 3)}
    if previous:
        before = Image.open(previous).convert("L").resize((320, 200))
        changed = ImageChops.difference(image, before).histogram()
        result["changed_since_previous"] = round(sum(changed[13:]) / total, 3)
    return result


def sheet(frames, output):
    from PIL import Image, ImageDraw
    columns = min(3, len(frames))
    images = [Image.open(path).convert("RGB") for _, path in frames]
    width = 1800 // columns
    images = [i.resize((width, max(1, round(i.height * width / i.width)))) if i.width > width else i for i in images]
    cell_w, cell_h = max(i.width for i in images), max(i.height for i in images) + 18
    rows = -(-len(images) // columns)
    board = Image.new("RGB", (cell_w * columns, cell_h * rows), "#202020")
    draw = ImageDraw.Draw(board)
    for index, (image, (label, _)) in enumerate(zip(images, frames)):
        x, y = index % columns * cell_w, index // columns * cell_h
        draw.text((x + 4, y + 3), label, fill="white")
        board.paste(image, (x, y + 18))
    board.save(output)


def look(project, order, sizes=None, moments=(1, 4, 10), steps=(), burst=0, every=100, crop=None, query=""):
    from .capture import DEFAULT_BREAKPOINTS, capture_breakpoints, load_servable_config
    project = Path(project).resolve()
    config = load_servable_config(project)
    if not config:
        raise ValueError("no servable product: set servable in anvil.yaml")
    moments = sorted(moments)
    if not moments or len(moments) > MAX_MOMENTS or not 0 <= burst <= MAX_MOMENTS:
        raise ValueError(f"ask for 1 to {MAX_MOMENTS} moments and at most {MAX_MOMENTS} burst frames")
    config = {**config, "breakpoints": sizes or config.get("breakpoints") or DEFAULT_BREAKPOINTS}
    if query:
        page = config.get("page_path", "/")
        config["page_path"] = page + ("&" if "?" in page else "?") + query.lstrip("?&")
    root = project / "runs" / order / "looks"
    root.mkdir(parents=True, exist_ok=True)
    number = 1 + max([int(p.name) for p in root.iterdir() if p.name.isdigit()] or [0])
    folder = root / f"{number:03d}"
    folder.mkdir()
    views = []

    def visit(url, width, height, output):
        from playwright.sync_api import sync_playwright
        view = {"size": f"{width}x{height}", "errors": [], "moments": [], "results": []}
        frames = []

        def shot(name, label):
            path = folder / f"{width}x{height}-{name}.png"
            page.screenshot(path=str(path), **({"clip": crop} if crop else {}))
            facts = measure(path, frames[-1][1] if frames else None)
            frames.append((f"{width}x{height} {label}", path))
            view["moments"].append({"at": label, "frame": path.name, **facts})

        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                page = browser.new_page(viewport={"width": width, "height": height}, has_touch=width <= 600)
                page.on("console", lambda m: view["errors"].append("console: " + m.text[:400]) if m.type == "error" else None)
                page.on("pageerror", lambda e: view["errors"].append("page: " + str(e)[:400]))
                page.on("requestfailed", lambda r: view["errors"].append("request: " + r.url[:300]))
                page.goto(url, wait_until="load", timeout=60000)
                clock = page.evaluate("performance.now()")
                # A step and a moment at the same second: the step goes first.
                timeline = sorted([(at, 0, (action, value)) for at, action, value in steps]
                                  + [(at, 1, None) for at in moments], key=lambda item: item[:2])
                for at, _, step in timeline:
                    page.wait_for_timeout(max(0, at * 1000 - (page.evaluate("performance.now()") - clock)))
                    if step is None:
                        shot(f"{at:g}s", f"{at:g}s")
                        continue
                    try:
                        found = perform(page, *step)
                        if step[0] == "eval":
                            view["results"].append({"at": at, "eval": step[1][:200], "value": found})
                    except Exception as exc:
                        view["errors"].append(f"step {at:g}:{step[0]}: {str(exc)[:300]}")
                for index in range(burst):
                    shot(f"burst-{index:02d}", f"burst {index * every}ms")
                    page.wait_for_timeout(every)
                times = page.evaluate(FRAMES)
                if times:
                    view["frame_ms"] = {"median": round(times[len(times) // 2], 1), "worst": round(times[-1], 1)}
            finally:
                browser.close()
        sheet(frames, folder / f"sheet-{width}x{height}.png")
        views.append(view)

    result = capture_breakpoints(project, folder, config, capture_impl=visit)
    report = {"look": number, "page": config.get("page_path", "/"), "error": result["error"], "views": views,
              "sheets": [str((folder / f"sheet-{v['size']}.png").relative_to(project)) for v in views],
              "note": "frame_ms is this machine's browser, often without a graphics card. Compare it with itself."}
    (folder / "report.json").write_text(json.dumps(report, indent=2, default=str) + "\n", encoding="utf-8")
    return report


def rehearse(project, order):
    """Play the filed journey as the runner will, so the builder learns the result without spending a delivery."""
    from . import journey
    from .capture import load_servable_config
    project = Path(project).resolve()
    plan = project / "tests" / f"{order}.journey.json"
    if not plan.is_file():
        raise ValueError(f"no journey at {plan.relative_to(project)}")
    root = project / "runs" / order / "looks"
    root.mkdir(parents=True, exist_ok=True)
    folder = root / f"journey-{1 + len(list(root.glob('journey-*'))):03d}"
    try:
        _, traces = journey.capture(project, folder, load_servable_config(project),
                                    json.loads(plan.read_text(encoding="utf-8")))
    except ValueError as exc:
        return {"passed": False, "error": str(exc), "frames": str(folder.relative_to(project))}
    return {"passed": True, "error": None, "frames": str(folder.relative_to(project)),
            "sizes": ["x".join(map(str, t["viewport"])) for t in traces]}


def command(args):
    try:
        if args.journey:
            found = rehearse(args.project, args.order)
            print(json.dumps(found, indent=1))
            return 0 if found["passed"] else 1
        crop = None
        if args.crop:
            crop = dict(zip(("x", "y", "width", "height"), map(int, args.crop.split(","))))
        report = look(args.project, args.order, parse_sizes(args.sizes) if args.sizes else None,
                      [float(v) for v in args.at.split(",")], [parse_step(s) for s in args.do],
                      args.burst, args.every, crop, args.query)
    except ValueError as exc:
        print(f"anvil look: {exc}")
        return 2
    print(json.dumps(report, indent=1, default=str))
    return 1 if report["error"] else 0


def register(sub):
    p = sub.add_parser("look", help="open the product, capture several moments of it and measure them")
    p.add_argument("project")
    p.add_argument("--order", default="local", help="work order id: frames go to runs/<order>/looks/")
    p.add_argument("--journey", action="store_true", help="play tests/<order>.journey.json as the runner will")
    p.add_argument("--at", default="1,4,10", help="seconds after load to capture, comma separated")
    p.add_argument("--do", action="append", default=[], metavar="SECONDS:ACTION:VALUE",
                   help="click|tap SELECTOR, press KEY, hold KEY+KEY/MS or eval JS at that second; repeatable")
    p.add_argument("--burst", type=int, default=0, help="extra frames in a row at the end, to see movement")
    p.add_argument("--every", type=int, default=100, help="milliseconds between burst frames")
    p.add_argument("--sizes", help="WIDTHxHEIGHT, comma separated (default: the sizes in anvil.yaml)")
    p.add_argument("--crop", help="X,Y,WIDTH,HEIGHT: capture only that part, at full detail")
    p.add_argument("--query", default="", help="added to the page address, for example seed=7")


def packet_section(order, factory, servable=True):
    """What the builder is told about working this way, for any kind of product.

    Guidance, never a method or a design. Without a servable page the builder
    uses the product the way its own user would.
    """
    if servable:
        see = f"""See your own work with:

    PYTHONPATH={factory} python3 -m anvil.cli look . --order {order} --at 1,5,15,40

It opens the product at each size, saves the frames and one sheet per size under runs/{order}/looks/, and prints page
errors, brightness, how much each moment changed and frame time. Open the sheets and the frames as images. Options:
--do SECONDS:press|hold|click|tap|eval:VALUE to use it, --burst 12 for movement, --crop X,Y,W,H for detail, --query for
page parameters, --sizes, --help. With --journey it plays tests/{order}.journey.json, when there is one, exactly as the
runner will after you deliver: run it yourself first. Write your own scripts when you need to measure something else."""
    else:
        see = f"""See your own work by using the product the way its user does: start the program, run the command, call the
service, import the library, open the window on a virtual display and capture it. Use real input, wrong input and a
long session. Measure what its user would notice: time, memory, output, messages. Keep what you capture under
runs/{order}/looks/."""
    return f"""
## How to work: build, look, improve

You have room to do your best work, and the result is judged, not the size of the change. How to solve it is yours to
decide: architecture, technique, tools and scope inside the order. If nobody supplied a reference or a design, the
order is enough.

{see}

In a new product, get something whole running early. In an existing one, use it first as it is, learn how it is made,
keep what already works and make the new part belong to it. Then repeat: look, compare what you see with every sentence
of the order, name what a demanding stranger would criticise first, fix that at its cause, and look again.
"""
