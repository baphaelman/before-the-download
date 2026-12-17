# Bach’s Crab Canon

[Listen to the new performance](track.mp3) · [Follow the pitches](track.json) · [Read the score, page 8](https://archive.org/download/imslp-opfer-bwv-1079-bach-johann-sebastian/Musop.pdf#page=8)

One melody plays against itself in reverse. At the halfway point, the two voices trade roles. Headphones help you hear the difference because each part leans toward a different ear.

Johann Sebastian Bach published the *Canon a 2 cancrizans* in *The Musical Offering*, BWV 1079, in 1747. [The Netherlands Bach Society explains the puzzle](https://www.bachvereniging.nl/en/bwv/bwv-1079-4). A Macintosh programming article used the piece centuries later. This track gives visitors a way to hear the musical idea independently of that software.

## How this version was made

We read the top staff of [page 8 of Musop.pdf](https://archive.org/download/imslp-opfer-bwv-1079-bach-johann-sebastian/Musop.pdf#page=8) by hand, preserved ties and rests, then reversed the timed notes to make the second voice. We checked it against the lower staff. The score is [marked public domain on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Musikalisches_Opfer,_BWV_1079_(IA_imslp-opfer-bwv-1079-bach-johann-sebastian).pdf). The 1747 date refers to the original work. The digital edition is later.

[The generator](generate.py) builds two electronic instruments from harmonics. Its stereo mix uses different pulse widths, short envelopes and a small reflection. The performance uses 144 quarter notes per minute and lasts 30 seconds. No recorded samples or Macintosh program data enter the generator.

Each entry in the note list gives the start in seconds, duration in seconds, MIDI pitch and voice number. Each part has 89 attacks across 18 measures. A small gap between tones makes the articulation audible. Run the generator with Python 3.10 or newer and FFmpeg with libmp3lame to recreate the MP3 and note list. Encoder versions may produce slightly different bytes.

## Credits

J. S. Bach composed the music, which is in the public domain. Paper Programs created the electronic performance and generator. Both new contributions are available under the project's [MIT license](../LICENSE).
