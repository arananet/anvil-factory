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


def verified_bound(profile, route, model, rates, size):
    """Check an operator-attested provider ceiling against archived receipts.

    Size selects eligibility only. No token/byte ratio is assumed.
    """
    if (profile.get("route") != route or profile.get("model") != model
            or not str(profile.get("contract_url") or "").startswith("https://")
            or profile.get("verified") is not True or not profile.get("receipts")
            or positive(size) > positive(profile["max_request_bytes"])):
        raise ValueError("Missing verified metering contract or request outside scope")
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
    def __init__(self, tokens, cents, rates, parts, path, meter):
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
        self.lock = threading.RLock()
        path.touch(exist_ok=False)
        self.save()

    def save(self):
        exposure = sum(r["units"] for r in self.rows)
        data = dict(meter=self.meter, cap_cents=self.money // UNIT, cap_tokens=self.tokens,
                    cents_per_million=self.rates, stopped=self.stop,
                    exposure_usd=f"{exposure // (100 * UNIT)}.{exposure % (100 * UNIT):08d}",
                    tokens_reserved_or_used=sum(r["tokens"] for r in self.rows), calls=self.rows)
        tmp = self.path.with_name(self.path.name + ".tmp")
        with tmp.open("w") as stream:
            json.dump(data, stream, indent=2)
            stream.flush()
            os.fsync(stream.fileno())
        tmp.replace(self.path)

    def reserve_call(self, station, input_bound, requested_output, generate, minimum=1):
        """generate(limit) returns (result, normalized usage mapping)."""
        with self.lock:
            if self.stop:
                raise ValueError(self.stop)
            try:
                return self._call(station, positive(input_bound), positive(requested_output),
                                  generate, positive(minimum))
            except Exception:
                self.stop = self.stop or "Reservation or provider usage unverified"
                self.save()
                raise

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
            raise ValueError("Provider exceeded reservation")
        row.update(status="settled", tokens=a+b, units=a*rin+b*rout, input_tokens=a, output_tokens=b)
        self.save()
        return raw
