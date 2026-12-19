import {define,Macintosh,SCREEN,initPort,Stop,pstring} from './toolbox.js';
import {Rgn,roundRgn} from './region.js';
import {P,BLACK,WHITE} from './quickdraw.js';
import {W,BAR} from './windows.js';
import './menus.js';
// Window, Dialog, Control and Menu Managers, DrawPicture and a few
// utilities, written for the calls StuntCopter and Mad Menus make. Window
// frames, push buttons and dialog text approximate the 1986 System look.
const GRAY=[0xaa,0x55,0xaa,0x55,0xaa,0x55,0xaa,0x55];
const fourcc=n=>String.fromCharCode(n>>>24,(n>>>16)&255,(n>>>8)&255,n&255);
// ---- Window Manager -------------------------------------------------------
function frameInset(proc){
 const v=proc&~3;
 if(proc===1)return {t:8,l:8,b:8,r:8,title:0};
 if(proc===2)return {t:1,l:1,b:1,r:1,title:0};
 if(proc===3)return {t:1,l:1,b:3,r:3,title:0};
 if(v===0||v===4||v===8||v===12||proc===16)return {t:19,l:1,b:2,r:2,title:18};
 return {t:1,l:1,b:1,r:1,title:0}
}
Object.assign(Macintosh.prototype,{
 winInfo(w){
  const [t,l]=this.qd.rect(w+P.bounds).map(v=>-v),[pt,pl,pb,pr]=this.qd.rect(w+P.portRect);
  const top=t+pt,left=l+pl,content=[top,left,top+pb-pt,left+pr-pl];
  const proc=this.windowProc.get(w)??0,f=frameInset(proc);
  return {content,proc,struct:[content[0]-f.t,content[1]-f.l,content[2]+f.b,content[3]+f.r],inset:f,visible:this.ram[w+W.visible]!==0}
 },
 // Recompute every window's visible region, front to back, in local
 // coordinates of its own port.
 calcVis(){
  let covered=Rgn.rect(0,0,BAR,SCREEN.width);
  for(const w of this.windows){
   const info=this.winInfo(w);
   let vis=new Rgn();
   if(info.visible){
    vis=Rgn.combine(Rgn.rect(...info.content),covered,'diff');
    vis=Rgn.combine(vis,Rgn.rect(0,0,SCREEN.height,SCREEN.width),'and');
    covered=Rgn.combine(covered,Rgn.rect(...info.struct),'or')
   }
   this.qd.setRegion(this.r32(w+P.visRgn),vis.offset(-info.content[0],-info.content[1]))
  }
  this.covered=covered
 },
 // Draw the frame of one window on the screen, clipped to what is not
 // behind windows in front of it.
 drawFrame(w){
  const info=this.winInfo(w);
  if(!info.visible)return;
  const front=this.windows.slice(0,this.windows.indexOf(w)).filter(x=>this.ram[x+W.visible]);
  let clip=Rgn.rect(BAR,0,SCREEN.height,SCREEN.width);
  for(const x of front)clip=Rgn.combine(clip,Rgn.rect(...this.winInfo(x).struct),'diff');
  const [t,l,b,r]=info.struct,[ct,cl,cb,cr]=info.content,qd=this.qd,port=this.wmgr;
  const paint=(shape,pat)=>qd.paintWith(Rgn.combine(shape,clip,'and'),pat,8,port);
  const frame=Rgn.combine(Rgn.rect(t,l,b,r),Rgn.rect(ct,cl,cb,cr),'diff');
  if(info.proc===1){
   paint(frame,WHITE);
   const ring=(i,k)=>Rgn.combine(Rgn.rect(t+i,l+i,b-i,r-i),Rgn.rect(t+i+k,l+i+k,b-i-k,r-i-k),'diff');
   paint(ring(0,1),BLACK);paint(ring(3,2),BLACK)
  }else if(info.proc===2)paint(frame,BLACK);
  else if(info.proc===3){paint(frame,WHITE);paint(Rgn.combine(Rgn.rect(t,l,b-2,r-2),Rgn.rect(t+1,l+1,b-3,r-3),'diff'),BLACK);paint(Rgn.combine(Rgn.rect(t+2,l+2,b,r),Rgn.rect(t,l,b-2,r-2),'diff'),BLACK)}
  else{
   paint(frame,WHITE);
   paint(Rgn.combine(Rgn.rect(t,l,b-1,r-1),Rgn.rect(t+1,l+1,b-2,r-2),'diff'),BLACK);
   paint(Rgn.combine(Rgn.rect(t+1,l+1,b,r),Rgn.rect(t,l,b-1,r-1),'diff'),BLACK);
   paint(Rgn.rect(ct-1,l,ct,r-1),BLACK);
   const front=this.windows.find(x=>this.ram[x+W.visible])===w;
   if(front)for(let y=t+4;y<ct-3;y+=2)paint(Rgn.rect(y,l+2,y+1,r-3),BLACK);
   // The close box of an active window with one (players that ask for it).
   if(front&&this.closeBoxes&&this.ram[w+W.goAway]){paint(Rgn.rect(t+3,l+7,t+16,l+20),WHITE);paint(Rgn.combine(Rgn.rect(t+4,l+8,t+15,l+19),Rgn.rect(t+5,l+9,t+14,l+18),'diff'),BLACK)}
   const title=this.windowTitle(w);
   if(title){
    const width=this.font.render(title,0,12,0).advance,cx=Math.round((l+r-width)/2);
    paint(Rgn.rect(t+2,cx-6,ct-2,cx+width+6),WHITE);
    this.drawText(port,title,cx,ct-5,clip)
   }
  }
 },
 windowTitle(w){const h=this.r32(w+W.titleHandle);return h?this.str(this.r32(h)):''},
 drawText(port,text,h,v,clip){
  const saved=this.thePort;this.thePort=port;
  const loc=this.r32(port+P.pnLoc);this.w16(port+P.pnLoc,v);this.w16(port+P.pnLoc+2,h);
  this.qd.text(text,clip);this.w32(port+P.pnLoc,loc);this.thePort=saved
 },
 // Paint the desktop where no window is, then frames and exposed
 // content. Newly exposed content is erased and invalidated.
 exposeArea(area){
  this.calcVis();
  const desk=Rgn.combine(Rgn.combine(area,this.grayRgn,'and'),this.covered,'diff');
  this.qd.paintWith(desk,Array.from(this.ram.subarray(0xa3c,0xa44)),8,this.wmgr);
  for(const w of [...this.windows].reverse()){
   const info=this.winInfo(w);if(!info.visible)continue;
   if(Rgn.combine(Rgn.rect(...info.struct),area,'and').empty)continue;
   this.drawFrame(w);
   const vis=this.qd.region(this.r32(w+P.visRgn)).offset(info.content[0],info.content[1]);
   const exposed=Rgn.combine(vis,area,'and');
   if(!exposed.empty){
    this.qd.paintWith(exposed,this.qd.pattern(w+P.bkPat),8,this.wmgr);
    this.invalidate(w,exposed)
   }
  }
 },
 invalidate(w,globalRgn){
  const h=this.r32(w+W.updateRgn);
  this.qd.setRegion(h,Rgn.combine(this.qd.region(h),globalRgn,'or'))
 },
 activate(prev){
  const front=this.windows.find(x=>this.ram[x+W.visible])||0;
  if(front===prev)return;
  if(prev&&this.windows.includes(prev)){this.ram[prev+W.hilited]=0;this.activations.push({what:8,message:prev,modifiers:0})}
  if(front){this.ram[front+W.hilited]=1;this.activations.push({what:8,message:front,modifiers:1})}
  this.w32(0x9d6,this.windows[0]||0)
 },
 frontWindow(){return this.windows.find(x=>this.ram[x+W.visible])||0},
 newWindow(storage,{rect,proc,visible,goAway,refCon,title,behind,dialog}){
  const w=storage||this.newPtr(dialog?170:156),saved=this.thePort;
  this.windowProc.set(w,proc);
  initPort(this,w);this.thePort=saved;
  const [t,l,b,r]=rect;
  this.qd.setRect(w+P.portRect,[0,0,b-t,r-l]);
  this.qd.setRect(w+P.bounds,[-t,-l,-t+SCREEN.height,-l+SCREEN.width]);
  this.w16(w+W.kind,dialog?2:8);this.ram[w+W.visible]=visible?1:0;this.ram[w+W.hilited]=0;this.ram[w+W.goAway]=goAway?1:0;
  for(const f of [W.strucRgn,W.contRgn,W.updateRgn]){const h=this.newHandle(10);this.qd.setRegion(h,new Rgn());this.w32(w+f,h)}
  this.w32(w+W.defProc,proc);this.w32(w+W.dataHandle,0);
  const th=this.newHandle(title.length+1);this.setString(this.r32(th),title);this.w32(w+W.titleHandle,th);
  this.w32(w+W.controls,0);this.w32(w+W.pic,0);this.w32(w+W.refCon,refCon);
  const prev=this.frontWindow();
  if(behind===0xffffffff||behind===-1)this.windows.unshift(w);
  else if(behind===0)this.windows.push(w);
  else{const i=this.windows.indexOf(behind);this.windows.splice(i<0?this.windows.length:i+1,0,w)}
  for(let i=0;i<this.windows.length;i++)this.w32(this.windows[i]+W.next,this.windows[i+1]||0);
  this.qd.setRegion(this.r32(w+W.strucRgn),Rgn.rect(...this.winInfo(w).struct));
  this.qd.setRegion(this.r32(w+W.contRgn),Rgn.rect(...this.winInfo(w).content));
  if(visible)this.exposeArea(Rgn.rect(...this.winInfo(w).struct));else this.calcVis();
  this.activate(prev);
  return w
 },
 removeWindow(w){
  const i=this.windows.indexOf(w);if(i<0)return;
  const prev=this.frontWindow(),info=this.winInfo(w);
  this.windows.splice(i,1);
  if(info.visible)this.exposeArea(Rgn.rect(...info.struct));
  this.activate(prev===w?0:prev)
 },
 // Update and activate events come after posted input, as on the Mac.
 pendingUpdate(mask,remove){
  if(this.activations.length&&mask&(1<<8)){const e=this.activations[0];if(remove)this.activations.shift();return e}
  if(!(mask&(1<<6)))return null;
  for(const w of this.windows){
   if(!this.ram[w+W.visible])continue;
   if(!this.qd.region(this.r32(w+W.updateRgn)).empty)return {what:6,message:w}
  }
  return null
 }
});
// ---- Controls ---------------------------------------------------------------
const C={next:0,owner:4,rect:8,vis:16,hilite:17,value:18,min:20,max:22,defProc:24,data:28,action:32,refCon:36,title:40};
Object.assign(Macintosh.prototype,{
 control(h){return this.r32(h)&0xffffff},
 controls(w){const out=[];for(let h=this.r32(w+W.controls);h;h=this.r32(this.control(h)))out.push(h);return out},
 drawControl(h){
  const c=this.control(h),w=this.r32(c+C.owner);
  if(!this.ram[c+C.vis])return;
  const saved=this.thePort;this.thePort=w;
  const r=this.qd.rect(c+C.rect),[t,l,b,rr]=r,title=this.str(c+C.title),hilite=this.ram[c+C.hilite];
  const shape=roundRgn(t,l,b,rr,16,16);
  this.qd.paint(shape,WHITE,8,w);
  this.qd.paint(Rgn.combine(shape,roundRgn(t+1,l+1,b-1,rr-1,14,14),'diff'),BLACK,8,w);
  const width=this.qd.width(title),m=this.font.metrics(0,12,0);
  const loc=this.r32(w+P.pnLoc);
  this.w16(w+P.pnLoc,Math.round((t+b+m.ascent-m.descent)/2));this.w16(w+P.pnLoc+2,Math.round((l+rr-width)/2));
  const face=this.ram[w+P.txFace],font=this.r16(w+P.txFont),size=this.r16(w+P.txSize);
  this.ram[w+P.txFace]=0;this.w16(w+P.txFont,0);this.w16(w+P.txSize,12);
  this.qd.text(title);
  this.ram[w+P.txFace]=face;this.w16(w+P.txFont,font);this.w16(w+P.txSize,size);this.w32(w+P.pnLoc,loc);
  if(hilite===255)this.qd.paint(Rgn.rect(t+2,l+3,b-2,rr-3),GRAY,11,w);
  else if(hilite)this.qd.paint(Rgn.combine(shape,Rgn.combine(shape,roundRgn(t+1,l+1,b-1,rr-1,14,14),'diff'),'diff'),BLACK,10,w);
  this.thePort=saved
 },
 hideControl(h){
  const c=this.control(h),w=this.r32(c+C.owner);
  if(!this.ram[c+C.vis])return;
  this.ram[c+C.vis]=0;
  const r=this.qd.rect(c+C.rect),saved=this.thePort;this.thePort=w;
  this.qd.rectVerb('erase',r);this.thePort=saved;
  const info=this.winInfo(w);this.invalidate(w,Rgn.rect(...r).offset(info.content[0],info.content[1]))
 },
 newControl(w,{rect,title,visible,value,min,max,proc,refCon}){
  const h=this.newHandle(41+title.length),c=this.control(h);
  this.w32(c+C.next,this.r32(w+W.controls));this.w32(w+W.controls,h);
  this.w32(c+C.owner,w);this.qd.setRect(c+C.rect,rect);this.ram[c+C.vis]=visible?255:0;this.ram[c+C.hilite]=0;
  this.w16(c+C.value,value);this.w16(c+C.min,min);this.w16(c+C.max,max);this.w32(c+C.defProc,proc);
  this.w32(c+C.data,0);this.w32(c+C.action,0);this.w32(c+C.refCon,refCon);this.setString(c+C.title,title);
  if(visible)this.drawControl(h);
  return h
 }
});
// ---- Dialogs ----------------------------------------------------------------
const D={items:156,textH:160,editField:164,editOpen:166,defItem:168};
Object.assign(Macintosh.prototype,{
 dialogItems(d){
  const h=this.r32(d+D.items);if(!h)return [];
  const p=this.r32(h),n=this.s16(p)+1,out=[];let q=p+2;
  for(let i=0;i<n;i++){
   const kind=this.ram[q+12],len=this.ram[q+13];
   out.push({n:i+1,at:q,handle:this.r32(q),rect:this.qd.rect(q+4),kind,data:this.ram.slice(q+14,q+14+len)});
   q+=14+len+(len&1)
  }
  return out
 },
 // Static text with the line breaks it contains, wrapped to its box.
 drawTextBox(port,text,[t,l,b,r]){
  const m=this.font.metrics(0,12,0),line=m.ascent+m.descent+m.leading;
  let y=t+m.ascent;
  for(const para of text.split('\r')){
   let row='';
   const flush=()=>{if(y<=b+m.ascent)this.drawText(port,row,l,y,Rgn.rect(t,l,b,r).offset(0,0));y+=line;row=''};
   for(const word of para.split(' ')){
    const next=row?row+' '+word:word;
    if(row&&this.font.render(next,0,12,0).advance>r-l)flush(),row=word;else row=next
   }
   flush()
  }
 },
 drawDialog(d){
  const saved=this.thePort;this.thePort=d;
  for(const item of this.dialogItems(d)){
   const k=item.kind&127,text=String.fromCharCode(...item.data);
   if(k===8||k===16)this.drawTextBox(d,text,item.rect.map((v,i)=>v));
   else if(k===64){const id=(item.data[0]<<8)|item.data[1],h=this.getResource('PICT',id);if(h)this.drawPicture(h,item.rect)}
  }
  for(const h of this.controls(d))this.drawControl(h);
  this.thePort=saved
 },
 dialogLocal(d,[h,v]){const info=this.winInfo(d);return [h-info.content[1],v-info.content[0]]}
});
// ---- Menus --------------------------------------------------------------------
Object.assign(Macintosh.prototype,{
 menuInfo(h){
  const p=this.r32(h),id=this.s16(p),flags=this.r32(p+10),title=this.str(p+14),items=[];
  let q=p+15+this.ram[p+14];
  while(this.ram[q]){
   const name=this.str(q);q+=1+this.ram[q];
   items.push({title:name,key:this.ram[q+1],mark:this.ram[q+2],style:this.ram[q+3],enabled:!!(flags&(1<<(items.length+1)))&&!!(flags&1)});
   q+=4
  }
  return {id,title,items,enabled:!!(flags&1),handle:h}
 },
 itemAt(h,n){
  const p=this.r32(h);let q=p+15+this.ram[p+14];
  for(let i=1;this.ram[q];i++){const at=q;q+=1+this.ram[q];if(i===n)return {at,data:q};q+=4}
  return null
 },
 setFlag(h,n,on){
  const p=this.r32(h)+10,v=this.r32(p),bit=n?1<<n:1;
  this.w32(p,on?(v|bit)>>>0:(v&~bit)>>>0);this.menuChanged=true
 },
 // Visitor choices arrive as mouse-down events in the menu bar, with the
 // chosen item attached for MenuSelect.
 chooseMenu(id,item){this.post({what:1,where:[8,8],menu:(id<<16)|item,modifiers:0})}
});
function drawPictureBits(mac,view,p,end,dst,frame){
 // Picture opcodes of version 1, enough for the PackBitsRect pictures
 // StuntCopter stores. Others stop with an explanation.
 const [ft,fl,fb,fr]=frame,[dt,dl,db,dr]=dst;
 const map=([t,l,b,r])=>[dt+Math.round((t-ft)*(db-dt)/(fb-ft)),dl+Math.round((l-fl)*(dr-dl)/(fr-fl)),dt+Math.round((b-ft)*(db-dt)/(fb-ft)),dl+Math.round((r-fl)*(dr-dl)/(fr-fl))];
 const rect=q=>[view.getInt16(q),view.getInt16(q+2),view.getInt16(q+4),view.getInt16(q+6)];
 let clip=null;
 while(p<end){
  const op=mac.ram[p++];
  if(op===0xff)return;
  if(op===0x00)continue;
  if(op===0x11){p++;continue}
  if(op===0x01){const size=view.getUint16(p);clip=Rgn.decode(view,p);p+=size;continue}
  if(op===0xa0){p+=2;continue}
  if(op===0xa1){p+=2;p+=2+view.getUint16(p);continue}
  if(op===0x98||op===0x90){
   const rowBytes=view.getUint16(p)&0x3fff,bounds=rect(p+2),src=rect(p+10),dstR=rect(p+18),mode=view.getUint16(p+26);
   p+=28;
   const rows=bounds[2]-bounds[0],bits=new Uint8Array(rowBytes*rows);
   for(let y=0;y<rows;y++){
    if(op===0x90||rowBytes<8){bits.set(mac.ram.subarray(p,p+rowBytes),y*rowBytes);p+=rowBytes;continue}
    const n=rowBytes>250?view.getUint16(p):mac.ram[p];p+=rowBytes>250?2:1;
    const stop=p+n;let o=y*rowBytes;
    while(p<stop){
     const c=mac.ram[p++];
     if(c<128){for(let i=0;i<=c;i++)bits[o++]=mac.ram[p++]}
     else if(c!==128){const v=mac.ram[p++];for(let i=0;i<257-c;i++)bits[o++]=v}
    }
   }
   const tmp=mac.newPtr(bits.length);mac.ram.set(bits,tmp);
   const srcBm={base:tmp,row:rowBytes,t:bounds[0],l:bounds[1],b:bounds[2],r:bounds[3]};
   const port=mac.thePort,dstBm=mac.qd.bitmap(port+P.portBits);
   const mask=clip?mapRgn(clip,frame,dst):null;
   mac.qd.copyBits(srcBm,dstBm,src,map(dstR),mode,mask);
   mac.disposePtr(tmp);
   continue
  }
  throw new Stop('This picture uses QuickDraw opcode $'+op.toString(16)+', which this player does not draw.')
 }
}
function mapRgn(rgn,[ft,fl,fb,fr],[dt,dl,db,dr]){
 if(fb-ft===db-dt&&fr-fl===dr-dl)return rgn.offset(dt-ft,dl-fl);
 return Rgn.rect(dt,dl,db,dr)
}
Object.assign(Macintosh.prototype,{
 drawPicture(h,dst){
  const p=this.r32(h),size=this.handleSize(h),frame=this.qd.rect(p+2);
  drawPictureBits(this,this.view,p+10,p+size,dst,frame)
 }
});
// ---- Traps ----------------------------------------------------------------------
define({
 // Windows
 0xa9bd(){// GetNewWindow
  const behind=this.pop32(),storage=this.pop32()&0xffffff,id=this.popS();
  const r=this.resource('WIND',id);if(!r)throw new Stop('Missing WIND '+id);
  const v=new DataView(r.buffer,r.byteOffset,r.byteLength);
  const w=this.newWindow(storage,{rect:[0,2,4,6].map(i=>v.getInt16(i)),proc:v.getInt16(8),visible:r[10],goAway:r[12],refCon:v.getUint32(14),title:pstring(r,18),behind});
  this.result(w,4)
 },
 0xa913(){// NewWindow
  const behind=this.pop32(),refCon=this.pop32(),goAway=this.pop16()>>8,proc=this.popS(),visible=this.pop16()>>8,title=this.str(this.pop32()&0xffffff),rect=this.qd.rect(this.pop32()&0xffffff),storage=this.pop32()&0xffffff;
  this.result(this.newWindow(storage,{rect,proc,visible,goAway,refCon,title,behind}),4)
 },
 0xa924(){this.result(this.frontWindow(),4)},// FrontWindow
 0xa91f(){// SelectWindow
  const w=this.pop32()&0xffffff,prev=this.frontWindow();
  if(this.windows[0]===w&&prev===w)return;
  this.windows.splice(this.windows.indexOf(w),1);this.windows.unshift(w);
  for(let i=0;i<this.windows.length;i++)this.w32(this.windows[i]+W.next,this.windows[i+1]||0);
  if(this.ram[w+W.visible])this.exposeArea(Rgn.rect(...this.winInfo(w).struct));else this.calcVis();
  if(prev&&prev!==w&&this.ram[prev+W.visible])this.drawFrame(prev);
  this.activate(prev)
 },
 0xa916(){// HideWindow
  const w=this.pop32()&0xffffff;if(!this.ram[w+W.visible])return;
  const prev=this.frontWindow();this.ram[w+W.visible]=0;
  this.exposeArea(Rgn.rect(...this.winInfo(w).struct));this.activate(prev===w?0:prev)
 },
 0xa915(){// ShowWindow
  const w=this.pop32()&0xffffff;if(this.ram[w+W.visible])return;
  const prev=this.frontWindow();this.ram[w+W.visible]=1;
  this.exposeArea(Rgn.rect(...this.winInfo(w).struct));this.activate(prev)
 },
 0xa914(){this.removeWindow(this.pop32()&0xffffff)},// DisposeWindow
 0xa92d(){this.removeWindow(this.pop32()&0xffffff)},// CloseWindow
 0xa91a(){const t=this.str(this.pop32()&0xffffff),w=this.pop32()&0xffffff,h=this.r32(w+W.titleHandle);this.setHandleSize(h,t.length+1);this.setString(this.r32(h),t);this.drawFrame(w)},// SetWTitle
 0xa919(){const p=this.pop32()&0xffffff,w=this.pop32()&0xffffff;this.setString(p,this.windowTitle(w))},// GetWTitle
 0xa917(){this.result(this.r32((this.pop32()&0xffffff)+W.refCon),4)},// GetWRefCon
 0xa918(){const v=this.pop32(),w=this.pop32()&0xffffff;this.w32(w+W.refCon,v)},// SetWRefCon
 0xa922(){// BeginUpdate
  const w=this.pop32()&0xffffff,info=this.winInfo(w),vis=this.r32(w+P.visRgn),upd=this.r32(w+W.updateRgn);
  this.savedVis.set(w,this.qd.region(vis));
  this.qd.setRegion(vis,Rgn.combine(this.qd.region(vis),this.qd.region(upd).offset(-info.content[0],-info.content[1]),'and'));
  this.qd.setRegion(upd,new Rgn())
 },
 0xa923(){const w=this.pop32()&0xffffff;if(this.savedVis.has(w)){this.qd.setRegion(this.r32(w+P.visRgn),this.savedVis.get(w));this.savedVis.delete(w)}},// EndUpdate
 0xa928(){const r=this.qd.rect(this.pop32()&0xffffff),w=this.thePort,info=this.winInfo(w);this.invalidate(w,Rgn.rect(...r).offset(info.content[0],info.content[1]))},// InvalRect
 0xa927(){const g=this.qd.region(this.pop32()&0xffffff),w=this.thePort,info=this.winInfo(w);this.invalidate(w,g.offset(info.content[0],info.content[1]))},// InvalRgn
 0xa92a(){const r=this.qd.rect(this.pop32()&0xffffff),w=this.thePort,info=this.winInfo(w),h=this.r32(w+W.updateRgn);this.qd.setRegion(h,Rgn.combine(this.qd.region(h),Rgn.rect(...r).offset(info.content[0],info.content[1]),'diff'))},// ValidRect
 0xa92c(){// FindWindow
  const out=this.pop32()&0xffffff,[h,v]=this.popPoint();
  this.w32(out,0);
  if(v<BAR){this.result(1);return}
  for(const w of this.windows){
   const info=this.winInfo(w);if(!info.visible)continue;
   const [t,l,b,r]=info.struct;
   if(v>=t&&v<b&&h>=l&&h<r){
    this.w32(out,w);const [ct,cl,cb,cr]=info.content;
    this.result(v>=ct&&v<cb&&h>=cl&&h<cr?3:4);return
   }
  }
  this.result(0)
 },
 0xa904(){this.pop32()},// DrawGrowIcon
 // Controls
 0xa9be(){// GetNewControl
  const w=this.pop32()&0xffffff,id=this.popS(),r=this.resource('CNTL',id);
  if(!r)throw new Stop('Missing CNTL '+id);
  const v=new DataView(r.buffer,r.byteOffset,r.byteLength);
  this.result(this.newControl(w,{rect:[0,2,4,6].map(i=>v.getInt16(i)),value:v.getInt16(8),visible:r[10],max:v.getInt16(12),min:v.getInt16(14),proc:v.getInt16(16),refCon:v.getUint32(18),title:pstring(r,22)}),4)
 },
 0xa957(){const h=this.pop32()&0xffffff,c=this.control(h);if(!this.ram[c+C.vis]){this.ram[c+C.vis]=255;this.drawControl(h)}},// ShowControl
 0xa958(){this.hideControl(this.pop32()&0xffffff)},// HideControl
 0xa959(){// MoveControl
  const v=this.popS(),h=this.popS(),ch=this.pop32()&0xffffff,c=this.control(ch),vis=this.ram[c+C.vis];
  if(vis)this.hideControl(ch);
  const [t,l,b,r]=this.qd.rect(c+C.rect);this.qd.setRect(c+C.rect,[v,h,v+b-t,h+r-l]);
  if(vis){this.ram[c+C.vis]=255;this.drawControl(ch)}
 },
 0xa95c(){// SizeControl
  const hgt=this.popS(),wid=this.popS(),ch=this.pop32()&0xffffff,c=this.control(ch),vis=this.ram[c+C.vis];
  if(vis)this.hideControl(ch);
  const [t,l]=this.qd.rect(c+C.rect);this.qd.setRect(c+C.rect,[t,l,t+hgt,l+wid]);
  if(vis){this.ram[c+C.vis]=255;this.drawControl(ch)}
 },
 0xa95f(){// SetCTitle
  const s=this.str(this.pop32()&0xffffff),ch=this.pop32()&0xffffff;
  const old=this.control(ch);
  this.setHandleSize(ch,41+s.length);const c=this.control(ch);void old;
  this.setString(c+C.title,s);if(this.ram[c+C.vis])this.drawControl(ch)
 },
 0xa95e(){const p=this.pop32()&0xffffff,c=this.control(this.pop32()&0xffffff);this.setString(p,this.str(c+C.title))},// GetCTitle
 0xa95d(){const v=this.pop16()&255,h=this.pop32()&0xffffff,c=this.control(h);if(this.ram[c+C.hilite]!==v){this.ram[c+C.hilite]=v;this.drawControl(h)}},// HiliteControl
 0xa960(){this.result(this.r16(this.control(this.pop32()&0xffffff)+C.value))},// GetCtlValue
 0xa963(){const v=this.pop16(),h=this.pop32()&0xffffff;this.w16(this.control(h)+C.value,v);this.drawControl(h)},// SetCtlValue
 0xa969(){const w=this.pop32()&0xffffff;for(const h of this.controls(w).reverse())this.drawControl(h)},// DrawControls
 0xa96c(){// FindControl
  const out=this.pop32()&0xffffff,w=this.pop32()&0xffffff,[h,v]=this.popPoint();
  this.w32(out,0);
  for(const ch of this.controls(w)){
   const c=this.control(ch),[t,l,b,r]=this.qd.rect(c+C.rect);
   if(this.ram[c+C.vis]&&this.ram[c+C.hilite]!==255&&v>=t&&v<b&&h>=l&&h<r){this.w32(out,ch);this.result(10);return}
  }
  this.result(0)
 },
 0xa968(){// TrackControl: the click was a press and release inside.
  this.pop32();this.pop32();const ch=this.pop32()&0xffffff;
  this.flash=ch;this.result(10)
 },
 0xa955(){const h=this.pop32()&0xffffff,c=this.control(h),w=this.r32(c+C.owner);this.hideControl(h);this.w32(w+W.controls,this.controls(w).filter(x=>x!==h).reduce((n,x)=>x,0));this.disposeHandle(h)},// DisposeControl
 // Dialogs
 0xa97c(){// GetNewDialog
  const behind=this.pop32(),storage=this.pop32()&0xffffff,id=this.popS();
  const r=this.resource('DLOG',id);if(!r)throw new Stop('Missing DLOG '+id);
  const v=new DataView(r.buffer,r.byteOffset,r.byteLength);
  const visible=r[10];
  const d=this.newWindow(storage,{rect:[0,2,4,6].map(i=>v.getInt16(i)),proc:v.getInt16(8),visible:false,goAway:r[12],refCon:v.getUint32(14),title:pstring(r,20),behind,dialog:true});
  const ditl=this.resource('DITL',v.getInt16(18));
  const items=this.newHandle(ditl.length);this.ram.set(ditl,this.r32(items));
  this.w32(d+D.items,items);this.w32(d+D.textH,0);this.w16(d+D.editField,0xffff);this.w16(d+D.editOpen,0);this.w16(d+D.defItem,1);
  for(const item of this.dialogItems(d))if((item.kind&127)===4||(item.kind&127)===5||(item.kind&127)===6){
   const ch=this.newControl(d,{rect:item.rect,title:String.fromCharCode(...item.data),visible:false,value:0,min:0,max:1,proc:(item.kind&3),refCon:0});
   this.w32(item.at,ch);this.ram[this.control(ch)+C.vis]=255
  }
  if(visible){this.ram[d+W.visible]=1;const prev=this.windows.find(x=>x!==d&&this.ram[x+W.visible]);this.exposeArea(Rgn.rect(...this.winInfo(d).struct));this.activate(prev)}
  this.result(d,4)
 },
 0xa991(){// ModalDialog: wait for a click on an enabled item or Return
  const sp=this.cpu.a[7],hitPtr=this.r32(sp)&0xffffff,d=this.frontWindow();
  if(!d||this.r16(d+W.kind)!==2)throw new Stop('ModalDialog without a dialog in front.');
  const upd=this.qd.region(this.r32(d+W.updateRgn));
  if(!upd.empty){this.qd.setRegion(this.r32(d+W.updateRgn),new Rgn());this.drawDialog(d)}
  this.modal=d;
  let hit=0;
  while(this.events.length&&!hit){
   const e=this.events.shift();
   if(e.what===3||e.what===5){const ch=e.message&255;if(ch===13||ch===3)hit=this.s16(d+D.defItem)||1}
   if(e.what===1){
    const [h,v]=this.dialogLocal(d,e.where);
    for(const item of this.dialogItems(d))if(!(item.kind&128)){const [t,l,b,r]=item.rect;if(v>=t&&v<b&&h>=l&&h<r){hit=item.n;break}}
   }
  }
  if(!hit){this.cpu.pc-=2;this.yieldNow();return}
  this.modal=null;this.pop32();this.pop32();this.w16(hitPtr,hit)
 },
 0xa981(){this.drawDialog(this.pop32()&0xffffff)},// DrawDialog
 0xa983(){this.removeWindow(this.pop32()&0xffffff)},// DisposDialog
 0xa982(){this.removeWindow(this.pop32()&0xffffff)},// CloseDialog
 0xa98d(){// GetDItem
  const box=this.pop32()&0xffffff,item=this.pop32()&0xffffff,type=this.pop32()&0xffffff,n=this.popS(),d=this.pop32()&0xffffff;
  const it=this.dialogItems(d)[n-1];if(!it)return;
  this.w16(type,it.kind);this.w32(item,it.handle);this.qd.setRect(box,it.rect)
 },
 // Menus
 0xa9bf(){this.result(this.getResource('MENU',this.popS()),4)},// GetMenu
 0xa935(){const before=this.popS(),h=this.pop32()&0xffffff;if(this.menuBar.includes(h))return;const i=this.menuBar.findIndex(m=>this.menuInfo(m).id===before);if(i<0)this.menuBar.push(h);else this.menuBar.splice(i,0,h);this.menuChanged=true},// InsertMenu
 0xa936(){const id=this.popS();this.menuBar=this.menuBar.filter(h=>this.menuInfo(h).id!==id);this.menuChanged=true},// DeleteMenu
 0xa94d(){this.pop32();this.pop32()},// AddResMenu: no desk accessories here
 0xa945(){const on=this.pop16()>>8,n=this.popS(),h=this.pop32()&0xffffff,it=this.itemAt(h,n);if(it){this.ram[it.data+2]=on?18:0;this.menuChanged=true}},// CheckItem
 0xa939(){const n=this.popS(),h=this.pop32()&0xffffff;this.setFlag(h,n,true)},// EnableItem
 0xa93a(){const n=this.popS(),h=this.pop32()&0xffffff;this.setFlag(h,n,false)},// DisableItem
 0xa946(){const p=this.pop32()&0xffffff,n=this.popS(),h=this.pop32()&0xffffff,it=this.itemAt(h,n);this.setString(p,it?this.str(it.at):'')},// GetItem
 0xa93e(){// MenuKey
  const ch=String.fromCharCode(this.pop16()&255).toUpperCase();
  for(const h of this.menuBar){const m=this.menuInfo(h);const i=m.items.findIndex(x=>x.key&&String.fromCharCode(x.key).toUpperCase()===ch);if(i>=0&&m.enabled&&m.items[i].enabled){this.result(((m.id<<16)|(i+1))>>>0,4);return}}
  this.result(0,4)
 },
 0xa9b6(){this.pop32();this.result(0)},// OpenDeskAcc
 0xa9c2(){this.pop16();this.result(0,1)},// SystemEdit
 // Pictures and numbers
 0xa8f6(){const r=this.qd.rect(this.pop32()&0xffffff),h=this.pop32()&0xffffff;if(h)this.drawPicture(h,r)},// DrawPicture
 0xa8f9(){// MapPt
  const dst=this.qd.rect(this.pop32()&0xffffff),src=this.qd.rect(this.pop32()&0xffffff),p=this.pop32()&0xffffff;
  const v=this.s16(p),h=this.s16(p+2);
  this.w16(p,dst[0]+Math.trunc((v-src[0])*(dst[2]-dst[0])/(src[2]-src[0])));this.w16(p+2,dst[1]+Math.trunc((h-src[1])*(dst[3]-dst[1])/(src[3]-src[1])))
 },
 0xa94f(){const b=this.pop32(),a=this.pop32();const v=((a>>16)-(b>>16))&0xffff,h=(((a<<16)>>16)-((b<<16)>>16))&0xffff;this.result(((v<<16)|h)>>>0,4)},// DeltaPoint
 0xa9ee(){// Pack7: NumToString and StringToNum
  const sel=this.pop16();
  if(sel===0)this.setString(this.cpu.a[0]&0xffffff,String(this.cpu.d[0]|0));
  else if(sel===1)this.cpu.d[0]=(parseInt(this.str(this.cpu.a[0]&0xffffff),10)||0)>>>0;
  else throw new Stop('Unsupported Pack7 routine '+sel)
 },
 0xa9a0(){const id=this.popS(),t=fourcc(this.pop32());this.result(this.getResource(t,id),4)}// GetResource
});
Object.assign(Macintosh.prototype,{init2(){this.windowProc=new Map();this.savedVis=new Map();this.activations=[]}});
