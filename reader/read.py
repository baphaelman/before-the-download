"""Command-line entry point for the offline Paper Programs reader."""

import argparse
import hashlib
import json
import re
import sys
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import cv2
from PIL import Image

from paperreader.files import assemble
from paperreader.pages import load
from paperreader.scan import analyze


def page_numbers(value):
    if not re.fullmatch(r"[1-9][0-9]{0,6}(-[1-9][0-9]{0,6})?", value):
        raise argparse.ArgumentTypeError("Use a page number or a consecutive range, e.g. 17-18.")
    nums = list(map(int, value.split("-")))
    if not 0 <= nums[-1] - nums[0] < 32:
        raise argparse.ArgumentTypeError("Read 1 to 32 consecutive pages per run.")
    return list(range(nums[0], nums[-1] + 1))


def provenance(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return {"name": p.name, "sha256": h.hexdigest()}


def write_result(dest, report, pairs):
    # Never use the scanned filename as a path or trust the supplied extension.
    dest.mkdir(exist_ok=False, parents=True)
    report["files"] = []
    for index, (meta, data) in enumerate(pairs, 1):
        slug = re.sub(r"[^A-Za-z0-9_-]+", "_", meta["name"]).strip("_")[:64] or "file"
        name = f"{index:02d}-{slug}.bin"
        with (dest / name).open("xb") as output:
            output.write(data)
        report["files"].append({**meta, "output": name})
    with (dest / "report.json").open("x", encoding="utf-8") as f:
        json.dump(report, f, indent=2, allow_nan=False)
        f.write("\n")


def catalog_hashes(folder):
    """Read edition records only after all optical measurements are complete."""
    if not folder.is_dir():
        raise ValueError("The catalog must be a folder of edition records.")
    hashes = set()
    for path in folder.glob("*.json"):
        data = json.loads(path.read_text(encoding="utf-8"))
        fields = data.get("programHashes", []) if isinstance(data, dict) else None
        if not isinstance(fields, list) or not all(
            isinstance(x, str) and re.fullmatch("[0-9a-f]{64}", x) for x in fields
        ):
            raise ValueError("Invalid programHashes in an edition record.")
        hashes.update(fields)
    if not hashes:
        raise ValueError("No programHashes found in the catalog.")
    return hashes


def run(args):
    if args.out.exists() or args.out.is_symlink():
        raise ValueError("Output already exists. Choose an unused folder.")
    if not all(p.is_file() for p in args.input):
        raise ValueError("Choose a readable local file.")
    packages = {}
    for name in ["numpy", "scipy", "pypdfium2", "Pillow"]:
        try:
            packages[name] = version(name)
        except PackageNotFoundError:
            pass
    packages["opencv"] = cv2.__version__
    report = {
        "schema": 1,
        "versions": packages,
        "method": "music" if args.music else "scan",
        "sources": [provenance(p) for p in args.input],
        "warning": "Internal checks can miss errors. Compare with an independent copy before trusting any file.",
    }
    if args.music:
        from paperreader.music import recover

        pairs, details = recover(*args.input)
        report.update(details)
    else:
        path = args.input[0]
        report["pages"] = []
        reads = {}
        for number in args.pages:
            im, mode = load(path, number, args.render)
            page, options = analyze(im, number)
            page["pixels"] = mode
            report["pages"].append(page)
            reads.update(options)
            del im
        known = catalog_hashes(args.catalog) if args.catalog else None
        if known:
            report["catalog"] = {
                "count": len(known),
                "digest": hashlib.sha256("\n".join(sorted(known)).encode()).hexdigest(),
            }
        pairs, rejected = assemble(reads, known)
        report["withheld"] = rejected
    write_result(args.out, report, pairs)
    return report


def main(argv=None):
    p = argparse.ArgumentParser(
        description="Read printed Cauzin Softstrips from a local image or PDF. Never runs recovered programs."
    )
    p.add_argument(
        "input",
        type=Path,
        nargs="+",
        help="image or PDF (for --music supply October and December PDFs, in order)",
    )
    p.add_argument("--out", type=Path, required=True, help="new output directory")
    p.add_argument(
        "--pages",
        type=page_numbers,
        help="one-based PDF position or consecutive range (default 1)",
    )
    p.add_argument(
        "--render",
        action="store_true",
        help="render PDF pages instead of trying the embedded raster first",
    )
    p.add_argument(
        "--music",
        action="store_true",
        help="specialized optical reconstruction for MacUser Oct/Dec 1986",
    )
    p.add_argument(
        "--catalog",
        type=Path,
        help="compare whole files with programHashes in a directory of edition JSON records",
    )
    args = p.parse_args(argv)
    if args.music and args.catalog:
        p.error("--music is independent of the catalog.")
    if args.music:
        if (
            len(args.input) != 2
            or args.pages
            or args.render
            or any(q.suffix.lower() != ".pdf" for q in args.input)
        ):
            p.error("--music requires exactly two PDFs and uses fixed page positions.")
    elif len(args.input) != 1:
        p.error("Choose one input. Use --pages to join neighboring pages.")
    if not args.pages:
        args.pages = [1]
    try:
        r = run(args)
    except (
        OSError,
        ValueError,
        RuntimeError,
        IndexError,
        ArithmeticError,
        cv2.error,
        Image.DecompressionBombError,
    ) as e:
        print(f"Reader could not finish: {e}", file=sys.stderr)
        return 1
    for file in r["files"]:
        print(f"{file['output']}  {file['bytes']} bytes  {file['sha256']}  {file['status']}")
    print(
        f"{len(r['files'])} candidate(s), {len(r.get('withheld', []))} withheld. See {str(args.out / 'report.json')!r}."
    )
    return 0 if r["files"] else 2


if __name__ == "__main__":
    sys.exit(main())
