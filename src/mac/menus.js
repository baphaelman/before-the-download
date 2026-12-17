import {define,Macintosh,SCREEN} from './toolbox.js';
import {Rgn,roundRgn} from './region.js';
import {WHITE} from './quickdraw.js';
// Menu Manager: the menu bar and pull-down menus drawn on the Mac screen
// itself, and MenuSelect tracking the pointer while the button is held,
// as the 1986 System did. There is no System file, so the look of the
// titles, menus, check marks and the Apple glyph is approximate.
//
// Two conveniences that a 1986 Mac did not have, both optional: a quick
// click on a title leaves its menu open until the next click (later Mac
// systems did this), and the host may steer an open menu from the
// keyboard through menuKey().
const BAR=20,ITEM=16,PAD=6,GAP=13,MARK=14;
// The Apple title (character $14 in the Chicago font), drawn as bits.
const APPLE=['........#..','.......##..','.......#...','..###.###..','.##########','##########.',
 '#########..','#########..','##########.','.##########','.#########.','..###.###..'];
const at=(x,y)=>[SCREEN.base+y*SCREEN.row+(x>>3),128>>(x&7)];
function fill(ram,[t,l,b,r],on){
 for(let y=Math.max(0,t);y<Math.min(SCREEN.height,b);y++)for(let x=Math.max(0,l);x<Math.min(SCREEN.width,r);x++){const [p,bit]=at(x,y);ram[p]=on?ram[p]|bit:ram[p]&~bit}
}
function invert(ram,[t,l,b,r]){
 for(let y=Math.max(0,t);y<Math.min(SCREEN.height,b);y++)for(let x=Math.max(0,l);x<Math.min(SCREEN.width,r);x++){const [p,bit]=at(x,y);ram[p]^=bit}
}
function save(ram,[t,l,b,r]){
 t=Math.max(0,t);b=Math.min(SCREEN.height,b);
 const rows=[];for(let y=t;y<b;y++)rows.push(ram.slice(SCREEN.base+y*SCREEN.row,SCREEN.base+(y+1)*SCREEN.row));
 return {t,rows}
}
function restore(ram,{t,rows}){rows.forEach((row,i)=>ram.set(row,SCREEN.base+(t+i)*SCREEN.row))}
Object.assign(Macintosh.prototype,{
 // Black text in the system font, gray when dimmed.
 menuText(text,x,base,dim=false){
  const g=this.font.render(text,0,12,0),top=base-g.ascent;
  for(let y=0;y<g.h;y++)for(let i=0;i<g.w;i++){
   const sx=x+g.left+i,sy=top+y;
   if(!g.mask[y*g.w+i]||sx<0||sx>=SCREEN.width||sy<0||sy>=SCREEN.height)continue;
   if(dim&&((sx+sy)&1))continue;
   const [p,bit]=at(sx,sy);this.ram[p]|=bit
  }
  return g.advance
 },
 menuGlyph(x,top,dim){
  APPLE.forEach((row,y)=>[...row].forEach((c,i)=>{if(c==='#'&&!(dim&&((x+i+top+y)&1))){const [p,bit]=at(x+i,top+y);this.ram[p]|=bit}}))
 },
 titleWidth(m){return m.title==='\x14'?APPLE[0].length:this.font.render(m.title,0,12,0).advance},
 // Title positions, left to right from x=10.
 menuLayout(){
  let x=10;
  return this.menuBar.map(h=>{const m=this.menuInfo(h),w=this.titleWidth(m),t={h,m,rect:[0,x,BAR-1,x+w+GAP]};x+=w+GAP;return t})
 },
 drawMenuBar(){
  if(!this.wmgr)return;
  const port=this.wmgr,saved=this.thePort;
  this.qd.paintWith(Rgn.combine(roundRgn(0,0,SCREEN.height,SCREEN.width,16,16),Rgn.rect(0,0,BAR-1,SCREEN.width),'and'),WHITE,8,port);
  fill(this.ram,[BAR-1,0,BAR,SCREEN.width],true);
  this.titles=this.menuLayout();
  for(const t of this.titles){
   const x=t.rect[1]+PAD;
   if(t.m.title==='\x14')this.menuGlyph(x,3,!t.m.enabled);else this.menuText(t.m.title,x,14,!t.m.enabled)
  }
  const lit=this.titles.find(t=>t.m.id===this.hilited);
  if(lit)invert(this.ram,lit.rect);
  this.thePort=saved;this.qd.dirty=true;this.menuChanged=true
 },
 hiliteMenu(id){
  if(id===this.hilited)return;
  for(const t of this.titles||[])if(t.m.id===this.hilited||t.m.id===id)invert(this.ram,t.rect);
  this.hilited=id;this.qd.dirty=true
 },
 titleAt(h,v){
  if(v<0||v>=BAR)return -1;
  return (this.titles||[]).findIndex(t=>h>=t.rect[1]&&h<t.rect[3])
 },
 // The pull-down menu of one title: its rectangle and item positions.
 panel(i){
  const t=this.titles[i],m=this.menuInfo(t.h);
  let w=0;
  for(const it of m.items){
   const tw=it.title==='-'?0:this.font.render(it.title,0,12,0).advance;
   const kw=it.key?this.font.render('⌘'+String.fromCharCode(it.key),0,12,0).advance+18:0;
   w=Math.max(w,MARK+tw+kw+16)
  }
  const h=m.items.length*ITEM;
  let l=t.rect[1];if(l+w+3>SCREEN.width)l=SCREEN.width-w-3;
  return {m,content:[BAR,l+1,BAR+h,l+1+w],frame:[BAR-1,l,BAR+h+1,l+w+2],under:[BAR-1,l,BAR+h+2,l+w+3]}
 },
 drawPanel(p){
  const [t,l,b,r]=p.frame,ram=this.ram;
  fill(ram,p.frame,true);fill(ram,[t+1,l+1,b-1,r-1],false);
  fill(ram,[t+2,r,b+1,r+1],true);fill(ram,[b,l+2,b+1,r+1],true);// shadow
  p.m.items.forEach((it,i)=>{
   const top=p.content[0]+i*ITEM,dim=!it.enabled;
   if(it.title==='-'){for(let x=p.content[1];x<p.content[3];x+=2){const [q,bit]=at(x,top+8);ram[q]|=bit}return}
   if(it.mark)this.menuText('✓',p.content[1]+2,top+12,dim);
   this.menuText(it.title,p.content[1]+MARK,top+12,dim);
   if(it.key){const k='⌘'+String.fromCharCode(it.key),kw=this.font.render(k,0,12,0).advance;this.menuText(k,p.content[3]-kw-6,top+12,dim)}
  });
  this.qd.dirty=true
 },
 itemRect(p,n){const top=p.content[0]+(n-1)*ITEM;return [top,p.content[1],top+ITEM,p.content[3]]},
 openPanel(i){
  const k=this.track;
  if(k.title===i)return;
  this.closePanel();
  k.title=i;k.item=0;
  if(i<0)return;
  this.hiliteMenu(this.titles[i].m.id);
  k.panel=this.panel(i);k.saved=save(this.ram,k.panel.under);
  this.drawPanel(k.panel)
 },
 closePanel(){
  const k=this.track;
  if(k.panel){restore(this.ram,k.saved);k.panel=null;k.saved=null;this.qd.dirty=true}
  if(k.title>=0)this.hiliteMenu(0);
  k.title=-1;k.item=0
 },
 selectItem(n){
  const k=this.track;
  if(n===k.item)return;
  if(k.item)invert(this.ram,this.itemRect(k.panel,k.item));
  k.item=n;
  if(n)invert(this.ram,this.itemRect(k.panel,n));
  this.qd.dirty=true
 },
 usable(n){const it=this.track.panel?.m.items[n-1];return !!it&&it.enabled&&it.title!=='-'},
 itemUnder(h,v){
  const p=this.track.panel;if(!p)return 0;
  const [t,l,b,r]=p.content;
  if(v<t||v>=b||h<l||h>=r)return 0;
  const n=Math.floor((v-t)/ITEM)+1;return this.usable(n)?n:0
 },
 // Host keyboard: left, right, up, down, choose, cancel.
 menuKey(k){(this.menuKeys??=[]).push(k)},
 // Open the menus from the keyboard: a mouse-down on the first title,
 // which the program passes to MenuSelect as it would a click.
 openMenusByKey(){
  if(this.track||!this.titles?.length)return false;
  const [,l,,r]=this.titles[0].rect;
  this.menuByKey=this.ticks;this.post({what:1,where:[(l+r)>>1,10],modifiers:0});
  return true
 },
 trackStep(k){
  const [h,v]=this.mouse,moved=this.mouse.join()!==k.mouse,before=k.title;
  k.mouse=this.mouse.join();
  if(moved)k.keys=false;
  for(const key of (this.menuKeys||[]).splice(0)){
   k.keys=true;
   const n=this.titles.length;
   if(!n)return 0;
   if(key==='cancel')return 0;
   if(key==='choose'){if(k.item)return k.item;continue}
   if(key==='left'||key==='right'){if(k.title<0)this.openPanel(0);else this.openPanel((k.title+(key==='right'?1:n-1))%n);continue}
   if(k.title<0)this.openPanel(0);
   const count=k.panel.m.items.length,dir=key==='down'?1:-1;
   let i=k.item||(dir>0?0:count+1);
   for(let s=0;s<count;s++){i+=dir;if(i<1)i=count;if(i>count)i=1;if(this.usable(i)){this.selectItem(i);break}}
  }
  if(!k.keys){
   const i=this.titleAt(h,v);
   if(i>=0)this.openPanel(i);
   this.selectItem(this.itemUnder(h,v))
  }
  // The button: released while held chooses; a quick click on a title
  // leaves the menu open until the next click, which chooses an item,
  // closes the menu (on the title that was open) or cancels (anywhere
  // else).
  const onTitle=this.titleAt(h,v);
  if(k.held){
   this.pressed=false;
   if(this.button)return;
   k.held=false;
   if(k.item)return k.item;
   if(onTitle>=0&&onTitle===k.title&&this.ticks-k.start<30)return;
   return 0
  }
  // A press is latched by the host, so a click shorter than a frame counts.
  const pressed=this.button||this.pressed;this.pressed=false;
  if(pressed&&!k.down){k.down=true;k.downOn=before;return}
  if(!pressed&&k.down){
   k.down=false;
   if(k.item&&!k.keys)return k.item;
   if(onTitle>=0&&onTitle!==k.downOn)return;
   return 0
  }
 }
});
define({
 0xa937(){this.drawMenuBar()},// DrawMenuBar
 0xa934(){this.menuBar=[];this.menuChanged=true},// ClearMenuBar
 0xa938(){this.hiliteMenu(this.popS())},// HiliteMenu
 0xa93d(){// MenuSelect: track the menus until the button is released
  const sp=this.cpu.a[7],v=this.s16(sp),h=this.s16(sp+2);
  if(this.lastMenu&&!this.track){
   // A choice made by the host directly (tests).
   const c=this.lastMenu;this.lastMenu=0;this.pop32();
   this.titles??=this.menuLayout();this.hiliteMenu(c>>>16);this.result(c,4);return
  }
  let k=this.track;
  if(!k){
   this.titles=this.menuLayout();
   const byKey=this.menuByKey!=null&&this.ticks-this.menuByKey<60;this.menuByKey=null;
   k=this.track={title:-1,item:0,panel:null,saved:null,held:this.button&&!byKey,keys:byKey,down:false,start:this.ticks,mouse:this.mouse.join()};
   this.menuKeys=[];this.pressed=false;
   this.openPanel(this.titleAt(h,v));
  }
  if(k.choice==null){
   const r=this.trackStep(k);
   if(r!==undefined){k.choice=r;k.flash=this.ticks}
   else{this.cpu.pc-=2;this.yieldNow();return}
  }
  // The chosen item blinks, then the menu disappears and its title
  // stays highlighted until the program calls HiliteMenu(0).
  if(k.choice&&this.ticks-k.flash<8){
   const on=((this.ticks-k.flash)>>1)&1;
   if(on!==(k.lit??0)){k.lit=on;invert(this.ram,this.itemRect(k.panel,k.choice));this.qd.dirty=true}
   this.cpu.pc-=2;this.yieldNow();return
  }
  const id=k.title>=0?this.titles[k.title].m.id:0,choice=k.choice?((id<<16)|k.choice)>>>0:0;
  if(k.panel){restore(this.ram,k.saved);this.qd.dirty=true}
  if(!choice)this.hiliteMenu(0);
  this.track=null;this.menuKeys=[];
  this.pop32();this.result(choice,4)
 }
});
