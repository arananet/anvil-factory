import json
import tempfile
import unittest
from pathlib import Path

from anvil.metering import Ledger, ProviderLost, RequestRefused, request_body, usage_pair, verified_bound


class MeterTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "ledger.json"
        self.m = Ledger(100, 1, (10000, 20000), {"a": 50, "b": 50}, self.path, "test")
        self.usage = dict(input_tokens=10, output_tokens=15, total_tokens=25)

    def test_partition(self):
        def generate(limit):
            self.assertEqual(limit, 20)
            self.assertEqual(json.loads(self.path.read_text())["calls"][-1]["status"], "reserved")
            return "ok", self.usage
        for station in "ab":
            self.assertEqual(self.m.reserve_call(station, 10, 100, generate), "ok")
        with self.assertRaises(ValueError):
            self.m.reserve_call("a", 10, 100, self.fail)
        self.assertEqual(self.m.stop_kind, "budget_exceeded")
        self.assertEqual(json.loads(self.path.read_text())["exposure_usd"], "0.00800000")

    def test_timeout(self):
        def fail(limit):
            raise TimeoutError
        with self.assertRaises(TimeoutError):
            self.m.reserve_call("a", 10, 20, fail)
        self.assertEqual(self.m.rows[0]["units"], 500000)
        self.assertEqual(self.m.stop_kind, "metering_failed")
        with self.assertRaises(ValueError):
            self.m.reserve_call("b", 1, 1, self.fail)
        with self.assertRaises(FileExistsError):
            Ledger(10, 1, (1, 1), {"a": 10}, self.path, "test")

    def test_a_lost_request_is_paid_in_full_and_released_only_by_the_controller(self):
        def lose(limit):
            raise ProviderLost("HTTP 503")
        args = (1000, 1, (100, 200), {"a": 500, "b": 500}, self.path.with_name("lost"), "test")
        m = Ledger(*args, identity="run")
        with self.assertRaises(ProviderLost):
            m.reserve_call("a", 10, 20, lose)
        self.assertEqual((m.stop_kind, m.stop), ("infrastructure", "a: HTTP 503"))
        self.assertEqual((m.rows[0]["status"], m.rows[0]["tokens"]), ("reserved", 30))
        self.assertEqual(m.usage_bound(m.rows), dict(input_tokens=10, output_tokens=20))
        with self.assertRaises(ValueError):
            m.reserve_call("a", 10, 20, self.fail)
        self.assertTrue(m.release())
        m.reserve_call("a", 10, 20, lambda limit: ("ok", self.usage))
        self.assertEqual(sum(r["tokens"] for r in m.rows), 55)
        m.guard.close()
        again = Ledger(*args, identity="run", resume=True)
        self.addCleanup(again.guard.close)
        self.assertEqual((again.rows, again.lost), (m.rows, m.lost))
        for _ in range(Ledger.MAX_LOST - 1):
            with self.assertRaises(ProviderLost):
                again.reserve_call("b", 10, 20, lose)
            self.assertTrue(again.release())
        with self.assertRaises(ProviderLost):
            again.reserve_call("b", 10, 20, lose)
        self.assertFalse(again.release(), "a runtime that keeps losing requests ends the order")

    def test_other_stops_are_never_released_and_say_why(self):
        with self.assertRaises(ValueError):
            self.m.reserve_call("a", 9, 20, lambda limit: ("ok", self.usage))
        self.assertEqual(self.m.stop_kind, "provider_bound_violation")
        self.assertIn("a: the provider reported 10 input", self.m.stop)
        self.assertFalse(self.m.release())

    def test_token_cap_and_violation(self):
        m = Ledger(20, 1, (1, 1), {"a": 20}, self.path.with_name("other"), "test")
        with self.assertRaises(ValueError):
            m.reserve_call("a", 10, 100, lambda limit: (None, self.usage))
        self.assertEqual(m.rows[0]["output_bound"], 10)
        self.assertEqual(m.rows[0]["tokens"], 25)
        self.assertTrue(m.stop)

    def test_contract(self):
        row = dict(self.usage, id="test", route="r", model="m", request_bytes=20, cost_microcents=25)
        profile = dict(verified=True, contract_url="https://example.invalid/test", model="m", route="r",
                       receipts=[row], max_input_tokens=10, max_request_bytes=20)
        def check(**changes):
            return verified_bound(dict(profile, **changes), "r", "m", (1, 1), 20)
        self.assertEqual(check(), 10)
        with self.assertRaisesRegex(RequestRefused, "20 bytes, verified maximum 19 bytes"):
            check(max_request_bytes=19)
        self.assertEqual(request_body({"a": "á"}), json.dumps({"a": "á"}).encode())
        with self.assertRaises(ValueError):
            request_body({"invalid": float("nan")})
        for change in [dict(verified=False), dict(max_input_tokens=9), dict(max_request_bytes=19),
                       dict(receipts=[]), dict(receipts=[row, row]), dict(model="other"),
                       dict(receipts=[dict(row, cost_microcents=26)])]:
            with self.assertRaises(ValueError):
                check(**change)

    def test_invalid_usage(self):
        for n in (True, 0, -1, 10.0):
            with self.assertRaises(ValueError):
                usage_pair(dict(self.usage, input_tokens=n))
