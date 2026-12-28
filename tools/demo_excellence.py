"""Offline walkthrough. Everything including approval and shipping uses temporary fixtures."""
import contextlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from anvil.cli import main
from anvil.scaffold import init_project


def cli(*args, expected=0):
    log = io.StringIO()
    with contextlib.redirect_stdout(log), contextlib.redirect_stderr(log):
        code = main([str(x) for x in args])
    if code != expected:
        raise RuntimeError(log.getvalue())
    return log.getvalue()


def simulate(home):
    project = init_project(home / "product", "Offline demo")
    control = home / "operator"
    control.mkdir()
    os.environ["ANVIL_POLICY_DIR"] = str(control)

    def script(name, source):
        path = control / name
        path.write_text("#!/usr/bin/env python3\nimport sys,json\nfrom pathlib import Path\n" + source)
        path.chmod(0o700)

    def write(path, data):
        path.write_text(json.dumps(data))

    script("station", """
packet = Path(sys.argv[1])
station = packet.name.split(".")[0]
if station == "builder":
    corrected = "previous execution" in packet.read_text()
    Path("method.txt").write_text("upper" if corrected else "lower")
    (packet.parent / "builder.output.md").write_text("Corrected case" if corrected else "First build")
if station.startswith("reviewer"):
    (packet.parent / (station + ".review.json")).write_text(json.dumps(
        dict(station=station, verdict="pass", findings=["Checked the public example"])))
print(json.dumps({"intake_outcome":{"outcome":"accepted"}}) if station=="intake" else "done")
""")
    script("probe", """
value = sys.stdin.read()
mode = (Path(sys.argv[1])/"method.txt").read_text()
sys.stdout.write(value.upper() if mode == "upper" else value.lower())
""")
    script("ship", """
request = json.load(sys.stdin)
current = Path("demo-live")
revision = request["fingerprint"]
if request["action"] == "deploy":
    current.write_text(revision)
ok = request["action"] == "merge" or current.read_text() == revision
print(json.dumps(dict(ok=ok, revision=revision, run_id=request["run_id"])))
""")
    stations = ["intake", "spec-writer", "builder", "reviewer-tests", "approver", "triage-human", "deployer"]
    fees = dict.fromkeys(stations[:4], 5)
    policy = dict(builder_attempts=2, fixed_fee_cents=fees, station_cents=dict(fees, builder=10),
                  cap_cents=25, probe="probe", owner_minutes=5, repeats=3, release_adapter="ship")
    reference = dict(tags=["SKU"], domain="service", source="Demo catalog", standard="Uppercase",
                     architecture="Pure transform", criteria=["Preserve leading zeros"],
                     examples=[dict(input="a01", expected="A01")], holdouts=[dict(input="00z", expected="00Z")])
    write(control/"factory.json", dict(references=[reference], policy=policy))
    pipeline = control / "pipeline.json"
    write(pipeline, dict(name="demo", stages=[dict(station=x) for x in stations]))
    write(project/"anvil.yaml", dict(version=1, runtime=dict(kind="command",
          command=f"{control}/station {{packet}}")))
    order = json.loads(cli("prepare", project, control, "wo-demo", "Normalize SKU values"))
    cli("run", project, "--pipeline", pipeline, "--work-order", order["work_order"], "--execute", expected=3)
    cli("approve", project, "wo-demo", "--by", "fixture-owner")
    cli("release", project, "wo-demo", "--minutes", 2)
    cli("release", project, "wo-demo", "--monitor")
    return json.loads(cli("metrics", control))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        print(json.dumps({"simulation": simulate(Path(tmp))}, indent=2))
