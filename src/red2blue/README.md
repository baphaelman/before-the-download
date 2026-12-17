# Red to Blue

People who scanned an Apple text file into an IBM PC could end up with garbled characters and lines that ran together. The 1986 utility RED2BLUE took care of both problems.

## What runs here

[The archived program](../../archive/red2blue.json) was recovered independently from [BYTE, July 1986, printed page 183](https://archive.org/details/byte-magazine-1986-07/page/n186/mode/1up) and [BYTE, August 1986, printed page 293](https://archive.org/details/byte-magazine-1986-08/page/n326/mode/1up). All 562 program bytes agree. The companion file READTHIS.TXT says “This is a Public Domain utility. Use it freely.” Both printings contain that notice.

[The exhibit](index.js) interprets the original 8086 instructions from the first instruction through DOS termination. The instructions come from a fixed, bundled copy of RED2BLUE. You can supply only the text to convert. The simulator answers the program’s two prompts with made-up filenames, simulates two files in memory, and discards the simulated machine at the end of the run. Nothing runs on the host processor as a DOS command. The module uses no network, file picker, disk access or system calls.

The original program reads in 128-byte blocks. It clears the top bit of each byte, inserts a line feed after every carriage return and finishes the file with a DOS end marker (hex 1A). This includes two quirks. A file that already has DOS line endings picks up extra line feeds. A file that already ends in an end marker gets one more.

## Scope

The interpreter implements just the instructions, flags and service calls needed by this version’s successful two-file path. Display positioning is ignored. The filename error prompts, interactive keyboard retries and hardware timing are outside the exhibit. The sample size is limited to 4,096 input bytes.

The export **convert** takes a Uint8Array of input bytes and returns the resulting Uint8Array, including the end marker. **inspectConversion** returns that same result under **output**, together with an instruction count, the original prompt text and the byte counts of DOS reads and writes. To show plain text, omit only the final byte, then decode the rest as ASCII.

[Seven checks](red2blue.test.mjs) include the archival fingerprint, every possible input byte, unmodified input, and full and partial blocks.
