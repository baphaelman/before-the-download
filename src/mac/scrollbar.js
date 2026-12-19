import {define,Macintosh} from './toolbox.js';
import {Rgn} from './region.js';
import {BLACK,WHITE} from './quickdraw.js';
import './managers.js';
// Scroll bars (control definition 16) and TrackControl with an action
// procedure, for Explorer (Nibble Mac, May/June 1986). The look of the
// arrows, track and thumb approximates the 1986 System; push buttons
// keep the behaviour in managers.js.
const C={next:0,owner:4,rect:8,vis:16,hilite:17,value:18,min:20,max:22,defProc:24,data:28,action:32,refCon:36,title:40};
const LTGRAY=[0x88,0x22,0x88,0x22,0x88,0x22,0x88,0x22];
const UP=['.......#.......','......#.#......','.....#...#.....','....#.....#....','...#.......#...','..#.........#..',
 '.####.....####.','....#.....#....','....#.....#....','....#.....#....','....#######....'];
const SCROLL=16,THUMB=129,PARTS={up:20,down:21,pageUp:22,pageDown:23};
const drawButton=Macintosh.prototype.drawControl;
Object.assign(Macintosh.prototype,{
 isScroll(c){return (this.r32(c+C.defProc)&0xffff)===SCROLL},
 // Geometry in the owner's local coordinates. Vertical when taller than wide.
 scrollGeometry(c){
  const [t,l,b,r]=this.qd.rect(c+C.rect),vertical=b-t>=r-l,len=vertical?b-t:r-l,a=vertical?t:l;
  const min=this.s16(c+C.min),max=this.s16(c+C.max),value=this.s16(c+C.value);
  const room=len-3*16+2,active=max>min&&room>0;
  const pos=active?a+15+Math.round((value-min)*room/(max-min)):0;
  const box=(from,to)=>vertical?[from,l,to,r]:[t,from,b,to];
  return {vertical,active,min,max,room,a,len,up:box(a,a+16),down:box(a+len-16,a+len),track:box(a+15,a+len-15),thumb:box(pos,pos+16),all:[t,l,b,r]}
 },
 drawControl(h){
  const c=this.control(h);
  if(!this.isScroll(c))return drawButton.call(this,h);
  const w=this.r32(c+C.owner);
  if(!this.ram[c+C.vis])return;
  const saved=this.thePort;this.thePort=w;
  const g=this.scrollGeometry(c),hilite=this.ram[c+C.hilite],qd=this.qd;
  const R=r=>Rgn.rect(...r),frame=r=>Rgn.combine(R(r),Rgn.rect(r[0]+1,r[1]+1,r[2]-1,r[3]-1),'diff');
  qd.paint(R(g.all),WHITE,8,w);qd.paint(frame(g.all),BLACK,8,w);
  if(g.active&&hilite!==255){
   qd.paint(R(g.track).inset(1,1),LTGRAY,8,w);
   for(const [box,flip,lit] of [[g.up,false,hilite===PARTS.up],[g.down,true,hilite===PARTS.down]]){
    qd.paint(frame(box),BLACK,8,w);
    const [bt,bl]=box;
    UP.forEach((row,y)=>[...row].forEach((ch,x)=>{if(ch==='#'){const yy=flip?bt+14-y-2:bt+2+y;qd.paint(Rgn.rect(yy,bl+1+x,yy+1,bl+2+x),BLACK,8,w)}}));
    if(lit)qd.paint(R(box).inset(1,1),BLACK,10,w)
   }
   qd.paint(R(g.thumb),WHITE,8,w);qd.paint(frame(g.thumb),BLACK,8,w)
  }
  this.thePort=saved
 },
 scrollPart(c,[h,v]){
  const g=this.scrollGeometry(c),inside=([t,l,b,r])=>v>=t&&v<b&&h>=l&&h<r;
  if(!this.ram[c+C.vis]||!g.active||this.ram[c+C.hilite]===255||!inside(g.all))return 0;
  if(inside(g.up))return PARTS.up;
  if(inside(g.down))return PARTS.down;
  if(inside(g.thumb))return THUMB;
  const at=g.vertical?v:h,thumb=g.vertical?g.thumb[0]:g.thumb[1];
  return at<thumb?PARTS.pageUp:PARTS.pageDown
 },
 localPoint(w,[h,v]){const info=this.winInfo(w);return [h-info.content[1],v-info.content[0]]}
});
define({
 0xa954(){// NewControl
  const refCon=this.pop32(),proc=this.popS(),max=this.popS(),min=this.popS(),value=this.popS(),visible=this.pop16()>>8;
  const title=this.str(this.pop32()&0xffffff),rect=this.qd.rect(this.pop32()&0xffffff),w=this.pop32()&0xffffff;
  this.result(this.newControl(w,{rect,title,visible,value,min,max,proc,refCon}),4)
 },
 0xa965(){const v=this.popS(),h=this.pop32()&0xffffff;this.w16(this.control(h)+C.max,v);this.drawControl(h)},// SetCtlMax
 0xa964(){const v=this.popS(),h=this.pop32()&0xffffff;this.w16(this.control(h)+C.min,v);this.drawControl(h)},// SetCtlMin
 0xa962(){this.result(this.r16(this.control(this.pop32()&0xffffff)+C.max))},// GetCtlMax
 0xa961(){this.result(this.r16(this.control(this.pop32()&0xffffff)+C.min))},// GetCtlMin
 0xa96b(){const p=this.pop32(),h=this.pop32()&0xffffff;this.w32(this.control(h)+C.action,p)},// SetCtlAction
 0xa96a(){this.result(this.r32(this.control(this.pop32()&0xffffff)+C.action),4)},// GetCtlAction
 0xa966(){// TestControl
  const pt=this.popPoint(),h=this.pop32()&0xffffff,c=this.control(h);
  this.result(this.isScroll(c)?this.scrollPart(c,pt):0)
 }
});
// FindControl and TrackControl: scroll bars report their parts; an
// arrow or page part calls the program's action procedure once, then
// again on every tick while the button stays down. The thumb follows
// the pointer until the button comes up.
{
 const find=Macintosh.prototype.handlers.get(0xa96c),track=Macintosh.prototype.handlers.get(0xa968);
 define({
  0xa96c(){
   const sp=this.cpu.a[7],out=this.r32(sp)&0xffffff,w=this.r32(sp+4)&0xffffff,pt=[this.s16(sp+10),this.s16(sp+8)];
   for(const ch of this.controls(w)){
    const c=this.control(ch);
    if(!this.isScroll(c))continue;
    const part=this.scrollPart(c,pt);
    if(part){this.cpu.a[7]+=12;this.w32(out,ch);this.result(part);return}
   }
   find.call(this)
  },
  0xa968(){
   const sp=this.cpu.a[7],action=this.r32(sp),pt=[this.s16(sp+6),this.s16(sp+4)],ch=this.r32(sp+8)&0xffffff,c=this.control(ch);
   if(!this.isScroll(c)){track.call(this);return}
   this.cpu.a[7]+=12;
   const result=this.cpu.a[7],part=this.scrollPart(c,pt);
   this.w16(result,part);
   if(!part)return;
   const w=this.r32(c+C.owner);
   if(part===THUMB){
    const g=this.scrollGeometry(c),start=g.vertical?pt[1]:pt[0],from=g.vertical?g.thumb[0]:g.thumb[1];
    const done=()=>{
     const [h,v]=this.localPoint(w,this.mouse),moved=(g.vertical?v:h)-start;
     if(!moved){this.w16(result,0);return}
     const at=Math.max(g.a+15,Math.min(g.a+15+g.room,from+moved));
     const value=g.min+Math.round((at-g.a-15)*(g.max-g.min)/g.room);
     this.w16(c+C.value,value);this.drawControl(ch)
    };
    const wait=()=>{if(this.button)this.afterTick(wait);else done()};
    wait();return
   }
   const proc=action===0xffffffff?this.r32(c+C.action):action;
   this.ram[c+C.hilite]=part;this.drawControl(ch);
   const finish=()=>{this.ram[this.control(ch)+C.hilite]=0;this.drawControl(ch)};
   const step=()=>{
    const again=()=>{if(this.button)this.afterTick(step);else finish()};
    if(proc&&proc!==0xffffffff)this.guestCall(proc&0xffffff,{push:[[4,ch],[2,part]]},again);else again()
   };
   step()
  }
 })
}
