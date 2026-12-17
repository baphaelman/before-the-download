"""Repeat the fixed two-page MacUser optical experiment.

Only pixels enter the calculation. The two copies share a registration guide,
so agreement does not constitute independent verification of the program.
"""

import itertools

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, median_filter

from .files import describe, split
from .finder import locate, rect, tile
from .optical import decode, digest, extract, grid, sample, scale, trim, valid
from .pages import load

bounds = {
    10: [
        (630, 163, 741, 1523),
        (743, 162, 856, 1520),
        (858, 161, 970, 1488),
        (972, 160, 1085, 1428),
    ],
    12: [
        (425, 126, 534, 1495),
        (312, 128, 421, 1496),
        (198, 161, 308, 1497),
        (84, 221, 194, 1497),
    ],
}


def edge(a):
    s = a < 150
    lo = s.argmax(1)
    hi = a.shape[1] - 1 - s[:, ::-1].argmax(1)
    use = np.where((hi - lo > 85) & (hi - lo < 105))[0]
    if not len(use):
        raise ValueError("No usable side marks on this printing.")

    def med(v):
        return np.interp(
            np.arange(len(a)),
            use,
            gaussian_filter1d(median_filter(v[use].astype("f"), size=11), 12),
        )

    return use[0], use[-1], med(lo) - 0.5, med(hi) + 0.5


def probe(a, z=3):
    """Refine center, height, width and tilt of an enlarged October strip."""
    im = scale(a, z)
    _, geom = grid(im)
    img, x, y, w, h, N = geom
    y = np.broadcast_to(y, x.shape).copy()

    u = np.linspace(-1.0, 1.0, x.shape[1])[None, :]
    # For a weak printed edge the pitch estimate may be slightly off even though the central cells are well aligned.
    for span in (0.4, 0.2):
        offsets = np.linspace(-span, span, 9)
        for typ in ("x", "y", "width", "tilt"):
            scores = []

            def delta(v, typ=typ):
                if typ == "x":
                    return v * w, 0
                if typ == "y":
                    return 0, v * h
                if typ == "width":
                    return v * w * u, 0
                return 0, v * h * u

            for v in offsets:
                dx, dy = delta(v)
                diff = sample(img, x + dx, y + dy)
                scores.append(np.mean(np.clip(np.abs(diff), 0, 1), axis=1))
            q = (
                gaussian_filter1d(np.array(scores), 1.7, axis=1)
                - 0.022 * (offsets[:, None] / span) ** 2
            )
            dx, dy = delta(offsets[q.argmax(0)][:, None])
            x = x + dx
            y = y + dy
    e = np.mean(
        [
            sample(img, x + i * w, y + j * h)
            for i, j in itertools.product((-0.18, 0, 0.18), repeat=2)
        ],
        axis=0,
    )
    if N >= len(e) - 15:
        n = np.packbits(e[:, 1:9] > 0, axis=1, bitorder="little").ravel()
        guesses = [
            i
            for i in range(4, 20)
            if i < len(n) and n[i] == 0 and np.sum(abs(e[i, 1:-1]) > 0.1) > len(u[0]) * 0.25
        ]
        if guesses:
            N = guesses[0]
    return e[N:]


def registered(a, ref):
    """Correlate the checkerboard signal, then optimize within each image."""
    g = (255 - a).astype("f") / 255
    top, bot, le, ri = edge(a)
    L = len(ref)
    w = float(np.median(ri - le)) / 85.5
    n = ref.shape[1]
    c = 2 * n
    span = np.arange(c)[None, :] + 5.5
    j = (span - 43) / 38
    origin = np.linspace(top + 30.5, bot - 0.65, L)[:, None]

    def left(ys):
        return np.interp(ys, np.arange(len(le)), le)

    x = left(origin) + span * w
    y = np.broadcast_to(origin, x.shape).copy()

    def blur(s, sigma):
        return gaussian_filter1d(s, sigma, axis=1)

    hints = np.clip(ref.astype("f") * 4, -1, 1)

    def score(dx, dy, ref=False):
        v = sample(g, x + dx, y + dy)
        if ref:
            return (v * hints).mean(axis=1)
        return abs(v).mean(axis=1)

    # Windowed cross-correlation for starting row centers. Use common shifts only.
    xx = np.arange(-0.8, 0.81, 0.2)
    yy = np.arange(-5.0, 5.01, 0.4)
    offsets = list(itertools.product(xx, yy))
    scores = blur(np.array([score(a, b, True) for a, b in offsets]), 4.5)
    a, b = np.asarray(offsets)[np.argmax(scores, axis=0)].T
    x += a[:, None]
    y += b[:, None]
    # Once registered, optimize the image's local pair contrast without reference data.
    for span in [0.44, 0.22, 0.11]:
        for ax in range(4):
            delta = np.linspace(-span, span, 9)

            def move(d, ax=ax):
                return ((d, 0), (0, d * 1.7), (d * j, 0), (0, d * 1.7 * j))[ax]

            s = (
                blur(np.asarray([score(*move(d)) for d in delta]), 1.9)
                - 0.012 * (delta[:, None] / span) ** 2
            )
            best = delta[s.argmax(axis=0)][:, None]
            u, v = move(best)
            x += u
            y += v
    return x, y


def target_bits(b):
    data = np.unpackbits(np.frombuffer(b, "uint8"), bitorder="little")
    rows = np.pad(data, (0, (-len(data)) % 36)).reshape(-1, 36)
    return np.c_[rows[:, 1::2].sum(1) % 2, rows, rows[:, ::2].sum(1) % 2].astype("f") * 2 - 1


def features(dx, dy, raw):
    X = raw.reshape(len(raw), 25)
    x = 2 * dx
    y = 2 * dy
    return np.concatenate(
        [
            X * z[:, None]
            for z in [
                np.ones(len(x)),
                x,
                y,
                x * x - 1 / 3,
                x * y,
                y * y - 1 / 3,
                x**3,
                y**3,
                x * x * y,
                x * y * y,
            ]
        ],
        axis=1,
    )


def fit(items):
    """Fit a regularized linear sampling filter on the other three strips."""
    h = 0
    rhs = 0
    for dx, dy, raw, tgt in items.values():
        # A reflected light/dark pair encodes the opposite bit.
        for s in [1, -1]:
            X = features(dx * s, dy, raw[:, :, ::s])
            Y = tgt.ravel() * s
            h += X.T @ X
            rhs += X.T @ Y
    return np.linalg.solve(h + 10 * np.eye(len(rhs)), rhs)


def require(ok, reason):
    if not ok:
        raise ValueError(f"Cannot reproduce the music example. {reason}")


def recover(october, december):
    """Return the final candidate with details about both readings."""
    issues = {}
    pages = []
    for n, path, page, shape in [
        (10, october, 171, (1157, 1621)),
        (12, december, 206, (1169, 1634)),
    ]:
        im, mode = load(path, page)
        require(mode == "embedded" and im.size == shape, f"Unexpected raster on PDF page {page}.")
        issues[n] = im
        pages.append(
            {
                "month": n,
                "page": page,
                "pixels": mode,
                "channel": "brightest",
                "width": im.width,
                "height": im.height,
                "regions": [
                    {"position": f"{n}-{i}", "bounds": b, "crop_rotation": 180 if n == 12 else 0}
                    for i, b in enumerate(bounds[n], 2)
                ],
            }
        )

    def plane(n, i):
        data = np.asarray(issues[n].crop(bounds[n][i - 2])).max(axis=2)
        if n == 12:
            return data[::-1, ::-1].copy()
        return data

    image, regions, _, _ = locate(issues[10])
    require(
        len(regions) == 5 and regions[4][2] is not None and all(r[1] for r in regions[1:]),
        "October geometry differs.",
    )
    cuts = {i: tile(image, regions[i - 1][1]) for i in range(2, 6)}
    observed = {}
    for i, factor in [(2, 2), (4, 2.5), (5, 2.5)]:
        pixels = cuts[i] if i != 5 else rect(image, regions[i - 1][2])
        b = decode(scale(Image.fromarray(pixels), factor))[1]
        require(valid(b), f"October strip {i} failed its initial check.")
        observed[i] = b

    registers = {}
    for i in range(2, 6):
        # The same October signal locates matching rows in both scans.
        hint = probe(Image.fromarray(cuts[i]))[:660] if i != 5 else target_bits(observed[i]) * 2
        for n in (10, 12):
            pixels = plane(n, i)
            x, y = registered(pixels, hint)
            x = x.reshape(-1, 2).mean(1)
            y = y.reshape(-1, 2).mean(1)
            u = np.rint(x).astype(int)
            v = np.rint(y).astype(int)
            require(
                u.min() >= 2
                and v.min() >= 2
                and u.max() + 2 < pixels.shape[1]
                and v.max() + 2 < pixels.shape[0],
                "Sampling window exceeds the crop.",
            )
            patch = pixels[
                v[:, None, None] + np.arange(-2, 3)[:, None],
                u[:, None, None] + np.arange(-2, 3)[None, :],
            ]
            registers[n, i] = x - u, y - v, (127.5 - patch.astype("f")) / 127.5

    def infer(month, key):
        others = {
            j: (*registers[month, j], target_bits(b)) for j, b in observed.items() if j != key
        }
        require(
            all(len(x) == t.size for x, y, patch, t in others.values()),
            "Different strip size or row count.",
        )
        with np.errstate(divide="ignore", invalid="ignore", over="ignore"):
            weights = fit(others)
            signal = features(*registers[month, key]) @ weights
        require(np.isfinite(signal).all(), "Non-finite optical estimate.")
        return signal.reshape(-1, 38)

    def candidate():
        system, files = split([observed[i] for i in range(2, 6)])
        require(system == 21 and len(files) == 1, "Unexpected Macintosh wrapper.")
        return files[0]

    # Fill October's one unread strip using the other three, then recompute
    # the final suspect strip with separate filters on both scans.
    observed[3] = trim(extract(infer(10, 3)))
    require(valid(observed[3]), "Missing strip could not be read.")
    initial = candidate()
    earlier = digest(observed[5])
    a, b = infer(10, 5), infer(12, 5)
    observed[5] = trim(extract(a + b))
    require(valid(observed[5]), "Combined final strip failed its check.")
    final = candidate()
    require(len(initial.data) == len(final.data), "Candidate file sizes disagree.")
    meta = describe(21, final, ["10-2", "10-3", "10-4", "10-5", "12-5"])
    meta["status"] = "unverified optical reconstruction"
    details = {
        "pages": pages,
        "withheld": [],
        "case_study": {
            "note": "Position labels are month and strip numbers. December strips 2–4 train its filter. Only the final strip combines both months.",
            "initial_sha256": digest(initial.data),
            "initial_last_strip_sha256": earlier,
            "reading_sha256": {str(i): digest(observed[i]) for i in range(2, 6)},
            "changed_byte_count": sum(x != y for x, y in zip(initial.data, final.data)),
            "last_individual_checks": [valid(trim(extract(z))) for z in (a, b)],
            "last_combined_check": True,
        },
    }
    return [(meta, final.data)], details
