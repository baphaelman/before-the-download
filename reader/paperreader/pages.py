"""Local image loading. Prefer the original pixels of a full-page scan."""

import math
from io import BytesIO

from PIL import Image, ImageOps

LIMIT = 53_000_000
MAX_EDGE = 13_000


def check_size(width, height):
    if max(width, height) > MAX_EDGE or width * height > LIMIT:
        raise ValueError("Crop your image to at most 53 megapixels and 13,000 pixels per side.")
    if min(width, height) < 65:
        raise ValueError("The image is too small. Keep some white margin on all four sides.")


def rgb(im):
    check_size(*im.size)
    if im.mode in ("RGBA", "LA") or "transparency" in im.info:
        layer = im.convert("RGBA")
        background = Image.new("RGBA", im.size, "white")
        background.alpha_composite(layer)
        return background.convert("RGB")
    return im.convert("RGB")


def original(page, pdf):
    """Extract a full-page JPEG/JP2. Layered scans and rotated pages use the renderer."""
    if page.get_rotation():
        return
    images = [
        o
        for o in page.get_objects(filter=[pdf.raw.FPDF_PAGEOBJ_IMAGE])
        if o.get_px_size() != (1, 1)
    ]
    if len(images) != 1:
        return
    node = images[0]
    matrix = node.get_matrix()
    if matrix.a <= 0 or matrix.d <= 0 or matrix.b or matrix.c:
        return
    left, bottom, right, top = node.get_bounds()
    w, h = page.get_size()
    if abs(left) + abs(bottom) + abs(right - w) + abs(top - h) > max(w, h) * 0.025:
        return
    pixels = node.get_px_size()
    if pixels[0] * pixels[1] > LIMIT or max(pixels) > MAX_EDGE:
        return
    filters = node.get_filters()
    if not filters or filters[-1] not in ("DCTDecode", "JPXDecode"):
        return
    try:
        with Image.open(
            BytesIO(node.get_data(decode_simple=True)), formats=["JPEG", "JPEG2000"]
        ) as im:
            if im.size == pixels:
                return rgb(im)
    except OSError:
        return


def load(path, number, render=False):
    if path.suffix.lower() != ".pdf":
        if number != 1:
            raise ValueError("Page numbers apply to PDF input only.")
        with Image.open(path, formats=["PNG", "JPEG", "JPEG2000", "TIFF", "BMP"]) as im:
            check_size(*im.size)
            return rgb(ImageOps.exif_transpose(im)), "image"

    import pypdfium2 as pdf

    try:
        with pdf.PdfDocument(path) as doc:
            if not 1 <= number <= len(doc):
                raise ValueError(f"Page {number} is outside the PDF ({len(doc)} pages).")
            page = doc[number - 1]
            if not render:
                native = original(page, pdf)
                if native is not None:
                    return native, "embedded"
            w, h = page.get_size()
            if min(w, h) <= 0 or not math.isfinite(w + h):
                raise ValueError("Bad PDF page dimensions.")
            z = min(600 / 72, 7000 / max(w, h))
            check_size(math.ceil(w * z), math.ceil(h * z))
            bitmap = page.render(scale=z)
            try:
                return rgb(bitmap.to_pil()), "rendered"
            finally:
                bitmap.close()
    except pdf.PdfiumError as exc:
        raise ValueError(f"Could not read the PDF: {exc}") from exc
