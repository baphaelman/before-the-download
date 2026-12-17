# Help preserve a program

A page number can be enough. For private leads, credits and removal requests, [email Raphaël](mailto:hello@beforethedownload.org). You can contribute without installing the reader or writing code. Check the [collection](https://beforethedownload.org/library/) and [existing reports](https://github.com/baphaelman/before-the-download/issues?q=is%3Aissue) first. If someone has already found the page, add your evidence to their report.

## Choose a small task

| What you found | What helps | Where to start |
|---|---|---|
| A barcode in a magazine, a reprint or a disk copy | Publication, date, page and a public link if available | [Share a find](https://github.com/baphaelman/before-the-download/issues/new?template=new-find.yml) |
| A cassette program | Label, year, machine, side, tape number and a public archive link | [Draft a cassette lead](https://beforethedownload.org/contribute/) |
| A missing credit, wrong page or different edition | Current entry, proposed correction and where to check it | [Correct an entry](https://github.com/baphaelman/before-the-download/issues/new?template=correction.yml) |
| A program that works, a broken control or a reading problem | The keys or actions you tried and what happened | [Report a test](https://github.com/baphaelman/before-the-download/issues/new?template=play-test.yml) |
| A question about permission, credit or removal | The affected item and the change you want reviewed | [Request a review](mailto:hello@beforethedownload.org) |

GitHub asks you to sign in before posting. You can also draft a report on the [contribution page](https://beforethedownload.org/contribute/). There is no need to share a whole page to identify it.

**Reports and pull requests are public.** Use a public archive URL and leave out private messages, contact details, account links and personal file paths. Do not attach third-party scans, software, recordings, ROMs or system disks without permission to share them. A public web link does not establish that permission. See [GitHub’s copyright policy](https://docs.github.com/en/site-policy/content-removal-policies/dmca-takedown-policy) for formal requests.

## What a useful find looks like

> MacUser, October 1986, printed page 163, PDF page 171. “The Sound of Pascal” occupies the four rightmost strips. A second printing appeared in December. The strips run upside down there. [First printing](https://vintageapple.org/macuser/pdf/MacUser_8610_October_1986.pdf#page=171) · [Reprint](https://vintageapple.org/macuser/pdf/MacUser_8612_December_1986.pdf#page=206)

If your source is a physical copy, keep a color image of the whole page with its margins. Save a second copy for cropping or straightening. A title, date, byline, adjacent page or small registration mark can help identify an edition later.

## How a find becomes an entry

1. **Locate the source.** Record the publication, issue and page. Separate the author, illustrator and editor when the page credits them separately.
2. **Identify the edition.** Keep related strips together in page order. A short barcode identifier can occur on unrelated programs. The same title can also name several versions. Link matching reprints and describe differences rather than silently changing the recovered file.
3. **Check the recovery.** A [local reader](reader/README.md) report includes the SHA-256 fingerprint of each complete file. Compare independent copies when possible. Record disagreements, rejected readings and any manual decisions. A passing checksum alone can miss an error.
4. **Try a real action.** Record the machine or interpreter, exact input, expected result and observed result. A working title screen only confirms startup. A helpful test might say “I selected Celsius, entered 100, and the temperature program displayed 212 degrees Fahrenheit.”
5. **Check permission separately.** A catalog entry can link to a source while the files stay private. For a distribution proposal, identify the author, the exact release, the permission statement and a public source for that statement. Review images, software, recordings and dependencies separately.

Maintainers can accept a catalog correction, request stronger evidence or leave an edition under review. A report alone publishes no program files to the collection.

## Editing a catalog record

Catalog contributors can send a pull request changing one JSON file under [catalog/editions](catalog/editions). For a new lead, use a unique lowercase name with hyphens. Keep existing IDs stable so old links survive. Check the [Mugwump record](catalog/editions/mugwump.json) for a detailed example.

| Field | What to enter |
|---|---|
| `id`, `title` | File name without the .json ending, and the human-readable title |
| `platform` | Apple II, Macintosh or IBM PC |
| `category` | Game, Sound, Art, Utility, Learning or Other |
| `source`, `url` | Publication, date or issue and page, with a public HTTPS link |
| `description` | One plain sentence about the program or the missing evidence |
| `status`, `permission` | For a new lead use `wait` and `catalog` |
| `question` | An optional question a reader could answer using a printed page, a manual or a running copy |
| `programHashes` | An empty list for a new lead, or unique lowercase SHA-256 fingerprints of the complete files |

Leave unknown authors blank by omitting the field. A source without an online link is welcome through the find form. If your system is missing from the list, use that same form so its requirements can be considered.

For a reprint with identical files, add the source to the existing record. Use separate entries if the files differ and the differences reflect distinct editions. If supplied, `edition` is the SHA-256 digest of the sorted file fingerprints joined with a single vertical bar. Keep the file’s original length prefix when hashing a recovered Applesoft file. [Hour Glass](catalog/editions/hour-glass.json) illustrates two source pages for one edition.

Status describes evidence. `wait` means review is pending, `trial` records a short interaction, `tested` records a deeper check and `music` identifies a music study. All four use `catalog` permission. An `archive` record must have `public-domain` or `redistributable` permission, an original notice, an evidence link and a matching archive file. A distribution notice can allow copying without allowing changes. The project’s MIT license applies to its own code. Preserve third-party terms and credit.

### When can someone run it?

A known grid identifies where to look. Check the complete recovered file against its fingerprint, then try actual input or wait for a visible result. For a set, check every program and the order of the strips. Describe the behavior in `trial`, give visitors a first move in `hint`, and set `player` to `text`, `graphics`, `printer` or `music` only for a supported Apple II edition. Check the named primary scan separately. A file-only edition can work even if a browser can only display its scan.

The optional engine field identifies a separately tested emulation path. `apple2` runs a verified set on an in-memory Apple II disk. `mac68k` runs one of the two preserved Macintosh files. Both need an actual interaction check. Describe what the original did and what the browser supplies. The [latest release](catalog/latest.json) lists IDs made playable in the current release, independently of the public curator’s selection and each visitor’s history.

Think about what a visitor needs from the original machine. A printer might need a printable page. A music program needs audible notes and controls for the keys it reads. Keep the original choices and output accessible. New controls should send the program the same keys an original user could send. For an unclear question, record the exact input line in the [prompt guide](src/museum/prompts.ts). Say whether the answer needs Return. Include units, accepted formats or examples without supplying the solution. Test a mistake as well as an accepted response. Keep firmware, original program data and test scans outside the repository.

The [curated list](catalog/picks.json) contains only reviewed catalog IDs. To suggest a pick, use the contribution page and choose **A recommendation**. Explain what you tried and what stood out. Private hearts and notes remain on your own device.

## Dating a printing

The printing date is the date visible on the magazine or booklet. For an earlier credit, give the year and say exactly what the year dates. For example, [Mugwump](catalog/editions/mugwump.json) links a 1978 source book to a 1985 printed edition. These do not establish the year of the Apple II port. [Algebra](catalog/editions/algebra.json) has a separate program copyright notice.

In an edition record, `printings` lists publication, printed date, page and URL. The optional `dated` object records a year and label. Use `dateNote` for relevant caveats, `author` only for a supported credit and `review` for work that remains. A new lead can omit these fields. Maintainers add [measured locations](src/print/README.md) separately after comparing the actual page. The optional `stripHeader` covers only the 16-byte header. Never attach the payload for a restricted file.

## Checking a contribution

With Node.js 20 or newer, run `node tools/check-catalog.mjs` from the repository root. This offline check uses no extra packages. It checks fields, flags repeated IDs and file sets, checks page coordinates and verifies archived bytes. A human still needs to confirm the source, rights and historical claims.

For a site change, install the locked dependencies with `npm ci`, run `npm test` and `npm run build`, then open the generated page. Try a narrow screen, keyboard navigation and browser zoom. Include your test results and any limitations in the pull request. Edit the original records or source files before rebuilding, since the generated files under `docs/` are replaced by the build.
