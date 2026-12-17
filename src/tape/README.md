# Software on cassette

The [cassette shelf](https://baphaelman.github.io/paper-programs/#collection/tapes) begins with two programs for the Apple II Plus. The [Apple booklet](https://www.brutaldeluxe.fr/projects/cassettes/apple/apple_theappletapes_appleiiplus_manual.pdf) tells the reader to rewind the tape, press play, then type LOAD and press Return. The computer listened for a header and then the data. A beep indicated the start of the read and another its completion.

| 1979 cassette | Credit in the manual | Program bytes | First data on each copy |
| --- | --- | ---: | --- |
| [Brian’s Theme](https://baphaelman.github.io/paper-programs/#item/brians-theme) · 600-2027-00 | Brian Howard, p. 6 | 1,161 | 25.31 s and 53.94 s |
| [Color Demosoft](https://baphaelman.github.io/paper-programs/#item/color-demosoft) · 600-2023-00 | Jef Raskin and Rod Holt, p. 3 | 1,821 | 17.20 s and 48.89 s |

## What the visitor hears

The normal public launch retrieves just the program’s byte ranges from the [August 1980 disk](https://mirrors.apple2.org.za/ftp.apple.asimov.net/images/masters/Apple%20DOS%203.3%20August%201980.dsk). The first two bytes give the length. The player checks the assembled file against the tape fingerprint and runs the original Applesoft instructions. No disk is mounted. The photo comes from [Brutal Deluxe’s cassette archive](https://www.brutaldeluxe.fr/projects/cassettes/apple/). These requests occur only when opening a named cassette or selecting Load & run from a shared link.

For the disk copy, the player demonstrates the data tones by generating one 2,000 Hz cycle for zero and one 1,000 Hz cycle for one. It labels this sound as reconstructed. Choose the original WAV or the unmodified ZIP from Brutal Deluxe to hear the actual recorded data sections at reduced volume. The diagram shows the duration of each pulse in the byte at the playhead. Neither the header nor the minutes of blank tape play in the listening sample. Cassette recordings, label photos, executable programs and disk sectors are absent from the repository.

## Verification

The [reader](read.js) accepts two fingerprinted 22,050 Hz, 8-bit mono recordings. It measures transitions on opposite sides of the midpoint and recognizes a sustained leader followed by a short sync pulse. A long tone at the end of Brian’s Theme lacks the sync pulse. A length-only check initially mistook that tone for another block.

Both the header and data must pass XOR checks. The recording includes an extra byte after the declared Applesoft length, before the checksum. We include it in the checksum but omit it from the program, following the header length. The two recordings on each side have different pulse timings and identical program bytes. The resulting files match the disk image byte for byte. [Measurements](../../catalog/tapes.json) retain the source URLs, timestamps, fingerprints and disk offsets.

The browser supplies simulated paddles to Color Demosoft. Drag or use arrow keys to move, C to change the color and X to clear. The program reads those inputs and runs its own drawing and sound instructions. The browser approximates Apple II composite color and timing.
