# Applesoft text and pictures

The interpreter runs selected tokenized Apple II BASIC files decoded from paper. It includes its own text and graphics displays. There is no Apple ROM, DOS, historical program, or third-party BASIC runtime in this module.

## Integration

Import `runBasic` and `detokenize` from `index.js`. Verify the length and SHA-256 against the selected catalog record before starting a historical program. Supply the complete file as a `Uint8Array`, including its two-byte length. Line links are checked at the standard Applesoft start address of $0801. For an offline example, `pennantExample()` in `example.js` returns a new program in the same format.

* `runBasic(bytes, {onScreen, onGraphics, onError})` returns a session.
* `onScreen(text, mode, inverse, lineNumber)` delivers 24 rows of 40 characters, separated by newlines. Render them as plain text with preserved whitespace. The third argument is a mask with a 1 for each inverse cell. When the program pauses for a key or a line of input, the fourth argument identifies its current BASIC instruction. Both players use that location to explain the expected input format. Modes are `line` for editable input, `key` for a single key, `running` for work in progress, and `done` for a finished program.
* The optional `onGraphics(frame)` receives a fresh picture when the display changes. A picture supplies `width`, `height`, `mixed` and `rgba`, a `Uint8ClampedArray` ready for `ImageData`. Draw 40 × 48 or 280 × 192 pixels in the same 4:3 rectangle. Use nearest-neighbor scaling. In mixed mode, cover the bottom sixth with the last four rows of text on an opaque background. A null frame means the program has switched back to text. Leave the picture visible at a key prompt and after the program finishes.
* `session.send(keys)` accepts a string. Use carriage return for Return and backspace for Delete. Letters become uppercase. Escape can set the keyboard latch during animation. A supported same-line keyboard poll sleeps until a key arrives.
* During a line prompt, `session.editLine(value)` sends the changed characters through the guest’s own keyboard path. The cursor moves as you type. `session.editLine(value, true)` also sends Return. The input is bounded to one line. A paused program or a single-key prompt ignores line edits. On a phone, tapping the display focuses a native text input over the screen.
* Enable `pollKeys` only for lessons that must wait at every keyboard read. Animations that test for Escape between drawings need the default nonblocking behavior.
* The optional `printer` setting sends selected printer output to an in-memory paper preview via `onPrint`. Applications that use `onRun` must check the requested name against the selected edition's verified files.
* `session.pause()` and `session.resume()` control the timer. `session.setSpeed(rate)` accepts 0.25 through 16, starting at 1. The scheduler scales the drawing budget and empty-loop delays. Large whole-screen fills also receive a short pause. Use `session.stop()` or `session.dispose()` when closing or switching programs.
* `onError(message)` reports failure. Start a new session to restart.
* `detokenize(bytes)` returns a readable listing. It normalizes formatting and nonprinting characters. Keep the original bytes for preservation.

## Scope and limits

Low-resolution graphics support points, horizontal and vertical lines, and reading a color index. High resolution supports connected plots, two drawing pages, and a small set of rotated and scaled vector shapes. The display stores seven dots and one phase bit per byte. The color conversion approximates an analog monitor. Random sequences, number precision, formatting, animation speed, inverse video, and flashing text can differ from an original Apple II. Mixed-mode text and graphics use separate buffers.

The interpreter recognizes selected keyboard and display switches, screen fills, text windows, and a 16-byte shape table. The player keeps the guest’s memory separate. The break handler works for the supported keyboard poll. Unsupported operations and bounds errors stop the session.

The [Telephone suite adapter](../machine/directory.js) uses the same interpreter core with an 80-column text card, extended input and in-memory records. Editions marked `apple2` use a [separate 6502 and DOS player](../machine/README.md).

### Adapting the machines

- [CBS lessons](../lessons/index.ts) verify both files and allow transfers within that pair. A simulated keyboard latch sleeps between polls. The title delays are shortened. Algebra keeps its last score visible until restart or a return to the introduction.
- [Paper preview](../printer/index.js) redirects the seven printer slots to a bounded local text buffer. Slot zero returns to the screen. Poster Printer’s dedicated [viewer](../printer/poster.ts) rotates the actual sideways marks to produce a downloadable PNG. The Paper tab preserves the character output. The message loop reads and echoes one key at a time. Backspace is a browser convenience that uses the original Edit response and types the corrected message again. Printing never reaches a physical device.
- The [one-bit speaker](../speaker/index.ts) runs two small families of recovered sound routines on a simulated 6502. Each lives inside a fixed window on page three and uses a restricted instruction set and a few parameter cells. The program counter and instruction count are bounded. The browser derives sound from the times of visits to the speaker switch. Music Composer and Home on the Range matched a separate Apple II emulator on the pitch and spacing of the switches within each note. Timing between notes is approximate. Monitor beeps and arbitrary machine-language routines are outside this model.
- [Graphics and keyboard tests](graphics.test.mjs) use synthetic probes. Independent testing on recovered files matched 15 selected drawing checkpoints against an emulated Apple II. Two random drawings used a matching initial color. This checks the chosen picture data and does not establish identical color output, all frames or every possible input.

The original byte stream is never evaluated as JavaScript. Limits apply to input size, memory, nesting and work in each timer turn. A program must accept input or produce a changed picture within 450,000 statements. Intentional animations can keep drawing until stopped.

Run `node --test src/interpreter/*.test.mjs` from the repository root. The tests use newly written programs only.
