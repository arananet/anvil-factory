import json
import re
from pathlib import Path

# The human gate scans risk hints in this fixed order so the explanation
# sentences in run reports are stable run over run. RISK_HINTS in gates.py
# is the set being scanned; a test keeps the two in sync.
RISK_SCAN_ORDER = ["auth", "payments", "data-deletion", "production-deploy", "secrets", "publishing"]

def _station_verdicts(reviews):
    pairs = []
    for r in reviews:
        if hasattr(r, "verdict"):
            pairs.append((r.station, r.verdict))
        else:
            pairs.append((r.get("station"), r.get("verdict")))
    return pairs

def _counted_explained(counted):
    """The pre-contract aggregation over the counted reviews only."""
    failing = [c["station"] for c in counted if c["verdict"] == "fail"]
    if failing:
        if len(failing) == 1:
            return "rejected", f"Reviewer {failing[0]} returned fail."
        return "rejected", f"Reviewers {', '.join(failing)} returned fail."
    asking = [c["station"] for c in counted if c["verdict"] == "changes_requested"]
    if asking:
        if len(asking) == 1:
            return "changes_requested", f"Reviewer {asking[0]} requested changes."
        return "changes_requested", f"Reviewers {', '.join(asking)} requested changes."
    verdicts = [c["verdict"] for c in counted]
    if verdicts and all(v == "pass" for v in verdicts):
        return "approved", "All counted reviews passed."
    return "changes_requested", "The counted reviews did not all pass, so the verdict is changes_requested."


def uncounted_stations(counted, expected, uncounted=None):
    """Expected stations with no counted review, in expected order, with a reason each."""
    reasons = dict(uncounted or {})
    have = {c["station"] for c in counted}
    missing = []
    for station in expected or []:
        if station in have or any(station == m for m, _ in missing):
            continue
        missing.append((station, reasons.get(station) or "no countable review artifact was produced"))
    return missing


def aggregate_explained(reviews, expected=None, uncounted=None, refutation=None):
    """Aggregate a run's reviews into (verdict, rule, counted).

    counted is the list of {"station": ..., "verdict": ...} that fed the
    aggregation, and rule is one plain sentence naming the branch that
    produced the verdict. The runner stores all three in the run report's
    decision object, so the explanation is generated from the same values
    the code acted on, at the moment the decision is made.

    Approver honesty (station artifact contract S3): when expected names
    stations the pipeline expected a review from, any of them missing from
    the counted set blocks a silent approved. A verdict that would have been
    approved becomes human_required; a rejected or changes_requested verdict
    stands. Either way the rule names each uncounted station and the reason
    it was not counted (taken from uncounted, a station to reason mapping).
    With every expected station counted, the result is exactly as before.

    Finding refutation (finding-refutation R6): refutation is the dict
    returned by refute_findings. When given, each counted entry gains
    "effective_verdict" and the aggregation runs on it, so a blocking review
    with no confirmed finding counts as pass. The honesty rule above still
    applies afterwards. With refutation None the result is exactly as before.
    """
    counted = [{"station": s, "verdict": v} for s, v in _station_verdicts(reviews)]
    suffix = ""
    if refutation is not None:
        counted, suffix = _apply_refutation(counted, refutation)
        verdict, rule = _counted_explained(
            [{"station": c["station"], "verdict": c["effective_verdict"]} for c in counted])
    else:
        verdict, rule = _counted_explained(counted)
    missing = uncounted_stations(counted, expected, uncounted)
    if not missing:
        return verdict, rule + suffix, counted
    names = ", ".join(f"{s} ({why})" for s, why in missing)
    noun = "reviewer was" if len(missing) == 1 else "reviewers were"
    honesty = f"Expected {noun} not counted: {names}."
    if verdict == "approved":
        verdict = "human_required"
        return verdict, (f"{honesty} The counted reviews passed, but a verdict is never approved "
                         f"while an expected reviewer is uncounted, so the verdict is human_required."
                         f"{suffix}"), counted
    return verdict, f"{honesty} {rule}{suffix}", counted

BLOCKING_VERDICTS = ("fail", "changes_requested")
CLASSIFICATIONS = ("confirmed", "refuted", "unverifiable")

# R2.1: path:N or path:N-M, where path holds a dot followed by a letter or
# digit, and the match starts the text or follows whitespace or one of ' " ( [ ` ,
# The trailing lookahead stops "x.py:9" matching inside "x.py:9abc" or "x.py:9:".
_CITATION = re.compile(
    r"""(?:^|(?<=[\s'"(\[`,]))"""
    r"(?P<path>[A-Za-z0-9_./-]*\.[A-Za-z0-9][A-Za-z0-9_./-]*)"
    r":(?P<start>[0-9]+)(?:-(?P<end>[0-9]+))?(?![0-9A-Za-z_:])"
)
_HUNK = re.compile(r"^@@ -(?P<old>[0-9]+)(?:,(?P<old_count>[0-9]+))? \+(?P<new>[0-9]+)(?:,(?P<new_count>[0-9]+))? @@")


def extract_citations(text):
    """The (path, line_start, line_end) citations in one finding string (R2.1)."""
    found = []
    for match in _CITATION.finditer(text or ""):
        start = int(match.group("start"))
        end = int(match.group("end")) if match.group("end") else start
        if start < 1 or end < start:
            continue
        path = match.group("path")
        if path.startswith("./"):
            path = path[2:]
        found.append((path, start, end))
    return found


def _diff_path(header):
    """The repo path in a "--- a/<path>" or "+++ b/<path>" header, or None for /dev/null."""
    target = header[4:].split("\t", 1)[0].strip()
    if target == "/dev/null":
        return None
    return target[2:] if target.startswith(("a/", "b/")) else target


def diff_lines(diff_text):
    """Map each path in a unified diff to the line numbers its hunks span (R2.2).

    Both sides count: every hunk "@@ -a,b +c,d @@" adds old-side lines a to
    a+b-1 and new-side lines c to c+d-1, so a citation of removed code is
    inside the diff. A deleted file ("+++ /dev/null") takes the path of its
    "--- a/" header. Hunk bodies are skipped by their counts, so a removed
    line that starts with "--" is never read as a file header.
    """
    spans = {}
    old_path = None
    current = None
    old_left = new_left = 0
    for line in (diff_text or "").splitlines():
        if old_left > 0 or new_left > 0:
            if line.startswith("\\"):  # "\ No newline at end of file"
                continue
            if line.startswith((" ", "-", "+")):
                old_left -= line[0] in " -"
                new_left -= line[0] in " +"
                continue
            old_left = new_left = 0  # the hunk ended early; read this line as a header
        if line.startswith("--- "):
            old_path = _diff_path(line)
            continue
        if line.startswith("+++ "):
            current = _diff_path(line) or old_path
            old_path = None
            if current is not None:
                spans.setdefault(current, set())
            continue
        hunk = _HUNK.match(line)
        if hunk and current is not None:
            old_start, old_count = int(hunk.group("old")), int(hunk.group("old_count") or 1)
            new_start, new_count = int(hunk.group("new")), int(hunk.group("new_count") or 1)
            spans[current].update(range(old_start, old_start + old_count))
            spans[current].update(range(new_start, new_start + new_count))
            old_left, new_left = old_count, new_count
    return spans


def _on_diff_line(citation, spans):
    path, start, end = citation
    lines = spans.get(path)
    return bool(lines) and any(n in lines for n in range(start, end + 1))


def _review_fields(review):
    if hasattr(review, "verdict"):
        return review.station, review.verdict, list(review.findings or [])
    return review.get("station"), review.get("verdict"), list(review.get("findings") or [])


def _checked_answer(reply):
    """(classification, reason) from a refuter reply, or raise ValueError naming the defect (R1.6)."""
    if not isinstance(reply, dict):
        raise ValueError(f"reply is {type(reply).__name__}, not a JSON object")
    classification = reply.get("classification")
    reason = reply.get("reason")
    if classification not in CLASSIFICATIONS:
        raise ValueError(f"classification {classification!r} is not one of {', '.join(CLASSIFICATIONS)}")
    if not isinstance(reason, str) or not reason.strip():
        raise ValueError("reason is missing or empty")
    return classification, reason.strip()


# R1.7: a refuter_failed reason keeps the exception type and a bounded slice of
# its message, so an executor error can never copy a packet, a long model
# output or a secret-bearing traceback into a committed run artifact.
# The type name is capped too, so even "pre_existing: refuter_failed: ..." stays
# within 300 characters (14 + 16 + 60 + 2 + 200).
FAILURE_MESSAGE_LIMIT = 200
FAILURE_TYPE_LIMIT = 60


def _failure_detail(exc):
    name = type(exc).__name__[:FAILURE_TYPE_LIMIT]
    message = " ".join(str(exc).split())[:FAILURE_MESSAGE_LIMIT]
    return f"{name}: {message}" if message else name


def _classify(refuter, request, pre_existing):
    """Call the refuter once and apply the fail-closed rules of R1.6 and R3.2."""
    try:
        classification, reason = _checked_answer(refuter(request))
    except Exception as exc:  # any refuter failure is handled by the rules below, never ignored
        detail = _failure_detail(exc)
        if pre_existing:
            return "refuted", f"pre_existing: refuter_failed: {detail}"
        return "confirmed", f"refuter_failed: {detail}"
    if pre_existing and classification != "confirmed":
        return "refuted", f"pre_existing: {reason}"
    return classification, reason


def _effective_verdict(review_verdict, results):
    if not results or any(r["classification"] == "confirmed" for r in results):
        return review_verdict
    return "pass"


def _previous_results(previous):
    """Map (station, finding) to the earlier result and the attempt it came from."""
    index = {}
    for station, record in (previous or {}).items():
        for result in record.get("results", []):
            origin = result.get("reused_from_attempt") or record.get("attempt")
            index[(station, result.get("finding"))] = (result, origin)
    return index


def refute_findings(reviews, run_diff, refuter, spec_text=None, attempt=1, previous=None, attempt_diff=None):
    """Classify every blocking finding as confirmed, refuted or unverifiable (R1, R3, R5.1, R8).

    refuter is a callable taking one request dict (mode, station, finding,
    citations, run_diff, spec_text) and returning {"classification", "reason"};
    make_refuter in anvil/stations.py builds one. Returns the refutation
    records keyed by station id. Reviews are read, never changed.

    On a loopback the caller passes previous and attempt_diff together (R8.1).
    previous without attempt_diff raises ValueError: an absent diff would make
    every cited path look unchanged and reuse every earlier result. An empty
    attempt_diff ("") is a real diff with no changes and reuses as R8.1 says.
    """
    if previous and attempt_diff is None:
        raise ValueError("refute_findings got previous records but no attempt_diff; "
                         "pass the diff since the previous attempt, or previous=None to reuse nothing (R8.1)")
    run_spans = diff_lines(run_diff)
    attempt_spans = diff_lines(attempt_diff) if previous else {}
    earlier = _previous_results(previous)
    records = {}
    for review in reviews:
        station, verdict, findings = _review_fields(review)
        if verdict not in BLOCKING_VERDICTS:
            continue
        results = []
        for finding in findings:
            citations = extract_citations(finding)
            pre_existing = bool(citations) and not any(_on_diff_line(c, run_spans) for c in citations)
            reuse = earlier.get((station, finding))
            if reuse and citations and not any(c[0] in attempt_spans for c in citations):
                result, origin = reuse
                results.append({**result, "reused_from_attempt": origin})
                continue
            request = {
                "mode": "exposure" if pre_existing else "disprove",
                "station": station,
                "finding": finding,
                "citations": [{"path": p, "line_start": a, "line_end": b} for p, a, b in citations],
                "run_diff": run_diff or "",
                "spec_text": spec_text,
            }
            classification, reason = _classify(refuter, request, pre_existing)
            results.append({
                "finding": finding,
                "citations": request["citations"],
                "pre_existing": pre_existing,
                "classification": classification,
                "reason": reason,
                "reused_from_attempt": None,
            })
        records[station] = {
            "station": station,
            "attempt": attempt,
            "review_verdict": verdict,
            "effective_verdict": _effective_verdict(verdict, results),
            "results": results,
        }
    return records


def write_refutation_records(run_dir, records):
    """Write each record to <run_dir>/<station>.refutation.json, beside the untouched review (R5.2)."""
    root = Path(run_dir)
    written = []
    for station, record in records.items():
        if not isinstance(station, str) or not station or "/" in station or "\\" in station or station.startswith("."):
            raise ValueError(f"Refutation record station id {station!r} is not a plain station id")
        target = root / f"{station}.refutation.json"
        target.write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        written.append(target)
    return written


def _apply_refutation(counted, refutation):
    """Counted entries with effective_verdict, and the refutation rule suffix (R6.2, R6.3)."""
    totals = {c: 0 for c in CLASSIFICATIONS}
    cleared = []
    out = []
    for entry in counted:
        record = refutation.get(entry["station"])
        effective = entry["verdict"]
        if record is not None and entry["verdict"] in BLOCKING_VERDICTS:
            results = record.get("results", [])
            for result in results:
                totals[result["classification"]] += 1
            # Recomputed from the results so verdict, rule and counted agree (R6.4).
            effective = _effective_verdict(entry["verdict"], results)
            if effective == "pass":
                cleared.append(entry["station"])
        out.append({**entry, "effective_verdict": effective})
    sentences = [f"Reviewer {s} had no confirmed blocking finding, so it counts as pass." for s in cleared]
    sentences.append(f"Refutation: {totals['confirmed']} confirmed, {totals['refuted']} refuted, "
                     f"{totals['unverifiable']} unverifiable.")
    return out, " " + " ".join(sentences)

def aggregate(reviews):
    return aggregate_explained(reviews)[0]

# alias
aggregate_reviews = aggregate

def matched_risk_hints(work_order):
    """The work order's risk hints that the human gate scans for, in scan order."""
    if isinstance(work_order, dict):
        hints = set(work_order.get("risk_hints", []) or [])
    else:
        hints = set(getattr(work_order, "risk_hints", []) or [])
    return [h for h in RISK_SCAN_ORDER if h in hints]

def needs_human_explained(work_order, approver_verdict):
    """Return (required, rule, hints_matched) for the human gate.

    The rule sentence names the branch taken: a verdict that is not
    approved always requires a human; an approved verdict requires one
    only when a scanned risk hint matched.
    """
    if approver_verdict != "approved":
        return True, f"Verdict is {approver_verdict}, not approved, so a human is required.", []
    matched = matched_risk_hints(work_order)
    if matched:
        quoted = ", ".join(f"'{h}'" for h in matched)
        noun = "risk hint" if len(matched) == 1 else "risk hints"
        return True, f"Verdict approved, but the work order carries the {noun} {quoted}, so a human is required.", matched
    scanned = ", ".join(RISK_SCAN_ORDER)
    return False, f"Verdict approved and no risk hints matched (scanned: {scanned}), so no human is required.", []

def needs_human(work_order, approver_verdict):
    return needs_human_explained(work_order, approver_verdict)[0]
