# One record, two programs

The September 1978 issue of [Interface Age](https://archive.org/details/197809InterfaceAgeV03I09) included Floppy ROM No. 5, a thin record bound into the magazine. This directory contains readers, a simulated letter-writing machine and the controls for the Apple II. The illustrations are modern. There are no scans, recordings, original programs, sewing patterns or Apple firmware in this directory.

## Read a letter writer from two sources

[John MacDougall’s letter writer](https://baphaelman.github.io/paper-programs/#item/floppy-letters) fits into a table on [printed page 94](https://archive.org/details/197809InterfaceAgeV03I09/page/n99/mode/1up). A shared link waits for the visitor to choose a source. A gallery link that names the Internet Archive requests the page directly.

* The image reader checks the exact JPEG, separates 42 rows and learns the digit shapes from the addresses at the left. Two hexadecimal digits give one byte. The opening in C and the middle bar in B help distinguish letters from similar marks. We tuned these tests with the recovered program available for comparison. The reader only accepts the expected 669-byte result.
* The sound reader works on a visitor-selected [Floppy ROM No. 5 ZIP](https://archive.org/details/floppy-rom-5). It measures two tones, checks the lengths, addresses and sums of the records, and reads the second and third cuts separately. One uses absolute addresses. The other relocates to the same address and leaves three working bytes empty. Both yield identical memory. The damaged first cut is unused.
* The letter writer runs the recovered instructions in a limited Z80 emulator. Its console, paper tape, memory buffers and printer are simulated. The example names and message are fictional. Every form change starts a new run. The margin preview repeats the margin and text commands per line. The vintage program supplies its own date and form of address.

## Print a dress pattern

For [The Automated Dress Pattern](https://baphaelman.github.io/paper-programs/#item/floppy-dress), download the ZIP above and select it without unpacking it. The selected file stays in the current document. Turn the record over to use it again. Reload to forget it.

1. We check the complete ZIP before decompressing anything. The reader checks the title, processor and front yoke against three transfer fingerprints. One pair of short cycles in the processor recording must be treated as one long cycle to recover the correct quotation mark and checksum.
2. Four further choices use the ZIP’s text transcriptions, checked against the [printed data on page 81](https://archive.org/details/197809InterfaceAgeV03I09/page/n86/mode/1up). One row in the transcription of listing 5 has a mistyped address. The data match. The recorded yoke and listing 4 differ in an unused trailing byte and produce the same printed sheet.
3. A separate button reads only the 12,288-byte Integer BASIC image from the Apple II mirror. Six ranges from the August 1980 DOS 3.3 master are assembled in file order and checked before use. The title and processor use virtual tape pulses with normalised timing. The print shortcut drives the program through its own prompts.
4. Choose **Load & print**, then **Enlarge** to see the individual characters or **Save text** to keep the printer output. Fit view thickens the marks on long sheets. Display scale and spacing can differ from a physical printer.

The [original article](https://archive.org/details/197809InterfaceAgeV03I09/page/n80/mode/1up) credits McCall’s. The project license covers our code. Consult the source holders about reusing historical material.
