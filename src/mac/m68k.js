// A complete user-mode MC68000 interpreter for unmodified Macintosh
// applications. Every access stays inside the private memory array. A-line
// words go to the supplied Toolbox handler. Exceptions, privileged
// instructions and F-line words stop the program with an error: no
// Macintosh ROM or vector table exists behind them.
const MASK=[0,0xff,0xffff,0,0xffffffff];
const MSB=[0,0x80,0x8000,0,0x80000000];
const trunc=(v,s)=>s===4?v>>>0:v&MASK[s];
const sext=(v,s)=>s===1?(v<<24)>>24:s===2?(v<<16)>>16:v|0;
const SIZE=[1,2,4];
// Locations resolved by resolve(): 0 data register, 1 address register,
// 2 memory, 3 immediate.
export class M68000 {
 constructor(memory,trap){
  this.mem=memory;
  this.view=new DataView(memory.buffer,memory.byteOffset,memory.byteLength);
  this.limit=memory.length;
  this.trap=trap;
  this.d=new Uint32Array(8);
  this.a=new Uint32Array(8);
  this.pc=0;this.sr=0x2000;
  this.x=this.n=this.z=this.v=this.c=false;
  this.kind=0;this.where=0;this.imm=0;
  this.count=0;
 }
 // Memory, big-endian, 24-bit addresses as on the original machine.
 check(a,s){
  a&=0xffffff;
  if(a+s>this.limit)throw Error('Bus error at $'+a.toString(16));
  if(s>1&&(a&1))throw Error('Address error at $'+a.toString(16));
  return a
 }
 r8(a){return this.mem[this.check(a,1)]}
 r16(a){return this.view.getUint16(this.check(a,2))}
 r32(a){return this.view.getUint32(this.check(a,4))}
 w8(a,v){this.mem[this.check(a,1)]=v}
 w16(a,v){this.view.setUint16(this.check(a,2),v&0xffff)}
 w32(a,v){this.view.setUint32(this.check(a,4),v>>>0)}
 read(a,s){return s===1?this.r8(a):s===2?this.r16(a):this.r32(a)}
 write(a,s,v){if(s===1)this.w8(a,v&255);else if(s===2)this.w16(a,v);else this.w32(a,v)}
 fetch(){const v=this.r16(this.pc);this.pc=(this.pc+2)>>>0;return v}
 fetch32(){const v=this.r32(this.pc);this.pc=(this.pc+4)>>>0;return v}
 push16(v){this.a[7]-=2;this.w16(this.a[7],v)}
 push32(v){this.a[7]-=4;this.w32(this.a[7],v)}
 pop16(){const v=this.r16(this.a[7]);this.a[7]+=2;return v}
 pop32(){const v=this.r32(this.a[7]);this.a[7]+=4;return v}
 get ccr(){return (this.x?16:0)|(this.n?8:0)|(this.z?4:0)|(this.v?2:0)|(this.c?1:0)}
 set ccr(v){this.x=!!(v&16);this.n=!!(v&8);this.z=!!(v&4);this.v=!!(v&2);this.c=!!(v&1)}
 // Brief extension word: d8(An,Xn) and d8(PC,Xn).
 indexed(base){
  const ext=this.fetch();
  const r=(ext>>12)&7;
  let x=ext&0x8000?this.a[r]:this.d[r];
  if(!(ext&0x800))x=sext(x,2);
  return (base+x+sext(ext&255,1))>>>0
 }
 // Effective address of a memory operand. Updates the register for
 // (An)+ and -(An).
 address(mode,reg,s){
  switch(mode){
   case 2:return this.a[reg];
   case 3:{const p=this.a[reg];this.a[reg]+=(s===1&&reg===7)?2:s;return p}
   case 4:{this.a[reg]-=(s===1&&reg===7)?2:s;return this.a[reg]}
   case 5:return (this.a[reg]+sext(this.fetch(),2))>>>0;
   case 6:return this.indexed(this.a[reg]);
   case 7:
    switch(reg){
     case 0:return sext(this.fetch(),2)>>>0;
     case 1:return this.fetch32();
     case 2:{const base=this.pc;return (base+sext(this.fetch(),2))>>>0}
     case 3:return this.indexed(this.pc);
    }
  }
  throw Error('Invalid addressing mode '+mode+'/'+reg)
 }
 resolve(mode,reg,s){
  if(mode===0){this.kind=0;this.where=reg;return}
  if(mode===1){this.kind=1;this.where=reg;return}
  if(mode===7&&reg===4){
   this.kind=3;
   this.imm=s===4?this.fetch32():s===2?this.fetch():this.fetch()&255;return
  }
  this.kind=2;this.where=this.address(mode,reg,s)
 }
 get_(s){
  switch(this.kind){
   case 0:return trunc(this.d[this.where],s);
   case 1:return s===4?this.a[this.where]:this.a[this.where]&MASK[s];
   case 2:return this.read(this.where,s);
   default:return this.imm
  }
 }
 put(s,v){
  if(this.kind===0){
   const r=this.where;
   this.d[r]=s===4?v:(this.d[r]&~MASK[s])|(v&MASK[s])
  }else if(this.kind===1)this.a[this.where]=s===4?v:sext(v,s);
  else if(this.kind===2)this.write(this.where,s,v);
  else throw Error('Write to an immediate operand')
 }
 load(mode,reg,s){
  if(mode===0)return s===4?this.d[reg]:this.d[reg]&MASK[s];
  if(mode===1)return s===4?this.a[reg]:this.a[reg]&MASK[s];
  this.resolve(mode,reg,s);return this.get_(s)
 }
 setD(r,s,v){this.d[r]=s===4?v:(this.d[r]&~MASK[s])|(v&MASK[s])}
 nz(v,s){this.n=(v&MSB[s])!==0;this.z=trunc(v,s)===0}
 logic(v,s){v=trunc(v,s);this.nz(v,s);this.v=this.c=false;return v}
 add(dst,src,s,extend=false){
  const raw=dst+src+(extend&&this.x?1:0),r=trunc(raw,s);
  this.c=this.x=raw>MASK[s];
  this.v=((src^r)&(dst^r)&MSB[s])!==0;
  this.n=(r&MSB[s])!==0;
  if(extend){if(r)this.z=false}else this.z=r===0;
  return r
 }
 sub(dst,src,s,extend=false,compare=false){
  const borrow=extend&&this.x?1:0,r=trunc(dst-src-borrow,s);
  const c=src+borrow>dst;
  this.v=((dst^src)&(dst^r)&MSB[s])!==0;
  this.n=(r&MSB[s])!==0;
  if(extend){if(r)this.z=false}else this.z=r===0;
  this.c=c;if(!compare)this.x=c;
  return r
 }
 condition(cc){
  switch(cc){
   case 0:return true;case 1:return false;
   case 2:return !this.c&&!this.z;case 3:return this.c||this.z;
   case 4:return !this.c;case 5:return this.c;
   case 6:return !this.z;case 7:return this.z;
   case 8:return !this.v;case 9:return this.v;
   case 10:return !this.n;case 11:return this.n;
   case 12:return this.n===this.v;case 13:return this.n!==this.v;
   case 14:return !this.z&&this.n===this.v;default:return this.z||this.n!==this.v
  }
 }
 fail(op){throw Error('Unsupported 68000 instruction $'+op.toString(16).padStart(4,'0')+' at $'+((this.pc-2)>>>0).toString(16))}
 run(limit){
  for(let i=0;i<limit;i++){
   if(this.stopped)return i;
   this.step()
  }
  return limit
 }
 step(){
  this.count++;
  const op=this.fetch();
  switch(op>>>12){
   case 0:return this.group0(op);
   case 1:return this.move(op,1);
   case 2:return this.move(op,4);
   case 3:return this.move(op,2);
   case 4:return this.group4(op);
   case 5:return this.group5(op);
   case 6:return this.branch(op);
   case 7:{
    if(op&0x100)this.fail(op);
    const v=sext(op&255,1)>>>0;this.d[(op>>9)&7]=v;this.logic(v,4);return
   }
   case 8:return this.group8(op);
   case 9:return this.addsub(op,true);
   case 10:return this.trap(op);
   case 11:return this.groupB(op);
   case 12:return this.groupC(op);
   case 13:return this.addsub(op,false);
   case 14:return this.shift(op);
   default:this.pc-=2;throw Error('F-line instruction $'+op.toString(16)+' at $'+this.pc.toString(16))
  }
 }
 move(op,s){
  const v=this.load((op>>3)&7,op&7,s);
  const mode=(op>>6)&7,reg=(op>>9)&7;
  if(mode===1){this.a[reg]=sext(v,s)>>>0;return}
  this.logic(v,s);
  if(mode===0){this.setD(reg,s,v);return}
  this.write(this.address(mode,reg,s),s,v)
 }
 bit(op,n){
  const mode=(op>>3)&7,reg=op&7,type=(op>>6)&3;
  if(mode===0){
   const b=n&31,v=this.d[reg];this.z=!(v&(1<<b));
   if(type===1)this.d[reg]=v^(1<<b);
   else if(type===2)this.d[reg]=v&~(1<<b);
   else if(type===3)this.d[reg]=v|(1<<b);
   return
  }
  this.resolve(mode,reg,1);
  const b=n&7,v=this.get_(1);this.z=!(v&(1<<b));
  if(type===1)this.put(1,v^(1<<b));
  else if(type===2)this.put(1,v&~(1<<b));
  else if(type===3)this.put(1,v|(1<<b))
 }
 group0(op){
  const mode=(op>>3)&7,reg=op&7;
  if(op&0x100){
   if(mode===1){// MOVEP
    const dr=(op>>9)&7,at=(this.a[reg]+sext(this.fetch(),2))>>>0,long=op&0x40;
    if(op&0x80){
     const v=this.d[dr];
     if(long){this.w8(at,v>>>24);this.w8(at+2,v>>>16);this.w8(at+4,v>>>8);this.w8(at+6,v)}
     else{this.w8(at,v>>>8);this.w8(at+2,v)}
    }else if(long)this.d[dr]=((this.r8(at)<<24)|(this.r8(at+2)<<16)|(this.r8(at+4)<<8)|this.r8(at+6))>>>0;
    else this.setD(dr,2,(this.r8(at)<<8)|this.r8(at+2));
    return
   }
   return this.bit(op,this.d[(op>>9)&7])
  }
  const kind=(op>>9)&7;
  if(kind===4)return this.bit(op,this.fetch()&255);
  const size=(op>>6)&3;
  if(size===3)this.fail(op);
  const s=SIZE[size];
  if(mode===7&&reg===4){// to CCR or SR
   const imm=this.fetch();
   const value=s===1?this.ccr:(this.sr&0xff00)|this.ccr;
   let r;
   if(kind===0)r=value|imm;else if(kind===1)r=value&imm;else if(kind===5)r=value^imm;else this.fail(op);
   if(s===2)this.sr=r&0xff00;
   this.ccr=r&31;return
  }
  const imm=s===4?this.fetch32():s===2?this.fetch():this.fetch()&255;
  this.resolve(mode,reg,s);
  const v=this.get_(s);
  switch(kind){
   case 0:return this.put(s,this.logic(v|imm,s));
   case 1:return this.put(s,this.logic(v&imm,s));
   case 2:return this.put(s,this.sub(v,imm,s));
   case 3:return this.put(s,this.add(v,imm,s));
   case 5:return this.put(s,this.logic(v^imm,s));
   case 6:this.sub(v,imm,s,false,true);return;
  }
  this.fail(op)
 }
 movem(op){
  const s=op&0x40?4:2,mode=(op>>3)&7,reg=op&7,list=this.fetch();
  if(op&0x400){// memory to registers
   let at=mode===3?this.a[reg]:this.address(mode,reg,s);
   for(let i=0;i<16;i++)if(list&(1<<i)){
    const v=sext(this.read(at,s),s)>>>0;
    if(i<8)this.d[i]=v;else this.a[i-8]=v;
    at+=s
   }
   if(mode===3)this.a[reg]=at;
   return
  }
  if(mode===4){
   let at=this.a[reg];
   for(let i=0;i<16;i++)if(list&(1<<i)){
    at-=s;const r=15-i;
    this.write(at,s,r<8?this.d[r]:this.a[r-8])
   }
   this.a[reg]=at;return
  }
  let at=this.address(mode,reg,s);
  for(let i=0;i<16;i++)if(list&(1<<i)){
   this.write(at,s,i<8?this.d[i]:this.a[i-8]);at+=s
  }
 }
 group4(op){
  const mode=(op>>3)&7,reg=op&7;
  if((op&0xf1c0)===0x41c0){this.a[(op>>9)&7]=this.address(mode,reg,4);return}
  if((op&0xf1c0)===0x4180){// CHK
   const bound=sext(this.load(mode,reg,2),2),v=sext(this.d[(op>>9)&7],2);
   this.z=(v&0xffff)===0;this.v=this.c=false;
   if(v<0||v>bound){this.n=v<0;throw Error('CHK range exception at $'+(this.pc-2).toString(16))}
   return
  }
  const size=(op>>6)&3;
  switch((op>>8)&15){
   case 0:case 2:case 4:case 6:{
    const which=(op>>9)&3;
    if(size===3){
     if(which===0){this.resolve(mode,reg,2);this.put(2,(this.sr&0xff00)|this.ccr);return}
     if(which===2){this.ccr=this.load(mode,reg,2)&31;return}
     if(which===3){const v=this.load(mode,reg,2);this.sr=v&0xff00;this.ccr=v&31;return}
     this.fail(op)
    }
    const s=SIZE[size];this.resolve(mode,reg,s);
    const v=this.get_(s);
    if(which===0)return this.put(s,this.sub(0,v,s,true));
    if(which===1){this.put(s,0);this.n=this.v=this.c=false;this.z=true;return}
    if(which===2)return this.put(s,this.sub(0,v,s));
    return this.put(s,this.logic(~v,s))
   }
   case 8:
    if(size===0){// NBCD
     this.resolve(mode,reg,1);return this.put(1,this.bcd(0,this.get_(1),true))
    }
    if(size===1){
     if(mode===0){const v=this.d[reg];this.d[reg]=((v>>>16)|(v<<16))>>>0;this.logic(this.d[reg],4);return}
     this.push32(this.address(mode,reg,4));return
    }
    if(mode===0){
     if(size===2)this.setD(reg,2,this.logic(sext(this.d[reg]&255,1),2));
     else this.d[reg]=this.logic(sext(this.d[reg]&0xffff,2)>>>0,4);
     return
    }
    return this.movem(op);
   case 10:
    if(op===0x4afc)throw Error('ILLEGAL instruction at $'+(this.pc-2).toString(16));
    if(size===3){
     this.resolve(mode,reg,1);const v=this.get_(1);this.logic(v,1);this.put(1,v|0x80);return
    }
    this.logic(this.load(mode,reg,SIZE[size]),SIZE[size]);return;
   case 12:return this.movem(op);
   case 14:
    if(size===1){
     if(op===0x4e75){this.pc=this.pop32();return}
     if(op===0x4e71)return;
     if((op&0xfff8)===0x4e50){
      const disp=sext(this.fetch(),2);
      this.push32(this.a[reg]);this.a[reg]=this.a[7];this.a[7]+=disp;return
     }
     if((op&0xfff8)===0x4e58){this.a[7]=this.a[reg];this.a[reg]=this.pop32();return}
     if(op===0x4e77){this.ccr=this.pop16()&31;this.pc=this.pop32();return}
     if(op===0x4e76){if(this.v)throw Error('TRAPV exception');return}
     if((op&0xfff0)===0x4e40)throw Error('TRAP #'+(op&15)+' at $'+(this.pc-2).toString(16));
     this.fail(op)
    }
    if(size===2){const t=this.address(mode,reg,4);this.push32(this.pc);this.pc=t;return}
    if(size===3){this.pc=this.address(mode,reg,4);return}
  }
  this.fail(op)
 }
 group5(op){
  const mode=(op>>3)&7,reg=op&7,size=(op>>6)&3;
  if(size===3){
   const ok=this.condition((op>>8)&15);
   if(mode===1){
    const base=this.pc,disp=sext(this.fetch(),2);
    if(!ok){
     const n=(this.d[reg]-1)&0xffff;this.setD(reg,2,n);
     if(n!==0xffff)this.pc=(base+disp)>>>0
    }
    return
   }
   this.resolve(mode,reg,1);this.put(1,ok?0xff:0);return
  }
  const s=SIZE[size],q=((op>>9)&7)||8;
  if(mode===1){this.a[reg]+=op&0x100?-q:q;return}
  this.resolve(mode,reg,s);
  const v=this.get_(s);
  this.put(s,op&0x100?this.sub(v,q,s):this.add(v,q,s))
 }
 branch(op){
  const base=this.pc;
  let disp=op&255;
  disp=disp===0?sext(this.fetch(),2):sext(disp,1);
  const cc=(op>>8)&15;
  if(cc===1){this.push32(this.pc);this.pc=(base+disp)>>>0;return}
  if(this.condition(cc))this.pc=(base+disp)>>>0
 }
 bcd(dst,src,subtract){
  const x=this.x?1:0;
  let r;
  if(subtract){
   let lo=(dst&15)-(src&15)-x,hi=(dst>>4)-(src>>4);
   if(lo<0){lo+=10;hi--}
   this.c=hi<0;if(hi<0)hi+=10;
   r=((hi<<4)+lo)&255
  }else{
   let lo=(dst&15)+(src&15)+x,hi=(dst>>4)+(src>>4);
   if(lo>9){lo-=10;hi++}
   this.c=hi>9;if(hi>9)hi-=10;
   r=((hi<<4)+lo)&255
  }
  this.x=this.c;if(r)this.z=false;
  return r
 }
 extended(op,subtract,bcd){
  const ry=op&7,rx=(op>>9)&7,s=bcd?1:SIZE[(op>>6)&3];
  const fn=(d,v)=>bcd?this.bcd(d,v,subtract):subtract?this.sub(d,v,s,true):this.add(d,v,s,true);
  if(op&8){
   this.a[ry]-=(s===1&&ry===7)?2:s;const src=this.read(this.a[ry],s);
   this.a[rx]-=(s===1&&rx===7)?2:s;const dst=this.read(this.a[rx],s);
   this.write(this.a[rx],s,fn(dst,src))
  }else this.setD(rx,s,fn(trunc(this.d[rx],s),trunc(this.d[ry],s)))
 }
 group8(op){
  const mode=(op>>3)&7,reg=op&7,dr=(op>>9)&7,opmode=(op>>6)&7;
  if(opmode===3||opmode===7){
   const src=this.load(mode,reg,2);
   if(src===0)throw Error('Division by zero at $'+(this.pc-2).toString(16));
   if(opmode===3){
    const dividend=this.d[dr],q=Math.floor(dividend/src),r=dividend%src;
    this.c=false;
    if(q>0xffff){this.v=true;return}
    this.d[dr]=((r<<16)|q)>>>0;this.v=false;this.n=(q&0x8000)!==0;this.z=q===0;return
   }
   const dividend=this.d[dr]|0,divisor=sext(src,2),q=Math.trunc(dividend/divisor),r=dividend-q*divisor;
   this.c=false;
   if(q>32767||q<-32768){this.v=true;return}
   this.d[dr]=(((r&0xffff)<<16)|(q&0xffff))>>>0;this.v=false;this.n=q<0;this.z=q===0;return
  }
  if((op&0x1f0)===0x100)return this.extended(op,true,true);
  return this.logical(op,(a,b)=>a|b)
 }
 logical(op,fn){
  const mode=(op>>3)&7,reg=op&7,dr=(op>>9)&7,opmode=(op>>6)&7,s=SIZE[opmode&3];
  if(opmode<4){this.setD(dr,s,this.logic(fn(this.d[dr],this.load(mode,reg,s)),s));return}
  this.resolve(mode,reg,s);this.put(s,this.logic(fn(this.get_(s),this.d[dr]),s))
 }
 addsub(op,subtract){
  const mode=(op>>3)&7,reg=op&7,dr=(op>>9)&7,opmode=(op>>6)&7;
  if(opmode===3||opmode===7){
   const s=opmode===3?2:4,v=sext(this.load(mode,reg,s),s);
   this.a[dr]+=subtract?-v:v;return
  }
  const s=SIZE[opmode&3];
  if(opmode>=4&&mode<2)return this.extended(op,subtract,false);
  if(opmode<4){
   const src=this.load(mode,reg,s),dst=trunc(this.d[dr],s);
   this.setD(dr,s,subtract?this.sub(dst,src,s):this.add(dst,src,s));return
  }
  this.resolve(mode,reg,s);
  const dst=this.get_(s),src=trunc(this.d[dr],s);
  this.put(s,subtract?this.sub(dst,src,s):this.add(dst,src,s))
 }
 groupB(op){
  const mode=(op>>3)&7,reg=op&7,dr=(op>>9)&7,opmode=(op>>6)&7;
  if(opmode===3||opmode===7){
   const s=opmode===3?2:4,v=sext(this.load(mode,reg,s),s)>>>0;
   this.sub(this.a[dr],v,4,false,true);return
  }
  const s=SIZE[opmode&3];
  if(opmode<4){this.sub(trunc(this.d[dr],s),this.load(mode,reg,s),s,false,true);return}
  if(mode===1){// CMPM
   const src=this.read(this.a[reg],s);this.a[reg]+=(s===1&&reg===7)?2:s;
   const dst=this.read(this.a[dr],s);this.a[dr]+=(s===1&&dr===7)?2:s;
   this.sub(dst,src,s,false,true);return
  }
  this.resolve(mode,reg,s);this.put(s,this.logic(this.get_(s)^this.d[dr],s))
 }
 groupC(op){
  const mode=(op>>3)&7,reg=op&7,dr=(op>>9)&7,opmode=(op>>6)&7;
  if(opmode===3){
   const r=(this.d[dr]&0xffff)*this.load(mode,reg,2);
   this.d[dr]=r>>>0;this.logic(this.d[dr],4);return
  }
  if(opmode===7){
   const r=Math.imul(sext(this.d[dr],2),sext(this.load(mode,reg,2),2));
   this.d[dr]=r>>>0;this.logic(this.d[dr],4);return
  }
  if((op&0x1f0)===0x100)return this.extended(op,false,true);
  if((op&0x1f8)===0x140){const t=this.d[dr];this.d[dr]=this.d[reg];this.d[reg]=t;return}
  if((op&0x1f8)===0x148){const t=this.a[dr];this.a[dr]=this.a[reg];this.a[reg]=t;return}
  if((op&0x1f8)===0x188){const t=this.d[dr];this.d[dr]=this.a[reg];this.a[reg]=t;return}
  return this.logical(op,(a,b)=>a&b)
 }
 rotate(type,left,v,s,count){
  const msb=MSB[s],mask=MASK[s];
  this.v=false;
  if(count===0){this.c=type===2?this.x:false;this.nz(v,s);return v}
  for(let i=0;i<count;i++){
   const top=(v&msb)!==0,low=(v&1)!==0;
   switch(type){
    case 0:// arithmetic
     if(left){v=trunc(v*2,s);if(((v&msb)!==0)!==top)this.v=true;this.c=this.x=top}
     else{v=trunc((v>>>1)|(top?msb:0),s);this.c=this.x=low}
     break;
    case 1:// logical
     if(left){v=trunc(v*2,s);this.c=this.x=top}
     else{v=v>>>1;this.c=this.x=low}
     break;
    case 2:// rotate through X
     if(left){v=trunc(v*2+(this.x?1:0),s);this.c=this.x=top}
     else{v=trunc((v>>>1)|(this.x?msb:0),s);this.c=this.x=low}
     break;
    default:
     if(left){v=trunc(v*2+(top?1:0),s);this.c=top}
     else{v=trunc((v>>>1)|(low?msb:0),s);this.c=low}
   }
  }
  this.n=(v&msb)!==0;this.z=(v&mask)===0;
  return v
 }
 shift(op){
  const size=(op>>6)&3,left=!!(op&0x100);
  if(size===3){
   this.resolve((op>>3)&7,op&7,2);
   this.put(2,this.rotate((op>>9)&3,left,this.get_(2),2,1));return
  }
  const s=SIZE[size],reg=op&7;
  const count=op&0x20?this.d[(op>>9)&7]&63:(((op>>9)&7)||8);
  this.setD(reg,s,this.rotate((op>>3)&3,left,trunc(this.d[reg],s),s,count))
 }
}
