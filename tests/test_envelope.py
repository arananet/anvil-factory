"""Issue #103: limits are planning inputs. The stop envelope is computed
before the first station executes, recorded on the report, and carried
into the packets of the stations that plan work."""
import json
import tempfile
import unittest
from pathlib import Path

from test_station_artifact_contract import Harness, healthy_plan


class StopEnvelope(unittest.TestCase):
    def run_with_config(self, cfg, wo="wo-env"):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        h = Harness(tmp.name, healthy_plan())
        (h.proj / "anvil.yaml").write_text(json.dumps(cfg))
        report, on_disk = h.run(wo)
        return h, report, on_disk

    def test_envelope_recorded_with_configured_limits(self):
        cfg = {"builder_attempts": {"wo-env": 2},
               "efficiency": {"max_agent_calls": 32, "max_run_tokens": 2000000,
                              "max_packet_tokens": 48000, "max_runtime_turns": 100}}
        _, _, on_disk = self.run_with_config(cfg)
        env = on_disk["envelope"]
        self.assertEqual(env["builder_attempts"], 2)
        self.assertEqual(env["max_loopbacks"], 2)
        self.assertEqual(env["max_agent_calls"], 32)
        self.assertEqual(env["max_run_tokens"], 2000000)
        self.assertEqual(env["max_packet_tokens"], 48000)
        # Two attempts shared with up to two loopbacks cannot serve a
        # correction round for every loopback: the warning is the point.
        self.assertTrue(any("shared between the first pass" in w for w in env["warnings"]),
                        env["warnings"])

    def test_envelope_reaches_planning_packets(self):
        cfg = {"builder_attempts": {"wo-env": 4},
               "efficiency": {"max_agent_calls": 32, "max_packet_tokens": 48000}}
        h, _, on_disk = self.run_with_config(cfg)
        self.assertEqual(on_disk["envelope"]["builder_attempts"], 4)
        self.assertEqual(on_disk["envelope"]["warnings"], [])
        for station in ("spec-writer", "test-writer", "builder"):
            packet = (h.proj / "runs" / "wo-env" / f"{station}.packet.md").read_text()
            self.assertIn("Operating envelope", packet, station)
            self.assertIn("builder attempts for this order: 4", packet, station)

    def test_envelope_defaults_without_configuration(self):
        _, _, on_disk = self.run_with_config({})
        env = on_disk["envelope"]
        # No builder_attempts configured and no outcome policy: the
        # attempt_limit default is 3.
        self.assertEqual(env["builder_attempts"], 3)
        self.assertIsNone(env["max_agent_calls"])


if __name__ == "__main__":
    unittest.main()
