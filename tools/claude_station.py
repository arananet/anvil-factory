#!/usr/bin/env python3
"""Command executor target that runs ANVIL station packets through Claude Code.

ANVIL's command executor invokes this script with the rendered packet path
and the output path (see anvil.yaml, runtime.command). The script reads the
packet, learns the station id from the packet's first line ("# Task packet:
<station-id>", the marker the runner writes at the top of every packet),
and runs Claude Code in print mode with the packet content as the prompt:

    claude -p <packet> --model <configured-model> --output-format json

Claude Code reaches the Cloudflare AI Gateway through the environment
(ANTHROPIC_BASE_URL, ANTHROPIC_API_KEY, ANTHROPIC_CUSTOM_HEADERS), which
the workflow supplies from the CF_AIG_TOKEN secret. This script never reads
or prints those values; it only inherits the environment.

Station permissions follow the ANVIL separation of duties:

- Producing stations (builder, test-writer, spec-writer, blueprint,
  brief-writer, researcher, writer, media-producer) may edit the working
  tree, because each is told to produce its output as a file. Every station runs
  with --dangerously-skip-permissions because headless print mode cannot
  answer permission prompts; the sandbox is the throwaway Actions runner
  plus the tool denylist below.
- Reviewer stations (and any other station) get Edit, Write and
  NotebookEdit disallowed, so they can read and run commands (Bash stays
  available for tests and the review artifact). This is not a filesystem
  sandbox.

Reviewers get one bounded opportunity to correct a missing, empty or invalid
review file. The runner independently validates that file. Reviewer replies
can be empty and never supply a verdict. Other stations require an output
file or a nonempty reply. Runtime errors and timeouts fail the invocation.
"""

import json
import os
import signal
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from anvil import review_contract
from anvil.telemetry import UsageRecorder, normalize_usage, parse_runtime_output, sum_usage, budget_tokens, weight_note
from anvil.config import resolve_station_timeout, STATION_TIMEOUT_CEILING
sys.path.insert(0, str(Path(__file__).resolve().parent))


class _GatewayOnlyRuntime:
    """Stand-in used when copilot_runtime.py cannot be found anywhere.

    Only the default runtime (Claude Code through the gateway) works with
    it. Asking for Copilot fails the station loudly, naming the missing file.
    """

    GATEWAY_NAMES = {"", "claude-gateway", "claude", "claude-code", "gateway"}

    def __init__(self, searched):
        self.searched = searched

    def selected_runtime(self, environ=None):
        raw = (environ if environ is not None else os.environ).get("ANVIL_RUNTIME", "")
        if raw.strip().lower() in self.GATEWAY_NAMES:
            return "claude-gateway"
        raise ValueError(
            f"ANVIL_RUNTIME '{raw}' needs tools/copilot_runtime.py, which was not found in: "
            + ", ".join(self.searched))


def load_copilot_runtime(environ=None):
    """Find copilot_runtime.py: beside this wrapper, else in the factory's tools.

    A project that runs the line from a pinned factory checkout (the runner
    spine) carries its own synced copy of the station wrappers, and that copy
    may lack copilot_runtime.py. The factory checkout always has it, at
    ANVIL_FACTORY_ROOT/tools (the CLI sets that variable) or next to the anvil
    package that is running. With no copy anywhere the gateway runtime still
    works; only ANVIL_RUNTIME=copilot fails, with the reason.
    """
    import importlib.util
    env = environ if environ is not None else os.environ
    here = Path(__file__).resolve().parent
    if (here / "copilot_runtime.py").is_file():
        import copilot_runtime as module  # the usual case: the file sits beside this wrapper
        return module
    candidates = [here]
    if env.get("ANVIL_FACTORY_ROOT"):
        candidates.append(Path(env["ANVIL_FACTORY_ROOT"]) / "tools")
    try:
        import anvil
        candidates.append(Path(anvil.__file__).resolve().parent.parent / "tools")
    except ImportError:
        pass
    seen = []
    for folder in candidates:
        if folder in seen:
            continue
        seen.append(folder)
        source = folder / "copilot_runtime.py"
        if source.is_file():
            spec = importlib.util.spec_from_file_location("copilot_runtime", source)
            module = importlib.util.module_from_spec(spec)
            sys.modules["copilot_runtime"] = module
            spec.loader.exec_module(module)
            return module
    return _GatewayOnlyRuntime([str(folder) for folder in seen])


copilot_runtime = load_copilot_runtime()

# Stations that produce an artifact in the tree may edit it: each is told to
# produce its output as a file. Reviewers and the read only stations (scout,
# observer, supervisor) never get edit tools.
CODE_WRITE_STATIONS = {"builder", "test-writer"}
ARTIFACT_WRITE_STATIONS = {"spec-writer", "blueprint", "brief-writer",
                           "researcher", "writer", "media-producer"}
WRITE_STATIONS = CODE_WRITE_STATIONS | ARTIFACT_WRITE_STATIONS
NO_EDIT_TOOLS = "Edit,Write,NotebookEdit"
# station-budgets-completeness R3: the in-flight ceiling. The runner hands
# the tokens left of the station's partition (efficiency.station_budgets) in
# ANVIL_STATION_BUDGET_TOKENS and the partition itself in
# ANVIL_STATION_PARTITION. With a ceiling set, the Claude CLI streams its
# events (stream-json), the wrapper sums the usage each model call reports
# while the session runs, and kills the session once that usage reaches the
# ceiling, the same kill-and-record shape as the station timeout.
STATION_BUDGET_ENV = "ANVIL_STATION_BUDGET_TOKENS"
STATION_PARTITION_ENV = "ANVIL_STATION_PARTITION"
BUDGET_EXIT = 11
CORRECTION_REFUSED_EXIT = 12
# SYNC: the same text as CORRECTION_REFUSED in anvil/runner.py, which reads it
# from the failure detail to record the refusal.
CORRECTION_REFUSED = "partition exhausted before the correction re-dispatch"
# The station timeout is configuration (station-timeout, decision 0011): see
# anvil.config.resolve_station_timeout for the resolution order, the class
# defaults and the ceiling. It bounds the whole invocation, correction
# attempt included, so the executor margin above it always holds.


def validate_path_component(component, name):
    """Validate that a path component does not contain traversal attempts.

    Rejects components with path separators or parent directory references
    to prevent path traversal attacks (F3).

    SYNC: This function is duplicated in anvil/model.py and tools/claude_station.py.
    Both implementations must remain identical. The wrapper cannot import from anvil.model,
    so the copies must be kept synchronized manually. Any change to validation logic
    in either location must be mirrored to the other.
    See: tests/test_review_producer.py::TestRound3Finding2PathValidationDuplication
    """
    if not component or component == "unknown":
        raise ValueError(f"{name} is unknown or empty")
    # Reject path separators and parent references
    dangerous = ["/", "\\", "..", "~"]
    for pattern in dangerous:
        if pattern in component:
            raise ValueError(f"{name} contains dangerous path component: {pattern}")
    # Reject absolute paths
    if component.startswith("/") or (len(component) > 1 and component[1] == ":"):
        raise ValueError(f"{name} looks like an absolute path")
    return component


def station_of(packet_text):
    for line in packet_text.splitlines():
        if line.startswith("# Task packet:"):
            station = line.split(":", 1)[1].strip()
            return validate_path_component(station, "station_id")
    return "unknown"


def work_order_id_of(packet_text):
    """Extract work order id from packet content."""
    for line in packet_text.splitlines():
        line = line.strip()
        if line.startswith("- id:"):
            work_order_id = line.split(":", 1)[1].strip()
            return validate_path_component(work_order_id, "work_order_id")
    return "unknown"


def review_suffix(work_order_id, station_id):
    """Build the canonical review contract wording, repeated word-for-word from anvil/runner.py.

    This repetition is intentional: loopback round 1 evidence showed 4 of 5 reviewers
    wrote prose when the contract was stated only in the packet. Repeating the canonical
    wording at the wrapper level puts it at the END of the prompt - the last thing the
    station sees before responding - which maximizes compliance likelihood.
    """
    return (
        f"\n\n## Runtime reminder\n\n"
        f"Your complete answer is exactly one review JSON object written to "
        f"runs/{work_order_id}/{station_id}.review.json. The free output transcript "
        f"stays as provenance and is never parsed for a review.\n"
    )


def validate_review_file(review_path, station_id, required=()):
    """Use the same schema and artifact requirements as the runner."""
    if not review_path.is_file() or review_path.is_symlink():
        return False, f"Review file not found at {review_path}. Write a regular file at this exact path."
    try:
        review_contract.validate(review_path.read_text(encoding="utf-8"), station_id, required)
    except (OSError, ValueError, RecursionError) as exc:
        return False, str(exc)
    return True, ""


def failure_reason(stdout):
    """One line naming why a runtime call failed, read from its result envelope.

    The envelope carries the reason (is_error, subtype, result) after its usage
    block, and the command executor keeps only the first 500 characters of a
    failure, so the raw envelope alone loses the reason. Returns "" when the
    output is not a result envelope.
    """
    try:
        data = json.loads(stdout or "")
    except (ValueError, TypeError):
        return ""
    if not isinstance(data, dict):
        return ""
    parts = []
    for key in ("is_error", "subtype", "api_error_status", "stop_reason", "num_turns"):
        if data.get(key) is not None:
            parts.append(f"{key}={data[key]}")
    text = " ".join(str(data.get("result") or "").split())
    if text:
        parts.append(f"result={text[:300]}")
    return "; ".join(parts)


def parse_ceiling(environ):
    """(ceiling, partition) from the environment, or (None, None) when unset.

    A value that is not a positive integer raises ValueError naming it.
    """
    raw = environ.get(STATION_BUDGET_ENV)
    if raw is None or str(raw).strip() == "":
        return None, None
    values = []
    for name, value in ((STATION_BUDGET_ENV, raw), (STATION_PARTITION_ENV, environ.get(STATION_PARTITION_ENV, raw))):
        try:
            number = int(str(value).strip())
        except ValueError:
            number = 0
        if number <= 0:
            raise ValueError(f"{name} must be a positive integer number of tokens, got {value!r}")
        values.append(number)
    return values[0], values[1]


def streamed_total(per_message):
    """Usage summed over the model calls a stream reported so far, or None.

    The CLI may repeat one message's usage on several events (one per
    content block), so usage is kept per message id and the latest wins.
    """
    return sum_usage(u for u in (normalize_usage(v, "claude") for v in per_message.values()) if u)


def run_with_ceiling(command, cwd, timeout, ceiling):
    """Run one streaming CLI call; stop it when its measured usage reaches ceiling.

    Returns {"outcome": "finished" | "budget" | "timeout", "returncode",
    "stdout" (the result envelope line, or an envelope carrying the usage
    streamed so far when the session ended without one), "stderr",
    "usage" (the streamed usage, None when nothing was reported)}.
    """
    proc = subprocess.Popen(command, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                            text=True, start_new_session=True)
    per_message = {}
    result_line = []
    stderr_lines = []
    crossed = threading.Event()

    def read_stdout():
        for line in proc.stdout:
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if not isinstance(event, dict):
                continue
            if event.get("type") == "result":
                result_line.append(line.strip())
            elif event.get("type") == "assistant" and isinstance(event.get("message"), dict):
                message = event["message"]
                if isinstance(message.get("usage"), dict):
                    per_message[message.get("id") or f"message-{len(per_message)}"] = message["usage"]
                    total = streamed_total(per_message)
                    if total and budget_tokens(total) >= ceiling:
                        crossed.set()

    readers = [threading.Thread(target=read_stdout, daemon=True),
               threading.Thread(target=lambda: stderr_lines.extend(proc.stderr), daemon=True)]
    for reader in readers:
        reader.start()
    deadline = time.monotonic() + timeout
    outcome = "finished"
    while proc.poll() is None:
        if crossed.wait(0.05) and proc.poll() is None:
            outcome = "budget"
        elif time.monotonic() >= deadline:
            outcome = "timeout"
        else:
            continue
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except OSError:
            proc.kill()
        break
    proc.wait()
    for reader in readers:
        reader.join(timeout=5)
    usage = streamed_total(per_message)
    stdout = result_line[-1] if result_line else ""
    if not stdout and usage is not None:
        stdout = json.dumps({"type": "result", "result": "", "usage": usage})
    return {"outcome": outcome, "returncode": proc.returncode, "stdout": stdout,
            "stderr": "".join(stderr_lines), "usage": usage}


# --- Builder passes -------------------------------------------------------
# A builder delivers after several sessions, not one. Each later session opens
# what the previous one left with fresh eyes, looks at it and improves it. They
# end when a session changes nothing, or when the passes, the time or the tokens
# run out. A session that is cut off is undone, so what is delivered is always
# the end of a finished one.
PASSES_ENV = "ANVIL_BUILDER_PASSES"
# The line that says the packet teaches how to look at the product (anvil/look.py).
WORK_LOOP = "## How to work: build, look, improve"
MIN_PASS_SHARE = 0.15  # of the station timeout: with less left no pass starts
NO_CEILING = 10 ** 15


class Tree:
    """Snapshots of the project files in git objects. The index and runs/ are never touched."""

    def __init__(self, root):
        self.root = root

    def git(self, *args, index=None):
        env = dict(os.environ, GIT_INDEX_FILE=index) if index else None
        return subprocess.run(["git", *args], cwd=str(self.root), env=env, capture_output=True,
                              text=True, check=True).stdout.strip()

    def snapshot(self):
        """The id of the files as they are now, or None outside a git repository."""
        with tempfile.TemporaryDirectory() as folder:
            index = str(Path(folder) / "index")
            try:
                self.git("read-tree", "--empty", index=index)
                self.git("add", "-A", "--", ".", ":(exclude)runs", index=index)
                return self.git("write-tree", index=index)
            except (subprocess.CalledProcessError, OSError):
                return None

    def restore(self, saved):
        current = self.snapshot()
        if current == saved:
            return
        added = self.git("diff", "--name-only", "--no-renames", "--diff-filter=A", "-z", saved, current)
        for name in filter(None, added.split("\0")):
            (self.root / name).unlink(missing_ok=True)
        with tempfile.TemporaryDirectory() as folder:
            index = str(Path(folder) / "index")
            self.git("read-tree", saved, index=index)
            self.git("checkout-index", "-a", "-f", index=index)


def pass_prompt(packet_text, number, total, minutes, output_path):
    return packet_text + f"""

## This session: pass {number} of up to {total}

An earlier session already built what is in the tree and wrote {output_path}. You did not see it being made, which is
your advantage. You have about {minutes} minutes. What is unfinished then is undone, so finish what you start.

1. Look at it before reading its code: use the product as described above and open what you captured.
2. Go through the order sentence by sentence and write down what is missing, weak or wrong in what you saw.
3. Fix what hurts most, at its cause. Large changes are welcome when the fault is large. Look again. Repeat.
4. Leave the project checks passing. Bring {output_path.name}, and any other file this packet asks you for, up to date
   with the final tree, and add one line to the report for this pass: what you saw, what you changed.

Judge what the product does in front of you, not what the report claims. If after looking hard nothing deserves a change, change
nothing: that ends the passes.
"""


def builder_passes(total, packet_text, model, repo_root, output_path, recorder, started, timeout, limit):
    """Run passes 2 to total. Returns one line per pass."""
    tree, notes = Tree(repo_root), []
    for number in range(2, total + 1):
        remaining = timeout - (time.perf_counter() - started)
        spent = budget_tokens(recorder.summary()["usage"]) or 0
        if remaining < timeout * MIN_PASS_SHARE or (limit and spent >= limit):
            notes.append(f"pass {number} not started: no {'tokens' if limit and spent >= limit else 'time'} left")
            break
        before = tree.snapshot()
        if before is None:
            notes.append("no later pass: the project is not a git repository")
            break
        # Only the small files the packet asks for live beside the report; looks/ stays as evidence.
        kept = {path: path.read_bytes() for path in output_path.parent.glob("builder.*") if path.is_file()
                and not path.name.endswith((".usage.json", ".packet.md"))}
        command = ["claude", "-p", pass_prompt(packet_text, number, total, int(remaining // 60), output_path),
                   "--model", model, "--output-format", "stream-json", "--verbose", "--dangerously-skip-permissions"]
        call_started = time.perf_counter()
        found = run_with_ceiling(command, str(repo_root), remaining, limit - spent if limit else NO_CEILING)
        parsed = None
        finished = found["outcome"] == "finished" and found["returncode"] == 0
        if finished:
            parsed = parse_runtime_output(found["stdout"], "claude")
            finished = not parsed.get("is_error")
        recorder.record(found["stdout"], "claude", "succeeded" if finished else "pass_undone",
                        (time.perf_counter() - call_started) * 1000, model, {"pass": number})
        if not finished:
            tree.restore(before)
            for path in output_path.parent.glob("builder.*"):
                if path.is_file() and path not in kept and not path.name.endswith((".usage.json", ".packet.md")):
                    path.unlink()
            for path, content in kept.items():
                path.write_bytes(content)
            why = failure_reason(found["stdout"]) if found["outcome"] == "finished" else found["outcome"]
            notes.append(f"pass {number} undone ({why or 'runtime failure'}): the tree of the pass before it stands")
            break
        changed = tree.snapshot() != before
        notes.append(f"pass {number} " + ("improved the product" if changed else "looked and changed nothing"))
        if not changed:
            break
    return notes


def transcript_path(output_path, station):
    """Where the chat reply goes when the station wrote its own output artifact."""
    return output_path.with_name(f"{station}.transcript.md")


def main():
    if len(sys.argv) != 3:
        print("usage: claude_station.py <packet> <output>", file=sys.stderr)
        return 64
    packet_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])

    # Get configured model from environment (set by dispatcher)
    model = os.environ.get("ANVIL_CONFIGURED_MODEL")
    if not model:
        print("claude_station: ANVIL_CONFIGURED_MODEL environment variable not set", file=sys.stderr)
        return 7

    try:
        packet_text = packet_path.read_text(encoding="utf-8")
        station = station_of(packet_text)
        required = review_contract.packet_paths(packet_text) if station.startswith("reviewer") else []
        work_order_id = work_order_id_of(packet_text) if station.startswith("reviewer") else None
    except ValueError as e:
        print(f"claude_station: path validation failed: {e}", file=sys.stderr)
        return 6

    try:
        timeout = resolve_station_timeout(station, os.environ)
    except ValueError as e:
        print(f"claude_station: {e}", file=sys.stderr)
        return 10
    timeout_seconds = timeout["seconds"]
    if timeout["requested"] != timeout_seconds:
        print(f"claude_station: {timeout['source']} {timeout['requested']}s is above the ceiling of "
              f"{STATION_TIMEOUT_CEILING}s; station {station} runs with {timeout_seconds}s",
              file=sys.stderr)

    # Which runtime reaches the model: Claude Code through the Cloudflare AI
    # Gateway (the default), or GitHub Copilot CLI with the GitHub account.
    try:
        runtime = copilot_runtime.selected_runtime()
        if runtime == "copilot":
            copilot_runtime.copilot_model(model)
    except ValueError as e:
        print(f"claude_station: {e}", file=sys.stderr)
        return 9
    provider = "copilot" if runtime == "copilot" else "claude"
    cli = "copilot" if runtime == "copilot" else "claude"
    try:
        ceiling, partition = parse_ceiling(os.environ)
    except ValueError as e:
        print(f"claude_station: {e}", file=sys.stderr)
        return 10
    station_limit = ceiling
    if runtime == "copilot" and ceiling is not None:
        # Copilot reports usage only when the session ends, so it cannot be
        # stopped mid flight; the runner's pre-call check still applies.
        print(f"claude_station: the in-flight ceiling needs streamed usage, which the copilot runtime "
              f"does not expose; station {station} runs without it", file=sys.stderr)
        ceiling = None

    repo_root = Path(os.environ.get("ANVIL_PROJECT_ROOT") or Path(__file__).resolve().parent.parent).resolve()
    correction_used = False
    usage_recorder = UsageRecorder()
    station_started = time.perf_counter()

    def timed_out(raw, call_started):
        """Record what is knowable about a station killed at its timeout."""
        reason = f"station timeout of {timeout_seconds}s reached ({timeout['source']})"
        usage_recorder.record(
            raw, provider, "timed_out", (time.perf_counter() - call_started) * 1000, model,
            {"station": station, "timeout_seconds": timeout_seconds, "reason": reason})
        print(f"claude_station: station {station} timed out after {timeout_seconds}s", file=sys.stderr)
        return 4

    def budget_stopped(streamed, call_started, remaining_tokens):
        """Record a session killed at the station's partition (R3).

        Same honest record fields as a timeout: station, reason naming the
        configured limit, the dispatched model and the partial usage the
        runtime exposed. The undone work is not resumed in this dispatch.
        """
        measured = budget_tokens(streamed["usage"])
        reason = (f"station token partition reached: measured {measured} tokens{weight_note()} against the "
                  f"{remaining_tokens} left of partition {partition} (efficiency.station_budgets {station})")
        usage_recorder.record(
            streamed["stdout"], provider, "budget_exceeded", (time.perf_counter() - call_started) * 1000,
            model, {"station": station, "partition": partition, "ceiling_tokens": remaining_tokens, "reason": reason})
        print(f"claude_station: station {station} stopped at its token partition: {reason}", file=sys.stderr)
        return BUDGET_EXIT

    # Run station (with one potential correction attempt for reviewers)
    for attempt in range(min(2, int(os.environ.get("ANVIL_MAX_ATTEMPTS", "2")))):
        if attempt and not usage_recorder.within_budget():
            print("claude_station: token threshold reached before correction", file=sys.stderr)
            return 8
        spent = budget_tokens(usage_recorder.summary()["usage"]) or 0
        if attempt and (station_limit or os.environ.get("ANVIL_MAX_STATION_TOKENS")) and not usage_recorder.summary()["complete"]:
            print("claude_station: correction refused because prior token usage is unknown", file=sys.stderr)
            return 8
        if attempt and station_limit is not None and spent >= station_limit:
            # R2: the in-session correction re-dispatch passes the pre-call
            # check too; a refusal makes no model call.
            print(f"claude_station: station {station} {CORRECTION_REFUSED}: measured {spent} tokens "
                  f"against the {station_limit} left of partition {partition}", file=sys.stderr)
            return CORRECTION_REFUSED_EXIT
        prompt = packet_text
        if station.startswith("reviewer") and work_order_id:
            prompt += review_suffix(work_order_id, station)
            prompt += (
                f'Use station "{station}", verdict pass, fail or changes_requested, '
                'and findings as an array of strings. Follow any required interaction artifact list. '
                'Use the shell to write only the specified review file if editor tools are unavailable. '
                'Read it back and check the JSON before finishing.\n'
            )
            if attempt:
                # Correction attempt: add specific error message
                prompt += (
                    f"\n\n## Review file correction needed\n\n"
                    f"The review file validation failed with this error:\n\n{validation_error}\n\n"
                    f"Please correct the issue and write a valid review JSON object to "
                    f"runs/{work_order_id}/{station}.review.json.\n"
                )

        # Never let a previous run's output survive into this one
        try:
            output_path.unlink()
        except FileNotFoundError:
            pass

        command = [
            "claude", "-p", prompt,
            "--model", model,
            "--output-format", "json",
            "--dangerously-skip-permissions",
        ]
        if station not in WRITE_STATIONS:
            command += ["--disallowedTools", NO_EDIT_TOOLS]
        # The builder works until it is satisfied: time and tokens bound it, not turns.
        if os.environ.get("ANVIL_MAX_RUNTIME_TURNS") and station != "builder":
            command += ["--max-turns", os.environ["ANVIL_MAX_RUNTIME_TURNS"]]
        if ceiling is not None:
            # Streamed events carry each model call's usage while the session
            # runs; print mode needs --verbose for stream-json.
            command[command.index("json")] = "stream-json"
            command.append("--verbose")

        copilot_usage = Path(str(output_path) + ".copilot-usage.json")
        if runtime == "copilot":
            # Same station, same permissions, reached through the GitHub
            # account: a producing station may use every tool, any other may
            # only read, run commands and write inside its run directory.
            copilot_usage.unlink(missing_ok=True)
            command = copilot_runtime.copilot_command(
                prompt, model, station in WRITE_STATIONS, packet_path.resolve().parent, copilot_usage)

        def raw_result(stdout):
            return copilot_runtime.result_envelope(stdout, copilot_usage) if runtime == "copilot" else stdout

        call_started = time.perf_counter()
        remaining = timeout_seconds - (call_started - station_started)
        if remaining <= 0:
            return timed_out(None, call_started)
        if ceiling is not None:
            try:
                streamed = run_with_ceiling(command, str(repo_root), remaining, ceiling - spent)
            except FileNotFoundError:
                print(f"claude_station: the {cli} CLI is not on PATH", file=sys.stderr)
                return 5
            if streamed["outcome"] == "timeout":
                return timed_out(streamed["stdout"], call_started)
            if streamed["outcome"] == "budget":
                return budget_stopped(streamed, call_started, ceiling - spent)
            proc = subprocess.CompletedProcess(command, streamed["returncode"], streamed["stdout"],
                                               streamed["stderr"])
        else:
            try:
                proc = subprocess.run(command, cwd=str(repo_root), capture_output=True,
                                      text=True, timeout=remaining)
            except subprocess.TimeoutExpired as exc:
                # On POSIX the partial stdout arrives as bytes even in text mode.
                partial = exc.stdout
                if isinstance(partial, bytes):
                    partial = partial.decode("utf-8", errors="replace")
                return timed_out(raw_result(partial), call_started)
            except FileNotFoundError:
                print(f"claude_station: the {cli} CLI is not on PATH", file=sys.stderr)
                return 5

        parsed = usage_recorder.record(raw_result(proc.stdout), provider,
                                      "succeeded" if proc.returncode == 0 else "failed",
                                      (time.perf_counter() - call_started) * 1000, model)
        if proc.returncode != 0 or parsed.get("is_error"):
            detail = (proc.stderr or proc.stdout or "").strip()[:2000]
            # The reason goes first so it survives the executor's 500 character cut.
            reason = failure_reason(raw_result(proc.stdout))
            if reason:
                detail = f"{reason} | {detail}"
            print(f"claude_station: {cli} exited {proc.returncode} for station {station}: {detail}",
                  file=sys.stderr)
            return 2

        output = parsed["output"]
        # Station artifact contract: the result is the artifact the station
        # wrote, not the chat reply. A station that wrote its own output file
        # keeps it; the reply is saved beside it as a transcript. Empty chat
        # output is fatal only when no artifact exists to stand on.
        station_wrote_output = output_path.is_file() and bool(
            output_path.read_text(encoding="utf-8", errors="replace").strip())
        if not output.strip() and not station_wrote_output and not station.startswith("reviewer"):
            print(f"claude_station: {cli} produced empty output for station {station}",
                  file=sys.stderr)
            return 3

        if station_wrote_output:
            if output.strip():
                transcript_path(output_path, station).write_text(output, encoding="utf-8")
            output = output_path.read_text(encoding="utf-8", errors="replace")
        else:
            output_path.write_text(output, encoding="utf-8")

        # For reviewer stations, validate the review file (S4)
        if station.startswith("reviewer") and work_order_id:
            review_path = repo_root / "runs" / work_order_id / f"{station}.review.json"
            is_valid, validation_error = validate_review_file(review_path, station, required)

            if correction_used:
                metadata_path = review_path.with_name(f"{station}.correction.json")
                metadata = {"correction_used": True, "attempts": attempt + 1, "recovered": is_valid}
                metadata_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
            if is_valid:
                break
            elif attempt == 0:
                # First failure - allow one correction attempt (S4)
                correction_used = True
                continue  # Loop will run second attempt
            else:
                # Second failure - no more correction (S4)
                # validation_error will be handled by runner as review_file_missing or review_parse_failed
                break

        # Non-reviewer stations: exit after first attempt
        break

    passes = int(os.environ.get(PASSES_ENV) or 1)
    if station == "builder" and runtime != "copilot" and passes > 1 and WORK_LOOP in packet_text:
        limits = [n for n in (station_limit, int(os.environ.get("ANVIL_MAX_STATION_TOKENS") or 0)) if n]
        notes = builder_passes(passes, packet_text, model, repo_root, output_path, usage_recorder,
                               station_started, timeout_seconds, min(limits) if limits else None)
        output_path.with_name("builder.passes.json").write_text(json.dumps(notes, indent=2) + "\n", encoding="utf-8")
        output = output_path.read_text(encoding="utf-8", errors="replace")

    print(output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
