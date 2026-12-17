import {Rgn,ovalRgn,roundRgn,polyRgn} from './region.js';
// One-bit QuickDraw on bitmaps that live in guest memory, so the screen,
// offscreen bitmaps and CopyBits all share the original memory layout.
// Text glyphs come from the host font provider and are approximations.
export const P={device:0,portBits:2,baseAddr:2,rowBytes:6,bounds:8,portRect:16,visRgn:24,clipRgn:28,
 bkPat:32,fillPat:40,pnLoc:48,pnSize:52,pnMode:56,pnPat:58,pnVis:66,txFont:68,txFace:70,txMode:72,
 txSize:74,spExtra:76,fgColor:80,bkColor:84,colrBit:88,patStretch:90,picSave:92,rgnSave:96,polySave:100,grafProcs:104};
export const BLACK=[255,255,255,255,255,255,255,255],WHITE=[0,0,0,0,0,0,0,0];
export class QuickDraw {
 constructor(mac){
  this.mac=mac;
  this.cache=new Map();
  this.recording=null;
  this.dirty=false
 }
 get m(){return this.mac.cpu}
 rect(p){const v=this.mac.view;return [v.getInt16(p),v.getInt16(p+2),v.getInt16(p+4),v.getInt16(p+6)]}
 setRect(p,[t,l,b,r]){const v=this.mac.view;v.setInt16(p,t);v.setInt16(p+2,l);v.setInt16(p+4,b);v.setInt16(p+6,r)}
 pattern(p){return Array.from(this.mac.ram.subarray(p,p+8))}
 bitmap(p){
  const v=this.mac.view;
  return {base:v.getUint32(p)&0xffffff,row:v.getUint16(p+4)&0x3fff,t:v.getInt16(p+6),l:v.getInt16(p+8),b:v.getInt16(p+10),r:v.getInt16(p+12)}
 }
 // Regions stored in handles. Decoded copies are reused while the bytes
 // stay the same.
 region(h){
  if(!h)return new Rgn();
  const p=this.mac.view.getUint32(h)&0xffffff;
  if(!p)return new Rgn();
  const size=this.mac.view.getUint16(p);
  const bytes=this.mac.ram.subarray(p,p+Math.max(10,size));
  const hit=this.cache.get(h);
  if(hit&&hit.p===p&&hit.bytes.length===bytes.length&&hit.bytes.every((b,i)=>b===bytes[i]))return hit.rgn;
  const rgn=Rgn.decode(this.mac.view,p);
  this.cache.set(h,{p,bytes:bytes.slice(),rgn});
  return rgn
 }
 setRegion(h,rgn){
  rgn=rgn.normal();
  const bytes=rgn.encode();
  this.mac.setHandleSize(h,bytes.length);
  const p=this.mac.view.getUint32(h)&0xffffff;
  this.mac.ram.set(bytes,p);
  this.cache.set(h,{p,bytes:bytes.slice(),rgn})
 }
 get port(){return this.mac.thePort}
 // Pixels may change on any bitmap. The host repaints the screen when
 // the screen buffer itself was the target.
 touch(bm){if(bm.base===this.mac.screenBase)this.dirty=true}
 clip(port,bm){
  let area=Rgn.rect(bm.t,bm.l,bm.b,bm.r);
  area=Rgn.combine(area,this.region(this.mac.view.getUint32(port+P.visRgn)),'and');
  area=Rgn.combine(area,this.region(this.mac.view.getUint32(port+P.clipRgn)),'and');
  return area
 }
 // Fill a local-coordinate shape with a pattern in a pattern mode.
 paint(shape,pat,mode,port=this.port){
  if(this.recording&&port===this.mac.thePort)return;
  const bm=this.bitmap(port+P.portBits);
  const area=Rgn.combine(shape,this.clip(port,bm),'and');
  if(area.empty)return;
  const ram=this.mac.ram,spans=[],invert=mode>=12;mode&=3;
  for(let y=area.t;y<area.b;y++){
   area.spans(y,spans);
   const row=bm.base+(y-bm.t)*bm.row,prow=pat[(y-bm.t)&7];
   for(let i=0;i<spans.length;i+=2)for(let x=spans[i];x<spans[i+1];x++){
    const dx=x-bm.l,at=row+(dx>>3),bit=128>>(dx&7);
    let on=(prow<<(dx&7))&128;if(invert)on=!on;
    if(mode===0)ram[at]=on?ram[at]|bit:ram[at]&~bit;
    else if(mode===1){if(on)ram[at]|=bit}
    else if(mode===2){if(on)ram[at]^=bit}
    else if(on)ram[at]&=~bit
   }
  }
  this.touch(bm)
 }
 // Drawing by the system itself (window frames, desktop), never recorded.
 paintWith(shape,pat,mode,port){const r=this.recording;this.recording=null;try{this.paint(shape,pat,mode,port)}finally{this.recording=r}}
 portInfo(port=this.port){
  const v=this.mac.view,r=this.mac.ram;
  return {
   pnLoc:[v.getInt16(port+P.pnLoc),v.getInt16(port+P.pnLoc+2)],
   pnSize:[v.getInt16(port+P.pnSize),v.getInt16(port+P.pnSize+2)],
   pnMode:v.getInt16(port+P.pnMode),pnPat:this.pattern(port+P.pnPat),pnVis:v.getInt16(port+P.pnVis),
   bkPat:this.pattern(port+P.bkPat),fillPat:this.pattern(port+P.fillPat),
   txFont:v.getInt16(port+P.txFont),txFace:r[port+P.txFace],txMode:v.getInt16(port+P.txMode),txSize:v.getInt16(port+P.txSize)
  }
 }
 // Shape verbs as in QuickDraw: frame, paint, erase, invert, fill.
 shapeVerb(verb,shape,pat,outline){
  const q=this.portInfo();
  if(this.recording){if(verb==='frame')this.recording.add(shape);return}
  switch(verb){
   case 'frame':if(q.pnVis>=0)this.paint(outline(q.pnSize),q.pnPat,q.pnMode);return;
   case 'paint':if(q.pnVis>=0)this.paint(shape,q.pnPat,q.pnMode);return;
   case 'erase':return this.paint(shape,q.bkPat,8);
   case 'invert':return this.paint(shape,BLACK,10);
   case 'fill':return this.paint(shape,pat,8)
  }
 }
 rectVerb(verb,[t,l,b,r],pat){
  const shape=Rgn.rect(t,l,b,r);
  this.shapeVerb(verb,shape,pat,([pv,ph])=>{
   if(b-t<=2*pv||r-l<=2*ph)return shape;
   return Rgn.combine(shape,Rgn.rect(t+pv,l+ph,b-pv,r-ph),'diff')
  })
 }
 ovalVerb(verb,[t,l,b,r],pat){
  const shape=ovalRgn(t,l,b,r);
  this.shapeVerb(verb,shape,pat,([pv,ph])=>Rgn.combine(shape,ovalRgn(t+pv,l+ph,b-pv,r-ph),'diff'))
 }
 roundVerb(verb,[t,l,b,r],ow,oh,pat){
  const shape=roundRgn(t,l,b,r,ow,oh);
  this.shapeVerb(verb,shape,pat,([pv,ph])=>Rgn.combine(shape,roundRgn(t+pv,l+ph,b-pv,r-ph,ow-2*ph,oh-2*pv),'diff'))
 }
 rgnVerb(verb,rgn,pat){
  this.shapeVerb(verb,rgn,pat,([pv,ph])=>Rgn.combine(rgn,rgn.inset(pv,ph),'diff'))
 }
 polyVerb(verb,points,pat){
  const shape=polyRgn(points);
  if(verb==='frame'){
   if(this.recording){this.recording.add(shape);return}
   for(let i=1;i<points.length;i++)this.line(points[i-1],points[i]);
   return
  }
  this.shapeVerb(verb,shape,pat,()=>shape)
 }
 // Lines are drawn with the pen rectangle swept along the path.
 line([h0,v0],[h1,v1]){
  const q=this.portInfo();
  if(this.recording){this.recording.lines.push([h0,v0,h1,v1]);return}
  if(q.pnVis<0)return;
  const [pv,ph]=q.pnSize;
  if(pv<=0||ph<=0)return;
  const dx=Math.abs(h1-h0),dy=Math.abs(v1-v0),sx=h0<h1?1:-1,sy=v0<v1?1:-1;
  let err=dx-dy,x=h0,y=v0;
  const w=Math.max(dx,dy)+ph+pv+1;
  const m=new Uint8Array(1);
  const t=Math.min(v0,v1),l=Math.min(h0,h1),b=Math.max(v0,v1)+pv,r=Math.max(h0,h1)+ph;
  const mask=new Uint8Array((b-t)*(r-l));
  for(;;){
   for(let j=0;j<pv;j++)for(let i=0;i<ph;i++)mask[(y-t+j)*(r-l)+x-l+i]=1;
   if(x===h1&&y===v1)break;
   const e2=2*err;
   if(e2>-dy){err-=dy;x+=sx}
   if(e2<dx){err+=dx;y+=sy}
  }
  void w;void m;
  this.paint(new Rgn(t,l,b,r,mask).normal(),q.pnPat,q.pnMode)
 }
 // Text, drawn at the pen location and advancing it.
 text(str,extra=null){
  const port=this.port,q=this.portInfo(port),font=this.mac.font;
  const size=q.txSize||12;
  const glyphs=font.render(str,q.txFont,size,q.txFace);
  const [v,h]=q.pnLoc;
  this.mac.view.setInt16(port+P.pnLoc+2,h+glyphs.advance);
  if(this.recording||!glyphs.w)return;
  const bm=this.bitmap(port+P.portBits);
  const t=v-glyphs.ascent,l=h+glyphs.left;
  let area=Rgn.combine(Rgn.rect(t,l,t+glyphs.h,l+glyphs.w),this.clip(port,bm),'and');
  if(extra)area=Rgn.combine(area,extra,'and');
  const ram=this.mac.ram,mode=q.txMode&7,spans=[];
  for(let y=area.t;y<area.b;y++){
   area.spans(y,spans);
   for(let i=0;i<spans.length;i+=2)for(let x=spans[i];x<spans[i+1];x++){
    let on=glyphs.mask[(y-t)*glyphs.w+x-l]===1;
    if(mode>=4)on=!on;
    const dx=x-bm.l,at=bm.base+(y-bm.t)*bm.row+(dx>>3),bit=128>>(dx&7);
    switch(mode&3){
     case 0:ram[at]=on?ram[at]|bit:ram[at]&~bit;break;
     case 1:if(on)ram[at]|=bit;break;
     case 2:if(on)ram[at]^=bit;break;
     default:if(on)ram[at]&=~bit
    }
   }
  }
  this.touch(bm)
 }
 width(str,port=this.port){
  const q=this.portInfo(port);
  return this.mac.font.render(str,q.txFont,q.txSize||12,q.txFace).advance
 }
 // CopyBits between any two bitmaps, with optional scaling and mask.
 copyBits(srcBm,dstBm,src,dst,mode,mask){
  const [st,sl,sb,sr]=src,[dt,dl,db,dr]=dst;
  const sw=sr-sl,sh=sb-st,dw=dr-dl,dh=db-dt;
  if(sw<=0||sh<=0||dw<=0||dh<=0)return;
  let area=Rgn.rect(Math.max(dt,dstBm.t),Math.max(dl,dstBm.l),Math.min(db,dstBm.b),Math.min(dr,dstBm.r));
  const port=this.port;
  if(port&&(this.mac.view.getUint32(port+P.baseAddr)&0xffffff)===dstBm.base)area=Rgn.combine(area,this.clip(port,dstBm),'and');
  if(mask)area=Rgn.combine(area,mask,'and');
  if(area.empty)return;
  const ram=this.mac.ram,spans=[],invert=(mode&4)!==0,op=mode&3;
  const copy=srcBm.base===dstBm.base?ram.slice(srcBm.base,srcBm.base+srcBm.row*(srcBm.b-srcBm.t)):null;
  const srcRam=copy||ram,srcBase=copy?0:srcBm.base;
  for(let y=area.t;y<area.b;y++){
   const sy=st+Math.floor((y-dt)*sh/dh);
   area.spans(y,spans);
   const drow=dstBm.base+(y-dstBm.t)*dstBm.row,srow=srcBase+(sy-srcBm.t)*srcBm.row;
   const inside=sy>=srcBm.t&&sy<srcBm.b;
   for(let i=0;i<spans.length;i+=2)for(let x=spans[i];x<spans[i+1];x++){
    const sx=sl+Math.floor((x-dl)*sw/dw);
    let on=false;
    if(inside&&sx>=srcBm.l&&sx<srcBm.r){const k=sx-srcBm.l;on=(srcRam[srcRow(srow,k)]&(128>>(k&7)))!==0}
    if(invert)on=!on;
    const k=x-dstBm.l,at=drow+(k>>3),bit=128>>(k&7);
    if(op===0)ram[at]=on?ram[at]|bit:ram[at]&~bit;
    else if(op===1){if(on)ram[at]|=bit}
    else if(op===2){if(on)ram[at]^=bit}
    else if(on)ram[at]&=~bit
   }
  }
  this.touch(dstBm)
 }
}
const srcRow=(row,k)=>row+(k>>3);
// Region recording between OpenRgn and CloseRgn: framed shapes add their
// interiors by inversion, and lines form even-odd polygons.
export class Recording {
 constructor(){this.rgn=new Rgn();this.lines=[]}
 add(shape){this.rgn=Rgn.combine(this.rgn,shape,'xor')}
 result(){
  let rgn=this.rgn;
  if(this.lines.length){
   const pts=[];
   for(const [h0,v0,h1,v1] of this.lines){
    if(!pts.length||pts[pts.length-1][0]!==h0||pts[pts.length-1][1]!==v0)pts.push([h0,v0]);
    pts.push([h1,v1])
   }
   rgn=Rgn.combine(rgn,polyRgn(pts),'xor')
  }
  return rgn
 }
}
