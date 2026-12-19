import {define,Macintosh,SCREEN,Stop,pstring} from './toolbox.js';
import {Rgn} from './region.js';
import {P,BLACK,WHITE} from './quickdraw.js';
import {W,BAR} from './windows.js';
import './managers.js';
// Desk Manager and the driver calls of desk accessories, written for the
// three accessories printed in Nibble Mac, May/June 1986 (World Clock,
// Push and Explorer). A desk accessory is a driver (DRVR resource) that
// lived in the System file and opened from the Apple menu of whatever
// application was running. Here the accessories sit in a simulated
// System of their own; nothing of Apple's System file is included.
//
// The 68000 code of an accessory is called the way the Device Manager
// called it: A0 holds a parameter block, A1 the device control entry,
// and the routine returns by RTS or through JIODone. The call runs on
// the guest CPU and may take many host frames; the caller's registers
// come back when it returns.
const RET=0x5fe0,HOSTRET=0x5fe4,IDLE=0x5fe8,WAIT=0x5fec,TRAMP=0x5f00;
const DCE={driver:0,flags:4,position:16,storage:20,refNum:24,curTicks:26,window:30,delay:34,eMask:36,menu:38,size:40};
export const ACC={event:64,run:65,cursor:66,menu:67,undo:68,cut:70,copy:71,paste:72,clear:73};
const fourcc=n=>String.fromCharCode(n>>>24,(n>>>16)&255,(n>>>8)&255,n&255);
// Display name of a desk accessory: the resource name without its
// leading NUL, as AddResMenu put it in the Apple menu.
const shown=name=>name.replace(/^\0/,'');
Object.assign(Macintosh.prototype,{
 // ---- Calling guest code from the Toolbox -------------------------------
 guestCall(addr,{a0,a1,d0,push=[]},then){
  const c=this.cpu;
  (this.frames??=[]).push({d:c.d.slice(),a:c.a.slice(),pc:c.pc,ccr:c.ccr,then});
  for(const [size,v] of push)size===4?c.push32(v):c.push16(v);
  c.push32(RET);
  if(a0!=null)c.a[0]=a0;if(a1!=null)c.a[1]=a1;if(d0!=null)c.d[0]=d0;
  c.pc=addr
 },
 guestReturn(){
  const f=this.frames?.pop();
  if(!f)throw new Stop('Unexpected return to the system.');
  const c=this.cpu,d0=c.d[0];
  c.d.set(f.d);c.a.set(f.a);c.pc=f.pc;c.ccr=f.ccr;
  f.then?.(d0)
 },
 // Continue after the next tick, keeping the caller's registers.
 afterTick(then){
  const c=this.cpu;
  (this.waits??=[]).push({d:c.d.slice(),a:c.a.slice(),pc:c.pc,ccr:c.ccr,tick:this.ticks,then});
  c.pc=WAIT
 },
 waitStep(){
  const w=this.waits[this.waits.length-1];
  if(this.ticks===w.tick){this.cpu.pc-=2;this.yieldNow();return}
  this.waits.pop();
  const c=this.cpu;c.d.set(w.d);c.a.set(w.a);c.pc=w.pc;c.ccr=w.ccr;
  w.then()
 },
 chain(steps,done){
  const next=()=>{const f=steps.shift();if(f)f(next);else done?.()};
  next()
 },
 // ---- Drivers -------------------------------------------------------------
 accessoryNamed(name){return this.system.find(r=>shown(r.name||'')===shown(name))},
 openRecord(match){return (this.open??=[]).find(match)},
 accessoryWindow(w){return w?this.openRecord(o=>this.r32(o.dce+DCE.window)===w):null},
 // which: 0 open, 1 prime, 2 control, 3 status, 4 close.
 driverCall(rec,which,csCode,param,then){
  const base=this.r32(rec.handle)&0xffffff,off=this.r16(base+8+2*which);
  const pb=this.newPtr(50);
  this.w16(pb+24,rec.refNum);this.w16(pb+26,csCode);
  if(Array.isArray(param)){this.w16(pb+28,param[0]);this.w16(pb+30,param[1])}else if(param!=null)this.w32(pb+28,param);
  rec.busy=(rec.busy||0)+1;
  this.guestCall(base+off,{a0:pb,a1:rec.dce},d0=>{rec.busy--;this.disposePtr(pb);then?.(d0)})
 },
 openAccessory(name,then){
  const r=this.accessoryNamed(name);
  if(!r){then?.(0);return}
  const refNum=-(r.id+1),found=this.openRecord(o=>o.refNum===refNum);
  if(found){const w=this.r32(found.dce+DCE.window);if(w)this.selectWin(w);then?.(refNum);return}
  const handle=this.newHandle(r.data.length),base=this.r32(handle);
  this.ram.set(r.data,base);
  const dce=this.newPtr(DCE.size);
  this.w32(dce+DCE.driver,handle);
  this.w16(dce+DCE.flags,(this.r16(base)&0xff00)|0x60);// dOpened, dRAMBased
  this.w16(dce+DCE.refNum,refNum);this.w16(dce+DCE.delay,this.r16(base+2));
  this.w16(dce+DCE.eMask,this.r16(base+4));this.w16(dce+DCE.menu,this.r16(base+6));
  this.w32(dce+DCE.curTicks,this.ticks);
  const rec={name:shown(r.name||''),refNum,dce,handle};
  this.open.push(rec);
  this.driverCall(rec,0,0,null,()=>{
   // The Desk Manager shows the accessory's window and makes it active.
   const w=this.r32(dce+DCE.window);
   if(w&&this.windows.includes(w)){if(!this.ram[w+W.visible])this.showWin(w);this.selectWin(w)}
   then?.(refNum)
  })
 },
 closeAccessory(refNum,then){
  const rec=this.openRecord(o=>o.refNum===refNum);
  if(!rec){then?.();return}
  this.driverCall(rec,4,0,null,()=>{
   const w=this.r32(rec.dce+DCE.window);
   if(w&&this.windows.includes(w))this.removeWindow(w);
   this.open=this.open.filter(o=>o!==rec);
   this.disposeHandle(rec.handle);this.disposePtr(rec.dce);
   then?.()
  })
 },
 accEvent(rec,event,then){this.driverCall(rec,2,ACC.event,event,then)},
 // ---- Windows the Desk Manager moves and selects ------------------------
 relink(){for(let i=0;i<this.windows.length;i++)this.w32(this.windows[i]+W.next,this.windows[i+1]||0)},
 selectWin(w){
  const prev=this.frontWindow();
  if(this.windows[0]===w&&prev===w)return;
  this.windows.splice(this.windows.indexOf(w),1);this.windows.unshift(w);this.relink();
  if(this.ram[w+W.visible])this.exposeArea(Rgn.rect(...this.winInfo(w).struct));else this.calcVis();
  if(prev&&prev!==w&&this.ram[prev+W.visible])this.drawFrame(prev);
  this.activate(prev)
 },
 showWin(w){
  const prev=this.frontWindow();this.ram[w+W.visible]=1;
  this.exposeArea(Rgn.rect(...this.winInfo(w).struct));this.activate(prev)
 },
 moveWin(w,h,v){
  const before=this.winInfo(w),[ct,cl]=before.content;
  if(ct===v&&cl===h)return;
  const [pt,pl,pb,pr]=this.qd.rect(w+P.portRect);
  this.qd.setRect(w+P.bounds,[pt-v,pl-h,pt-v+SCREEN.height,pl-h+SCREEN.width]);
  const after=this.winInfo(w);
  this.qd.setRegion(this.r32(w+W.strucRgn),Rgn.rect(...after.struct));
  this.qd.setRegion(this.r32(w+W.contRgn),Rgn.rect(...after.content));
  // The content moves with the window, as the Window Manager's CopyBits did.
  const screen={base:SCREEN.base,row:SCREEN.row,t:0,l:0,b:SCREEN.height,r:SCREEN.width};
  const covered=Rgn.combine(Rgn.rect(...before.content),Rgn.rect(0,0,BAR,SCREEN.width),'diff');
  this.qd.copyBits(screen,screen,before.content,after.content,0,covered.offset(after.content[0]-ct,after.content[1]-cl));
  this.qd.setRegion(this.r32(w+W.updateRgn),new Rgn());
  this.exposeArea(Rgn.combine(Rgn.rect(...before.struct),Rgn.rect(...after.struct),'or'));
  void pb;void pr
 },
 closeBox(w){const [t,l]=this.winInfo(w).struct;return [t+4,l+8,t+15,l+19]},
 // A window drag started by SystemClick ends when the button comes up.
 dragStep(){
  const d=this.dragging;if(!d||this.button)return;
  this.dragging=null;
  const dv=this.mouse[1]-d.start[1],dh=this.mouse[0]-d.start[0];
  if(!dv&&!dh||!this.windows.includes(d.w))return;
  const v=Math.max(BAR+19,Math.min(SCREEN.height-8,d.content[0]+dv)),h=Math.max(-(d.content[3]-d.content[1])+24,Math.min(SCREEN.width-24,d.content[1]+dh));
  this.moveWin(d.w,h,v)
 }
});
// ---- Host programs: a small application written in JavaScript ------------
// A host program is a generator that yields Toolbox calls; each call runs
// as the trap itself, from a two-word trampoline, as if an application
// had made it. 'idle' waits for the next tick (or for busyUntil).
Object.assign(Macintosh.prototype,{
 bootHost(){
  this.sizes=new Map();this.handles=new Set();this.spareMasters=[];
  this.a5=0xf0000;this.jumpTable=[0,0];
  const stack=this.a5-0x400;
  this.lowMemory(stack);
  this.w32(0x8fc,RET);// JIODone
  this.w16(RET,0xabf0);this.w16(HOSTRET,0xabf1);this.w16(IDLE,0xabf2);this.w16(WAIT,0xabf3);
  this.cpu.a[7]=stack;this.cpu.a[5]=this.a5;
  this.cpu.pc=IDLE;this.idleUntil=0;this.busyUntil=0;
  for(let i=0;i<SCREEN.row*SCREEN.height;i++)this.ram[SCREEN.base+i]=0
 },
 startHost(program){this.hostProgram=program;this.idleUntil=0},
 hostAdvance(value){
  const r=this.hostProgram.next(value);
  if(r.done){this.finished=true;this.yieldNow();return}
  const req=r.value,c=this.cpu;
  if(req==='idle'){this.idleUntil=Math.max(this.ticks+1,this.busyUntil);c.pc=IDLE;return}
  this.pending=req;
  if(req.result===4)c.push32(0);else if(req.result)c.push16(0);
  for(const [size,v] of req.args||[])size===4?c.push32(v>>>0):c.push16(v);
  this.w16(TRAMP,req.trap);this.w16(TRAMP+2,0xabf1);
  c.pc=TRAMP
 }
});
define({
 0xabf0(){this.guestReturn()},
 0xabf1(){// Back from a host's Toolbox call
  const req=this.pending,c=this.cpu;this.pending=null;
  let v=0;
  if(req.result===4)v=c.pop32();else if(req.result===1){v=this.ram[c.a[7]];c.a[7]+=2}else if(req.result)v=c.pop16();
  this.hostAdvance(v)
 },
 0xabf2(){// Host idle
  if(!this.hostProgram||this.ticks<this.idleUntil){this.cpu.pc-=2;this.yieldNow();return}
  this.hostAdvance()
 },
 0xabf3(){this.waitStep()}
});
// ---- Desk Manager traps -------------------------------------------------------
define({
 0xa9b6(){// OpenDeskAcc
  const name=this.str(this.pop32()&0xffffff);
  const sp=this.cpu.a[7];
  this.openAccessory(name,ref=>this.w16(sp,ref))
 },
 0xa9b7(){this.closeAccessory(this.popS())},// CloseDeskAcc
 0xa9b4(){// SystemTask: periodic actions for accessories that asked for time
  const due=(this.open||[]).filter(o=>(this.r16(o.dce+DCE.flags)&0x2000)&&!o.busy&&this.ticks>=this.r32(o.dce+DCE.curTicks)+this.r16(o.dce+DCE.delay));
  this.chain(due.map(o=>next=>{this.w32(o.dce+DCE.curTicks,this.ticks);this.driverCall(o,2,ACC.run,null,next)}))
 },
 0xa9b3(){// SystemClick
  const w=this.pop32()&0xffffff,ev=this.pop32()&0xffffff,rec=this.accessoryWindow(w);
  if(!rec)return;
  const h=this.s16(ev+12),v=this.s16(ev+10),info=this.winInfo(w);
  if(this.frontWindow()!==w){this.selectWin(w);return}
  const [ct,cl,cb,cr]=info.content;
  if(v>=ct&&v<cb&&h>=cl&&h<cr){this.accEvent(rec,ev);return}
  const [t,l,b,r]=this.closeBox(w);
  if(this.ram[w+W.goAway]&&v>=t&&v<b&&h>=l&&h<r){this.closeAccessory(rec.refNum);return}
  this.dragging={w,start:[h,v],content:info.content}
 },
 0xa9c2(){// SystemEdit: Undo, -, Cut, Copy, Paste, Clear for an active accessory
  const cmd=this.pop16(),rec=this.accessoryWindow(this.frontWindow()),sp=this.cpu.a[7];
  if(!rec||cmd===1||cmd>5){this.result(0,1);return}
  this.result(1,1);
  this.driverCall(rec,2,ACC.undo+cmd,null,()=>this.ram[sp]=1)
 },
 0xa94d(){// AddResMenu: desk accessories installed in the simulated System
  const type=fourcc(this.pop32()),h=this.pop32()&0xffffff;
  if(type!=='DRVR')return;
  const names=this.system.map(r=>shown(r.name||'')).filter(Boolean).sort((a,b)=>a.localeCompare(b));
  this.appendItems(h,names.map(n=>({title:n})))
 },
 0xa91e(){this.pop32();this.pop32();this.result(1,1)},// TrackGoAway: released inside
 0xa91b(){// MoveWindow
  this.pop16();const v=this.popS(),h=this.popS(),w=this.pop32()&0xffffff;this.moveWin(w,h,v)
 }
});
// FindWindow: every part of an accessory's window is inSysWindow (2),
// and a document window's close box, where the player draws one, is
// inGoAway (6).
{
 const find=Macintosh.prototype.handlers.get(0xa92c);
 define({0xa92c(){
  const out=this.r32(this.cpu.a[7])&0xffffff,[h,v]=[this.s16(this.cpu.a[7]+6),this.s16(this.cpu.a[7]+4)];
  find.call(this);
  const sp=this.cpu.a[7],part=this.r16(sp),w=this.r32(out);
  if(!w)return;
  if(this.s16(w+W.kind)<0){this.w16(sp,2);return}
  if(part===4&&this.closeBoxes&&this.ram[w+W.goAway]&&w===this.frontWindow()){const [t,l,b,r]=this.closeBox(w);if(v>=t&&v<b&&h>=l&&h<r)this.w16(sp,6)}
 }});
 // MenuSelect: a choice in an accessory's own menu (negative ID) goes to
 // the accessory, and the application sees no choice.
 const select=Macintosh.prototype.handlers.get(0xa93d);
 define({0xa93d(){
  const before=this.cpu.pc;
  select.call(this);
  if(this.cpu.pc!==before)return;
  const sp=this.cpu.a[7],c=this.r32(sp),id=(c>>16)<<16>>16;
  if(id>=0||!c)return;
  const rec=this.openRecord(o=>this.s16(o.dce+DCE.menu)===id);
  if(!rec)return;
  this.w32(sp,0);
  this.driverCall(rec,2,ACC.menu,[id,c&0xffff])
 }});
}
// SystemEvent, inside GetNextEvent: keys for an active accessory, and
// update and activate events of accessory windows, go to the accessory.
{
 const base=Macintosh.prototype.nextEvent;
 Macintosh.prototype.nextEvent=function(remove){
  const p=this.r32(this.cpu.a[7])&0xffffff;
  base.call(this,remove);
  if(!remove||!this.open?.length)return;
  const sp=this.cpu.a[7];
  if(!this.ram[sp])return;
  const what=this.r16(p),msg=this.r32(p+2)&0xffffff,mods=this.r16(p+14);
  let rec=null;
  if(what===3||what===5){
   const front=this.accessoryWindow(this.frontWindow());
   if(front&&!(mods&0x100)&&(this.r16(front.dce+DCE.eMask)&(1<<what)))rec=front
  }else if(what===6||what===8)rec=this.accessoryWindow(msg);
  if(!rec)return;
  this.ram[sp]=0;
  this.accEvent(rec,p)
 }
}
// ---- Menus an accessory or a host builds itself ------------------------------
Object.assign(Macintosh.prototype,{
 // Items with the Menu Manager's metacharacters: ( disabled, ! mark,
 // / key equivalent, < style, ^ icon.
 parseItems(text){
  return text.split(/[;\r]/).filter(s=>s.length).map(s=>{
   const it={title:'',key:0,mark:0,style:0,icon:0,enabled:true};
   for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(ch==='('&&!it.title)it.enabled=false;
    else if(ch==='!'&&i+1<s.length)it.mark=s.charCodeAt(++i);
    else if(ch==='/'&&i+1<s.length)it.key=s.charCodeAt(++i);
    else if(ch==='<'&&i+1<s.length){const k='BIUOS'.indexOf(s[++i]);if(k>=0)it.style|=1<<k}
    else if(ch==='^'&&i+1<s.length)it.icon=s.charCodeAt(++i)-48;
    else if(ch==='('){it.enabled=false}
    else it.title+=ch
   }
   return it
  })
 },
 appendItems(h,items){
  const p=this.r32(h);let end=p+15+this.ram[p+14],count=0;
  while(this.ram[end]){end+=1+this.ram[end]+4;count++}
  const bytes=[];
  for(const it of items){const t=it.title.slice(0,255);bytes.push(t.length,...Array.from(t,c=>c.charCodeAt(0)&255),it.icon||0,it.key||0,it.mark||0,it.style||0)}
  const size=end-p,total=size+bytes.length+1;
  this.setHandleSize(h,total);
  const q=this.r32(h);
  this.ram.set(bytes,q+size);this.ram[q+size+bytes.length]=0;
  items.forEach((it,i)=>{const n=count+i+1;if(n<32)this.setFlag(h,n,it.enabled!==false)});
  this.menuChanged=true
 }
});
define({
 0xa931(){// NewMenu
  const title=this.str(this.pop32()&0xffffff),id=this.popS(),h=this.newHandle(16+title.length),p=this.r32(h);
  this.w16(p,id);this.w32(p+2,0);this.w32(p+6,0);this.w32(p+10,0xffffffff);
  this.setString(p+14,title);this.ram[p+15+title.length]=0;
  this.result(h,4)
 },
 0xa933(){const text=this.str(this.pop32()&0xffffff),h=this.pop32()&0xffffff;this.appendItems(h,this.parseItems(text))},// AppendMenu
 0xa950(){const h=this.pop32()&0xffffff;this.result(this.menuInfo(h).items.length)},// CountMItems
 0xa932(){this.pop32()},// DisposeMenu (handle kept)
 0xa949(){const id=this.popS();this.result(this.menuBar.find(h=>this.menuInfo(h).id===id)||0,4)}// GetMHandle
});
// ---- International Utilities (Pack 6): US date and time strings --------------
const date1904=s=>new Date(Date.UTC(1904,0,1)+s*1000);
export function timeString(secs,seconds){
 const d=date1904(secs),h=d.getUTCHours(),m=String(d.getUTCMinutes()).padStart(2,'0'),s=String(d.getUTCSeconds()).padStart(2,'0');
 return (h%12||12)+':'+m+(seconds?':'+s:'')+(h<12?' AM':' PM')
}
export function dateString(secs,form){
 const d=date1904(secs);
 if(form===0)return (d.getUTCMonth()+1)+'/'+d.getUTCDate()+'/'+String(d.getUTCFullYear()%100).padStart(2,'0');
 const day=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getUTCDay()],mon=['January','February','March','April','May','June','July','August','September','October','November','December'][d.getUTCMonth()];
 return form===1?day.slice(0,3)+', '+mon.slice(0,3)+' '+d.getUTCDate()+', '+d.getUTCFullYear():day+', '+mon+' '+d.getUTCDate()+', '+d.getUTCFullYear()
}
define({
 0xa9ed(){
  const sel=this.pop16();
  if(sel===0||sel===2){
   const out=this.pop32()&0xffffff,flag=this.pop16()>>8,secs=this.pop32();
   this.setString(out,sel===2?timeString(secs,!!flag):dateString(secs,flag));return
  }
  throw new Stop('Unsupported International Utilities routine '+sel)
 }
});
// The current time in Boston as seconds since 1904, the way a Mac's
// clock held local time.
export function bostonClock(now=Date.now()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(now)).map(p=>[p.type,p.value]));
 return (Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour%24,+parts.minute,+parts.second)-Date.UTC(1904,0,1))/1000
}
// The host for a desk accessory page: what an application did for its
// Apple menu, and no more. One Apple menu lists the accessory; the
// accessory opens at once, as if just chosen from it.
export function* deskHost(mac,{open=true}={}){
 const T=(trap,args=[],result=0)=>({trap,args,result});
 const qd=mac.newPtr(206);
 yield T(0xa86e,[[4,qd+202]]);// InitGraf
 yield T(0xa8fe);yield T(0xa912);yield T(0xa930);yield T(0xa9cc);yield T(0xa97b,[[4,0]]);yield T(0xa850);
 const title=mac.newPtr(2);mac.setString(title,'\x14');
 const menu=yield T(0xa931,[[2,1],[4,title]],4);
 yield T(0xa94d,[[4,menu],[4,0x44525652]]);
 yield T(0xa935,[[4,menu],[2,0]]);yield T(0xa937);
 const ev=mac.newPtr(16),name=mac.newPtr(256),which=mac.newPtr(4);
 function* choose(n){yield T(0xa946,[[4,menu],[2,n],[4,name]]);yield T(0xa9b6,[[4,name]],2)}
 if(open)yield* choose(1);
 for(;;){
  // A 1986 Mac took time to run each accessory: the next round waits
  // for the estimated cost of this one (68000 instructions and pixels
  // moved by CopyBits and ScrollRect).
  const n0=mac.cpu.count,b0=mac.blitted;
  yield T(0xa9b4);
  const cycles=(mac.cpu.count-n0)*12+(mac.blitted-b0)*1.5;
  mac.busyUntil=mac.ticks+Math.floor(cycles/7833600*60);
  const got=yield T(0xa970,[[2,0xffff],[4,ev]],1);
  if(!got){yield 'idle';continue}
  const what=mac.r16(ev);
  if(what===1){
   const where=mac.r32(ev+10),part=yield T(0xa92c,[[4,where],[4,which]],2);
   if(part===1){
    const c=yield T(0xa93d,[[4,where]],4);
    if((c>>>16)===1)yield* choose(c&0xffff);
    yield T(0xa938,[[2,0]])
   }else if(part===2)yield T(0xa9b3,[[4,ev],[4,mac.r32(which)]])
  }
 }
}
export {pstring,DCE,BLACK,WHITE,fourcc};
