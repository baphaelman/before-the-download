import {M68000} from './m68k.js';
import {Rgn} from './region.js';
import {QuickDraw,Recording,P,BLACK,WHITE} from './quickdraw.js';
// A narrow Macintosh environment for unmodified applications. It loads
// the program's own resource fork, runs its 68000 code and answers the
// Toolbox and Operating System calls it makes. There is no Macintosh ROM
// or System file: every service here is an independent, approximate
// implementation, and calls outside it stop the program with a message.
export const RAM=0x100000;
export const SCREEN={base:0xfa700,row:64,width:512,height:342};
const HEAP=0x9000,MASTERS=0x6000,MASTERS_END=0x9000;
const GRAY=[0xaa,0x55,0xaa,0x55,0xaa,0x55,0xaa,0x55];
const LTGRAY=[0x88,0x22,0x88,0x22,0x88,0x22,0x88,0x22];
const DKGRAY=[0x77,0xdd,0x77,0xdd,0x77,0xdd,0x77,0xdd];
const u16=(b,p)=>(b[p]<<8)|b[p+1];
const u32=(b,p)=>((b[p]<<24)|(b[p+1]<<16)|(b[p+2]<<8)|b[p+3])>>>0;
const i16=(b,p)=>(u16(b,p)<<16)>>16;
const fourcc=n=>String.fromCharCode(n>>>24,(n>>>16)&255,(n>>>8)&255,n&255);
export const pstring=(b,p)=>String.fromCharCode(...b.subarray(p+1,p+1+b[p]));
// Resource fork reader. Returns resources by type and ID, in file order.
export function readFork(fork){
 const data=u32(fork,0),map=u32(fork,4),types=map+u16(fork,map+24),names=map+u16(fork,map+26);
 const list=[];
 for(let i=0;i<=u16(fork,types);i++){
  const at=types+2+8*i,type=String.fromCharCode(...fork.subarray(at,at+4));
  for(let j=0;j<=u16(fork,at+4);j++){
   const ref=types+u16(fork,at+6)+12*j,id=i16(fork,ref),nameAt=i16(fork,ref+2);
   const where=data+(u32(fork,ref+4)&0xffffff),size=u32(fork,where);
   list.push({type,id,attrs:fork[ref+4],name:nameAt<0?null:pstring(fork,names+nameAt),data:fork.slice(where+4,where+4+size)})
  }
 }
 return list
}
export class Stop extends Error {}
export class Macintosh {
 constructor({fork,font,seed=1,sound=null,keyboard=null,system=[],host=false}){
  this.ram=new Uint8Array(RAM);
  this.view=new DataView(this.ram.buffer);
  this.cpu=new M68000(this.ram,op=>this.trap(op));
  this.font=font;this.sound=sound;
  this.resources=fork?readFork(fork):[];
  // Desk accessories installed in the simulated System (desk.js).
  this.system=system.flatMap(f=>readFork(f).filter(r=>r.type==='DRVR'));
  this.host=host;
  this.loaded=new Map();
  this.qd=new QuickDraw(this);
  this.screenBase=SCREEN.base;
  this.ticks=0;this.lastTick=-1;this.yielded=false;this.finished=false;
  // Pixels moved by CopyBits and ScrollRect, for hosts that estimate 1986 timing.
  this.blitted=0;
  this.events=[];this.mouse=[0,0];this.button=false;this.keys=new Set();
  this.seed=seed>>>0||1;
  this.calls=new Map();
  this.unsupported=null;
  this.blocks=new Map();
  this.free=[];
  this.top=HEAP;
  this.masters=MASTERS;
  this.windows=[];
  this.menus=[];this.menuBar=[];this.menuChanged=true;
  this.dialog=null;
  this.windowProc=new Map();this.savedVis=new Map();this.activations=[];
  this.soundTick=0;this.audio=null;this.cursorLevel=0;
  if(host)this.bootHost();else this.boot()
 }
 // ---- Memory -------------------------------------------------------
 w32(a,v){this.view.setUint32(a,v>>>0)}
 w16(a,v){this.view.setUint16(a,v&0xffff)}
 r32(a){return this.view.getUint32(a)}
 r16(a){return this.view.getUint16(a)}
 s16(a){return this.view.getInt16(a)}
 alloc(size){
  size=Math.max(4,(size+3)&~3);
  const i=this.free.findIndex(f=>f.size>=size);
  let p;
  if(i>=0){
   const f=this.free[i];p=f.at;
   if(f.size-size>=16){f.at+=size;f.size-=size}else{size=f.size;this.free.splice(i,1)}
  }else{
   p=this.top;
   if(p+size>this.limit)throw new Stop('The program asked for more memory than this machine has.');
   this.top+=size
  }
  this.ram.fill(0,p,p+size);
  this.blocks.set(p,size);
  return p
 }
 release(p){
  const size=this.blocks.get(p);
  if(size===undefined)return;
  this.blocks.delete(p);this.free.push({at:p,size});
  this.free.sort((a,b)=>a.at-b.at);
  for(let i=0;i+1<this.free.length;)if(this.free[i].at+this.free[i].size===this.free[i+1].at){this.free[i].size+=this.free[i+1].size;this.free.splice(i+1,1)}else i++
 }
 newPtr(size){const p=this.alloc(size+8);this.sizes.set(p+8,size);return p+8}
 disposePtr(p){if(this.sizes.has(p)){this.sizes.delete(p);this.release(p-8)}}
 newHandle(size){
  let h=this.spareMasters.pop();
  if(h===undefined){
   h=this.masters;this.masters+=4;
   if(this.masters>MASTERS_END)throw new Stop('The program used up the master pointers.')
  }
  this.w32(h,size>=0?this.newPtr(size):0);
  this.handles.add(h);
  return h
 }
 disposeHandle(h){
  if(!this.handles.has(h))return;
  this.disposePtr(this.r32(h)&0xffffff);this.w32(h,0);this.handles.delete(h);this.spareMasters.push(h);
  for(const [k,v] of this.loaded)if(v===h)this.loaded.delete(k)
 }
 handleSize(h){return this.sizes.get(this.r32(h)&0xffffff)??0}
 setHandleSize(h,size){
  const p=this.r32(h)&0xffffff,old=this.sizes.get(p);
  if(old===undefined){this.w32(h,this.newPtr(size));return}
  if(size<=(this.blocks.get(p-8)-8)){this.sizes.set(p,size);return}
  const q=this.newPtr(size);this.ram.copyWithin(q,p,p+Math.min(old,size));
  this.disposePtr(p);this.w32(h,q)
 }
 recoverHandle(p){for(const h of this.handles)if((this.r32(h)&0xffffff)===p)return h;return 0}
 get freeBytes(){return this.limit-this.top+this.free.reduce((n,f)=>n+f.size,0)}
 // ---- Start --------------------------------------------------------
 boot(){
  this.sizes=new Map();this.handles=new Set();this.spareMasters=[];
  const code0=this.resource('CODE',0);
  if(!code0)throw new Stop('No CODE 0 resource.');
  const above=u32(code0,0),below=u32(code0,4),jtSize=u32(code0,8),jtOffset=u32(code0,12);
  this.a5=0xf0000;
  if(this.a5+above>SCREEN.base-0x100)throw new Stop('Unexpected application globals.');
  this.ram.set(code0.subarray(16,16+jtSize),this.a5+jtOffset);
  this.jumpTable=[this.a5+jtOffset,jtSize];
  const stack=this.a5-below-0x100;
  this.lowMemory(stack);
  // Returning from the main program ends in ExitToShell, as on the Mac.
  this.w16(0x5ff0,0xa9f4);
  this.cpu.a[7]=stack-4;this.w32(stack-4,0x5ff0);this.cpu.a[5]=this.a5;
  this.cpu.pc=this.a5+jtOffset+2;
  for(let i=0;i<SCREEN.row*SCREEN.height;i++)this.ram[SCREEN.base+i]=0
 }
 // Low memory the original programs read directly.
 lowMemory(stack){
  this.limit=stack-0x8000;
  this.w32(0x108,RAM);this.w32(0x10c,SCREEN.base);this.w32(0x130,this.limit);
  this.w32(0x824,SCREEN.base);this.w32(0x904,this.a5);this.w32(0x908,stack);
  this.w16(0x102,72);this.w16(0x104,72);
  this.w32(0xa02,0x00010001);this.w32(0xa06,0xffffffff);this.w32(0x31a,0x00ffffff);
  this.w32(0x2f0,32);this.w32(0x2f4,32);this.w16(0xbaa,20);
  this.ram.set(GRAY,0xa3c);
  this.w32(0x156,this.seed);
  this.w32(0x20c,(Date.UTC(1986,9,1)-Date.UTC(1904,0,1))/1000);
  this.setString(0x910,'Application')
 }
 resource(type,id){return this.resources.find(r=>r.type===type&&r.id===id)?.data}
 // A resource becomes a handle the first time it is requested.
 getResource(type,id){
  const key=type+' '+id;
  if(this.loaded.has(key))return this.loaded.get(key);
  const r=this.resources.find(r=>r.type===type&&r.id===id);
  if(!r){this.resError=-192;return 0}
  const h=this.newHandle(r.data.length);
  this.ram.set(r.data,this.r32(h));
  this.loaded.set(key,h);this.resError=0;
  return h
 }
 setString(p,s){this.ram[p]=s.length;for(let i=0;i<s.length;i++)this.ram[p+1+i]=s.charCodeAt(i)&255}
 str(p){return pstring(this.ram,p)}
 get thePort(){const g=this.r32(this.a5);return g?this.r32(g)&0xffffff:0}
 set thePort(p){this.w32(this.r32(this.a5),p)}
 globals(off){return this.r32(this.a5)+off}
 // ---- Running -------------------------------------------------------
 // Run until the program waits for time or input, or the budget ends.
 run(budget=400000){
  if(this.finished)return;
  this.yielded=false;
  this.w32(0x16a,this.ticks);
  // A running clock when the host sets one (seconds since 1904).
  if(this.clock!=null)this.w32(0x20c,this.clock+Math.floor(this.ticks/60));
  if(this.soundTicks){
   const n=Math.min(30,this.ticks-this.soundTick);this.soundTick=this.ticks;
   const samples=this.soundTicks(n);if(samples&&this.audio)this.audio(samples)
  }
  try{
   for(let i=0;i<budget&&!this.yielded&&!this.finished;i++)this.cpu.step()
  }catch(e){
   this.finished=true;
   this.error=e instanceof Stop?e.message:'The program stopped: '+e.message;
   throw e
  }
 }
 yieldNow(){this.yielded=true}
 // ---- Traps ---------------------------------------------------------
 pop16(){return this.cpu.pop16()}
 pop32(){return this.cpu.pop32()}
 popS(){return (this.cpu.pop16()<<16)>>16}
 popPoint(){const v=this.cpu.pop32();return [(v<<16)>>16,v>>16]}// [h,v]
 result(v,n=2){const sp=this.cpu.a[7];if(n===1)this.ram[sp]=v;else if(n===2)this.w16(sp,v);else this.w32(sp,v)}
 trap(op){
  const name=op&0x800?op&~0x400:0xa000|(op&0xff);
  this.calls.set(name,(this.calls.get(name)||0)+1);
  if(op&0x800&&op&0x400){/* auto-pop */const ret=this.cpu.pop32();this.toolbox(name);this.cpu.pc=ret;return}
  if(op&0x800)return this.toolbox(name);
  const save=[this.cpu.d[1],this.cpu.d[2],this.cpu.a[1],this.cpu.a[0]];
  this.os(name,op);
  this.cpu.d[1]=save[0];this.cpu.d[2]=save[1];this.cpu.a[1]=save[2];
  if(!(op&0x100)&&![0xa01e,0xa022,0xa028,0xa01a,0xa026].includes(name))this.cpu.a[0]=save[3]
 }
 missing(name){
  this.unsupported=name;
  throw new Stop('The program called Macintosh service $'+name.toString(16).toUpperCase()+', which this player does not provide.')
 }
 os(name,op){
  const c=this.cpu,d=c.d,a=c.a;
  switch(name){
   case 0xa01e:{const p=this.newPtr(d[0]);if(op&0x200)this.ram.fill(0,p,p+d[0]);a[0]=p;d[0]=0;return}
   case 0xa022:{const h=this.newHandle(d[0]);a[0]=h;d[0]=0;return}
   case 0xa01f:this.disposePtr(a[0]&0xffffff);d[0]=0;return;
   case 0xa023:this.disposeHandle(a[0]&0xffffff);d[0]=0;return;
   case 0xa025:d[0]=this.handleSize(a[0]&0xffffff);return;
   case 0xa024:this.setHandleSize(a[0]&0xffffff,d[0]);d[0]=0;return;
   case 0xa021:d[0]=this.sizes.get(a[0]&0xffffff)??0;return;
   case 0xa020:{const p=a[0]&0xffffff;if(d[0]<=this.blocks.get(p-8)-8){this.sizes.set(p,d[0]);d[0]=0}else d[0]=-108;return}
   case 0xa028:a[0]=this.recoverHandle(a[0]&0xffffff);d[0]=0;return;
   case 0xa029:case 0xa02a:case 0xa049:case 0xa04a:case 0xa036:case 0xa02d:case 0xa040:case 0xa032:case 0xa063:d[0]=0;return;
   case 0xa04c:case 0xa01c:d[0]=this.freeBytes;return;
   case 0xa01d:d[0]=this.freeBytes;a[0]=0;return;
   case 0xa01a:a[0]=0x8000;d[0]=0;return;
   case 0xa01b:d[0]=0;return;
   case 0xa02e:{
    const n=d[0],src=a[0]&0xffffff,dst=a[1]&0xffffff;
    if(src+n>RAM||dst+n>RAM)throw new Stop('BlockMove outside memory.');
    this.ram.copyWithin(dst,src,src+n);d[0]=0;return
   }
   case 0xa003:case 0xa006:case 0xa004:case 0xa005:return this.device(name,op);
   case 0xa03b:{// Delay: wait in slices without blocking the host
    const at=this.cpu.pc-2;
    if(this.delayAt!==at){this.delayAt=at;this.delayUntil=this.ticks+(a[0]|0)}
    if(this.ticks<this.delayUntil){this.cpu.pc=at;this.yieldNow();return}
    this.delayAt=-1;d[0]=this.ticks;return
   }
   case 0xa039:d[0]=0;this.ram.set(this.ram.subarray(0x20c,0x210),a[0]&0xffffff);return;
  }
  this.missing(name)
 }
 device(name,op){
  if(this.soundCall)return this.soundCall(name,op);
  this.cpu.d[0]=0
 }
 toolbox(name){
  const handler=this.handlers.get(name);
  if(!handler)this.missing(name);
  handler.call(this)
 }
}
const handlers=new Map();
Macintosh.prototype.handlers=handlers;
export function define(list){for(const [k,f] of Object.entries(list))handlers.set(Number(k),f)}
// ---- QuickDraw -----------------------------------------------------------
function initPort(mac,port){
 const bits=mac.globals(-122);
 mac.ram.copyWithin(port+P.portBits,bits,bits+14);
 mac.ram.copyWithin(port+P.portRect,bits+6,bits+14);
 const vis=mac.newHandle(10),clip=mac.newHandle(10);
 mac.qd.setRegion(vis,Rgn.rect(...mac.qd.rect(bits+6)));
 mac.qd.setRegion(clip,Rgn.rect(-32767,-32767,32767,32767));
 mac.w32(port+P.visRgn,vis);mac.w32(port+P.clipRgn,clip);
 mac.ram.set(WHITE,port+P.bkPat);mac.ram.set(BLACK,port+P.fillPat);
 mac.w32(port+P.pnLoc,0);mac.w32(port+P.pnSize,0x00010001);mac.w16(port+P.pnMode,8);
 mac.ram.set(BLACK,port+P.pnPat);mac.w16(port+P.pnVis,0);
 mac.w16(port+P.txFont,0);mac.ram[port+P.txFace]=0;mac.w16(port+P.txMode,1);mac.w16(port+P.txSize,0);
 mac.w32(port+P.spExtra,0);mac.w32(port+P.fgColor,33);mac.w32(port+P.bkColor,30);
 for(const f of [P.colrBit])mac.w16(port+f,0);
 for(const f of [P.picSave,P.rgnSave,P.polySave,P.grafProcs])mac.w32(port+f,0);
 mac.w16(port+P.patStretch,0);
 mac.thePort=port
}
export {initPort};
const rectArg=mac=>mac.qd.rect(mac.pop32()&0xffffff);
define({
 // InitGraf
 0xa86e(){
  const g=this.pop32();this.w32(this.a5,g);
  const set=(off,pat)=>this.ram.set(pat,g+off);
  set(-8,WHITE);set(-16,BLACK);set(-24,GRAY);set(-32,LTGRAY);set(-40,DKGRAY);
  const bits=g-122;
  this.w32(bits,SCREEN.base);this.w16(bits+4,SCREEN.row);this.qd.setRect(bits+6,[0,0,SCREEN.height,SCREEN.width]);
  this.w32(g-126,this.seed);this.w32(g,0)
 },
 0xa86f(){initPort(this,this.pop32()&0xffffff)},// OpenPort
 0xa86d(){initPort(this,this.pop32()&0xffffff)},// InitPort
 0xa87d(){this.pop32()},// ClosePort
 0xa873(){this.thePort=this.pop32()&0xffffff},// SetPort
 0xa874(){this.w32(this.pop32()&0xffffff,this.thePort)},// GetPort
 0xa875(){const bm=this.pop32()&0xffffff;this.ram.copyWithin(this.thePort+P.portBits,bm,bm+14)},// SetPortBits
 0xa876(){const h=this.popS(),w=this.popS(),p=this.thePort+P.portRect;const [t,l]=this.qd.rect(p);this.qd.setRect(p,[t,l,t+h,l+w])},// PortSize
 0xa878(){
  const v=this.popS(),h=this.popS(),port=this.thePort,[pt,pl]=this.qd.rect(port+P.portRect),dv=v-pt,dh=h-pl;
  for(const f of [P.bounds,P.portRect]){const [t,l,b,r]=this.qd.rect(port+f);this.qd.setRect(port+f,[t+dv,l+dh,b+dv,r+dh])}
  const vis=this.r32(port+P.visRgn);this.qd.setRegion(vis,this.qd.region(vis).offset(dv,dh))
 },// SetOrigin
 0xa879(){const h=this.pop32();this.qd.setRegion(this.r32(this.thePort+P.clipRgn),this.qd.region(h))},// SetClip
 0xa87a(){const h=this.pop32();this.qd.setRegion(h,this.qd.region(this.r32(this.thePort+P.clipRgn)))},// GetClip
 0xa87b(){const r=rectArg(this);this.qd.setRegion(this.r32(this.thePort+P.clipRgn),Rgn.rect(...r))},// ClipRect
 0xa87c(){const p=this.pop32()&0xffffff;this.ram.copyWithin(this.thePort+P.bkPat,p,p+8)},// BackPat
 0xa87e(){const src=this.pop32(),p=this.pop32()&0xffffff;const v=this.s16(p)+(src>>16),h=this.s16(p+2)+((src<<16)>>16);this.w16(p,v);this.w16(p+2,h)},// AddPt
 0xa87f(){const src=this.pop32(),p=this.pop32()&0xffffff;this.w16(p,this.s16(p)-(src>>16));this.w16(p+2,this.s16(p+2)-((src<<16)>>16))},// SubPt
 0xa880(){const v=this.pop16(),h=this.pop16(),p=this.pop32()&0xffffff;this.w16(p,v);this.w16(p+2,h)},// SetPt
 0xa881(){const a=this.pop32(),b=this.pop32();this.result(a===b?1:0,1)},// EqualPt
 0xa870(){this.localGlobal(1)},// LocalToGlobal
 0xa871(){this.localGlobal(-1)},// GlobalToLocal
 0xa883(){const c=this.pop16();this.qd.text(String.fromCharCode(c&255))},// DrawChar
 0xa884(){this.qd.text(this.str(this.pop32()&0xffffff))},// DrawString
 0xa885(){const n=this.popS(),first=this.popS(),p=this.pop32()&0xffffff,t=String.fromCharCode(...this.ram.subarray(p+first,p+first+Math.max(0,n)));this.qd.text(t);this.onText?.(t)},// DrawText
 0xa886(){const n=this.popS(),first=this.popS(),p=this.pop32()&0xffffff;this.result(this.qd.width(String.fromCharCode(...this.ram.subarray(p+first,p+first+Math.max(0,n)))))},// TextWidth
 0xa88c(){this.result(this.qd.width(this.str(this.pop32()&0xffffff)))},// StringWidth
 0xa88d(){this.result(this.qd.width(String.fromCharCode(this.pop16()&255)))},// CharWidth
 0xa887(){this.w16(this.thePort+P.txFont,this.pop16())},// TextFont
 0xa888(){this.ram[this.thePort+P.txFace]=this.pop16()&255},// TextFace
 0xa889(){this.w16(this.thePort+P.txMode,this.pop16())},// TextMode
 0xa88a(){this.w16(this.thePort+P.txSize,this.pop16())},// TextSize
 0xa88e(){this.w32(this.thePort+P.spExtra,this.pop32())},// SpaceExtra
 0xa88b(){// GetFontInfo
  const p=this.pop32()&0xffffff,q=this.qd.portInfo(),m=this.font.metrics(q.txFont,q.txSize||12,q.txFace);
  this.w16(p,m.ascent);this.w16(p+2,m.descent);this.w16(p+4,m.widMax);this.w16(p+6,m.leading)
 },
 0xa893(){const v=this.popS(),h=this.popS();this.w16(this.thePort+P.pnLoc,v);this.w16(this.thePort+P.pnLoc+2,h)},// MoveTo
 0xa894(){const dv=this.popS(),dh=this.popS(),p=this.thePort+P.pnLoc;this.w16(p,this.s16(p)+dv);this.w16(p+2,this.s16(p+2)+dh)},// Move
 0xa891(){const v=this.popS(),h=this.popS(),p=this.thePort+P.pnLoc,from=[this.s16(p+2),this.s16(p)];this.qd.line(from,[h,v]);this.w16(p,v);this.w16(p+2,h)},// LineTo
 0xa892(){const dv=this.popS(),dh=this.popS(),p=this.thePort+P.pnLoc,from=[this.s16(p+2),this.s16(p)],to=[from[0]+dh,from[1]+dv];this.qd.line(from,to);this.w16(p,to[1]);this.w16(p+2,to[0])},// Line
 0xa896(){const p=this.thePort+P.pnVis;this.w16(p,this.s16(p)-1)},// HidePen
 0xa897(){const p=this.thePort+P.pnVis;this.w16(p,this.s16(p)+1)},// ShowPen
 0xa898(){const p=this.pop32()&0xffffff;this.ram.copyWithin(p,this.thePort+P.pnLoc,this.thePort+P.pnLoc+18)},// GetPenState
 0xa899(){const p=this.pop32()&0xffffff;this.ram.copyWithin(this.thePort+P.pnLoc,p,p+18)},// SetPenState
 0xa89a(){const p=this.pop32()&0xffffff;this.w32(p,this.r32(this.thePort+P.pnLoc))},// GetPen
 0xa89b(){const v=this.pop16(),h=this.pop16();this.w16(this.thePort+P.pnSize,v);this.w16(this.thePort+P.pnSize+2,h)},// PenSize
 0xa89c(){this.w16(this.thePort+P.pnMode,this.pop16())},// PenMode
 0xa89d(){const p=this.pop32()&0xffffff;this.ram.copyWithin(this.thePort+P.pnPat,p,p+8)},// PenPat
 0xa89e(){const p=this.thePort;this.w32(p+P.pnSize,0x00010001);this.w16(p+P.pnMode,8);this.ram.set(BLACK,p+P.pnPat)},// PenNormal
 0xa8a1(){this.qd.rectVerb('frame',rectArg(this))},
 0xa8a2(){this.qd.rectVerb('paint',rectArg(this))},
 0xa8a3(){this.qd.rectVerb('erase',rectArg(this))},
 0xa8a4(){this.qd.rectVerb('invert',rectArg(this))},
 0xa8a5(){const pat=this.qd.pattern(this.pop32()&0xffffff);this.qd.rectVerb('fill',rectArg(this),pat)},
 0xa8b7(){this.qd.ovalVerb('frame',rectArg(this))},
 0xa8b8(){this.qd.ovalVerb('paint',rectArg(this))},
 0xa8b9(){this.qd.ovalVerb('erase',rectArg(this))},
 0xa8ba(){this.qd.ovalVerb('invert',rectArg(this))},
 0xa8bb(){const pat=this.qd.pattern(this.pop32()&0xffffff);this.qd.ovalVerb('fill',rectArg(this),pat)},
 0xa8b0(){const oh=this.popS(),ow=this.popS();this.qd.roundVerb('frame',rectArg(this),ow,oh)},
 0xa8b1(){const oh=this.popS(),ow=this.popS();this.qd.roundVerb('paint',rectArg(this),ow,oh)},
 0xa8b2(){const oh=this.popS(),ow=this.popS();this.qd.roundVerb('erase',rectArg(this),ow,oh)},
 0xa8b3(){const oh=this.popS(),ow=this.popS();this.qd.roundVerb('invert',rectArg(this),ow,oh)},
 0xa8b4(){const pat=this.qd.pattern(this.pop32()&0xffffff),oh=this.popS(),ow=this.popS();this.qd.roundVerb('fill',rectArg(this),ow,oh,pat)},
 0xa8d2(){this.qd.rgnVerb('frame',this.qd.region(this.pop32()))},
 0xa8d3(){this.qd.rgnVerb('paint',this.qd.region(this.pop32()))},
 0xa8d4(){this.qd.rgnVerb('erase',this.qd.region(this.pop32()))},
 0xa8d5(){this.qd.rgnVerb('invert',this.qd.region(this.pop32()))},
 0xa8d6(){const pat=this.qd.pattern(this.pop32()&0xffffff);this.qd.rgnVerb('fill',this.qd.region(this.pop32()),pat)},
 // Rectangles
 0xa8a7(){const b=this.popS(),r=this.popS(),t=this.popS(),l=this.popS(),p=this.pop32()&0xffffff;this.qd.setRect(p,[t,l,b,r])},// SetRect
 0xa8a8(){const dv=this.popS(),dh=this.popS(),p=this.pop32()&0xffffff,[t,l,b,r]=this.qd.rect(p);this.qd.setRect(p,[t+dv,l+dh,b+dv,r+dh])},// OffsetRect
 0xa8a9(){const dv=this.popS(),dh=this.popS(),p=this.pop32()&0xffffff,[t,l,b,r]=this.qd.rect(p);this.qd.setRect(p,[t+dv,l+dh,b-dv,r-dh])},// InsetRect
 0xa8aa(){// SectRect
  const dst=this.pop32()&0xffffff,b=rectArg(this),a=rectArg(this);
  const r=[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];
  const ok=r[2]>r[0]&&r[3]>r[1];this.qd.setRect(dst,ok?r:[0,0,0,0]);this.result(ok?1:0,1)
 },
 0xa8ab(){const dst=this.pop32()&0xffffff,b=rectArg(this),a=rectArg(this);this.qd.setRect(dst,[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])])},// UnionRect
 0xa8ac(){const dst=this.pop32()&0xffffff,[h2,v2]=this.popPoint(),[h1,v1]=this.popPoint();this.qd.setRect(dst,[Math.min(v1,v2),Math.min(h1,h2),Math.max(v1,v2),Math.max(h1,h2)])},// Pt2Rect
 0xa8ad(){const [t,l,b,r]=rectArg(this),[h,v]=this.popPoint();this.result(v>=t&&v<b&&h>=l&&h<r?1:0,1)},// PtInRect
 0xa8ae(){const [t,l,b,r]=rectArg(this);this.result(b<=t||r<=l?1:0,1)},// EmptyRect
 0xa8a6(){const b=rectArg(this),a=rectArg(this);this.result(a.every((v,i)=>v===b[i])?1:0,1)},// EqualRect
 // Regions
 0xa8d8(){const h=this.newHandle(10);this.qd.setRegion(h,new Rgn());this.result(h,4)},// NewRgn
 0xa8d9(){const h=this.pop32()&0xffffff;this.qd.cache.delete(h);this.disposeHandle(h)},// DisposeRgn
 0xa8da(){this.qd.recording=new Recording();const p=this.thePort+P.pnVis;this.w16(p,this.s16(p)-1)},// OpenRgn
 0xa8db(){const h=this.pop32()&0xffffff,rec=this.qd.recording;this.qd.recording=null;const p=this.thePort+P.pnVis;this.w16(p,this.s16(p)+1);this.qd.setRegion(h,rec?rec.result():new Rgn())},// CloseRgn
 0xa8dc(){const dst=this.pop32()&0xffffff,src=this.pop32()&0xffffff;this.qd.setRegion(dst,this.qd.region(src))},// CopyRgn
 0xa8dd(){this.qd.setRegion(this.pop32()&0xffffff,new Rgn())},// SetEmptyRgn
 0xa8de(){const b=this.popS(),r=this.popS(),t=this.popS(),l=this.popS();this.qd.setRegion(this.pop32()&0xffffff,Rgn.rect(t,l,b,r))},// SetRectRgn
 0xa8df(){const r=rectArg(this);this.qd.setRegion(this.pop32()&0xffffff,Rgn.rect(...r))},// RectRgn
 0xa8e0(){const dv=this.popS(),dh=this.popS(),h=this.pop32()&0xffffff;this.qd.setRegion(h,this.qd.region(h).offset(dv,dh))},// OffsetRgn
 0xa8e1(){const dv=this.popS(),dh=this.popS(),h=this.pop32()&0xffffff;this.qd.setRegion(h,this.qd.region(h).inset(dv,dh))},// InsetRgn
 0xa8e2(){this.result(this.qd.region(this.pop32()&0xffffff).empty?1:0,1)},// EmptyRgn
 0xa8e3(){const b=this.qd.region(this.pop32()),a=this.qd.region(this.pop32());const x=Rgn.combine(a,b,'xor');this.result(x.empty?1:0,1)},// EqualRgn
 0xa8e4(){this.rgnOp('and')},0xa8e5(){this.rgnOp('or')},0xa8e6(){this.rgnOp('diff')},0xa8e7(){this.rgnOp('xor')},
 0xa8e8(){const rgn=this.qd.region(this.pop32()&0xffffff),[h,v]=this.popPoint();this.result(rgn.has(v,h)?1:0,1)},// PtInRgn
 0xa8e9(){const rgn=this.qd.region(this.pop32()&0xffffff),r=rectArg(this);this.result(Rgn.combine(rgn,Rgn.rect(...r),'and').empty?0:1,1)},// RectInRgn
 // Bits
 0xa8ec(){// CopyBits
  const mask=this.pop32()&0xffffff,mode=this.pop16(),dst=rectArg(this),src=rectArg(this);
  const dstBm=this.qd.bitmap(this.pop32()&0xffffff),srcBm=this.qd.bitmap(this.pop32()&0xffffff);
  this.qd.copyBits(srcBm,dstBm,src,dst,mode,mask?this.qd.region(mask):null);
  this.blitted+=Math.max(0,dst[2]-dst[0])*Math.max(0,dst[3]-dst[1])
 },
 0xa8ef(){// ScrollRect
  const upd=this.pop32()&0xffffff,dv=this.popS(),dh=this.popS(),r=rectArg(this);
  const port=this.thePort,bm=this.qd.bitmap(port+P.portBits);
  const [t,l,b,rr]=r;
  this.blitted+=Math.max(0,b-t)*Math.max(0,rr-l);
  this.qd.copyBits(bm,bm,[t,l,b,rr],[t+dv,l+dh,b+dv,rr+dh],0,Rgn.rect(...r));
  const moved=Rgn.rect(t+dv,l+dh,b+dv,rr+dh),gap=Rgn.combine(Rgn.rect(...r),moved,'diff');
  this.qd.paint(gap,this.qd.pattern(port+P.bkPat),8);
  if(upd)this.qd.setRegion(upd,gap)
 },
 // Patterns, utilities and arithmetic
 0xa866(){const s=this.str(this.pop32()&0xffffff),p=this.pop32()&0xffffff;for(let i=0;i+1<s.length+1;i+=2)this.ram[p+i/2]=parseInt(s.slice(i,i+2),16)||0},// StuffHex
 0xa861(){// Random (QuickDraw's Park-Miller generator)
  const g=this.globals(-126),s=Math.max(1,this.r32(g)&0x7fffffff);
  const n=Number(BigInt(s)*16807n%2147483647n);this.w32(g,n);
  let v=n&0xffff;if(v===0x8000)v=0;this.result(v)
 },
 0xa858(){this.result((this.pop32()&this.pop32())>>>0,4)},// BitAnd
 0xa859(){this.result((this.pop32()^this.pop32())>>>0,4)},// BitXor
 0xa85a(){this.result((~this.pop32())>>>0,4)},// BitNot
 0xa85b(){this.result((this.pop32()|this.pop32())>>>0,4)},// BitOr
 0xa85c(){const n=this.popS(),v=this.pop32();this.result((n>=0?v<<(n&31):v>>>((-n)&31))>>>0,4)},// BitShift
 0xa85d(){const n=this.pop32(),p=this.pop32()&0xffffff;this.result((this.ram[p+(n>>3)]&(128>>(n&7)))?1:0,1)},// BitTst
 0xa85e(){const n=this.pop32(),p=this.pop32()&0xffffff;this.ram[p+(n>>3)]|=128>>(n&7)},// BitSet
 0xa85f(){const n=this.pop32(),p=this.pop32()&0xffffff;this.ram[p+(n>>3)]&=~(128>>(n&7))},// BitClr
 0xa86a(){this.result(this.pop32()>>>16)},// HiWord
 0xa86b(){this.result(this.pop32()&0xffff)},// LoWord
 0xa867(){// LongMul
  const p=this.pop32()&0xffffff,b=BigInt.asIntN(32,BigInt(this.pop32())),a=BigInt.asIntN(32,BigInt(this.pop32()));
  const r=BigInt.asUintN(64,a*b);this.w32(p,Number(r>>32n));this.w32(p+4,Number(r&0xffffffffn))
 },
 0xa868(){// FixMul
  const b=BigInt.asIntN(32,BigInt(this.pop32())),a=BigInt.asIntN(32,BigInt(this.pop32()));
  this.result(Number(BigInt.asUintN(32,(a*b)>>16n)),4)
 },
 0xa869(){// FixRatio
  const d=this.popS(),n=this.popS();
  this.result(d===0?(n<0?0x80000000:0x7fffffff):Math.trunc(n*65536/d)>>>0,4)
 },
 0xa86c(){const v=this.pop32()|0;this.result(Math.round(v/65536)&0xffff)},// FixRound
 // Cursor
 // The cursor level decides whether the host shows a pointer.
 0xa850(){this.cursorLevel=0},0xa851(){this.pop32()},0xa852(){this.cursorLevel--},0xa853(){if(this.cursorLevel<0)this.cursorLevel++},0xa856(){},// InitCursor, SetCursor, Hide, Show, Obscure
 0xa855(){this.pop32();this.pop32()},// ShieldCursor
 // Fonts
 0xa8fe(){},// InitFonts
 0xa900(){const p=this.pop32()&0xffffff,name=this.str(this.pop32()&0xffffff);this.w16(p,{Chicago:0,Geneva:3,'New York':2,Monaco:4}[name]??1)},// GetFNum
 // Events and time
 0xa975(){// TickCount
  this.result(this.ticks,4);
  if(this.ticks===this.lastTick)this.yieldNow();
  this.lastTick=this.ticks
 },
 0xa974(){this.result(this.button?1:0,1);this.pollCount=(this.pollCount||0)+1;if(this.pollCount>200){this.pollCount=0;this.yieldNow()}},// Button
 0xa973(){this.result(this.button?1:0,1);this.yieldNow()},// StillDown
 0xa977(){this.result(this.button?1:0,1);this.yieldNow()},// WaitMouseUp
 0xa972(){const p=this.pop32()&0xffffff,[h,v]=this.toLocal(this.mouse);this.w16(p,v);this.w16(p+2,h)},// GetMouse
 0xa976(){// GetKeys
  const p=this.pop32()&0xffffff;this.ram.fill(0,p,p+16);
  for(const k of this.keys)this.ram[p+(k>>3)]|=1<<(k&7)
 },
 0xa970(){this.nextEvent(true)},// GetNextEvent
 0xa971(){this.nextEvent(false)},// EventAvail
 0xa9f4(){this.finished=true;this.yieldNow()},// ExitToShell
 0xa9c8(){this.pop16();this.beeps=(this.beeps||0)+1;this.sound?.beep?.()},// SysBeep
 // Resources
 0xa99c(){const t=fourcc(this.pop32());this.result(this.resources.filter(r=>r.type===t).length)},// CountResources
 0xa99d(){const i=this.popS(),t=fourcc(this.pop32()),r=this.resources.filter(r=>r.type===t)[i-1];this.result(r?this.getResource(t,r.id):0,4);if(!r)this.resError=-192},// GetIndResource
 0xa9a0(){const id=this.popS(),t=fourcc(this.pop32());this.result(this.getResource(t,id),4)},// GetResource
 0xa9a5(){const h=this.pop32()&0xffffff;this.result(this.handleSize(h),4)},// SizeRsrc
 0xa9af(){this.result(this.resError||0)},// ResError
 0xa9a3(){this.pop32()},// ReleaseResource (kept loaded)
 0xa9a2(){this.pop32()},// LoadResource
 0xa992(){const h=this.pop32()&0xffffff;for(const [k,v] of this.loaded)if(v===h)this.loaded.delete(k)},// DetachResource
 0xa9b8(){this.result(this.getResource('PAT ',this.popS()),4)},// GetPattern
 0xa9b9(){const id=this.popS();this.result(this.getResource('CURS',id),4)},// GetCursor
 0xa9ba(){this.result(this.getResource('STR ',this.popS()),4)},// GetString
 0xa9bb(){this.result(this.getResource('ICON',this.popS()),4)},// GetIcon
 0xa9bc(){this.result(this.getResource('PICT',this.popS()),4)},// GetPicture
 // Segment loader
 0xa9f0(){// LoadSeg
  const seg=this.pop16(),entry=this.cpu.pc-8;
  const code=this.resource('CODE',seg);
  if(!code)throw new Stop('Missing CODE '+seg);
  const h=this.getResource('CODE',seg),base=this.r32(h)+4;
  const [jt,size]=this.jumpTable;
  for(let p=jt;p<jt+size;p+=8){
   if(this.r16(p+2)===0x3f3c&&this.r16(p+4)===seg&&this.r16(p+6)===0xa9f0){
    const off=this.r16(p);this.w16(p,seg);this.w16(p+2,0x4ef9);this.w32(p+4,base+off)
   }
  }
  this.cpu.pc=entry+2
 },
 0xa9f1(){this.pop32()},// UnloadSeg
 0xa9f5(){const h=this.pop32()&0xffffff,ref=this.pop32()&0xffffff,name=this.pop32()&0xffffff;this.setString(name,'Application');this.w16(ref,1);this.w32(h,0)},// GetAppParms
 0xa9f6(){}
});
Object.assign(Macintosh.prototype,{
 rgnOp(op){
  const dst=this.pop32()&0xffffff,b=this.qd.region(this.pop32()&0xffffff),a=this.qd.region(this.pop32()&0xffffff);
  this.qd.setRegion(dst,Rgn.combine(a,b,op))
 },
 localGlobal(sign){
  const p=this.pop32()&0xffffff,[t,l]=this.qd.rect(this.thePort+P.bounds);
  this.w16(p,this.s16(p)-sign*t);this.w16(p+2,this.s16(p+2)-sign*l)
 },
 toLocal([h,v]){const [t,l]=this.qd.rect(this.thePort+P.bounds);return [h+l,v+t]},
 // Events: keyboard and mouse from the host, update and activate events
 // from the Window Manager, null events otherwise.
 post(e){if(this.events.length<64)this.events.push(e)},
 nextEvent(remove){
  const p=this.pop32()&0xffffff,mask=this.pop16();
  let e=null;
  const i=this.events.findIndex(e=>mask&(1<<e.what));
  if(i>=0){e=this.events[i];if(remove)this.events.splice(i,1)}
  else e=this.pendingUpdate?.(mask,remove)||null;
  const what=e?e.what:0;
  if(remove&&e?.menu)this.lastMenu=e.menu;
  this.w16(p,what);this.w32(p+2,e?.message||0);this.w32(p+6,this.ticks);
  const where=e?.where||this.mouse;this.w16(p+10,where[1]);this.w16(p+12,where[0]);
  this.w16(p+14,(e?.modifiers||0)|(this.button?0:0x80));
  this.result(what?1:0,1);
  if(!what){this.nulls=(this.nulls||0)+1;if(this.nulls>=2){this.nulls=0;this.yieldNow()}}
 }
});
