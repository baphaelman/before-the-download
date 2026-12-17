"""Draw a working strip of our own Paper Pennants BASIC program."""
from pathlib import Path
from subprocess import check_output
import sys, json, hashlib
root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'reader'))
from paperreader.vendor.softstrip import image,format
source="import{pennantExample}from './src/interpreter/example.js';process.stdout.write(pennantExample())"
program=check_output(['node','--input-type=module','-e',source],cwd=root)
packet,=format.build([format.File('PENNANTS',program,os_filetype=2)],'PENNAN',1200,os_type=16)
geo=image.Geometry(nibbles=5,cell_px=7,row_px=18,margin_px=15)
page=geo.render(packet)
assert format.parse([image.read(page)[0]])[1][0].data==program
page.save(root/'assets/pennants.png',dpi=(geo.dpi,geo.dpi))
print(len(program),page.size,hashlib.sha256(program).hexdigest())
