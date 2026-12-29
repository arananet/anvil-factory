"""Decision packets and a restartable release protocol for trusted operators."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

from .excellence import adapter, project_key
from .line import load_resume
from .outcomes import OutcomePolicy, delivery_state


def now():
    return datetime.now(timezone.utc).isoformat()


def atomic(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as f:
        json.dump(data, f, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def artifact(project):
    from .runner import _tree_fingerprint
    files = {name: value for name, value in _tree_fingerprint(project).items()
             if not name.startswith(("merge_records/", "status/"))}
    return hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()


def decision_packet(project, run_id, policy, steps, preview, reviews):
    base = policy.root / (run_id + ".ready")
    diff = subprocess.run(["git", "diff", "--stat", "HEAD"], cwd=project, capture_output=True, text=True)
    packet = dict(run_id=run_id, ready_at=now(), work_order_id=policy.order,
                  fingerprint=artifact(project), policy_digest=policy.digest,
                  diff=diff.stdout[:4000] if diff.returncode == 0 else None, preview=preview,
                  owner_budget_minutes=policy.owner_budget, reviews=reviews,
                  cost_cents=sum(policy.order_spent.values()), domain=policy.domain,
                  excellence=policy.history[-1]["excellence"], holdouts=policy.history[-1]["holdouts"],
                  replay=getattr(policy, "replay", None),
                  evidence=policy.history[-1]["observations"],
                  stations=[s["station"] for s in steps if s.get("status") == "executed"])
    atomic(base, packet)
    return packet


def board(project):
    for folder in sorted((project / "runs").glob("*")):
        if not folder.is_dir():
            continue
        def read(name):
            try:
                return json.loads((folder / name).read_text())
            except (OSError, ValueError):
                return {}
        state, report = read("state.json"), read("report.json")
        if not state and not report:
            continue
        current = state.get("state") == "running"
        if current and state.get("run_id") != report.get("run_id"):
            report = {}
        outcome = report.get("outcome") or {}
        spent = outcome.get("order_spent_cents")
        delivery = delivery_state(report)
        release_state = report.get("release") or {}
        root = os.getenv("ANVIL_POLICY_DIR")
        run = report.get("run_id")
        if root and isinstance(run, str) and len(run) == 32 and all(c in "0123456789abcdef" for c in run):
            journal = Path(root) / (run + ".release")
            if journal.is_file():
                saved = json.loads(journal.read_text())
                if saved.get("order") == folder.name and saved.get("approval", {}).get("run_id") == run:
                    release_state = saved
                    report["release"] = saved
                    report["human_required"] = not saved.get("delivered")
                    actions = saved.get("actions", {})
                    revision = actions.get("merge", {}).get("revision")
                    if (saved.get("delivered") is True and revision and report.get("verdict") == "approved"
                            and all(actions.get(k, {}).get("ok") is True and actions[k]["revision"] == revision
                                    for k in ("merge", "deploy", "verify", "health"))):
                        delivery = "operator_verified"
                    else:
                        delivery = "awaiting_delivery_evidence"
        if delivery == "verified_deployment":
            try:
                merge = json.loads((project / "merge_records" / (folder.name + ".json")).read_text())
            except (OSError, ValueError):
                merge = {}
            if (not report.get("run_id") or report.get("verdict") != "approved"
                    or merge.get("run_id") != report["run_id"] or merge.get("merged") is not True
                    or merge.get("work_order_id") != folder.name
                    or (outcome.get("release_controlled") and release_state.get("delivered") is not True)):
                delivery = "awaiting_delivery_evidence"
        price = report.get("cost") or {}
        usd = state.get("cost")
        if isinstance(usd, dict):
            price, usd = usd, None
        if usd is None and price.get("measured_steps") and not price.get("unmeasured_steps"):
            usd = price.get("total")
        yield dict(order=folder.name, built_at=report.get("built_at"),
                   panel=(report.get("decision") or {}).get("approver"),
                   iterations=len(outcome.get("attempts", [])), iteration_limit=outcome.get("attempt_limit"), station=state.get("current_station") if current else None,
                   usd=sum(spent.values()) / 100 if spent else usd,
                   verdict=report.get("verdict"), delivery="verified_deployment" if delivery == "operator_verified" else delivery,
                   waiting=bool(report.get("human_required")), decision=(report.get("decision") or {}).get("packet"),
                   release=report.get("release"), questions=report.get("owner_rulings"))


def release(project, order, minutes, monitor=False):
    """Adapters must deduplicate irreversible actions by idempotency_key."""
    project = project.resolve()
    policy = OutcomePolicy.load(project, order)
    if not policy or not policy.release or not policy.owner_budget:
        raise ValueError("Release requires an operator adapter and owner time budget")
    folder = project / "runs" / order
    report = json.loads((folder / "report.json").read_text())
    run = report["run_id"]
    if not isinstance(run, str) or len(run) != 32 or not all(c in "0123456789abcdef" for c in run):
        raise ValueError("Invalid run id")
    ready = json.loads((policy.root / (run + ".ready")).read_text())
    if (ready["work_order_id"] != order or ready["run_id"] != run or ready["policy_digest"] != policy.digest
            or report.get("verdict") != "approved" or not report["outcome"]["passed"]):
        raise ValueError("Release does not match graded order")
    journal = policy.root / (run + ".release")
    if journal.exists():
        state = json.loads(journal.read_text())
        if state.get("reason"):
            raise ValueError("Rejected run needs a new submission")
    else:
        approval = load_resume(project, order)["approval"]
        if not approval:
            raise ValueError("Missing operator approval")
        if approval != json.loads((policy.root / (run + ".approval")).read_text()):
            raise ValueError("Approval differs from operator record")
        if approval["override"] or type(minutes) is not int or minutes < 0:
            raise ValueError("Record human approval and actual owner minutes")
        delay = datetime.fromisoformat(approval["approved_at"]) - datetime.fromisoformat(ready["ready_at"])
        if delay.total_seconds() < 0:
            raise ValueError("Approval predates decision packet")
        state = dict(project=project_key(project), domain=policy.domain, order=order, lesson=policy.lesson,
                     approval=approval, owner_minutes=minutes, owner_overrun=minutes > policy.owner_budget,
                     gate_seconds=delay.total_seconds(), actions={})
    actions = state["actions"]
    if monitor and not state.get("delivered"):
        raise ValueError("Monitoring requires a verified release")

    def save():
        atomic(journal, state)
        report["release"] = state
        report["delivery_state"] = delivery_state(report)
        atomic(folder / "report.json", report)

    def act(name):
        if name in actions:
            return actions[name]
        key = run + "/" + name
        request = dict(action=name, run_id=run, order=order, fingerprint=ready["fingerprint"],
                       revision=actions.get("merge", {}).get("revision"), idempotency_key=key)
        state["pending"] = key
        save()
        receipt = adapter(policy.root, policy.release, request)
        if (receipt.get("run_id") != run or type(receipt.get("ok")) is not bool
                or not receipt.get("revision") or (name != "merge" and receipt["revision"] != request["revision"])):
            raise ValueError("Adapter receipt does not identify the expected run and revision")
        actions[name] = dict(ok=receipt["ok"], revision=receipt["revision"], at=now())
        sample = receipt.get("latency_ms")
        if type(sample) is int and 0 <= sample <= 3600000:
            actions[name]["latency_ms"] = sample
        feedback = receipt.get("feedback")
        if isinstance(feedback, str) and feedback.strip():
            actions[name]["feedback"] = feedback.strip()[:500]
        state.pop("pending")
        save()
        return actions[name]

    if state.get("delivered") and not monitor and not state.get("monitor_id"):
        report["deployment_status"] = "deployed_and_healthy"
        report["verify_results"] = [dict(command="live revision check", status="pass")]
        report["human_required"] = False
        save()
        return state
    if "merge" not in actions:
        policy.restore_replay(run)
        if ready["fingerprint"] != artifact(project) or not policy.verify() or ready["fingerprint"] != artifact(project):
            raise ValueError("The approved build changed or failed verification")
        report["human_required"] = False
    merged = act("merge")
    if not merged["ok"]:
        raise ValueError("Merge failed")
    atomic(project / "merge_records" / (order + ".json"),
           dict(merged=True, work_order_id=order, run_id=run, revision=merged["revision"]))
    if not act("deploy")["ok"]:
        state["delivered"] = False
        report["deployment_status"] = "deploy_failed"
        save()
        raise ValueError("Deployment failed")
    verify = act("verify")
    report["verify_results"] = [dict(command="live revision check", status="pass" if verify["ok"] else "fail")]
    monitor = monitor or bool(state.get("monitor_id"))
    if monitor:
        state.setdefault("monitor_id", now())
        save()
    health = "health/" + state["monitor_id"] if monitor else "health"
    if "rollback" in actions or not verify["ok"] or not act(health)["ok"]:
        state["delivered"] = False
        report["deployment_status"] = "deployed_and_unhealthy"
        report["human_required"] = True
        if act("rollback")["ok"]:
            report["deployment_status"] = "rolled_back"
    else:
        state.update(delivered=True, verified_at=verify["at"])
        report["deployment_status"] = "deployed_and_healthy"
    state.pop("monitor_id", None)
    save()
    return state


def portfolio(projects, at=None):
    """Current inventory, counting each current work order once."""
    at = at or datetime.now(timezone.utc)
    pending, other, monthly = [], [], {}
    decisions = timely = 0
    for project in projects:
        for row in board(project):
            row["project"] = str(project.resolve())
            built = row.pop("built_at")
            release_state = row.get("release") or {}
            approved = (release_state.get("approval") or {}).get("approved_at")
            verified = release_state.get("verified_at")
            shipped = row["delivery"] == "verified_deployment"
            if approved:
                decisions += 1
                if shipped and verified:
                    delay = datetime.fromisoformat(verified) - datetime.fromisoformat(approved)
                    timely += int(0 <= delay.total_seconds() <= 86400)
            if shipped and verified:
                month = verified[:7]
                monthly[month] = monthly.get(month, 0) + 1
            if not shipped and (built or row["delivery"] == "awaiting_delivery_evidence"):
                age = (at - datetime.fromisoformat(built)).total_seconds()/3600 if built else None
                row.update(age_hours=age, overdue=age >= 168 if age is not None else None)
                pending.append(row)
            else:
                other.append(row)
    pending.sort(key=lambda r: r["age_hours"] or 0, reverse=True)
    return dict(undelivered=pending, known_sunk_usd=sum(r["usd"] or 0 for r in pending),
                unpriced=sum(r["usd"] is None for r in pending),
                unknown_age=sum(r["age_hours"] is None for r in pending),
                overdue=sum(r["overdue"] is True for r in pending),
                verified_by_month=monthly, approvals=decisions,
                within_24h=timely/decisions if decisions else None, other_runs=other)


def reject(project, order, actor, minutes, reason):
    """Record a terminal owner decision against the current protected packet."""
    from .line import approver_identity, check_approval_policy
    from .config import load_anvil_config
    from .model import validate_path_component
    validate_path_component(order, "order")
    policy = OutcomePolicy.load(project, order)
    if not policy or not policy.release or minutes < 0 or reason not in ("quality", "scope", "cost"):
        raise ValueError("Invalid owner decision")
    path = project / "runs" / order / "report.json"
    report = json.loads(path.read_text())
    identity = approver_identity(actor)
    check_approval_policy(load_anvil_config(project / "anvil.yaml").get("approvals"),
                          identity, report.get("risk_hints") or [], False)
    run = report["run_id"]
    validate_path_component(run, "run")
    ready = json.loads((policy.root / (run + ".ready")).read_text())
    journal = policy.root / (run + ".release")
    if (not identity["login"] or ready["run_id"] != run or ready["work_order_id"] != order
            or policy.digest != ready["policy_digest"] or journal.exists()
            or (policy.root / (run + ".approval")).exists()):
        raise ValueError("No undecided matching packet")
    delay = datetime.now(timezone.utc) - datetime.fromisoformat(ready["ready_at"])
    state = dict(order=order, delivered=False, reason=reason, by=identity["login"], owner_minutes=minutes,
                 owner_overrun=minutes > policy.owner_budget, gate_seconds=delay.total_seconds(), actions={})
    atomic(journal, state)
    report.update(release=state, human_required=False, verdict="rejected")
    atomic(path, report)
    return state


def dashboard(data, live=False):
    """Standalone owner view. Keep potentially private operator data local."""
    from html import escape

    def cell(value):
        return escape("Unknown" if value is None else str(value))

    def money(value):
        return "Unknown" if value is None else f"${value:.2f}"

    def row(item):
        age = item.get("age_hours")
        age_text = f"{age/24:.1f} days" if age is not None else None
        packet = item.get("decision") or {}
        content = dict(excellence=packet.get("excellence"), preview=packet.get("preview"),
                       evidence=packet.get("evidence"), diff=packet.get("diff"),
                       panel=item["panel"], questions=item["questions"])
        return (f'<tr class="{"late" if item.get("overdue") else ""}">'
                f'<td>{cell(Path(item["project"]).name)}<br><strong>{cell(item["order"])}</strong></td>'
                f'<td>{cell(item["station"] or item["verdict"])}<br>{cell(item["delivery"].replace("_", " "))}</td>'
                f'<td>{money(item["usd"])}</td><td>{cell(age_text)}</td>'
                f'<td>{cell(item["iterations"] if item["iteration_limit"] else None)} / {cell(item["iteration_limit"])}</td>'
                f'<td>{"Decision needed" if item["waiting"] else "—"}'
                f'<details><summary>Review evidence</summary><pre>{cell(json.dumps(content, indent=2))}'
                '</pre></details></td></tr>')

    def table(title, items):
        body = "".join(map(row, items))
        return (f'<h2>{title} ({len(items)})</h2><div><table><thead><tr><th>Order</th><th>Progress</th>'
                '<th>USD</th><th>Waiting</th><th>Attempts</th><th>Owner</th></tr></thead>'
                f'<tbody>{body}</tbody></table></div>')

    known = len(data["undelivered"]) - data["unpriced"]
    cost = money(data["known_sunk_usd"]) if known or not data["unpriced"] else "Unknown"
    refresh = '<meta http-equiv="refresh" content="15">' if live else ''
    return f"""<!doctype html><html lang="en"><meta charset="utf-8">{refresh}
<meta name="viewport" content="width=device-width,initial-scale=1"><title>ANVIL deliveries</title>
<style>
body{{font:16px/1.5 system-ui;color:#172940;background:#f5f6fa;margin:4vw}}
table{{width:100%;background:white;border-collapse:collapse;text-align:left}}
div{{overflow:auto}}td,th{{padding:1em;border-bottom:1px solid #ced5de;vertical-align:top}}
th{{color:white;background:#153247}}summary{{color:#075897;cursor:pointer}}
@media(max-width:760px){{
table,tbody,tr,td{{display:block}}thead{{display:none}}tr{{border-bottom:6px solid #f5f6fa}}
td{{display:grid;grid-template-columns:6rem minmax(0,1fr);padding:.65em 1em;border:0}}
td br{{display:none}}td strong,td details{{grid-column:2}}td::before{{font-weight:600;color:#456070}}
td:nth-child(1)::before{{content:"Order"}}td:nth-child(2)::before{{content:"Progress"}}
td:nth-child(3)::before{{content:"USD"}}td:nth-child(4)::before{{content:"Waiting"}}
td:nth-child(5)::before{{content:"Attempts"}}td:nth-child(6)::before{{content:"Owner"}}
td{{overflow-wrap:anywhere}}td:nth-child(2){{display:block}}td:nth-child(2) br{{display:block}}
td:nth-child(2)::before{{display:block}}
}}
pre{{white-space:pre-wrap;overflow-wrap:anywhere;max-width:36em}}.late{{background:#ffe7cd}}
</style><main><h1>ANVIL deliveries</h1>
<p>Undelivered costs <b>{cost}</b> · {data['unpriced']} unpriced ·
{data['overdue']} waiting at least seven days · {data['unknown_age']} missing build dates</p>
{table("Built and awaiting delivery", data["undelivered"])}
{table("Other runs", data["other_runs"])}
<p>Verified deliveries by month · {cell(data["verified_by_month"])}</p></main></html>"""
