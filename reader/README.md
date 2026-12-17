# Paper Programs reader

Recover files from Cauzin Softstrip barcodes on a local page image or PDF. The reader writes a separate folder with candidate files and a report. It never downloads scans, executes recovered programs or overwrites an existing output folder.

## Try the included strip

Run these commands from the `reader` folder with Python 3.11 or 3.12. The first installation downloads dependencies. The reader then works offline.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python read.py ../assets/star-catch.png --out out/star
```

On Windows, use `py -m venv .venv` and activate with `.venv\Scripts\Activate.ps1` in PowerShell.

The [original demo image](../assets/star-catch.png) contains the program for Star Catch. Compare the output file’s SHA-256 with the `hash` in the [web demo layout](../src/arcade/layout.json). The reader doesn't consult that record while decoding. You can also generate a new two-line Applesoft example and run the tests.

```sh
python example.py greeting.png
python read.py greeting.png --out out/greeting
python -m unittest discover -s tests -v
```

## Recover a historical edition

Supply a local scan you are allowed to use. A PDF page number counts from **one** in the PDF viewer and can differ from the printed page number. With a local copy of the [Apple Sampler Library](https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/Cauzin%20Softstrip%20Apple%20Sampler%20Library.pdf#page=24) named `sampler.pdf`, try the following.

```sh
python read.py sampler.pdf --pages 24 --out out/page24
```

That page contains **Amazing** and **Mugwump**. Look for a 1,410-byte file whose name ends in `MUGWUMP.bin`. Compare its full SHA-256 against `programHashes` in the [Mugwump edition record](../catalog/editions/mugwump.json). Keep the two-byte DOS length prefix when comparing or importing a file. The reader does not turn tokenized BASIC into plain text or a bootable disk.

| Input | Options | Example use |
| --- | --- | --- |
| PNG, JPEG, JPEG 2000, TIFF or BMP | No page option | Full image or a tall single-strip crop with a white border |
| PDF | `--pages 17-18` | Read consecutive pages for a multi-strip file. Limit the range to the pages you need. |
| PDF | `--render` | Force a page render if an image layer alone misses the printing. |
| Either | `--catalog ../catalog/editions` | Compare completed reads with the local collection after the optical stage. |

The reader considers up to 32 consecutive PDF pages, 24 regions per page and pictures up to 53 megapixels with no edge over 13,000 pixels. It prefers the original raster of a single full-page JPEG or JPEG 2000 scan. Otherwise it renders at up to 600 dpi with a 7,000-pixel long edge. For sideways, skewed or crowded pages, try a loosely cropped upright strip. Sharper-looking enlarged scans can still lack the original detail.

## Read the evidence

- `report.json` records input filenames and hashes, dependency versions, page positions, pixel source, selected color channel, rotations, measured strip identifiers, candidate hashes and export decisions. Review filenames and other metadata before sharing a report.
- Positions like `24-2` mean the second detected region on PDF page 24. Bounds use pixel coordinates `[left, top, right, bottom]` with an exclusive right and bottom edge, after any page rotation listed in `rotation_ccw`. A crop may itself need a half turn.
- The reader retries ordinary and row-aligned readings at several scales. It stops when two measurements agree, a disagreement appears or the attempts run out. Repeated measurements of the same pixels are correlated. A single passing reading can produce an **unverified** candidate.
- Unreadable regions remain in the page records. Incomplete sequences, unexpected lengths, bad BASIC links, repeated filler, malformed Macintosh records and ambiguous reads are withheld. A checksum can miss two changes which cancel each other out.
- With a catalog, a dispute at up to two strip positions can be resolved only when exactly one complete assembly passes all structure checks and every file in it matches a known digest. Such exports remain marked **conflicting reads, catalog match only**. This confirms agreement with an earlier recovery. The catalog may derive from the very same scan. It supplies no replacement bytes.
- Exit 0 means at least one file candidate was written. Exit 2 means there were no exportable candidates and the report explains the attempt. Exit 1 indicates a read or write error. Invalid command syntax also uses the standard argparse exit 2, without a report.

An instructive example is [Magazine Strips, PDF page 28](https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/Cauzin%20Softstrip%20-%20Magazine%20Strips.pdf#page=28). On our test machine the ordinary and adjusted reads of one strip both passed the printed checksum but disagreed. The default run withheld the set. A separate run with the catalog found a single intact combination matching all three file hashes. The competing read broke the line links in Robot Minefield. Try those runs in different output folders. Image libraries and rescans can change the exact measurements.

## Two-print experiment

With local copies of the original [October 1986 MacUser](https://vintageapple.org/macuser/pdf/MacUser_8610_October_1986.pdf#page=171) and [December reprint](https://vintageapple.org/macuser/pdf/MacUser_8612_December_1986.pdf#page=206), use the issues in this order.

```sh
python read.py --music october.pdf december.pdf --out out/music
```

This mode is specific to the raster sizes and strip positions in those two PDFs. It tries the October reading, learns a sampling filter from the other strips, then combines the measurements of the disputed final strip. Both scans use October to line up their rows. The report identifies regions by **month and strip number** in this mode and contains the initial hash, the combined hash and the number of changed bytes. The output is a MacBinary text file, with no playback or compilation. The experiment needs no saved code, musical values or expected answers. A catalog fingerprint or a working tune cannot verify the entire program against the publisher’s original.

You can select the recovered MacBinary file in [The Sound of Pascal](https://baphaelman.github.io/paper-programs/#item/sound-of-pascal). The [browser reader](../src/pascal/README.md) can also reproduce that file from a particular high-resolution October JPEG. Its calibration used the two-issue recovery as a reference.

## How it works

The [page finder](paperreader/finder.py) traces sloping bands of closely spaced ink and keeps a connected-component fallback. Selecting the brightest color channel helps separate colored headlines from the black barcodes. The [optical stage](paperreader/optical.py) tries the original sampling grid and adjustments that follow local print drift. The [file checks](paperreader/files.py) keep repeat printings separate and require consecutive, unambiguous strip sequences for cross-page assembly.

The format and initial scan decoder come from [Lumenman’s stripgen](paperreader/vendor/README.md), included with its MIT notice. Earlier work includes [Reimsbach and Aycock’s study](https://link.springer.com/article/10.1007/s10502-021-09358-z) and the original [Cauzin patent](https://patents.google.com/patent/US4692603A/en). This directory contains the reader and tests. The license on project code does not grant rights to historical pages or recovered software.
