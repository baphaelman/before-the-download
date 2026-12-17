"""Derive additional single-file strip grids from an owner-supplied PDF.

Use the offline reader’s dependencies. From the project root, run
python src/sampler/calibrate_expanded.py /path/to/sampler.pdf
and compare stdout with expanded.json. Run this with an unchanged local
copy of the measured printing. No network or recovered files are needed.

These are image positions and fingerprints for reading tests. No program
contents are included. A grid alone does not grant a title a launch button.
"""
from pathlib import Path
import json
import sys
from calibrate import ROOT, digest, measure


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def calibrate(path):
    raw = path.read_bytes()
    primary = read(Path(__file__).with_name("geometry.json"))
    pages = read(ROOT / "catalog" / "sampler-pages.json")
    records = read(ROOT / "catalog" / "locations.json")["records"]
    result = {}
    for title, sources in sorted(records.items()):
        if title in primary:
            continue
        # A single edition can appear in several publications. Fastermind's
        # first printing in the catalog points to a magazine, for example.
        for source in sources:
            if not source["key"].startswith("sampler-") or len(source["boxes"]) != 1:
                continue
            edition = read(ROOT / "catalog" / "editions" / (title + ".json"))
            if len(edition["programHashes"]) != 1:
                continue
            number = source["key"].split("-")[1]
            page = pages[number]
            pos = page["offset"]
            jpeg = raw[pos:pos + page["length"]]
            if digest(jpeg) != page["sha256"]:
                raise ValueError("Wrong PDF or changed image on page " + number)
            geometry, observed = measure(jpeg, source["boxes"][0])
            if [observed] != edition["programHashes"]:
                raise ValueError("Unexpected file for " + title)
            result[title] = dict(
                page=int(number), offset=pos, size=len(jpeg), jpeg=page["sha256"],
                file=observed, **geometry,
            )
            break
    return result


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Supply the path to Apple Sampler Library.pdf")
    table = calibrate(Path(sys.argv[1]))
    print("{")
    print(",\n".join("  " + json.dumps(k) + ": " + json.dumps(v, separators=(",", ":"))
                      for k, v in sorted(table.items())))
    print("}")
