"""Measure black/white pairs, both on the original grid and on a locally adjusted grid."""

import hashlib
import itertools

import cv2 as cv
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d

from .vendor.softstrip import format as layout
from .vendor.softstrip import image as optics

cv.setNumThreads(1)


def digest(buf):
    return hashlib.sha256(buf).hexdigest()


def word(buf):
    return int.from_bytes(buf, "little")


def valid(buf):
    if not buf or len(buf) < 16 or len(buf) != 5 + word(buf[3:5]):
        return False
    try:
        s = layout.parse_strip(buf)
    except (ValueError, IndexError):
        return False
    return bool(
        s.seq
        and not s.strip_type
        and s.strip_id.strip()
        and all(32 <= v <= 126 for v in s.strip_id)
        and s.body
        and (s.seq != 1 or (len(s.body) >= 9 and 1 <= s.body[1] <= 128))
    )


def sample(img, x, y):
    values = cv.remap(
        img,
        x.astype("float32"),
        y.astype("float32"),
        cv.INTER_CUBIC,
        borderMode=cv.BORDER_REPLICATE,
    )
    return values[:, 1::2] - values[:, ::2]


def extract(evidence):
    """Correct the weakest pair in each parity group that disagrees."""
    n = evidence.shape[1] - 2
    b = evidence > 0
    for g in [np.r_[0, 2 : n + 1 : 2], np.r_[1 : n + 1 : 2, n + 1]]:
        ii = np.flatnonzero(b[:, g].sum(1) % 2)
        jj = g[abs(evidence[ii][:, g]).argmin(1)]
        b[ii, jj] ^= True
    return np.packbits(b[:, 1:-1].ravel(), bitorder="little").tobytes()


def align(geom):
    """Track each row in two passes, smooth shifts, then average a 3 by 3 aperture."""
    img, x, y, w, h, sync = geom
    y = np.broadcast_to(y, x.shape).copy()
    # Find strong black/white pairs at a small offset. Nearby print rows move together.
    for span in (0.4, 0.2):
        offsets = np.linspace(-span, span, 9)
        for axis in (0, 1):
            strength = []
            for z in offsets:
                e = sample(img, x + z * w, y) if axis == 0 else sample(img, x, y + z * h)
                strength.append(np.clip(np.abs(e), 0, 1).mean(axis=1))
            scores = (
                gaussian_filter1d(np.asarray(strength), 1.7, axis=1)
                - 0.025 * (offsets[:, None] / span) ** 2
            )
            best = offsets[scores.argmax(0)][:, None]
            if axis == 0:
                x = x + best * w
            else:
                y = y + best * h
    samples = [
        sample(img, x + i * w, y + j * h) for i, j in itertools.product((-0.18, 0, 0.18), repeat=2)
    ]
    return extract(np.mean(samples, axis=0)[sync:])


def trim(b):
    return b[: 5 + word(b[3:5])]


def grid(im):
    # Some Accelerate builds set transient floating-point flags on complex
    # matrix products. Check the actual results before trusting any positions.
    with np.errstate(invalid="ignore", divide="ignore", over="ignore"):
        data, g = optics._read(im, with_grid=True)
    if g is None or not all(np.isfinite(v).all() for v in g):
        raise ValueError("invalid sampling grid")
    return data, g


def decode(im):
    p, g = grid(im)
    return trim(p), trim(align(g))


def scale(im, f):
    return im.resize((round(im.width * f), round(im.height * f)), Image.Resampling.BICUBIC)
