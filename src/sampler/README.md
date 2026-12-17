# Read a strip in the browser

On [Mugwump](https://baphaelman.github.io/paper-programs/#item/mugwump), choose **Read & run** to request the specific page image from the external archive, or select your own copy of the [Apple Sampler Library PDF](https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/Cauzin%20Softstrip%20Apple%20Sampler%20Library.pdf). For example, Mugwump is on the right of PDF page 24. The reader checks that page’s original JPEG, samples the strip, and checks the extracted file against the edition record. It runs entirely on your device.

We measured 45 individual strips in this scan, plus the seven strips for two CBS lessons. A measured strip can still need additional player support. A re-exported PDF, a different printing, or an edited JPEG can fail the image check. For other copies use the [offline reader](../../reader/README.md). Some phones may have too little memory to decode the full source JPEG, even though the sampling canvas covers only the narrow strip.

The optional archive button names mirrors.apple2.org.za and the request size before contact. Only after a click does the browser request the specific JPEG byte range. It checks that the archive honored the range and that the image matches the recorded hash. If either check fails, the reader stops. Browser file inputs work without sending the contents anywhere.

## What is stored here

[The first table](geometry.json) and [the additional grids](expanded.json) record the location of each JPEG stream, SHA-256 fingerprints for the original JPEG and the extracted file, and a sparse map of the printed grid. They contain no page images, sampled cell values, or program bodies.

The leading and trailing cell positions are interpolated between anchor rows, in eighths of a pixel. A small lateral correction for each column is shared by every row. The sign of the contrast across each pair of squares yields one bit. If a parity check fails, the reader flips the weakest pair in that group before checking the entire strip. It validates the directory, length, and SHA-256 of the resulting BASIC file. It does not insert expected program bytes.

A match means the browser reproduced the cataloged recovery. It cannot prove that an earlier printing, a disk edition, or the author’s master was identical.

## Reproduce the calibration

Install the [reader dependencies](../../reader/requirements.txt). From the repository root, run the following with an authorized local copy of the original scan. The command emits the geometry as JSON on standard output.

```sh
python src/sampler/calibrate.py sampler.pdf
python src/sampler/calibrate_expanded.py sampler.pdf
```

The reference PDF is 71,466,207 bytes. Its SHA-256 is `7bbe0322e083cec196ca153f30daf6bbe89042a1c653cbd03cef567a39ce2eae`. The browser checks only the selected page stream to avoid reading the whole PDF into memory.

Both single-strip tables use full-page JPEGs. The [lesson reader](../lessons/index.ts) separately reads the three strips of Addition and the four strips of Algebra, including upside-down rows. It checks every strip and both files before it hands the introductory program and lesson to the player. The [magazine reader](../magazine/README.md) uses the same sampling and directory checks on a different scan format. Changes in the image library, scan resolution or page layout may move the estimated grid. Verify new geometry in the browser against the unmodified input before changing the table. Keep test scans and recovered software outside this repository.
