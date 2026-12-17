"""Find candidate strips by texture along sloping bands and by connected components."""

import math

import cv2 as cv
import numpy as np


def layers(image):
    """Suppress colored overlays when the page has a significant color component."""
    a = np.asarray(image)
    gray = np.asarray(image.convert("L"))
    if a.ndim < 3:
        return gray, gray
    a = a[:, :, :3]
    strongest = a.max(2)
    visible = (strongest - a.min(2) > 55).sum()
    return gray, (strongest if visible > gray.size * 0.00045 else gray)


def ranges(mask):
    e = np.diff(np.r_[0, mask.astype(np.int16), 0])
    return zip(np.where(e == 1)[0], np.where(e == -1)[0])


def continuous(a):
    """Trace dense bands, returning (slope, intercept, top, bottom, width) in pixel units."""
    h, w = a.shape
    scale = min(1, 3400 / max(h, w))
    q = cv.resize(a, None, fx=scale, fy=scale, interpolation=cv.INTER_AREA) if scale < 1 else a
    # At reduced resolution seek repeated tall bands of dense, rapidly alternating ink.
    tile = (q < 150).astype("float32")
    thick = cv.boxFilter(tile, cv.CV_32F, (13, 9))
    gradient = cv.boxFilter(cv.absdiff(q[:, 4:], q[:, :-4]).astype("float32"), cv.CV_32F, (13, 9))
    density = (thick > 0.24) & (thick < 0.91) & (np.pad(gradient, ((0, 0), (2, 2))) > 26)
    density = cv.morphologyEx(density.astype("uint8"), cv.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    integral = cv.integral(tile, sdepth=cv.CV_32F)
    bands = []
    for y in range(4, len(q), 6):
        arow = []
        for lo, hi in ranges(density[y]):
            d = hi - lo
            mid = (lo + hi) / 2
            if not 50 <= d <= 400:
                continue
            arow.append([mid, y, d])
        for x in arow:
            mid, y, d = x
            candidates = []
            for j, line in enumerate(bands):
                c, t, z = line[-1]
                if (
                    0 < y - t <= 96
                    and abs(z - d) < min(z, d) * 0.23
                    and abs(c - mid) < min(z, d) * 0.12 + (y - t) * 0.13
                ):
                    candidates.append((abs(c - mid) + abs(z - d) * 0.3 + 0.2 * (y - t), j))
            if candidates:
                bands[min(candidates)[1]].append(x)
            else:
                bands.append([x])
    # Robust fit: text near a strip must not widen it or join it to its neighbor.
    found = []
    for line in bands:
        if len(line) < 35:
            continue
        m = np.asarray(line)
        x, y, d = m.T
        keep = np.ones(len(m), dtype=bool)
        for _ in range(3):
            if keep.sum() < 30:
                break
            cx = np.polyfit(y[keep], x[keep], 1)
            mid = np.polyval(cx, y)
            width = np.median(d[keep])
            keep = (np.abs(mid - x) < width * 0.045 + 2) & (np.abs(d - width) < width * 0.13 + 4)
        if keep.sum() < 31:
            continue
        top = y[keep].min()
        bot = y[keep].max()
        L = bot - top
        if L < max(width * 2.65, 280) or abs(cx[0]) > 0.18 or keep.sum() * 6 < L * 0.60:
            continue
        if np.median(np.abs(x[keep] - mid[keep])) > 0.035 * width:
            continue
        ys = np.arange(len(q))
        center = np.polyval(cx, ys)
        lef = np.clip(np.rint(center - width * 0.43).astype(int), 0, q.shape[1])
        rig = np.clip(np.rint(center + width * 0.43).astype(int), 0, q.shape[1])
        ratio = (
            integral[ys + 1, rig] - integral[ys + 1, lef] - integral[ys, rig] + integral[ys, lef]
        ) / np.maximum(1, rig - lef)
        supported = cv.morphologyEx(
            (ratio > 0.19).astype(np.uint8),
            cv.MORPH_CLOSE,
            np.ones((max(5, int(0.065 * width)), 1), np.uint8),
        ).ravel()
        ext = [(i, j) for i, j in ranges(supported) if i <= (top + bot) / 2 <= j]
        if ext:
            a0, a1 = ext[0]
            top = min(top, a0)
            bot = max(bot, a1)
        bounds = (
            float(cx[0]),
            float(cx[1] / scale),
            float(top / scale),
            float(bot / scale),
            float(width / scale),
        )
        ym = (bounds[2] + bounds[3]) / 2
        if any(
            abs(off + sl * ym - bounds[1] - bounds[0] * ym) < bounds[4] * 0.35
            and min(bt, bounds[3]) - max(tp, bounds[2]) > 0
            for sl, off, tp, bt, wi in found
        ):
            continue
        found.append(bounds)
    return sorted(found, key=lambda t: t[0] * (t[2] + t[3]) * 0.5 + t[1])[:24]


def quad(b, shape):
    h, w = shape
    slope, offset, top, bot, width = b
    pad = min(width * 0.10, 40)
    low = max(0, round(top - pad))
    high = min(h, round(bot + pad))
    dx = width * 0.5 + min(28, max(9, width * 0.07))
    x = offset + slope * np.array([low, high])
    return (
        [max(0, math.floor(x.min() - dx)), low, min(w, math.ceil(x.max() + dx)), high],
        x.tolist(),
        float(dx),
    )


def tile(a, b):
    """Whiten neighboring ink while preserving original samples on a sloping strip."""
    (x, y, u, v), _, dx = quad(b, a.shape)
    slope, offset, _, _, _ = b
    sx = offset + slope * np.arange(y, v)[:, None]
    target = a[y:v, x:u].copy()
    target[np.abs(np.arange(x, u)[None, :] - sx) > dx] = 255
    return target


def auto_boxes(page):
    h, w = page.shape
    if min(h, w) < 65:
        raise ValueError("Image too small to sample.")
    if h > 3.3 * w and w < 1100:
        return [([0, 0, w, h], 0)]
    # Work on a reduced copy to find broad areas. Read the full-size pixels.
    scale = min(1, 3300 / max(h, w))
    a = (
        cv.resize(page, None, fx=scale, fy=scale, interpolation=cv.INTER_AREA)
        if scale < 1
        else page
    )
    k = cv.morphologyEx((a < 164).astype("uint8"), cv.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    blocks = []
    for x, y, u, v, area in cv.connectedComponentsWithStats(k)[2][1:]:
        if not (70 <= u <= 490 and v > 300 and 2.85 < v / u < 24 and area > 0.43 * u * v):
            continue
        margin = max(round(u * 0.063), 7)
        b = [
            max(0, round((x - margin) / scale)),
            max(0, round((y - margin) / scale)),
            min(w, round((x + u + margin) / scale)),
            min(h, round((y + v + margin) / scale)),
        ]
        if b[2] - b[0] <= 1050:
            blocks.append((b, None))
    return sorted(blocks)[:18]


def region_only(im):
    g, a = layers(im)
    if min(a.shape) < 64 or a.size > 58000000:
        raise ValueError("Image dimensions outside scanner limits.")
    if a.shape[0] > 3.4 * a.shape[1] and a.shape[1] < 1050:
        return a, [], True, False, a is not g
    tracks = continuous(a)
    if not tracks and a.shape[1] > a.shape[0]:
        rotated = np.rot90(a).copy()
        tracks = continuous(rotated)
        if tracks:
            return rotated, tracks, False, True, a is not g
    return a, tracks, False, False, a is not g


def intersection(a, b):
    left, top, right, bottom = a
    x, y, h, k = b
    return max(0, min(right, h) - max(left, x)) * max(0, min(k, bottom) - max(top, y))


def area(b):
    return (b[2] - b[0]) * (b[3] - b[1])


def coverage(a, b):
    return intersection(a, b) / max(1, min(area(a), area(b)))


def rect(img, b):
    x, y, r, z = b
    return img[y:z, x:r].copy()


def locate(im):
    a, tracks, single, rotated, color = region_only(im)
    h, w = a.shape
    if single:
        return a, [([0, 0, w, h], None, None)], rotated, color
    old = [b for b, _ in auto_boxes(a)]
    proposed = []
    for b in tracks:
        box = quad(b, a.shape)[0]
        overlap = sorted(
            [(coverage(box, q), j) for j, q in enumerate(old) if 0.58 < area(q) / area(box) < 1.7],
            reverse=True,
        )
        also = None
        if overlap and overlap[0][0] > 0.76:
            candidate = old[overlap[0][1]]
            if candidate != box:
                also = candidate
        proposed.append((box, b, also))
    for box in old:
        if any(coverage(box, p) > 0.36 for p, tr, also in proposed):
            continue
        if (box[3] - box[1]) < 2.5 * (box[2] - box[0]):
            continue
        proposed.append((box, None, None))
    return (
        a,
        sorted(proposed, key=lambda part: (part[0][0] + part[0][2], part[0][1]))[:24],
        rotated,
        color,
    )
