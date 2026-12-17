# Where the previews come from

These are results produced by the historical programs. Each [manifest entry](manifest.json) links a result to the fingerprint of one cataloged edition. No original program, firmware or magazine scan is stored in this folder.

The images include screen captures, sample printouts and views of the players for recovered software. Many graphics frames come from the [browser interpreter](../../src/interpreter/README.md). The programs plotted the geometry. The interpreter supplied an approximate Apple II palette. The low-resolution frames are 40 by 48 color cells, the high-resolution frames 280 by 192 pixels. Both use a 4:3 display. For mixed graphics the text band occupies the bottom sixth and is left black here. A different key or random starting value can give a different result.

The poster is our sample message HELLO printed through Poster Printer from A+ in May 1986. We turned the actual sideways printout upright with the [same dot mapping](../../src/printer/dots.ts) used in the exhibit. The manifest records the hash of the text before rotation.

## Checking a result with recorded keystrokes

1. Recover the indicated edition using the [reader](../../reader/README.md) and check its complete SHA-256.
2. Use the recorded keystrokes. For a repeatable picture start the interpreter’s random sequence with the recorded seed. The step count identifies the sampled moment, independent of wall-clock speed.
3. Compare the complete RGBA buffer at native resolution with the pixel hash and check the saved PNG separately. For a printout, compare the original stream including spaces and line endings before making an image.

For additional captures, the manifest identifies the original capture and the distributed image separately. These are individual examples of a run. The four application windows show our player interfaces. Home on the Range has no picture on screen during the performance, so the gallery uses its printed page. The complete programs and original scans stay with their source archives.
