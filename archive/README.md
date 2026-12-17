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

[Report a correction or a rights concern](https://github.com/baphaelman/paper-programs/issues/new?template=rights.yml). Avoid sharing personal information in public reports.
