# Recovered historical files

The files in this folder have their own distribution terms. The project's MIT license covers our code. It does not change the terms of archival material.

## Read before using

Each JSON record contains the original file as base64 data, its unmodified SHA-256 digest, provenance and notice. The website can save an inert copy as a .bin file. No file association or installation is needed. Treat vintage executables as untrusted data and keep any hands-on research in an isolated emulator. A fingerprint identifies a file. It cannot guarantee correctness or safety.

## Red to Blue · IBM PC

[RED2BLUE.COM](red2blue.json) is a 562-byte conversion utility. Both [BYTE, July 1986, printed page 183](https://archive.org/details/byte-magazine-1986-07/page/n186/mode/1up) and [BYTE, August 1986, printed page 293](https://archive.org/details/byte-magazine-1986-08/page/n326/mode/1up) yield the same program. The separate instruction file in both printings states “This is a Public Domain utility. Use it freely.” We include the utility alone. The [browser exhibit](https://baphaelman.github.io/paper-programs/#item/red2blue) runs its instructions on two simulated files. [How the simulation works](../src/red2blue/README.md).

## Switch · Macintosh

Scott Gillespie's [release notice of November 2, 1985](https://usenet.trashworldnews.com/?thread=239485) states “The DA and source are public domain.” DA means desk accessory. The [source in this repository](Switch.ras) is the text of his [separate Rascal source post](https://usenet.trashworldnews.com/?thread=239484). The message headers and HTML markup are excluded. The source was recovered from the post, not reconstructed from machine code.

[Switch in MacBinary format](switch.json) comes from [Nibble Mac, May/June 1986](https://archive.org/details/nibble-mac-may-june-1986/page/n19/mode/1up). The recovered file name, type, creator, empty data fork and 1,798-byte resource fork agree with the author’s BinHex release. SHA-256 of the resource fork is `3c950903593011f253124a2565770b80b85e148010ff95fb686ea853035e8209`. Transfer wrappers can differ. This archive excludes the separate magazine documentation file.

## MasterGuess · Macintosh

[MasterGuess](masterguess.json) carries the notice “MasterGuess, by Bob Arning, 1985. This program may be freely copied and distributed.” The program stays intact, including its notice. This permission concerns redistribution of the original file.

The data came from two pages of Nibble Mac in May/June 1986, [first page](https://archive.org/details/nibble-mac-may-june-1986/page/n16/mode/1up) and [second page](https://archive.org/details/nibble-mac-may-june-1986/page/n17/mode/1up). The program's native contents, name, file type and creator agree with the copy in [Boston Computer Society Games 4](https://n-1.nl/mac/bcs/index.html). The 14,848-byte resource fork has SHA-256 `a74a1b3250444ab80cf51f2a0e5704c6fb9f50875b39745092c42a32432d3b1d`.

## Mad Menus · Macintosh

[Mad Menus in MacBinary format](mad-menus.json) is Howard Katz’s 1985 program as MacUser printed it in [October 1986, p. 163](https://archive.org/details/MacUser8610October1986/page/n170/mode/1up) and reprinted it in [December 1986, p. 198](https://archive.org/details/MacUser8612December1986/page/n205/mode/1up). Its own text invites readers to personalize it and “Pass it on.” MacUser printed it “with his permission.”

The 3,328-byte file is the print’s 128-byte MacBinary header followed by the 3,190-byte resource fork. The fork’s SHA-256 is `592d76f8233a8b66c508510bde1704a22958e1f803591103a687111a0ed6860f`. The record’s `provenance` field says where each fork byte comes from: 3,008 bytes from cells of the October strip that agree completely, 86 from the December reprint (the end of the text and the resource map), and 96 where the printed cells were unclear, taken from three 1990s CD copies of the program, whose content is otherwise identical. No clearly printed cell contradicts the file. The header and the Finder bytes are the print’s own; the CD copies differ only there.

[mad-menus.dsk](mad-menus.dsk) is the same program on a 400K Macintosh floppy image, for visitors who want to change its words with ResEdit, as the program asks, on a whole old Mac at [Infinite Mac](https://infinitemac.org/run?disk=System+6.0.2&machine=Mac+Plus+%28Snow%29&infinite_hd=true). It is an empty HFS disk named “Mad Menus” holding one file, Mad Menus: the 3,190-byte resource fork above (type APPL, empty data fork). It has no boot blocks, System, Finder or other Apple software. SHA-256 of the image: `2ca31dca43e42b9b9bb354c863fcfb298177a0e5f3f3c6b3972d421c806bf95f` (409,600 bytes). The site serves it at /disks/mad-menus.dsk.

## StuntCopter 1.2 · Macintosh

[StuntCopter 1.2](stuntcopter.json) is Duane Blehm’s game, which MacUser printed as “an exciting public domain game” across two issues: strips 1–3 in [February 1987, p. 170](https://archive.org/details/MacUser8702February1987/page/n179/mode/1up) and strips 4–9 in [March 1987, p. 178](https://archive.org/details/MacUser8703March1987/page/n183/mode/1up). The print has not been read completely, so the file is the 28,607-byte resource fork preserved on the [Macintosh Repository](https://www.macintoshrepository.org/5314-stuntcopter) disk of older StuntCopter versions, dated 7 and 29 November 1986. SHA-256 `77819d6b56d1b6e5ffb01ac9575e73c381864baf73c289ad7da41ebb6bf1e91c`.

The strips name StuntCopter 1.2 and a 28,800-byte file (this fork with its MacBinary header). Their readable bytes match this copy and not versions 1.0, 1.5, 1.6 or 2.0, the printed checksums of February’s strips 2 and 3 are the ones this copy predicts, and the March strips carry its HomeTown Software About box. Copies of “1.2” on 1990s CDs are a later UpTime Disk Monthly reissue with a different About box.

## Solitaire, World Clock, Push and Explorer · Macintosh

Four programs from the Softstrip insert of [Nibble Mac, May/June 1986](https://archive.org/details/nibble-mac-may-june-1986/page/n16/mode/1up), which introduced them as “seven entertaining programs from the Software Exchange Library of the Boston Computer Society.” Each record is the MacBinary file as printed, read from the strips; none of the files carries a notice. The museum shows and runs them with credits to their authors. If you hold rights in any of them, write to hello@beforethedownload.org.

| File | Author, as the file credits it | Printed | Resource fork SHA-256 | Compared with |
| --- | --- | --- | --- | --- |
| [Solitaire](solitaire.json) | Ron Aldrich, version 1.0, 3 May 1984 | [Archive leaf 17](https://archive.org/details/nibble-mac-may-june-1986/page/n17/mode/1up), 4 strips | `ff0a81038386d5b18921fe06a0cf97ecb781f26de1e15ec6f74b74ce5ba2637a` | Boston Computer Society Games 3: the same except 42 bytes the system reserves (fork offsets 48–124) |
| [World Clock](world-clock.json) | no author named; “DoTimeString and Stufit Copyright (c) 1985 - Putnam Associates, Alderley Edge” | [Archive leaf 15](https://archive.org/details/nibble-mac-may-june-1986/page/n15/mode/1up), 1 strip | `167926ecee31edf164883f65ba5b2639e079b33dfdbc253de4d2a2b79448e6bd` | Desk Accessories 2: byte for byte |
| [Push](push.json) | Fons Rademakers, Nikhef, the Netherlands (C source dated 21 November 1985, printed on the same strips) | [Archive leaf 18](https://archive.org/details/nibble-mac-may-june-1986/page/n18/mode/1up), 5 strips | `e5fef51578a1e2934074b7ff53e22eeca412b2d71186b7487be0c1f4201c52e3` | Desk Accessories 2: byte for byte |
| [Explorer](explorer.json) | Jim Goodnow II (its opening screen: “using Aztec C”, “Manx Software Systems Inc.”) | [Archive leaf 20](https://archive.org/details/nibble-mac-may-june-1986/page/n20/mode/1up), 2 strips | `ec04464e1930f6d50a16b9c3932ee7bd9738229126cc813038a7a81647a1ff10` | Desk Accessories 1: byte for byte |

The Boston Computer Society disks are at [n-1.nl/mac/bcs](https://n-1.nl/mac/bcs/index.html). World Clock, Push and Explorer are desk accessories (DRVR resources); no Apple System file is included.

## Tomorrow’s World · Apple II

[The Apple II program](../src/gallery/tomorrows-world.json) that BBC1 broadcast as sound during *Tomorrow’s World* on 3 December 1981. The 505 bytes of Applesoft BASIC were read from the sound of [Larry Dors’s upload of the item](https://www.youtube.com/watch?v=jeKWMXuSGCc&t=180s) and are unchanged. SHA-256 `b4fe40bbd43f7a812529f1cb2e91ed16a02b2d2bed9a63ae7e52705fa5b6f1a4`. [Your Computer, February 1982, p. 12](https://archive.org/details/your-computer-magazine-1982-02/page/n11/mode/1up) describes the broadcast.

The program names no author, and we know of no statement permitting its reuse. The museum shows and runs it with credit to the BBC programme. If you made it or hold rights in it, write to hello@beforethedownload.org. The recording is not included.

[Report a correction or a rights concern](https://github.com/baphaelman/paper-programs/issues/new?template=rights.yml). Avoid sharing personal information in public reports.
