import json
import unittest

from anvil import file_builder as builder
from anvil.metering import request_body


class FileBuilder(unittest.TestCase):
    def test_exact_transport_limit_and_no_tools(self):
        kwargs = dict(model="provider/model", target="demo.html", task="Build a game",
                      previous="café", inspection=True, images=[("render", b"\xff\xd8abc\xff\xd9")], detail="high",
                      source_limit=50, output_limit=123)
        raw = builder.request(**kwargs, byte_limit=10000)
        body = json.loads(raw)
        self.assertEqual(request_body(body), raw.encode())
        self.assertNotIn("tools", body)
        self.assertIn("café", body["input"][0]["content"][0]["text"])
        self.assertEqual(builder.request(**kwargs, byte_limit=len(raw)), raw)
        with self.assertRaisesRegex(ValueError, "verified maximum"):
            builder.request(**kwargs, byte_limit=len(raw)-1)
        with self.assertRaises(ValueError):
            builder.request(**dict(kwargs, previous=None), byte_limit=10000)

    def test_build_then_inspect(self):
        text = json.dumps(dict(source="old", report="first"))
        source, report, inspection = builder.decode(text, previous=None, inspection=False, source_limit=3)
        self.assertEqual((source, report, inspection), ("old", "first", None))
        correction = dict(edits=[dict(before="old", after="test"), dict(before="test", after="new")],
                          report="verified", inspection={"changes": ["changed label"]})
        self.assertEqual(builder.decode(json.dumps(correction), previous=source, inspection=True, source_limit=3),
                         ("new", "verified", correction["inspection"]))

    def test_a_note_beside_a_valid_edit_does_not_lose_the_attempt(self):
        text = json.dumps(dict(edits=[dict(before="old", after="new", reason="clearer")], report="r"))
        self.assertEqual(builder.decode(text, previous="old", inspection=False, source_limit=3)[0], "new")

    def test_reject_ambiguous_edits_and_undeclared_writes(self):
        for obj in [dict(source="old", report="r"), dict(edits=[], report="r", path="../other"),
                    dict(edits=[dict(before="aa", after="b")], report="r"),
                    dict(edits=[dict(before="missing", after="b")], report="r"),
                    dict(edits=[dict(before="aaa", after="áá")], report="r")]:
            with self.subTest(obj=obj), self.assertRaises(ValueError):
                builder.decode(json.dumps(obj), previous="aaa", inspection=False, source_limit=3)
        with self.assertRaises(ValueError):
            builder.decode('{"source":"a","source":"b","report":"r"}',
                           previous=None, inspection=False, source_limit=10)
