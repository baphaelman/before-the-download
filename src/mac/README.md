# Two Macintosh programs in the browser

These two public archive files already carry their own [redistribution notices](../../archive/README.md). The players read the unchanged MacBinary files from the site bundle. They verify SHA-256 before executing any instructions. Scans from Nibble Mac remain available for comparison. Neither player fetches a Macintosh ROM, loads a system disk or installs a desk accessory.

## MasterGuess

[Open MasterGuess](https://baphaelman.github.io/paper-programs/#item/masterguess). Pick five patterns, repeat any you like, and choose OK. Black means a match in the right position. White means a match elsewhere.

The [resource reader and Macintosh services](mac.js) load the application’s original code, menus, patterns, alerts and dialogs. A [bounded 68000 interpreter](cpu.js) runs its single code segment. Mouse actions and equivalent keys are delivered as events. The [window](player.js) translates QuickDraw operations to the browser canvas and exposes the board as text. The application generates the code, checks the score, guesses and runs its own demonstration. The blue marker and larger pattern buttons belong to the gallery.

We tested both roles, incomplete guesses, rejected and corrected feedback, alternating roles, the demonstration, Quit and a fresh launch. Text metrics, oval outlines, timing, random seed and dialogs approximate the Macintosh. This player supports the verified application and the services it calls. It does not provide a Macintosh desktop for other files.

## Switch

[Open Switch](https://baphaelman.github.io/paper-programs/#item/switch). Scott Gillespie’s desk accessory sets the name of the application that would start when you quit. The [driver interpreter](switch.js) executes the resource’s open, menu selection and close routines in a private 64 KiB address space. It simulates the specific system calls the original uses to read a directory and draw its menu. The application names and types come from the two stored file headers. The gallery adds a simulated duplicate named MasterGuess copy to illustrate the 15-character limit.

Switch itself filters the directory, writes the selected name in simulated low memory and requests its own close. The viewer leaves the two output lines visible and opens a fresh instance on the next selection. Nothing launches or changes on the host computer. The separately preserved [Rascal source](../../archive/Switch.ras) documents the behavior. The player executes the driver from the recovered file.

# Mad Menus and StuntCopter

These two players run the programs' original 68000 code in a fuller environment than the two above: a complete user-mode [68000](m68k.js), [one-bit QuickDraw](quickdraw.js) on bitmaps that live in the program's own memory, [regions](region.js) in the Macintosh format, a [Window, Dialog, Control and Menu Manager](managers.js), the [Sound Driver](sound.js) and a small [Memory and Resource Manager](toolbox.js). Every service is an independent implementation of the calls these two programs make. There is still no Macintosh ROM or System file, and a call outside the set stops the program with a message.

[Mad Menus](madmenus.js) (Howard Katz, 1985; MacUser, October and December 1986) draws its own menu bar from its TEXT resource, pulls the menus down word by word and quits. Holding the mouse button at launch, the author's shortcut, skips its pauses. Visitors can replace the TEXT resource with their own words, as the program's text invites; the code stays the same.

[StuntCopter 1.2](stuntcopter.js) (Duane Blehm, 1986; MacUser, February and March 1987) runs its title screen, flights, jumps, scoring, Help and About dialogs, pause and Quit. The page shows the program's menus above the screen, maps the arrow keys and Space to the pointer and click, and offers its on-screen buttons as page buttons. Sound comes from the program's own waves, computed per tick at 22,254.5 Hz.

Text uses a browser font reduced to black and white, so letter shapes and widths approximate Chicago. Window frames, push buttons, the pointer, the desk pattern and the screen corners approximate the 1986 System. Timing follows the Mac's 60 ticks a second; a 1986 Mac may have drawn some moments more slowly.

Their program files are not in this repository yet. Until the curator decides how the bytes reach visitors, each page accepts a visitor's own copy, checked by SHA-256. A local preview reads private copies from the ignored `local/mac/` folder: `SITE_OUT=local/preview/ node tools/build.mjs`. The tests in [programs.test.mjs](programs.test.mjs) run the programs when those copies exist and are skipped otherwise.
