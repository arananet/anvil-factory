"""Provider-neutral reservations. Rates are cents per million raw tokens."""
import json
import os
import threading

UNIT = 1_000_000  # millionths of one cent


def positive(n):
    if type(n) is not int or n <= 0:
        raise ValueError("Expected positive integer budget or rate")
    return n


def usage_pair(usage):
    a = positive(usage["input_tokens"])
    b = usage["output_tokens"]
    total = usage["total_tokens"]
    if type(b) is not int or b < 0 or type(total) is not int or total != a + b:
        raise ValueError("Invalid usage")
    return a, b


class RequestRefused(ValueError):
    """Safe, pre-dispatch reason. Never include prompt, credentials or provider text."""


class ProviderLost(ValueError):
    """The provider or the network lost a request. The reservation stays spent.

    Raise it from generate only when a repeat could succeed: a transient
    status, a broken connection, an answer without its final usage. The text
    is public, so it names a status or an error type and nothing else.
    """


def request_body(body):
    """The same serializer must be used for admission and transport."""
    return json.dumps(body, allow_nan=False).encode("utf-8")


def verified_bound(profile, route, model, rates, size):
    """Check an operator-attested provider ceiling against archived receipts.

    Size selects eligibility only. No token/byte ratio is assumed.
    """
    if (profile.get("route") != route or profile.get("model") != model
            or not str(profile.get("contract_url") or "").startswith("https://")
            or profile.get("verified") is not True or not profile.get("receipts")):
        raise ValueError("Missing verified metering contract or request outside scope")
    maximum = positive(profile["max_request_bytes"])
    if positive(size) > maximum:
        raise RequestRefused(f"Request requires {size} bytes, verified maximum {maximum} bytes")
    bound = positive(profile["max_input_tokens"])
    seen = set()
    for row in profile["receipts"]:
        a, b = usage_pair(row)
        cost = row["cost_microcents"]
        if (row["route"] != route or row["model"] != model or not row["id"]
                or row["id"] in seen or positive(row["request_bytes"]) > profile["max_request_bytes"]
                or a > bound or positive(cost) > a * rates[0] + b * rates[1]):
            raise ValueError("Historical receipt outside contract")
        seen.add(row["id"])
    return bound


class Ledger:
    MAX_LOST = 4  # lost requests an order survives, each at its full reservation

    def __init__(self, tokens, cents, rates, parts, path, meter, *, resume=False, identity=None):
        self.meter = meter
        self.tokens = positive(tokens)
        self.money = positive(cents) * UNIT
        self.rates = positive(rates[0]), positive(rates[1])
        self.parts = {s: positive(v) for s, v in parts.items()}
        if sum(self.parts.values()) > self.tokens or not self.parts:
            raise ValueError("Invalid station partitions")
        self.path = path
        self.rows = []
        self.stop = None
        self.stop_kind = None
        self.lost = []
        self.lock = threading.RLock()
        self.identity = identity
        if identity:
            # The operator volume must support local POSIX advisory locks.
            import fcntl
            self.guard = path.with_name(path.name + ".lock").open("a")
            fcntl.flock(self.guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if resume:
            if not identity:
                raise ValueError("Recovery needs a bound order and contract")
            data = json.loads(path.read_text())
            if (data["identity"] != identity or data["meter"] != meter or data["stopped"]
                    or data["partitions"] != parts or data["cap_tokens"] != tokens
                    or data["cap_cents"] != cents or data["cents_per_million"] != list(self.rates)):
                raise ValueError("Stopped or incompatible ledger")
            self.lost = list(data.get("lost", []))
            for row in data["calls"]:
                if row["status"] == "reserved" and row.get("lost") and row["station"] in parts:
                    # Never settled, but known and charged at its attested maximum.
                    n, out = positive(row["input_bound"]), positive(row["output_bound"])
                    if row["tokens"] != n + out or row["units"] != n * rates[0] + out * rates[1]:
                        raise ValueError("Lost request does not hold its full reservation")
                    self.rows.append(row)
                    continue
                if row["status"] != "settled":
                    raise ValueError("Unsettled usage requires reconciliation")
                a, b = usage_pair(dict(input_tokens=row["input_tokens"], output_tokens=row["output_tokens"],
                                       total_tokens=row["tokens"]))
                if (row["station"] not in parts or a > row["input_bound"] or b > row["output_bound"]
                        or row["units"] != a * rates[0] + b * rates[1]):
                    raise ValueError("Unsettled or invalid usage requires reconciliation")
                self.rows.append(row)
            for station, part in parts.items():
                own = [r for r in self.rows if r["station"] == station]
                if (sum(r["tokens"] for r in own) > part
                        or sum(r["units"] for r in own) > self.money * part // self.tokens):
                    raise ValueError("Recovered station exceeds partition")
            if sum(row["tokens"] for row in self.rows) != data["tokens_reserved_or_used"]:
                raise ValueError("Invalid recovered exposure")
            return
        path.touch(exist_ok=False)
        self.save()

    def save(self):
        exposure = sum(r["units"] for r in self.rows)
        data = dict(identity=self.identity, partitions=self.parts, meter=self.meter, cap_cents=self.money // UNIT, cap_tokens=self.tokens,
                    cents_per_million=self.rates, stopped=self.stop, stop_kind=self.stop_kind, lost=self.lost,
                    exposure_usd=f"{exposure // (100 * UNIT)}.{exposure % (100 * UNIT):08d}",
                    tokens_reserved_or_used=sum(r["tokens"] for r in self.rows), calls=self.rows)
        tmp = self.path.with_name(self.path.name + ".tmp")
        with tmp.open("w") as stream:
            json.dump(data, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())
        tmp.replace(self.path)

    def plan(self, requirements):
        """Map stations to (calls, max input per call, minimum funded output)."""
        result = {}
        for name, requirement in requirements.items():
            calls, n, out = map(positive, requirement)
            part = self.parts[name]
            own = [row for row in self.rows if row["station"] == name]
            units = self.money * part // self.tokens - sum(row["units"] for row in own)
            tokens = part - sum(row["tokens"] for row in own)
            max_input = min(tokens // calls - out,
                            (units // calls - out * self.rates[1]) // self.rates[0])
            result[name] = dict(max_input=max_input, required=n, feasible=n <= max_input)
        return result

    def reserve_call(self, station, input_bound, requested_output, generate, minimum=1):
        """generate(limit) returns (result, normalized usage mapping)."""
        with self.lock:
            if self.stop:
                raise ValueError(self.stop)
            try:
                return self._call(station, positive(input_bound), positive(requested_output),
                                  generate, positive(minimum))
            except ProviderLost as exc:
                self.rows[-1]["lost"] = str(exc)
                self.lose(station, str(exc))
                raise
            except Exception as exc:
                self.stop_kind = self.stop_kind or "metering_failed"
                self.stop = self.stop or f"Reservation or provider usage unverified ({type(exc).__name__})"
                self.save()
                raise

    def lose(self, station, reason):
        """Stop on a lost dispatch. The controller may open one more with release."""
        self.lost.append(dict(station=station, reason=reason))
        self.stop_kind = "infrastructure"
        self.stop = f"{station}: {reason}"
        self.save()

    def release(self):
        """Lift an infrastructure stop. Every other stop stays, and so does its cost."""
        with self.lock:
            if self.stop_kind == "infrastructure" and len(self.lost) <= self.MAX_LOST:
                self.stop = self.stop_kind = None
                self.save()
            return not self.stop

    def usage_bound(self, rows):
        """What these requests used at most: measured, or their reservation."""
        return dict(input_tokens=sum(r.get("input_tokens", r["input_bound"]) for r in rows),
                    output_tokens=sum(r.get("output_tokens", r["output_bound"]) for r in rows))

    def _call(self, station, n, requested_output, generate, minimum):
        part = self.parts[station]
        own = [r for r in self.rows if r["station"] == station]
        tokens = min(part - sum(r["tokens"] for r in own),
                     self.tokens - sum(r["tokens"] for r in self.rows))
        units = min(self.money * part // self.tokens - sum(r["units"] for r in own),
                    self.money - sum(r["units"] for r in self.rows))
        rin, rout = self.rates
        out = min(requested_output, tokens - n, (units - n * rin) // rout)
        if out < minimum:
            self.stop_kind = "budget_exceeded"
            self.stop = "Insufficient token or dollar partition for " + station
            raise ValueError(self.stop)
        row = dict(station=station, tokens=n+out, units=n*rin+out*rout, status="reserved",
                   input_bound=n, output_bound=out)
        self.rows.append(row)
        self.save()
        raw, usage = generate(out)
        a, b = usage_pair(usage)
        if a > n or b > out:
            row.update(status="provider_bound_violation", tokens=max(a+b, n+out),
                       units=max(row["units"], a*rin+b*rout), input_tokens=a, output_tokens=b)
            self.stop_kind = "provider_bound_violation"
            self.stop = (f"{station}: the provider reported {a} input and {b} output tokens, "
                         f"over the attested {n} and {out}")
            raise ValueError("Provider exceeded reservation")
        row.update(status="settled", tokens=a+b, units=a*rin+b*rout, input_tokens=a, output_tokens=b)
        self.save()
        return raw
