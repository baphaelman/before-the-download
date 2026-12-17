"""End-to-end and refusal checks using only newly generated data."""

import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path

import numpy as np
from PIL import Image

from example import program, strip
from paperreader.files import assemble, basic_info, mac_info
from paperreader.optical import valid
from paperreader.scan import analyze
from paperreader.vendor.softstrip.format import File, build
from paperreader.vendor.softstrip.image import Geometry
from read import main, write_result


def parts(payload=None, capacity=1000):
    if payload is None:
        payload = program()
    f = File("TEST", payload, os_filetype=2)
    return build([f], "ID", capacity, os_type=16)


class ScanTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name)
        self.dest = self.path / "out"

    def run_reader(self, *args):
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            return main([*map(str, args), "--out", str(self.dest)])

    def report(self):
        return json.loads((self.dest / "report.json").read_text())

    def test_synthetic_image(self):
        path = self.path / "fixture.png"
        strip().save(path)
        self.assertEqual(self.run_reader(path), 0)
        report = self.report()
        (meta,) = report["files"]
        self.assertEqual(meta["name"], "GREETING")
        self.assertEqual(meta["format"], "applesoft")
        self.assertEqual(meta["positions"], ["1-1"])
        self.assertEqual(meta["status"], "unverified")
        self.assertEqual(meta["basic"]["lines"], 2)
        self.assertEqual((self.dest / meta["output"]).read_bytes(), program())
        self.assertEqual(meta["sha256"], sha256(program()).hexdigest())
        self.assertEqual(report["sources"][0]["sha256"], sha256(path.read_bytes()).hexdigest())
        self.assertNotIn(str(self.path), json.dumps(report))
        # Refuse an existing directory rather than replacing any previous work.
        self.assertEqual(self.run_reader(path), 1)
        self.assertEqual(self.report(), report)

    def test_color_and_tilt(self):
        # Red interferes with gray but is white in the brightest channel.
        page = Image.new("RGB", (1130, 2450), "white")
        page.paste(
            strip().rotate(2, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=1),
            (300, 100),
        )
        a = np.asarray(page).copy()
        band = a[730:1320]
        band[(band[:, :, 0] > 128)] = (255, 0, 0)
        report, observations = analyze(Image.fromarray(a), 1)
        self.assertEqual(report["channel"], "brightest")
        self.assertTrue(any(r["slope"] and abs(r["slope"]) > 0.02 for r in report["regions"]))
        outputs, issues = assemble(observations)
        self.assertFalse(issues)
        self.assertEqual([b for _, b in outputs], [program()])

    def test_pdf_split(self):
        images = [
            Geometry().render(block, rows=290).convert("RGB") for block in parts(capacity=55)
        ]
        self.assertEqual(len(images), 2)
        doc = self.path / "pair.pdf"
        images[0].save(doc, save_all=True, append_images=images[1:], quality=100)
        self.assertEqual(self.run_reader(doc, "--pages", "1-2"), 0)
        (meta,) = self.report()["files"]
        self.assertEqual(meta["positions"], ["1-1", "2-1"])
        self.assertEqual((self.dest / meta["output"]).read_bytes(), program())

    def test_star_catch_integration(self):
        root = Path(__file__).resolve().parents[2]
        page = root / "assets/star-catch.png"
        layout = root / "src/arcade/layout.json"
        if not page.is_file() or not layout.is_file():
            self.skipTest("Standalone reader checkout")
        self.assertEqual(self.run_reader(page), 0)
        (actual,) = self.report()["files"]
        expected = json.loads(layout.read_text())
        self.assertEqual(actual["bytes"], expected["bytes"])
        self.assertEqual(actual["sha256"], expected["hash"])
        self.assertEqual(
            sha256((self.dest / actual["output"]).read_bytes()).hexdigest(), expected["hash"]
        )

    def test_blank(self):
        p = self.path / "blank.png"
        Image.new("RGB", (640, 480), "white").save(p)
        self.assertEqual(self.run_reader(p), 2)
        self.assertEqual(self.report()["files"], [])

    def test_export_paths(self):
        write_result(self.dest, {}, [({"name": "../ab/c"}, b"one"), ({"name": "ab_c"}, b"two")])
        self.assertEqual(
            sorted(x.name for x in self.dest.iterdir()),
            ["01-ab_c.bin", "02-ab_c.bin", "report.json"],
        )


class ValidationTests(unittest.TestCase):
    def test_corrupt(self):
        (b,) = parts()
        self.assertTrue(valid(b))
        self.assertFalse(valid(b[:-1]))
        self.assertFalse(valid(b + b"\0"))
        self.assertFalse(valid(b[:-1] + bytes([b[-1] ^ 1])))
        with self.assertRaises(ValueError):
            basic_info(program()[:2] + b"\0\0" + program()[4:])

    def test_conflicting_successes(self):
        (good,) = parts()
        (altered,) = parts(program().replace(b"PROGRAM", b"program"))
        self.assertTrue(valid(good) and valid(altered))
        out, issues = assemble({"1-1": [good, altered]})
        self.assertEqual(out, [])
        self.assertEqual(issues[0]["reason"], "conflicting reads")

    def test_catalog_resolves_only_whole_files(self):
        left, right = program(), program().replace(b"PROGRAM", b"program")
        pair = {"1-1": [parts(left)[0], parts(right)[0]]}
        outputs, issues = assemble(pair, {sha256(left).hexdigest()})
        self.assertFalse(issues)
        self.assertEqual(outputs[0][1], left)
        self.assertEqual(outputs[0][0]["conflicts"], ["1-1"])
        self.assertIn("conflicting", outputs[0][0]["status"])
        outputs, issues = assemble(pair, {sha256(p).hexdigest() for p in (left, right)})
        self.assertFalse(outputs)
        self.assertTrue(issues)

    def test_mac_record_endianness(self):
        data = bytearray(256)
        data[1:3] = b"\x01A"
        data[65:73] = b"MSBCMSBB"
        data[86] = 8
        data[128:136] = b"\xf9\x00\x04x\x00\x00\x00\x00"
        self.assertEqual(mac_info(bytes(data))["basic_records"], 1)
        data[129:131] = b"\x04\x00"
        with self.assertRaises(ValueError):
            mac_info(bytes(data))

    def test_adjacent_only(self):
        first, last = parts(capacity=55)
        for read in [
            {"1-1": [first]},
            {"1-1": [first], "3-1": [last]},
            {"1-1": [first], "2-1": [last], "1-2": [first]},
        ]:
            out, issues = assemble(read)
            self.assertTrue(issues)
            self.assertFalse(out)
        (one,) = parts()
        out, issues = assemble({"1-1": [one], "2-1": [one]})
        self.assertEqual(len(out), 2)
        self.assertFalse(issues)

    def test_valid_strip_with_broken_links(self):
        bad_payload = program()[:2] + b"\x00\x00" + program()[4:]
        (b,) = parts(bad_payload)
        self.assertTrue(valid(b))
        out, issues = assemble({"1-1": [b]})
        self.assertFalse(out)
        self.assertIn("links", issues[0]["reason"])


if __name__ == "__main__":
    unittest.main()
