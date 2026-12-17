"""Draw new Softstrip PNGs exclusively from the three shareable archive files.

Run this script with the reader's dependencies installed. The archive is the
only program input. The public reader re-decodes each PNG and validates the
complete file. Measurements and hashes refer to the archived strip payloads.
The image includes sync and data, never magazine artwork or scan pixels.
"""
import argparse
from base64 import b64decode
from hashlib import sha256
import json
import math
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--project', type=Path, help='Root of the Paper Programs repository')
parser.add_argument('--out', type=Path, default=here, help='Output directory')
args = parser.parse_args()
if args.project:
    project = args.project
else:
    project = next(p for p in [Path.cwd(), here, *here.parents] if (p/'reader/paperreader/vendor/softstrip').is_dir())
sys.path.insert(0, str(project/'reader'))
from paperreader.vendor.softstrip import image as optics, format as layout
from PIL import Image

def sha(data):
    return sha256(data).hexdigest()

# Recovered packet digests, before re-rendering. The July and August
# printings gave the same Red to Blue packet, not just the same file.
profiles = {
    'red2blue': dict(
        name='RED2BLUE.COM', tag='RED2BL', system=0x14, execute=False, capacity=599,
        n=7, code=96, sync=9, dpi=1200, cell=11, row=18,
        label='Reconstructed strip',
        caption='This drawing reproduces the program strip from BYTE. Both 1986 printings gave the same 599 bytes, including the header. A separate instruction strip is omitted.',
        checks=['c602432d971a2d3720d616a266eea3e88519caa63d30dd0044a68f9a9142e241']),
    'switch': dict(
        name='switch', tag='SWITCH', system=0x15, execute=False, capacity=1960,
        n=9, code=126, sync=6, dpi=1219, cell=9, row=24,
        label='New encoding',
        caption='The two magazine strips also contained a separate manual. We encoded Switch alone, so the second strip here is much shorter. The recovered program is unchanged.',
        checks=[]),
    'masterguess': dict(
        name='MSTGUESS', tag='MSTGUE', system=0x15, execute=True, capacity=2520,
        n=9, code=66, sync=13, dpi=1164, cell=9, row=12,
        label='Reconstructed strips',
        caption='These drawings reproduce six strips printed over two pages of Nibble Mac. All six match the recovered data, including the headers. The last strip is shown upright for reading.',
        checks=['d14d847da890fa04c4036d955a0c18165fb1f8c0dbdc64df8b1a635350ba6191',
                '9e38c28667f5773ff1093f6934e3486c39e0a6eef7ab1fcce82ba4b79ecc4e33',
                'f1ca9504e2d6483dc46e6c9b4821e5e5551418d5befbc1a3dd26411df60e6c2d',
                'b3787cebb8a98eea1292254b9993f6b7d5fe6660d2d90240fef072f0f00f43ff',
                '813b1adfc719adb64a7ba35a7c409660fc74fe601d92496b59596c379e6f0220',
                '6723e7dcc2eb6a7b4def3f9f3795c8fe2f04439ce9f31fe05bcd4719e52509f3'])
}

def make(key, p):
    archive = json.loads((project/'archive'/(key+'.json')).read_text())
    data = b64decode(archive['data'], validate=True)
    assert sha(data) == archive['sha256']
    f = layout.File(name=p['name'], data=data, execute=p['execute'])
    packets = layout.build([f], p['tag'], p['capacity'], os_type=p['system'])
    if p['checks']:
        assert [sha(x) for x in packets] == p['checks'], 'Mismatch with original packet hashes'
    geo = optics.Geometry(nibbles=p['n'], dpi=p['dpi'], cell_px=p['cell'], row_px=p['row'], margin_px=24)
    assert geo.code == p['code'] and 15.7 < geo.width_mm < 17
    # Preserve the observed number of rows on the original synchronization band.
    geo.vsync_rows = p['sync']
    descriptions, decoded = [], []
    for i, packet in enumerate(packets, 1):
        rows = math.ceil(len(packet)*2 / geo.n)
        assert geo.data_rows(len(packet)) == rows and geo.length_mm(len(packet)) <= optics.READER_MAX_MM
        # Complete the final row with zeros, outside the recorded length.
        # Both Red to Blue copies and the final MasterGuess strip do this.
        padding, remainder = divmod(rows * geo.n - len(packet)*2, 2)
        assert remainder == 0
        image = geo.render(packet + bytes(padding))
        file = f'{key}-{i}.png'
        path = args.out/file
        image.save(path, dpi=(p['dpi'],p['dpi']), optimize=True)
        with Image.open(path) as test:
            recovered, meta = optics.read(test)
        assert meta['nibbles'] == p['n']
        assert meta['vsync_code'] == p['code'] and meta['vsync_rows'] == p['sync']
        assert meta['rows'] >= rows + p['sync'] and not meta['fixed_rows']
        recovered = recovered[:5+int.from_bytes(recovered[3:5], 'little')]
        assert recovered == packet
        decoded.append(recovered)
        descriptions.append(dict(file=file,sequence=i,width=image.width,height=image.height,rows=rows,
            packetBytes=len(packet),packetSHA256=sha(packet),sha256=sha(path.read_bytes())))
    system, files, parts = layout.parse(decoded)
    assert system == p['system'] and files == [f]
    assert [x.seq for x in parts] == list(range(1,len(parts)+1))
    print(key, len(decoded), 'strip(s) verified', len(data), 'file bytes')
    return dict(label=p['label'],caption=p['caption'],bytes=len(data),source=archive['source'],
                fileSHA256=sha(data),matchesOriginalPackets=bool(p['checks']),
                grid=dict(nibbles=p['n'],cell=p['cell'],row=p['row'],syncRows=p['sync'],
                          heightCode=p['code'],headerHeight=geo.hsync_px,margin=geo.margin,dpi=p['dpi']),
                strips=descriptions)

args.out.mkdir(parents=True, exist_ok=True)
result = {key:make(key, profile) for key,profile in profiles.items()}
(args.out/'manifest.json').write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n')
