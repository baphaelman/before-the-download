# An Apple II at the printed page

[Try the latest release](https://baphaelman.github.io/paper-programs/#collection/latest). For a quick test, open [Disk Doctor](https://baphaelman.github.io/paper-programs/#item/disk-doctor), choose 3 and press Return. Type PAPER and press Return. The original disk utility repairs the directory entry of a practice note we put on a temporary floppy.

## Starting a disk

The site uses this player for 39 Apple II editions. The [lighter interpreter](../interpreter/README.md) still runs the other BASIC exhibits. The [directory](directory.js) uses that interpreter with a separate text card.

1. Read a requested [printing](../print/README.md). Check the strip packets in order, every file’s length and SHA-256, and the BASIC line links. Companions belong to that verified printing. A loose BASIC file cannot stand in for a whole set.
2. On launch, [read the system files](archive.ts) from the named Apple II mirror. Three requests retrieve the 12,288-byte Apple II Plus ROM, the 256-byte Disk II P5 controller firmware and the first 12,288 bytes of the August 1980 DOS 3.3 master. The P5 image with data lines D4–D7 exchanged matches the instruction order the processor sees. The uncorrected dump never boots. Each response has an expected length and SHA-256. Failed checks stop the launch. Only keep verified bytes for this document.
3. [Build a 35-track disk](drive.js) with the selected startup name, a directory, sector lists and the original files. Only the new disk’s boot field changes. Keep the guest program intact. Sector encoding and head movement adapt parts of [Apple2js](https://github.com/whscullin/apple2js), under the same [MIT notice](../../vendor/cpu6502/LICENSE) as the CPU core.
4. Run the boot sequence on a [virtual 6502](computer.ts) with 48 KiB of RAM. Skip past the disk startup and selected waiting loops using execution time and BASIC line numbers. No lessons, answers or gameplay choices are supplied. Each session uses a fresh processor. A restart keeps this title’s written sectors. Reloading the document discards the disks.

Browse, search and group previews never request Apple system files. A shared link waits for Read & run. A card that starts this player names the archive before the visitor opens it. Requests omit cookies and referrers. An unavailable archive can prevent a launch. The public distribution contains measurements, hashes and our runtime. Please keep the firmware, boot sectors, scans and historical Apple II files out of the repository.

## What is simulated

- The guest selects the 40-column display, both graphics pages and the mixed text area. [Lettering](display.ts) is a new 5×7 approximation. Lowercase output is folded into capitals on the Plus display. High-resolution colors approximate the composite monitor. [Ant Race](columns.ts) uses an 80-column text adapter for its slot 3 calls.
- [Controls](controls.ts) translate keyboard and touch input into the actual keyboard latch, paddle timers and push buttons. A quick directional tap can last until a slow guest reads the control. The printer in slot 1 keeps up to 65,536 characters. Text formatting and extended printer commands are approximate. Choose Paper to read or save a printout.
- The [speaker](audio.ts) turns changes of the Apple II speaker bit into audio. Speed changes the machine clock and can change the sound. Use 1× for music. Music programs enable sound on the first key unless the visitor has already selected a sound setting.
- [Modem Battleship](link.ts) runs two separate copies. The adapter supplies slot 2, the answering and calling roles, and a dummy dial sequence. A pair of in-memory queues exchanges the original bytes. Two people share the screen. The guest chooses when to hand over a turn. No remote opponent or telephone service is involved.
- [Cash Budget](https://baphaelman.github.io/paper-programs/#item/cash-budget) saves to slot 6, drive 1. A missing file follows the original error path. [Tiny Typer](https://baphaelman.github.io/paper-programs/#item/tiny-typer) uses F to save, L to load and T for the virtual printer. No guest sees files on the visitor’s computer.
- [Telephone suite](directory.js) boots its six BASIC programs in the lighter interpreter. The browser provides specific ProDOS record operations, an 80-column text display, a printer and a text-only modem. The initial settings come from the program’s own DATA statements. It uses simplified menu symbols, treats a close command as ending the active stream and maps Open Apple combinations to single letters. The optional clock is absent. Use fictional contacts.

## A second magazine supplied a missing routine

The spring 1986 strip for [Demo](https://baphaelman.github.io/paper-programs/#item/demo) supplied 997 bytes of BASIC. The compression routine was absent. The caption pointed to Michael Ackerman’s [Hi-res Packer, Call-A.P.P.L.E., October 1985, pp. 29–32](https://archive.org/details/call-apple-1985-10/page/n28/mode/1up). The browser requests the three listing pages from the Internet Archive, about 3.7 MB in total. It [learns the printed digits from the addresses](packer.ts), reads the 780 hexadecimal digits and checks the 390 bytes against a hand transcription. The source pages remain visible beside the original menu. No independent disk copy has been verified.

PAGE reconstructs the author’s example with a black upper half and a white lower half. PICTURE is a new ring pattern. The original compressed these 8,192-byte examples to 164 and 1,946 bytes respectively and restored the exact input. Some other inputs change. The packer reserves zero as a repeat marker. Black written as $00 can come back as $80, which looks the same. Our first ring test changed 1,956 bytes that way. Both supplied examples use $80 for black.

## Checking changes

Run `npm test` and `npm run build`. The [magazine replay](../magazine/README.md) verifies the calibrated PDF ranges separately. A passing strip check says nothing about joystick handling, drawing, music or file I/O. Try the task on the actual guest. For disk writes, restart the machine and read back what it wrote. For a new device, record what it models and what a visitor should expect when the original equipment is unavailable.
