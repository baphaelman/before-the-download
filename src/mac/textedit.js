import {define,Macintosh} from './toolbox.js';
import {Rgn} from './region.js';
import {P} from './quickdraw.js';
// A small TextEdit: one line of editable text in the port's font, with a
// blinking caret, a highlighted selection and a private scrap. It is an
// independent implementation of the calls Explorer (Nibble Mac, May/June
// 1986) makes for its address field; letter shapes come from the
// browser font, as everywhere in these players.
const TE={destRect:0,viewRect:8,selRect:16,lineHeight:24,fontAscent:26,selPoint:28,selStart:32,selEnd:34,active:36,
 clickTime:46,clickLoc:50,caretTime:52,caretState:56,just:58,teLength:60,hText:62,crOnly:72,txFont:74,txFace:76,txMode:78,txSize:80,inPort:82,nLines:94,lineStarts:96};
const BLINK=32;
Object.assign(Macintosh.prototype,{
 te(h){return this.r32(h)&0xffffff},
 teText(h){const t=this.te(h),p=this.r32(this.r32(t+TE.hText))&0xffffff;return String.fromCharCode(...this.ram.subarray(p,p+this.r16(t+TE.teLength)))},
 teSetText(h,s){
  const t=this.te(h),hText=this.r32(t+TE.hText);
  this.setHandleSize(hText,s.length);
  const p=this.r32(hText)&0xffffff;for(let i=0;i<s.length;i++)this.ram[p+i]=s.charCodeAt(i)&255;
  this.w16(this.te(h)+TE.teLength,s.length)
 },
 // Run fn with the record's port and font, then restore the caller's.
 teInPort(h,fn){
  const t=this.te(h),port=this.r32(t+TE.inPort),saved=this.thePort;
  this.thePort=port;
  const keep=[this.r16(port+P.txFont),this.ram[port+P.txFace],this.r16(port+P.txMode),this.r16(port+P.txSize),this.r32(port+P.pnLoc)];
  this.w16(port+P.txFont,this.r16(t+TE.txFont));this.ram[port+P.txFace]=this.ram[t+TE.txFace];this.w16(port+P.txMode,1);this.w16(port+P.txSize,this.r16(t+TE.txSize));
  try{return fn(t,port)}finally{
   this.w16(port+P.txFont,keep[0]);this.ram[port+P.txFace]=keep[1];this.w16(port+P.txMode,keep[2]);this.w16(port+P.txSize,keep[3]);this.w32(port+P.pnLoc,keep[4]);
   this.thePort=saved
  }
 },
 teX(h,n){const t=this.te(h);return this.qd.rect(t+TE.destRect)[1]+(n?this.qd.width(this.teText(h).slice(0,n)):0)},
 teLine(h){const t=this.te(h),[top]=this.qd.rect(t+TE.destRect);return [top,top+this.s16(t+TE.lineHeight)]},
 teHighlight(h){
  const t=this.te(h);
  if(!this.ram[t+TE.active])return;
  const a=this.r16(t+TE.selStart),b=this.r16(t+TE.selEnd),[top,bottom]=this.teLine(h);
  const view=this.qd.rect(t+TE.viewRect),clip=r=>[Math.max(r[0],view[0]),Math.max(r[1],view[1]),Math.min(r[2],view[2]),Math.min(r[3],view[3])];
  if(a===b){if(this.ram[t+TE.caretState]){const x=this.teX(h,a)-1;this.qd.rectVerb('invert',clip([top,x,bottom,x+1]))}}
  else this.qd.rectVerb('invert',clip([top,this.teX(h,a),bottom,this.teX(h,b)]))
 },
 teDraw(h,erase=true){
  this.teInPort(h,t=>{
   const view=this.qd.rect(t+TE.viewRect);
   if(erase)this.qd.rectVerb('erase',view);
   const [top]=this.teLine(h),port=this.thePort;
   this.w16(port+P.pnLoc,top+this.s16(t+TE.fontAscent));this.w16(port+P.pnLoc+2,this.qd.rect(t+TE.destRect)[1]);
   const clip=this.r32(port+P.clipRgn),saved=this.qd.region(clip);
   this.qd.setRegion(clip,Rgn.combine(saved,Rgn.rect(...view),'and'));
   this.qd.text(this.teText(h));
   this.teHighlight(h);
   this.qd.setRegion(clip,saved)
  })
 },
 teSelect(h,a,b){
  const t=this.te(h),n=this.r16(t+TE.teLength);
  a=Math.max(0,Math.min(n,a));b=Math.max(0,Math.min(n,b));if(b<a)[a,b]=[b,a];
  this.w16(t+TE.selStart,a);this.w16(t+TE.selEnd,b);
  this.w8caret(h,1);this.teDraw(h)
 },
 w8caret(h,on){const t=this.te(h);this.ram[t+TE.caretState]=on?255:0;this.w32(t+TE.caretTime,this.ticks)},
 teReplace(h,s){
  const t=this.te(h),text=this.teText(h),a=this.r16(t+TE.selStart),b=this.r16(t+TE.selEnd);
  this.teSetText(h,text.slice(0,a)+s+text.slice(b));
  this.w16(t+TE.selStart,a+s.length);this.w16(t+TE.selEnd,a+s.length);
  this.w8caret(h,1);this.teDraw(h)
 }
});
define({
 0xa9cc(){this.scrap??=''},// TEInit
 0xa9d2(){// TENew
  const view=this.qd.rect(this.pop32()&0xffffff),dest=this.qd.rect(this.pop32()&0xffffff);
  const h=this.newHandle(104),t=this.te(h),port=this.thePort,q=this.qd.portInfo();
  const m=this.font.metrics(q.txFont,q.txSize||12,q.txFace);
  this.qd.setRect(t+TE.destRect,dest);this.qd.setRect(t+TE.viewRect,view);
  this.w16(t+TE.lineHeight,m.ascent+m.descent+m.leading);this.w16(t+TE.fontAscent,m.ascent);
  this.w16(t+TE.txFont,q.txFont);this.ram[t+TE.txFace]=q.txFace;this.w16(t+TE.txMode,1);this.w16(t+TE.txSize,q.txSize);
  this.w32(t+TE.inPort,port);this.w16(t+TE.crOnly,0);this.w16(t+TE.nLines,1);
  this.w32(t+TE.hText,this.newHandle(0));
  this.result(h,4)
 },
 0xa9cd(){const h=this.pop32()&0xffffff;if(!h)return;this.disposeHandle(this.r32(this.te(h)+TE.hText));this.disposeHandle(h)},// TEDispose
 0xa9cf(){// TESetText
  const h=this.pop32()&0xffffff,n=this.pop32(),p=this.pop32()&0xffffff;
  this.teSetText(h,String.fromCharCode(...this.ram.subarray(p,p+n)));
  const t=this.te(h);this.w16(t+TE.selStart,n);this.w16(t+TE.selEnd,n)
 },
 0xa9cb(){const h=this.pop32()&0xffffff;this.result(this.r32(this.te(h)+TE.hText),4)},// TEGetText
 0xa9d3(){const h=this.pop32()&0xffffff;this.pop32();this.teDraw(h)},// TEUpdate
 0xa9d1(){const h=this.pop32()&0xffffff,b=this.pop32(),a=this.pop32();this.teInPort(h,()=>this.teSelect(h,a,b))},// TESetSelect
 0xa9d8(){const h=this.pop32()&0xffffff;this.ram[this.te(h)+TE.active]=1;this.w8caret(h,1);this.teDraw(h)},// TEActivate
 0xa9d9(){const h=this.pop32()&0xffffff;this.teInPort(h,()=>this.teHighlight(h));this.ram[this.te(h)+TE.active]=0;this.teDraw(h)},// TEDeactivate
 0xa9da(){// TEIdle: blink the caret
  const h=this.pop32()&0xffffff,t=this.te(h);
  if(!this.ram[t+TE.active]||this.r16(t+TE.selStart)!==this.r16(t+TE.selEnd))return;
  if(this.ticks-this.r32(t+TE.caretTime)<BLINK)return;
  this.teInPort(h,()=>{this.teHighlight(h);this.w8caret(h,!this.ram[t+TE.caretState]);this.teHighlight(h)})
 },
 0xa9dc(){// TEKey
  const h=this.pop32()&0xffffff,ch=this.pop16()&255,t=this.te(h);
  this.teInPort(h,()=>{
   if(ch===8){
    const a=this.r16(t+TE.selStart),b=this.r16(t+TE.selEnd);
    if(a===b&&a>0)this.w16(t+TE.selStart,a-1);
    this.teReplace(h,'')
   }else if(ch===0x1c||ch===0x1d){const a=this.r16(t+TE.selStart)+(ch===0x1c?-1:1);this.teSelect(h,a,a)}
   else if(ch>=32||ch===13)this.teReplace(h,String.fromCharCode(ch))
  })
 },
 0xa9d4(){// TEClick
  const h=this.pop32()&0xffffff,extend=this.pop16()>>8,[pv,ph]=[this.s16(this.cpu.a[7]),this.s16(this.cpu.a[7]+2)];this.pop32();
  void pv;
  this.teInPort(h,t=>{
   const text=this.teText(h);let n=0;
   while(n<text.length&&(this.teX(h,n)+this.teX(h,n+1))/2<ph)n++;
   if(extend){const a=this.r16(t+TE.selStart);this.teSelect(h,Math.min(a,n),Math.max(a,n))}else this.teSelect(h,n,n)
  })
 },
 0xa9d6(){const h=this.pop32()&0xffffff,t=this.te(h);this.scrap=this.teText(h).slice(this.r16(t+TE.selStart),this.r16(t+TE.selEnd));this.teInPort(h,()=>this.teReplace(h,''))},// TECut
 0xa9d5(){const h=this.pop32()&0xffffff,t=this.te(h);this.scrap=this.teText(h).slice(this.r16(t+TE.selStart),this.r16(t+TE.selEnd))},// TECopy
 0xa9db(){const h=this.pop32()&0xffffff;this.teInPort(h,()=>this.teReplace(h,this.scrap||''))},// TEPaste
 0xa9d7(){const h=this.pop32()&0xffffff;this.teInPort(h,()=>this.teReplace(h,''))},// TEDelete
 0xa9de(){const h=this.pop32()&0xffffff,n=this.pop32(),p=this.pop32()&0xffffff;this.teInPort(h,()=>this.teReplace(h,String.fromCharCode(...this.ram.subarray(p,p+n))))}// TEInsert
});
