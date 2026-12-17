# Showing a program in context

The catalog and the printed source stay together when a program starts. The date beside the publication identifies the printing. A source book, a copyright notice and an author’s release can have other dates. Each is labeled separately.

## How a page arrives

- The featured BYTE, MacUser and inCider images on the front page load when visible. How it works loads the selected Nibble Mac image when the viewer enters the viewport. The viewer names each supplying archive. The browser requests no other images on these routes. This does not recover or run the programs.
- Collection searches, hover, pagination and direct links to individual titles do not request scans. A named card, the printed page button or an explicit group request can load them.
- The Apple II mirror at mirrors.apple2.org.za supports byte ranges. Only the selected image data is requested, with no credentials or referring page. The client expects a partial response of the recorded length and verifies its SHA-256 before reading any pixels. [Apple Sampler](../sampler/README.md) uses JPEG. The magazine anthology uses two grayscale JPEG 2000 layers and a JBIG2 mask. We combine them and apply the page’s recorded transform. The decoder accepts only these fingerprinted ranges.
- The Internet Archive serves some pages as cross-origin images. The browser displays the source via an image element and uses CSS to frame each strip. No canvas reads the remote pixels. Cleaned mode applies a high-contrast filter. Those views do not claim program verification.
- The [MacUser music exhibit](../pascal/README.md) has a full-page viewer for the October and December printings. The original program opens from the Internet Archive’s [official IIIF image service](https://github.com/internetarchive/iiif). Paint Brush, Jumble, Bar Graph, Stack Attack, the two pages of Disk Doctor and the three companion pages for Hi-res Packer use the same service. The browser verifies each JPEG and reads each program locally. The Pascal player also accepts a pasted or saved image.
- The [disk player](../machine/README.md) also reads three verified Apple II system files or ranges when opening a program that needs them. Collection previews never request these. The [two preserved Mac files](../mac/README.md) run from the permitted copies. Their magazine scans are for comparison.
- A small in-memory cache keeps recent images in the tab. The public repository contains coordinates, source links and fingerprints. A file the visitor chooses stays on their device. If a source is unavailable, follow the source link or choose a matching local image where supported.

### Comparing a group of pages

**Show printed pages** uses the first printing for each card. The gallery deduplicates page keys, renders the large document images one at a time and caps its recent range cache. Moving to another group cancels pending requests. A failed page can be retried. An incomplete read keeps the existing illustration or output visible. Only the separate exhibit shows additional issues or continuation pages.

**Read strips** can ask the local interpreter for the first screen of a verified program. The silent run normally stops at an input prompt, a short graphics sample or a time limit. Love has a printed example. Its preview sends the 60 characters from the top row of [page 60](https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/Cauzin%20Softstrip%20Apple%20Sampler%20Library.pdf#page=30), followed by Return and Space, to the verified program. Its 60 columns and 36 rows form a square. We checked the positions of marks and blanks against the scan. This comparison does not establish the exact typeface or printer model.

Previews never read a personal file, save visitor input, count a visit or transfer state to the exhibit. Showing the pages alone never runs a preview.

### Reading through red ink

The [comparison](https://baphaelman.github.io/paper-programs/#how) uses two pages of the May/June 1986 issue of *Nibble Mac*. The first page loads when visible. Choosing the other title requests just that page from archive.org. The split view draws the same scan twice at the same scale and position. A color matrix copies the red intensity into all three channels of the filtered view. Black ink stays dark while red ink becomes lighter. Some of the title remains visible.

The counts are measurements of the [magazine PDF](https://archive.org/download/nibble-mac-may-june-1986/1986-06_NibbleMac.pdf). We held the five strip positions fixed on each page. For both grayscale and red we tried the same nine settings, each with ordinary and row-adjusted readings. A position counts if at least one result passed the strip checks.

| Printed page | PDF page | Passing strips in grayscale | Passing strips with red | Files assembled from the most frequent readings |
| --- | --- | --- | --- | --- |
| [25](https://archive.org/details/nibble-mac-may-june-1986/page/n26/mode/1up) | 27 | 3 | 1, 2, 3, 4, 5 | MacSPRINT |
| [38](https://archive.org/details/nibble-mac-may-june-1986/page/n39/mode/1up) | 40 | 1, 2, 4 | 1, 2, 3, 4, 5 | Cursor Editor and Cursor Demo |

One strip on page 38 gave conflicting readings. The most frequent red readings agreed with a second test using the brightest channel at each point. Both came from the same scans. We have no independent disk copy that confirms every byte.

The public viewer shows archive.org’s compressed page images. These are good enough to see the overprint but lost detail in our test. With the same settings on those web images, red gave three passing strips on page 25 and none on page 38. The slider changes the displayed image only. It does not run the reader or recalculate the counts.

## What the panels mean

The original is a rendering of the archive’s page. The colored box identifies the active strip. Cleaned is a display aid. On a color image available for pixel processing, the brightest color channel can separate black printing from colored overprint. On calibrated sampler titles the barcode detail follows the actual measured rows, including upside-down ones. For other pages it shows a crop in reading order. The scan line moves a magnified view across the strip. Its arrow keys never send commands to the game.

Before a page loads, the small preview can show a normalized drawing of the first 16 identifying bytes. The preview contains no file directory or program body. For the three independently shareable programs we also provide [fresh strip drawings](../../assets/strips/manifest.json). Red to Blue and MasterGuess reproduce the recovered packets. The original Switch shared space with a separate manual, so we encoded the program on its own and label this version explicitly. These graphics are still available when the external provider is offline.

## Verification and maintenance

[Print positions](../../catalog/locations.json) use fractions of the page width and height in the order left, top, width, height. Rotation is in degrees. One program can span several printed pages. Several programs may occupy a single strip. The number of scan views and the number of editions can therefore differ.

For a new source, verify the issue, image dimensions, direction, page, region, identifier and complete file separately. Keep an edition without a confirmed release year if necessary. Link to the source instead of uploading the page. A source change requires fresh verification against the printing before updating a fingerprint or location.

With the reader dependencies installed, run `python assets/strips/build_strips.py` from the repository root to recreate and re-read the shareable strips. `python tools/draw-pennants.py` generates the strip for Paper Pennants, a new example. Neither command needs any downloaded magazine page.
