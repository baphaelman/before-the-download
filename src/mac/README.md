# Two Macintosh programs in the browser

These two public archive files already carry their own [redistribution notices](../../archive/README.md). The players read the unchanged MacBinary files from the site bundle. They verify SHA-256 before executing any instructions. Scans from Nibble Mac remain available for comparison. Neither player fetches a Macintosh ROM, loads a system disk or installs a desk accessory.

## MasterGuess

[Open MasterGuess](https://baphaelman.github.io/paper-programs/#item/masterguess). Pick five patterns, repeat any you like, and choose OK. Black means a match in the right position. White means a match elsewhere.

The [resource reader and Macintosh services](mac.js) load the application’s original code, menus, patterns, alerts and dialogs. A [bounded 68000 interpreter](cpu.js) runs its single code segment. Mouse actions and equivalent keys are delivered as events. The [window](player.js) translates QuickDraw operations to the browser canvas and exposes the board as text. The application generates the code, checks the score, guesses and runs its own demonstration. The blue marker and larger pattern buttons belong to the gallery.

We tested both roles, incomplete guesses, rejected and corrected feedback, alternating roles, the demonstration, Quit and a fresh launch. Text metrics, oval outlines, timing, random seed and dialogs approximate the Macintosh. This player supports the verified application and the services it calls. It does not provide a Macintosh desktop for other files.

## Switch

[Open Switch](https://baphaelman.github.io/paper-programs/#item/switch). Scott Gillespie’s desk accessory sets the name of the application that would start when you quit. The [driver interpreter](switch.js) executes the resource’s open, menu selection and close routines in a private 64 KiB address space. It simulates the specific system calls the original uses to read a directory and draw its menu. The application names and types come from the two stored file headers. The gallery adds a simulated duplicate named MasterGuess copy to illustrate the 15-character limit.

Switch itself filters the directory, writes the selected name in simulated low memory and requests its own close. The viewer leaves the two output lines visible and opens a fresh instance on the next selection. Nothing launches or changes on the host computer. The separately preserved [Rascal source](../../archive/Switch.ras) documents the behavior. The player executes the driver from the recovered file.
