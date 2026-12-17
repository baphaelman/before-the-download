# Star Catch

[Play the demo](https://baphaelman.github.io/paper-programs/#game) · [Printable program](../../assets/star-catch.png) · [Assembler](../../demo/star.py)

Star Catch is a new example made for Paper Programs. All 160 bytes of game logic fit on one Softstrip. The ship moves toward an input position. Every catch adds to the total and every third catch increases the falling speed. Catch eight stars before missing three. Left and right arrows, A and D, touch and pointer controls work. P or Escape pauses. Half speed changes the clock rate.

The browser reads the PNG at its original resolution. It compares pairs of dots, checks the two parity groups, reads the file header, verifies the strip checksum and compares a SHA-256 fingerprint. The player only accepts this known program. It never takes executable input from a visitor. The [general reader](../../reader) can also recover the bytes without the demo's known sample positions.

The CPU is a 6502 with a small custom display interface. The browser supplies a horizontal target at location 8. A tick starts at address 1536. The bytes at locations 0 through 7 represent the game state, ship location, star position, catches, misses, random state and event signal. When the tick ends, the browser draws the scene. The rendering, input adapter and CPU itself are outside the strip. This format needs no Apple firmware.

The insert on the [modern examples page](https://baphaelman.github.io/paper-programs/#extras) is an original design for this demonstration. The PNG is verified digitally. Physical printing, scaling and rescanning may introduce errors.
