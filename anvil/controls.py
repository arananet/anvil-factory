"""Operator-owned execution controls. Never let a project choose host mounts."""
import hashlib
import json
import os
import tempfile

from .executor import CommandExecutor, HttpExecutor


def bind_runtime(policy, executor):
    if policy.isolated and "launcher" in policy.isolated:
        import shlex
        program = (policy.root / policy.isolated["launcher"]).resolve(strict=True)
        if (not program.is_relative_to(policy.root) or not program.is_file()
                or not os.access(program, os.X_OK) or type(executor) is not CommandExecutor
                or policy.isolated.get("isolation_verified") is not True):
            raise ValueError("Operator launcher requires a verified isolated command runtime")
        executor.template = shlex.quote(str(program)) + " {packet} {output}"
        executor.sandbox = None
    elif policy.isolated:
        if type(executor) is not CommandExecutor:
            raise ValueError("Isolated policy requires the Docker command executor")
        image = policy.isolated["image"]
        if not image or image.startswith("-") or "@sha256:" not in image:
            raise ValueError("Pin the isolated runtime by digest")
        executor.sandbox = dict(kind="docker", image=image, network="none", strict=True,
                                env_pass=["ANVIL_CONFIGURED_MODEL"])
    if policy.metered:
        if type(executor) is not HttpExecutor or executor.endpoint != policy.metered["endpoint"]:
            raise ValueError("Metered runs require the approved hard-cap HTTP gateway")
        executor.metered = True


def policy_digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def store_boundary(policy, state):
    with tempfile.NamedTemporaryFile("w", dir=policy.root, delete=False) as f:
        json.dump(dict(state, policy_digest=policy.digest), f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, policy.boundary)


def recover(policy, order, stages, tree):
    state = json.loads(policy.boundary.read_text())
    if (state["policy_digest"] != policy.digest or state["order"] != order
            or stages != state["stages"] or tree != state["tree"]
            or stages[state["pos"]] != "builder"):
        raise ValueError("Recovery requires the original policy, work order, pipeline and unchanged tree")
    report = json.loads((policy.project / "runs" / policy.order / "report.json").read_text())
    if report.get("run_id") != state["run_id"] or report.get("exit_status") == "completed":
        raise ValueError("Stale or completed checkpoint")
    return state
