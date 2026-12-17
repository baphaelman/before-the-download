"""Assemble a new 6502 program and put the executable bytes on a Cauzin Softstrip.
The web reader uses only the resulting image and its calibration. No compiled
game logic or second copy of this binary is placed in the website's runtime.
"""
import sys, hashlib, json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'reader'/'paperreader'/'vendor'))
from softstrip import image as im
from softstrip.format import build, File, parse

# Memory at zero page. Positions are in pixels on a 240 x 160 display.
STATE,X,STAR,Y,POINTS,MISSED,SEED,SIGNAL,TARGET=range(9)
BASE=0x600
data=bytearray()
labels={}
relocations=[]
def place(name):
    assert name not in labels
    labels[name]=len(data)
def emit(*b):data.extend(b)
def branch(op,dest):
    relocations.append((len(data)+1,dest))
    emit(op,0)
def jump(dest):
    relocations.append((len(data)+1,dest))
    emit(0x4c,0,0)
def assign(zp,value):emit(0xa9,value,0x85,zp)
# Called once per simulation tick. The host changes only the desired X coordinate.
emit(0xa5,STATE)
branch(0xd0,'move')
assign(STATE,1)
assign(X,120)
assign(STAR,117)
assign(Y,6)
jump('done')
place('move')
assign(SIGNAL,0)
emit(0xa5,TARGET,0x38,0xe5,X)             # delta = target - current position
branch(0x90,'left')
emit(0xc9,6)
branch(0x90,'snap')
emit(0xa5,X,0x18,0x69,5)
jump('set')
place('left')
emit(0xc9,251)
branch(0xb0,'snap')
emit(0xa5,X,0x38,0xe9,5)
jump('set')
place('snap')
emit(0xa5,TARGET)
place('set')
emit(0x85,X)
# Every third successful catch increases the speed.
emit(0xa5,POINTS,0xc9,3)
branch(0x90,'fall')
emit(0xe6,Y,0xc9,6)
branch(0x90,'fall')
emit(0xe6,Y)
place('fall')
emit(0xe6,Y,0xe6,Y,0xa5,Y,0xc9,135)
branch(0x90,'done')
# Unsigned range test for |star - ship| <= 14.
emit(0xa5,STAR,0x38,0xe5,X,0x18,0x69,14,0xc9,29)
branch(0xb0,'miss')
emit(0xe6,POINTS)
assign(SIGNAL,1)
emit(0xa5,POINTS,0xc9,8)
branch(0x90,'spawn')
assign(STATE,2)
jump('done')
place('miss')
emit(0xe6,MISSED)
assign(SIGNAL,2)
emit(0xa5,MISSED,0xc9,3)
branch(0x90,'spawn')
assign(STATE,3)
jump('done')
place('spawn')
# Eight-bit linear-feedback shift register, polynomial 0xb8.
emit(0xa5,SEED,0x4a)
branch(0x90,'store')
emit(0x49,0xb8)
place('store')
emit(0x85,SEED,0xc9,16)
branch(0x90,'spawn')
emit(0xc9,224)
branch(0xb0,'spawn')
emit(0x85,STAR)
assign(Y,6)
place('done')
emit(0x00)
for ptr,dest in relocations:
    if data[ptr-1]==0x4c:
        data[ptr:ptr+2]=(BASE+labels[dest]).to_bytes(2,'little')
    else:
        offset=labels[dest]-ptr-1
        assert -128<=offset<=127
        data[ptr]=offset&255
assert len(data)<256
geo=im.Geometry(nibbles=4,cell_px=8,row_px=18,margin_px=15)
payload,=build([File('STARCATCH',bytes(data))],'CATCH1',1000)
img=geo.render(payload)
path=root/'assets'/'star-catch.png'
img.save(path,dpi=(600,600))
found=im.read(img)[0]
assert parse([found])[1][0].data==bytes(data)
cfg=dict(bytes=len(data),entry=BASE,width=img.width,height=img.height,hash=hashlib.sha256(data).hexdigest(),start=geo.margin+geo.hsync_px+geo.row_px*geo.vsync_rows,margin=geo.margin,row=geo.row_px,step=geo.cell_px,rows=geo.data_rows(len(payload)))
(root/'src'/'arcade'/'layout.json').write_text(json.dumps(cfg,indent=2)+'\n')
print(cfg)
