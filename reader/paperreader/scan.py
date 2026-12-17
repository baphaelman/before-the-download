"""Optical measurements. No filenames, external hashes or reference programs are used."""

from collections import Counter

import cv2 as cv
from PIL import Image, ImageFilter

from .finder import locate, rect, tile
from .optical import decode, digest, scale, valid

order = (1, 1.5, 2, 1.25, 1.75, 0.85, 0, 2.5, 1.33)


def read_tile(tile_image, rotations=(0, 180), max_size=9):
    seen = Counter()
    store = {}
    records = []
    for factor in order[:max_size]:
        for rot in rotations:
            im = tile_image if not rot else tile_image.transpose(Image.Transpose.ROTATE_180)
            if factor != 1:
                if im.width * im.height * factor**2 > 36000000:
                    continue
                im = scale(im, factor) if factor else im.filter(ImageFilter.GaussianBlur(0.6))
            try:
                candidates = decode(im)
            except (
                ValueError,
                TypeError,
                IndexError,
                KeyError,
                RuntimeError,
                ArithmeticError,
                cv.error,
            ):
                records.append(
                    {"treatment": factor or "gaussian-0.6", "rotation": rot, "failed": True}
                )
                continue
            accepted = {}
            for name, b in zip(("ordinary", "aligned"), candidates):
                if valid(b):
                    hh = digest(b)
                    accepted[name] = hh
                    store[hh] = b
                    seen[hh] += 1
            records.append(dict(treatment=factor or "gaussian-0.6", rotation=rot, **accepted))
            if accepted:
                break
        if seen and (len(seen) > 1 or max(seen.values()) >= 2):
            break
    return {"attempts": records, "passed": bool(seen), "candidates": dict(seen)}, store


def analyze(im, number):
    """Report rectangles in pixels on the scanner's upright raster before crop rotation."""
    raster, proposals, rotated, color = locate(im)
    regions = []
    values = {}
    for index, (box, track, other) in enumerate(proposals, 1):
        key = f"{number}-{index}"
        region = {
            "position": key,
            "bounds": list(map(int, box)),
            "slope": track[0] if track else None,
            "trials": [],
            "candidates": [],
            "status": "unreadable",
        }
        regions.append(region)
        left, top, right, bottom = box
        if (right - left) * (bottom - top) > 12_000_000:
            region["status"] = "crop too large"
            continue
        variants = [
            ("tracked", tile(raster, track)) if track else ("automatic", rect(raster, box))
        ]
        if other:
            alt = rect(raster, other)
            if alt.size <= 12_000_000:
                variants.append(("alternate", alt))
                region["alternate_bounds"] = list(map(int, other))
        for mode, pixels in variants:
            report, raws = read_tile(Image.fromarray(pixels))
            region["trials"].append(dict(crop=mode, **report))
            if not raws:
                continue
            values[key] = list(raws.values())
            region["status"] = "one candidate" if len(raws) == 1 else "conflicting reads"
            for h, b in raws.items():
                region["candidates"].append(
                    {
                        "sha256": h,
                        "measurements": report["candidates"][h],
                        "identifier": b[6:12].decode("ascii"),
                        "sequence": b[12] & 127,
                        "more": bool(b[12] & 128),
                    }
                )
            break
    return {
        "page": number,
        "channel": "brightest" if color else "gray",
        "rotation_ccw": 90 if rotated else 0,
        "width": raster.shape[1],
        "height": raster.shape[0],
        "regions": regions,
    }, values
