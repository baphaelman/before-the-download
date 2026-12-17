"""Paper Programs' original electronic performance of J. S. Bach's Crab Canon.

The composition is public domain. The generator and new synthesized recording
are offered under the project's MIT license. See README.md for the score.
Requires Python 3.10+ and FFmpeg with the libmp3lame encoder.
"""
from array import array
from functools import lru_cache
from math import cos, exp, pi, sin, tau
from pathlib import Path
from subprocess import run
import json
import sys

OUT = Path(__file__).resolve().parent
SCORE = 'https://archive.org/download/imslp-opfer-bwv-1079-bach-johann-sebastian/Musop.pdf#page=8'
RATE = 48000
TICK = 10000  # frames per eighth note, quarter note = 144 bpm
FRAMES = TICK * 144
TABLE = 2048

# Read from the first staff on page 8. Each cell is one eighth. A dash
# extends the same note without a new attack. A dot is a rest.
BARS = [
    'C4 - - - Eb4 - - -',
    'G4 - - - Ab4 - - -',
    'B3 - - - . . G4 -',
    '- - F#4 - - - F#4 -',
    '- - E4 - - - Eb4 -',
    '- - D4 - Db4 - C4 -',
    'B3 - G3 - C4 - F4 -',
    'Eb4 - - - D4 - - -',
    'C4 - - - Eb4 - - -',
    'G4 F4 G4 C5 G4 Eb4 D4 Eb4',
    'F4 G4 A4 B4 C5 Eb4 F4 G4',
    'Ab4 D4 Eb4 F4 G4 F4 Eb4 D4',
    'Eb4 F4 G4 Ab4 Bb4 Ab4 G4 F4',
    'G4 Ab4 Bb4 C5 Db5 Bb4 Ab4 G4',
    'A4 B4 C5 D5 Eb5 C5 B4 A4',
    'B4 C5 D5 Eb5 F5 D5 G4 D5',
    'C5 D5 Eb5 F5 Eb5 D5 C5 B4',
    'C5 - G4 - Eb4 - C4 -',
]


def midi(note):
    pitch = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    return (1 + int(note[-1])) * 12 + pitch[note[0]] + {'': 0, '#': 1, 'b': -1}[note[1:-1]]


def score():
    line = []
    for bar in BARS:
        assert len(bar.split()) == 8
        for token in bar.split():
            if token == '-':
                line[-1][1] += 1
            else:
                line.append([None if token == '.' else midi(token), 1])
    events = []
    for voice, sequence in enumerate((line, line[::-1]), 1):
        pos = 0
        for pitch, length in sequence:
            if pitch is not None:
                events.append((pos * TICK, length * TICK, pitch, voice))
            pos += length
        assert pos * TICK == FRAMES
    return sorted(events)


@lru_cache(maxsize=None)
def tone(voice, pitch):
    # Limited harmonics give the two chip voices different colors without
    # folding high-frequency energy into the audible part of the spectrum.
    hz = 440 * 2**((pitch - 69) / 12)
    harmonics = range(1, 1 + int(8100 / hz))
    width = (0.50, 0.32)[voice - 1]
    damping = (1.34, 1.52)[voice - 1]
    gains = [sin(pi * width * k) * exp(-(k * hz / 5900)**2) / k**damping for k in harmonics]
    cycle = [sum(g * cos(tau * k * i / TABLE)
                 for k, g in zip(harmonics, gains)) for i in range(TABLE)]
    peak = max(map(abs, cycle))
    return [v / peak for v in cycle]


def instrument(voice, pitch, length):
    wave = tone(voice, pitch)
    step = TABLE * 440 * 2**((pitch - 69) / 12) / RATE
    gate = length - min(round(0.016 * RATE), length // 14)
    attack = round(0.004 * RATE)
    release = round(0.030 * RATE)
    phase = 0
    for i in range(gate):
        amp = min(1, i / attack, (gate - i) / release)
        amp *= 0.70 + 0.30 * exp(-i / (0.066 * RATE))
        base = int(phase)
        frac = phase - base
        yield amp * (wave[base] * (1 - frac) + wave[(base+1) % TABLE] * frac)
        phase = (phase + step) % TABLE


def record(events):
    left = array('f', [0]) * FRAMES
    right = array('f', [0]) * FRAMES
    for start, length, pitch, part in events:
        # Both voices remain audible with either earbud removed.
        near, far = (left, right) if part == 1 else (right, left)
        velocity = (1.04, 0.96, 1.0, 0.96)[start // TICK % 4]
        for i, sample in enumerate(instrument(part, pitch, length), start):
            near[i] += velocity * sample * 0.86
            far[i] += velocity * sample * 0.48
    # A small stereo reflection. Fade the tail inside the last measure.
    for channel, other, delay in [(left, right, 2021), (right, left, 2489)]:
        for i in range(delay, FRAMES):
            channel[i] += 0.079 * other[i - delay]
    peak = max(max(map(abs, left)), max(map(abs, right)))
    result = array('h')
    gain = 32767 * 0.33 / peak
    for i, pair in enumerate(zip(left, right)):
        volume = gain * min(1, (FRAMES - i) / 2900)
        result.extend((round(volume * pair[0]), round(volume * pair[1])))
    if sys.byteorder != 'little':
        result.byteswap()
    return result.tobytes()


def main():
    events = score()
    samples = record(events)
    run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '2',
         '-i', 'pipe:0', '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '160k',
         '-metadata', 'title=Crab Canon', '-metadata', 'artist=Paper Programs',
         '-metadata', 'composer=Johann Sebastian Bach', str(OUT / 'track.mp3')],
        input=samples, check=True)
    data = {
        'title': 'Bach’s Crab Canon',
        'seconds': FRAMES / RATE,
        'description': 'A new electronic performance from Bach’s score. One voice plays the melody forward while the other plays it backward.',
        'source': 'J. S. Bach, The Musical Offering (1747), BWV 1079, Canon a 2 cancrizans, score p. 8',
        'url': SCORE,
        'notes': [[round(start / RATE, 6), round(length / RATE, 6), pitch, part]
                  for start, length, pitch, part in events],
    }
    (OUT / 'track.json').write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
