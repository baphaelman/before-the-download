"""Regenerate the browser's position table using an owner-supplied scan.

Uses the project's offline reader. Output is JSON on stdout. The input scan
and extracted files stay local. No cell measurements or programs are saved.
"""
from io import BytesIO
import json
import math
from pathlib import Path
import sys

import numpy as np
from PIL import Image
import pypdfium2 as pdf

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "reader"))
from paperreader.files import split
from paperreader.finder import locate, rect, tile
from paperreader.optical import digest, grid, trim
from paperreader.pages import check_size
from paperreader.vendor.softstrip import image as optics


def coordinates(pixels, box, upside_down, payload_size, profile):
    desk, x, y, _, _, sync = profile
    rows = math.ceil(payload_size * 8 / (x.shape[1] // 2 - 2))
    x = x[sync : sync + rows]
    y = y[sync : sync + rows, 0]
    # Map stripgen's deskewed grid back onto the JPEG. The start bar, an
    # uninterrupted black line, defines its slope. Rotation is around centers.
    height, width = pixels.shape
    dh, dw = desk.shape
    mask = pixels <= optics.otsu(pixels)
    scanlines = np.flatnonzero(mask.any(1))
    slope, _, _ = optics.robust_line(scanlines, mask[scanlines].argmax(1).astype(float))
    angle = math.atan(slope) if abs(slope) > 0.001 else 0
    cos, sin = math.cos(angle), math.sin(angle)
    dx = x - (dw - 1) / 2
    dy = y[:, None] - (dh - 1) / 2
    xs = cos * dx + sin * dy + (width - 1) / 2
    ys = -sin * dx + cos * dy + (height - 1) / 2
    if upside_down:
        xs = width - 1 - xs
        ys = height - 1 - ys
    xs = xs + box[0]
    ys = ys + box[1]

    # Reduce the entire scan to two endpoints every eight rows and a single
    # shared lateral correction per column. Positions use eighths of a pixel.
    n = xs.shape[1]
    columns = np.arange(n)
    basis = np.array([np.ones(n), columns]).T
    edge = np.linalg.lstsq(basis, xs.T, rcond=None)[0].T
    shifts = np.median(xs - edge[:, [0]] - edge[:, [1]] * columns, axis=0)
    positions = np.c_[edge[:, 0], ys[:, 0], edge[:, 0] + (n - 1) * edge[:, 1]]
    step = 8
    anchors = np.unique(np.r_[np.arange(0, rows, step), rows - 1])
    tilt = np.median((ys[:, -1] - ys[:, 0]) / (xs[:, -1] - xs[:, 0]))
    return dict(
        box=list(map(int, box)), rows=rows, cells=n, step=step, tilt=round(float(tilt), 6),
        points=np.rint(positions[anchors] * 8).astype(int).tolist(),
        shift=np.rint(shifts * 8).astype(int).tolist(),
    )


def measure(jpeg, area):
    with Image.open(BytesIO(jpeg), formats=["JPEG"]) as photo:
        check_size(*photo.size)
        image = photo.convert("RGB")
    raster, boxes, rotated, color = locate(image)
    if rotated or not color:
        raise ValueError("Expected original upright color scan")
    x, y, w, h = area
    cx, cy = (x + w / 2) * image.width, (y + h / 2) * image.height
    box, track, alternate = next(
        candidate for candidate in boxes
        if candidate[0][0] < cx < candidate[0][2] and candidate[0][1] < cy < candidate[0][3]
    )
    crops = [(box, tile(raster, track) if track else rect(raster, box))]
    if alternate:
        crops.append((alternate, rect(raster, alternate)))
    for bounds, crop in crops:
        for flip in (False, True):
            pixels = crop[::-1, ::-1] if flip else crop
            try:
                payload, profile = grid(Image.fromarray(pixels))
                strip = trim(payload)
                _, (program,) = split([strip])
            except (ArithmeticError, ValueError, TypeError, IndexError):
                continue
            return coordinates(pixels, bounds, flip, len(strip), profile), digest(program.data)
    raise ValueError("No complete single-file strip at this location")


def calibrate(path):
    raw = path.read_bytes()
    result = {}
    with pdf.PdfDocument(path) as doc:
        for filename in sorted((ROOT / "catalog" / "editions").glob("*.json")):
            row = json.loads(filename.read_text())
            if (row.get("player") != "text" or len(row.get("programHashes", [])) != 1 or not row.get("pageRefs")
                    or not row["source"].startswith("Apple Sampler Library")):
                continue
            ref = row["pageRefs"][0]
            number = ref["page"]
            page = doc[number - 1]
            node, = [obj for obj in page.get_objects(filter=[pdf.raw.FPDF_PAGEOBJ_IMAGE])
                     if obj.get_px_size() != (1, 1)]
            jpeg = bytes(node.get_data(decode_simple=True))
            offset = raw.index(jpeg)
            positions, program = measure(jpeg, ref["area"][0])
            if row["programHashes"] != [program]:
                raise ValueError("Recovered edition did not match the catalog")
            result[row["id"]] = dict(
                page=number, offset=offset, size=len(jpeg), jpeg=digest(jpeg),
                file=program, **positions,
            )
            page.close()
    return result


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Supply the path to Apple Sampler Library.pdf")
    table = calibrate(Path(sys.argv[1]))
    print("{")
    print(",\n".join("  " + json.dumps(k) + ": " + json.dumps(v, separators=(",", ":"))
                      for k, v in sorted(table.items())))
    print("}")
