"""Agent runtime executors.

An executor takes a rendered station packet (plain text) and returns the
runtime output as plain text. ANVIL ships two kinds:

- command: a shell command template with {packet} and {output} placeholders.
  This is how local agent CLIs are plugged in (for example `claude -p` or
  any other agent CLI the operator prepares).
- http: an OpenAI style chat completions endpoint. The API key is read from
  the environment variable named by api_key_env at call time. It never comes
  from the config file and is never logged.

An executor result is a dict: {"output": str, "usage": dict or None}.
Usage is runtime evidence. Command wrappers record a versioned attempt
ledger; HTTP executors return response usage. The runner calculates cost
only when the corresponding sourced prices are configured.
"""

import http.client
import json
import os
import re
import shlex
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from .telemetry import normalize_usage
from .config import STATION_TIMEOUT_ENV, effective_executor_timeout, parse_station_timeout


# Answers of a gateway or provider that say "not now", never "not this".
TRANSIENT_HTTP = {408, 425, 429, 500, 502, 503, 504, 529}
_API_STATUS = re.compile(r"\bapi_error_status=(\d{3})\b")
REASON_LIMIT = 500


def infrastructure_failure(exc):
    """Why the runtime lost this dispatch, or None when the station failed.

    A runtime states it in its usage sidecar, as failure {"kind":
    "infrastructure", "reason": text}. Without that, only a transient status
    the runtime reported counts. An unexplained failure is never guessed.
    """
    result = getattr(exc, "result", None) or {}
    failure = result.get("failure") or (result.get("telemetry") or {}).get("failure")
    if isinstance(failure, dict):
        if failure.get("kind") == "infrastructure":
            return str(failure.get("reason") or "the runtime gave no reason")[:REASON_LIMIT]
        return None
    found = _API_STATUS.search(str(exc))
    if found and int(found.group(1)) in TRANSIENT_HTTP:
        return f"the model runtime answered HTTP {found.group(1)}"
    return None


def output_limit(exc):
    """Why an answer was cut at the station's output limit, or None. The same
    request gets the same cut, so it is never dispatched again unchanged."""
    result = getattr(exc, "result", None) or {}
    failure = result.get("failure") or (result.get("telemetry") or {}).get("failure")
    if isinstance(failure, dict) and failure.get("kind") == "output_limit":
        return str(failure.get("reason") or "the answer reached the output limit")[:REASON_LIMIT]
    return None


def excerpt(text):
    """The start and the end of a failure output. A traceback names its cause last."""
    text = text.strip()
    if len(text) <= 2 * REASON_LIMIT:
        return text
    return text[:REASON_LIMIT] + "\n[...]\n" + text[-REASON_LIMIT:]


class ExecutorError(RuntimeError):
    def __init__(self, message, result=None):
        super().__init__(message)
        self.result = result or {}


# Credentials a station never needs. A station runs model written commands
# with its permission prompts bypassed, so the tokens that can push, merge,
# deploy or mint identities are removed from its environment by default.
# The deploy, preview and verify commands are run by the spine, not by a
# station, and keep the full environment.
STATION_ENV_DENY = ("GH_TOKEN", "GITHUB_TOKEN", "ANVIL_PAT", "GH_ENTERPRISE_TOKEN",
                    "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY", "CF_API_TOKEN",
                    "ACTIONS_RUNTIME_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL",
                    "NPM_TOKEN", "NODE_AUTH_TOKEN", "AZURE_CLIENT_SECRET", "AWS_SECRET_ACCESS_KEY",
                    "AWS_SESSION_TOKEN", "ANVIL_EVENTS_TOKEN", "ANVIL_OTLP_HEADERS", "INTAKE_TOKEN")
SANDBOX_ENV_PASS = ("ANTHROPIC_BASE_URL", "ANTHROPIC_API_KEY", "ANTHROPIC_CUSTOM_HEADERS",
                    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "COPILOT_GITHUB_TOKEN")


def station_env(base, config):
    """The environment a station command gets: the process environment
    minus the denied credentials (runtime.env_deny adds names, and
    runtime.env_keep names what a project deliberately hands through)."""
    keep = {str(n) for n in (config.get("env_keep") or [])}
    deny = (set(STATION_ENV_DENY) | {str(n) for n in (config.get("env_deny") or [])}) - keep
    deny.update({"ANVIL_POLICY_DIR", "CATALOG_SEARCH_TOKEN", "ASSESSMENT_TOKEN"})
    return {key: value for key, value in base.items() if key not in deny}


def sandbox_command(command, sandbox, project_root, env, extra_mounts=()):
    """Wrap a station command in a container (runtime.sandbox, kind docker).

    The container sees the project tree at its own path and nothing else of
    the host, runs as the calling user with every capability dropped, and
    receives only the ANVIL_* hand-offs plus the variables named in
    env_pass (default: the model gateway variables). Returns (argv, env).
    """
    image = str(sandbox.get("image") or "").strip()
    if not image:
        raise ExecutorError("runtime.sandbox needs an image")
    root = str(Path(project_root).resolve())
    passed = [n for n in (sandbox.get("env_pass") or SANDBOX_ENV_PASS)]
    names = sorted({k for k in env if k.startswith("ANVIL_")} | {n for n in passed if n in env})
    if sandbox.get("strict"):
        if extra_mounts or ":" in root:
            raise ExecutorError("Strict execution allows only the project mount")
        names = [k for k in names if k.startswith(("ANVIL_MAX_", "ANVIL_STATION_")) or
                 k in {"ANVIL_PROJECT_ROOT", "ANVIL_USAGE_PATH", "ANVIL_CONFIGURED_MODEL"}]
    argv = ["docker", "run", "--rm", "--init", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
            "--pids-limit", str(int(sandbox.get("pids_limit", 512))),
            "--user", f"{os.getuid()}:{os.getgid()}", "-e", "HOME=/tmp",
            "--network", str(sandbox.get("network") or "bridge"),
            "-v", f"{root}:{root}", "-w", root]
    for mount in list(extra_mounts) + [str(m) for m in (sandbox.get("mounts") or [])]:
        argv += ["-v", mount]
    for name in names:
        argv += ["-e", name]
    argv += [str(a) for a in (sandbox.get("extra_args") or [])]
    argv += [image, "sh", "-c", command]
    return argv, {key: env[key] for key in list(names) + ["PATH"] if key in env}


class CommandExecutor:
    kind = "command"
    # The command runs in the project tree, so a station can write the
    # artifacts its packet names (station artifact contract).
    writes_artifacts = True

    def __init__(self, config):
        self.template = str(config.get("command", "")).strip()
        # station-timeout: runtime.station_timeout_seconds is validated here,
        # at the boundary, and handed to the wrapper through the environment.
        # The executor timeout is raised above the largest station timeout in
        # effect so the wrapper, not this layer, is the binding cap.
        self.station_timeout = None
        if config.get("station_timeout_seconds") is not None:
            self.station_timeout = parse_station_timeout(config["station_timeout_seconds"],
                                                         "runtime.station_timeout_seconds")[0]
        self.timeout = effective_executor_timeout(config.get("timeout_seconds"), os.environ,
                                                  self.station_timeout)
        self.name = "command"
        self.config = dict(config)
        self.sandbox = config.get("sandbox") if isinstance(config.get("sandbox"), dict) else None

    def execute(self, packet_text, station_id, packet_path=None, output_path=None, cwd=None, configured_model=None):
        if not self.template:
            raise ExecutorError("command executor has an empty command template")
        packet_path = Path(packet_path).resolve() if packet_path is not None else None
        output_path = Path(output_path).resolve() if output_path is not None else None
        command = self.template
        if packet_path is not None:
            command = command.replace("{packet}", shlex.quote(str(packet_path)))
        if output_path is not None:
            command = command.replace("{output}", shlex.quote(str(output_path)))

        # Set up environment with configured model
        env = station_env(os.environ.copy(), self.config)
        env["ANVIL_PROJECT_ROOT"] = str(Path(cwd).resolve() if cwd else Path.cwd())
        if configured_model:
            env["ANVIL_CONFIGURED_MODEL"] = configured_model
        # Which runtime reaches the model. The ANVIL_RUNTIME variable wins;
        # runtime.provider in anvil.yaml is the project's default.
        if self.config.get("provider") and not env.get("ANVIL_RUNTIME"):
            env["ANVIL_RUNTIME"] = str(self.config["provider"])
        if isinstance(self.config.get("copilot_models"), dict) and not env.get("ANVIL_COPILOT_MODELS"):
            env["ANVIL_COPILOT_MODELS"] = json.dumps(self.config["copilot_models"])
        # The environment variable wins; runtime.station_timeout_seconds is
        # the project's value (station-timeout R2).
        if self.station_timeout is not None and not env.get(STATION_TIMEOUT_ENV):
            env[STATION_TIMEOUT_ENV] = str(self.station_timeout)

        usage_path = Path(str(output_path) + ".usage.json").resolve() if output_path is not None else None
        if usage_path:
            usage_path.unlink(missing_ok=True)
            env["ANVIL_USAGE_PATH"] = str(usage_path)
        else:
            env.pop("ANVIL_USAGE_PATH", None)
        # Runtime controls are explicit handoffs from the current run config.
        for name, value in getattr(self, "limits", {}).items():
            env[name] = str(value)

        def evidence():
            if usage_path:
                try:
                    data = json.loads(usage_path.read_text(encoding="utf-8"))
                    if isinstance(data, dict) and data.get("schema") == "anvil/usage@1":
                        result = {"usage": normalize_usage(data.get("usage")), "telemetry": data}
                        attempts = data.get("attempts") or []
                        last = attempts[-1] if attempts and isinstance(attempts[-1], dict) else {}
                        if last.get("status") == "timed_out":
                            # The wrapper killed the station at its timeout.
                            result["timeout"] = {"source": "station",
                                                 "timeout_seconds": last.get("timeout_seconds"),
                                                 "elapsed_ms": last.get("duration_ms"),
                                                 "reason": last.get("reason")}
                        elif last.get("status") == "budget_exceeded":
                            # station-budgets-completeness R3: the wrapper
                            # stopped the station at its token partition.
                            result["budget_exceeded"] = {"elapsed_ms": last.get("duration_ms"),
                                                         "reason": last.get("reason"),
                                                         "configured_model": last.get("configured_model")}
                        return result
                except (OSError, ValueError):
                    pass
            return {"usage": None}

        run_args, run_env, use_shell = command, env, True
        if self.sandbox and self.sandbox.get("kind") == "docker":
            mounts = []
            for path in (packet_path, output_path):
                # packet and output normally live under the project; one that
                # does not is mounted on its own so the command can reach it
                if path is not None and Path(env["ANVIL_PROJECT_ROOT"]) not in Path(path).parents:
                    mounts.append(f"{Path(path).parent}:{Path(path).parent}")
            dot_git = Path(env["ANVIL_PROJECT_ROOT"]) / ".git"
            if dot_git.is_file():
                # A worktree keeps its git data in the main repository; without
                # it git does not work inside the container.
                pointer = dot_git.read_text(encoding="utf-8").strip()
                if pointer.startswith("gitdir:"):
                    common = Path(pointer.split(":", 1)[1].strip()).resolve().parent.parent
                    mounts.append(f"{common}:{common}")
            run_args, run_env = sandbox_command(command, self.sandbox, env["ANVIL_PROJECT_ROOT"], env, mounts)
            run_env = dict(os.environ, **run_env)  # docker itself needs the host environment
            use_shell = False
        elif self.sandbox:
            raise ExecutorError(f"unknown sandbox kind: {self.sandbox.get('kind')}")
        call_started = time.perf_counter()
        try:
            proc = subprocess.run(run_args, shell=use_shell, cwd=str(cwd) if cwd else None,
                                  env=run_env, capture_output=True, text=True, timeout=self.timeout)
        except subprocess.TimeoutExpired:
            found = evidence()
            found.setdefault("timeout", {
                "source": "executor", "timeout_seconds": self.timeout,
                "elapsed_ms": round((time.perf_counter() - call_started) * 1000, 3),
                "reason": f"command executor timeout of {self.timeout}s reached"})
            raise ExecutorError(f"command executor timed out after {self.timeout}s", found)
        if proc.returncode != 0:
            found = evidence()
            failure = (found.get("telemetry") or {}).get("failure")
            stated = f"{failure['reason']}; " if isinstance(failure, dict) and failure.get("reason") else ""
            raise ExecutorError(f"command executor exited {proc.returncode}: {stated}"
                                f"{excerpt(proc.stderr or proc.stdout or '')}", found)
        output = proc.stdout or ""
        # A template may redirect into {output} itself; prefer the file then.
        if output_path is not None:
            try:
                file_text = output_path.read_text(encoding="utf-8")
                if file_text.strip():
                    output = file_text
            except (OSError, UnicodeDecodeError):
                pass

        # The executed model is recorded only from runtime self-report evidence
        # found in the output (see runner._reported_model). configured_model is
        # a hand-off to the runtime, never a record of what ran.
        return {"output": output, **evidence()}


class HttpExecutor:
    kind = "http"
    # A completion endpoint returns text only; it cannot write a run tree file.
    writes_artifacts = False

    def __init__(self, config):
        self.endpoint = str(config.get("endpoint", "")).strip()
        self.model = str(config.get("model", ""))
        self.api_key_env = str(config.get("api_key_env", ""))
        self.timeout = int(config.get("timeout_seconds", 300))
        self.name = f"http:{self.model}" if self.model else "http"

    def execute(self, packet_text, station_id, packet_path=None, output_path=None, cwd=None, configured_model=None):
        if not self.endpoint:
            raise ExecutorError("http executor has no endpoint configured")
        payload = {"model": self.model, "station": station_id,
                   "messages": [{"role": "user", "content": packet_text}]}
        if getattr(self, "metered", False):
            payload.update(max_cost_cents=self.call_limit, request_id=self.request_id)
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(self.endpoint, data=data, method="POST")
        req.add_header("Content-Type", "application/json")
        if self.api_key_env:
            key = os.environ.get(self.api_key_env)
            if key:
                req.add_header("Authorization", f"Bearer {key}")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                body = resp.read().decode("utf-8", errors="replace")
        except Exception as exc:
            code = getattr(exc, "code", None)
            lost = (code in TRANSIENT_HTTP if isinstance(exc, urllib.error.HTTPError)
                    else isinstance(exc, (OSError, http.client.HTTPException)))
            raise ExecutorError(f"http executor request failed: {exc}",
                                {"failure": {"kind": "infrastructure", "reason": str(exc)}} if lost else None)
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            return {"output": body, "usage": None}
        output = ""
        choices = parsed.get("choices") if isinstance(parsed, dict) else None
        if choices:
            message = choices[0].get("message", {}) if isinstance(choices[0], dict) else {}
            output = message.get("content", "") or ""
        if not output and isinstance(parsed, dict):
            output = parsed.get("output") or parsed.get("text") or ""
        usage = parsed.get("usage") if isinstance(parsed, dict) else None
        result = {"output": output, "usage": usage if isinstance(usage, dict) else None}
        if getattr(self, "metered", False):
            result["cost_cents"] = parsed.get("cost_cents")
        return result


class FailingExecutor:
    """An executor that always fails, used for unknown kinds so a run marks
    steps failed with the reason recorded instead of silently packing them."""

    def __init__(self, kind):
        self.kind = str(kind)
        self.name = f"unknown:{self.kind}"

    def execute(self, packet_text, station_id, packet_path=None, output_path=None, cwd=None, configured_model=None):
        raise ExecutorError(f"unknown executor kind: {self.kind}")


def create_executor(runtime_cfg):
    if not isinstance(runtime_cfg, dict):
        return None
    kind = runtime_cfg.get("kind")
    if kind == "command":
        return CommandExecutor(runtime_cfg)
    if kind == "http":
        return HttpExecutor(runtime_cfg)
    return FailingExecutor(kind)
