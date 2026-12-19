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

These two players run the programs' original 68000 code in a fuller environment than the two above: a complete user-mode [68000](m68k.js), [one-bit QuickDraw](quickdraw.js) on bitmaps that live in the program's own memory, [regions](region.js) in the Macintosh format, a [Window, Dialog and Control Manager](managers.js), a [Menu Manager](menus.js) that draws the menu bar and pull-down menus on the screen, the [Sound Driver](sound.js) and a small [Memory and Resource Manager](toolbox.js). Every service is an independent implementation of the calls these two programs make. There is still no Macintosh ROM or System file, and a call outside the set stops the program with a message.

[Mad Menus](madmenus.js) (Howard Katz, 1985; MacUser, October and December 1986) draws its own menu bar from its TEXT resource, pulls the menus down word by word and quits. Holding the mouse button at launch, the author's shortcut, skips its pauses. The page's clock can pause it and step it word by word, forward and back (back runs it again from the start, unseen). Its TEXT resource is shown beside it with the word on screen marked, and visitors can edit those words and run it again, as the program's text invites; the code stays the same.

[StuntCopter 1.2](stuntcopter.js) (Duane Blehm, 1986; MacUser, February and March 1987) runs its title screen, flights, jumps, scoring, Help and About dialogs, pause and Quit. Everything happens on the Mac screen: the menus are the program's own, drawn and tracked by MenuSelect while the button is held. Two later-Mac conveniences are added: a quick click on a title leaves its menu open until the next click, and M opens the menus from the keyboard (arrows move, Return chooses, Esc closes). The arrow keys and Space are the pointer and button, and B jumps the pointer to the next push button on the screen. Sound comes from the program's own waves, computed per tick at 22,254.5 Hz.

Text uses a browser font reduced to black and white, so letter shapes and widths approximate Chicago. Window frames, push buttons, the pointer, the desk pattern and the screen corners approximate the 1986 System. Timing follows the Mac's 60 ticks a second; a 1986 Mac may have drawn some moments more slowly.

Both files are in [archive/](../../archive/README.md): Mad Menus as the printed edition's MacBinary file with a record of where each byte was read, StuntCopter as the preserved 1.2 resource fork. Each player checks the fork's SHA-256 before running it. The tests in [programs.test.mjs](programs.test.mjs) run both.

# Solitaire, World Clock, Push and Explorer

Four programs from the Softstrip insert of Nibble Mac, May/June 1986, run from their printed editions in [archive/](../../archive/README.md) through [nibble.js](nibble.js), on the same 68000, QuickDraw and managers as StuntCopter. Each player checks the resource fork's SHA-256 first.

[Solitaire](nibble.js) (Ron Aldrich, version 1.0, May 1984) is an application: it deals, turns cards from the deck, takes cards dragged between piles and shows its About box. Its deal is shuffled from the simulated Mac's clock, set to the visitor's time.

World Clock, Push and Explorer are desk accessories: drivers that opened from the Apple menu of whatever application was running. [desk.js](desk.js) is a Desk Manager for them: OpenDeskAcc and CloseDeskAcc, SystemTask (accRun on each accessory's own delay), SystemClick (content clicks, the close box and dragging the window), SystemEvent inside GetNextEvent (keys, update and activate events), SystemMenu inside MenuSelect (an accessory's own menu) and SystemEdit. Driver routines run on the guest CPU with A0 and A1 as the Device Manager set them, and return by RTS or JIODone. The application around them is a stand-in written in JavaScript: a generator that makes its Toolbox calls through a two-word trampoline, with one Apple menu built by AddResMenu. It is not Apple's Finder. Push runs “as often as possible”; the stand-in paces it by an estimate of 1986 cost (68000 instructions and pixels moved by CopyBits and ScrollRect).

Explorer adds [TextEdit](textedit.js) (one editable line) and [scroll bars](scrollbar.js) with TrackControl calling the program's action procedures while the button is held. World Clock adds the International Utilities' time and date strings (Pack 6) in US format, with the Mac's clock set to the current time in Boston. The memory Explorer shows is this simulated 1 MB Mac's own, with the screen at $FA700 as on a Mac Plus.

These players draw text one character at a time at whole-pixel advances (`browserFont({cells:true})` in [screen.js](screen.js)), so equal characters give equal pixels in Explorer's hex dump and World Clock's columns. The tests in [nibble.test.mjs](nibble.test.mjs) run all four from archive/.

Font Tester 0.5, the fifth program from the insert, is not run here: it lists and draws the fonts installed in the System file, which this site does not include.
