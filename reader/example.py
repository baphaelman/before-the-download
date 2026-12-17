"""Draw an original synthetic Softstrip locally, without a ROM or disk image."""

import argparse
from pathlib import Path

from paperreader.vendor.softstrip.format import File, build
from paperreader.vendor.softstrip.image import Geometry


def program():
    """Encode two original Applesoft lines, including DOS's two-byte length."""
    lines = bytearray()
    for number, body in [(10, b'\xba"THERE IS A PROGRAM ON THE PAPER"'), (20, b"\x80")]:
        next_address = 2049 + len(lines) + len(body) + 5
        lines += next_address.to_bytes(2, "little") + number.to_bytes(2, "little") + body + b"\0"
    lines += bytes(2)
    return len(lines).to_bytes(2, "little") + lines


def strip():
    entry = File("GREETING", program(), os_filetype=2)
    (payload,) = build([entry], "PAPER", capacity=1000, os_type=16)
    # Padding makes the demonstration strip tall enough for the page locator.
    return Geometry(nibbles=8, cell_px=5, row_px=7).render(payload, rows=248)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path, help="unused .png path")
    dest = p.parse_args().output
    try:
        with dest.open("xb") as f:
            strip().save(f, "PNG")
    except OSError as err:
        p.error(str(err))
