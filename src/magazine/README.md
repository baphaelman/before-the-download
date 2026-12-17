# Reading an Apple II magazine page

[Fastermind, Poster Printer, Bubble Sort, Electric Abacus and Hour Glass](geometry.json) have their own positions and checks. Two different Poster Printer printings yield the same program. Fastermind’s clipping is sideways. The sampler turns its grid while preserving the printed orientation in the viewer.

## Three programs on two strips

The [May 1986 inCider clipping](https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/Cauzin%20Softstrip%20-%20Magazine%20Strips.pdf#page=28) has two barcodes. Robot Minefield fits in the first. Grand Prix starts below it and continues in the second, followed by Kentucky Derby. The directory for all three is in the first strip. The number 28 refers to the anthology PDF.

| Strip | Header and directory | Robot Minefield | Grand Prix | Kentucky Derby |
| --- | ---: | ---: | ---: | ---: |
| 1 | 78 bytes | 1,941 bytes | 1,214 bytes | |
| 2 | 16 bytes | | 598 bytes | 2,616 bytes |

The split falls inside the word OVER on line 550 of Grand Prix. The E occupies the first byte of data row 809 on strip 1. The R occupies the first byte of row 5 on strip 2, after the header. The printed alignment bands precede the numbered rows. The [visual guide](passage.ts) gives fractions of the measured crops. The [front page](https://baphaelman.github.io/paper-programs/#home/incider) shows both letters’ original cells and both complete strips from the same image. Selecting a game opens the active section. Boundaries are approximate at the scale of a full strip because two programs can share a row.

The [page viewer](../print/README.md) checks the requested archive range, decodes its image layers and combines the ink and paper. The reader samples that grayscale image at 2,318 × 3,288 before any display resizing. [Geometry](geometry.json) holds two measured grids, packet lengths and fingerprints. There are no cell values, program bodies or scans in the table.

The [sampler](../sampler/README.md) turns the brightness differences between cell pairs into bits. The reader checks each strip’s length, sequence, continuation flag, identifier, checksum and SHA-256. A wrong reading passed the original one-byte checksum during testing. The stronger checks matter even when the first program seems intact. One strip has print damage no reading avoids: Tele-Psych’s sixth strip reads “talkmnf” for “talking”, two flipped bits in one row that the row parity can’t see. Its entry in [sets](sets.json) declares the two bytes. Each correction applies only to that exact misreading, and the strip must then pass its printed checksum and SHA-256.

The reader joins the data after removing the headers and directory, splits the files at the recorded sizes and checks the names, file types, BASIC lengths, catalog hashes, line links and tokens. All three must pass before any program becomes available. This operation never runs the files or follows an automatic launch flag. A match reproduces the cataloged recovery. It cannot establish that a different edition or an author's disk was identical.

## Repeat the check

After installing the project's Node dependencies, run these commands from the repository root. The first uses simulated pixels and deliberately damaged packets. The second uses your own unmodified copy of the anthology and prints only the verified names and sizes.

```sh
node --test src/magazine/magazine.test.mjs
node src/magazine/verify.mjs /path/to/magazine-strips.pdf
```

Keep source material and recovered files outside the repository. To add another page, first check the full sequence and individual files with the [offline reader](../../reader/README.md). Record every title in printed order, even when a file occupies only part of one strip. Use the page’s original grayscale render for grid positions. Each point stores the left cell’s x and y and the right cell’s x in eighths of a pixel. Apply the row tilt and shared column offsets as in the sampler. Verify against independently established hashes before enabling playback.

The [additional measurements](sets.json) cover 39 editions, including alternative printings, directories with multiple BASIC programs and binary or text companions. A title's own file is usually Applesoft, but Catalog Plus is a binary and Prepayment Plan an EXEC text file; both still match the catalog hash. Comp Bio was saved with BASIC at $4001, so its line links are checked on a copy rebased to $0801 while the printed bytes are kept. Each strip set is verified separately, even when two sets share a page or reuse a sequence number. A failed set cannot release partial files. A second complete set on the same page can still succeed. Telephone suite groups six BASIC files under one catalog entry. Stack Attack needs the loader, startup text, main program and shapes. Disk Doctor spans two scan images. Catalog Plus (pages 41–42) and Text Demo (pages 45–46) continue on the next anthology page: `linkedPages` names the extra page, and `recoverMagazine` needs its render too (`sizes` holds its dimensions). Without it the set releases nothing.

The local PDF command above checks 52 title and printing pairs on 35 clippings, covering 46 distinct programs. Stack Attack and Disk Doctor use the Internet Archive’s dated image service and need a separate browser check. The [virtual Apple II](../machine/README.md) opens a new disk from the complete group and the separately verified system files.
