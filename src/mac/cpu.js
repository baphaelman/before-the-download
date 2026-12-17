// Bounded MC68000 subset for unmodified, single-segment Macintosh applications.
// All register and memory accesses stay inside this private buffer. Stop at an
// unsupported instruction, absent Toolbox trap, bad PC or exhausted time slice.
const signed=(value,n)=>value<<(32-8*n)>>(32-8*n);
const mask=n=>n===1?255:n===2?65535:4294967295;
const registers=262144;
const reg=(i,n=4)=>registers+4*i+4-n;
const sp=reg(15);
export class MacCPU {
  ram=new Uint8Array(registers+64);
  view=new DataView(this.ram.buffer);
  pc=0;
  base=0x10000;
  count=0;
  n=false;z=false;v=false;c=false;x=false;
  constructor(code,entry){
    if(code.length>32768)throw Error('Unexpected program size.');
    this.end=this.base+code.length;
    this.ram.set(code,this.base);
    this.setReg(13,0x20000);
    this.setReg(15,0x3e000);
    this.pc=this.base+entry;
  }
  read(a,s){return s===1?this.view.getUint8(a):s===2?this.view.getUint16(a):this.view.getUint32(a)}
  write(a,s,v){
    if(s===1)this.view.setUint8(a,v);
    else if(s===2)this.view.setUint16(a,v);
    else this.view.setUint32(a,v)
  }
  getReg(i){return this.view.getUint32(reg(i))}
  setReg(i,v){this.view.setUint32(reg(i),v)}
  get stack(){return this.view.getUint32(sp)}
  set stack(p){this.view.setUint32(sp,p)}
  pop(s=4){const p=this.stack;this.stack+=Math.max(2,s);return this.read(p,s)}
  push(v,s=4){this.stack-=Math.max(2,s);this.write(this.stack,s,v)}
  word(){const p=this.pc;this.pc+=2;return this.view.getUint16(p)}
  offset(){return signed(this.word(),2)}
  ea(code,s){
    const mode=code>>3,index=code&7,r=8+index;
    if(mode<=1)return reg(code,s);
    const a=this.getReg(r),amount=s===1&&r===15?2:s;
    if(mode===2)return a;
    if(mode===3){this.setReg(r,a+amount);return a}
    if(mode===4){this.setReg(r,a-amount);return a-amount}
    if(mode===5)return a+this.offset();
    if(mode===6||mode===7&&index===3){
      const base=mode===6?a:this.pc;
      const ext=this.word();
      return base+signed(ext,1)+signed(this.getReg(ext>>>12),ext&2048?4:2)
    }
    if(index===0)return this.offset();
    if(index===1)return this.word()*65536+this.word();
    if(index===2)return this.pc+this.offset();
    if(index===4){const p=this.pc;this.pc+=Math.max(s,2);return p+(s===1?1:0)}
    throw Error('Unsupported address mode.');
  }
  condition(i){
    const lt=this.n!==this.v;
    switch(i){
      case 0:return true;case 1:return false;
      case 2:return !this.c&&!this.z;case 3:return this.c||this.z;
      case 4:return !this.c;case 5:return this.c;
      case 6:return !this.z;case 7:return this.z;
      case 8:return !this.v;case 9:return this.v;
      case 10:return !this.n;case 11:return this.n;
      case 12:return !lt;case 13:return lt;
      case 14:return !lt&&!this.z;case 15:return lt||this.z
    }
  }
  flags(value,s){
    const v=signed(value,s);
    this.n=v<0;this.z=v===0;this.v=this.c=false;return v
  }
  math(a,b,s,subtract,compare=false){
    const result=subtract?a-b:a+b;
    const v=this.flags(result,s);
    this.c=result<0||result>mask(s);
    if(!compare)this.x=this.c;
    const an=signed(a,s)<0,bn=signed(b,s)<0;
    this.v=(subtract?an!==bn:an===bn)&&this.n!==an;
    return v
  }
  step(){
    if(this.pc<this.base+4||this.pc>=this.end||this.pc&1)throw Error('Execution left the code segment.');
    this.count++;
    const op=this.word(),h=op>>>12,d=(op>>9)&7,r=op&7,tail=op&63;
    const mid=(op>>6)&7,s=1<<(mid&3);
    if(h===10){this.trap(op);return}
    if(h===6){
      const test=(op>>8)&15,target=this.pc+((op&255)?signed(op,1):this.offset());
      if(test===1)this.push(this.pc);
      if(test===1||this.condition(test))this.pc=target;
      return
    }
    if(h>=1&&h<=3){
      const n=h===1?1:h===2?4:2;
      const v=this.read(this.ea(tail,n),n);
      if(mid===1)this.setReg(8+d,signed(v,n));
      else this.write(this.ea(mid*8+d,n),n,this.flags(v,n));
      return
    }
    if(h===7){this.setReg(d,this.flags(signed(op,1),4));return}
    if(h===5){
      if(s===8){
        const ok=this.condition((op>>8)&15);
        if((tail&56)===8){
          const target=this.pc+this.offset();
          if(!ok){
            const n=(this.read(reg(r,2),2)-1)&65535;
            this.write(reg(r,2),2,n);if(n!==65535)this.pc=target
          }
        }else this.write(this.ea(tail,1),1,ok?255:0);
        return
      }
      const sub=!!(op&256),val=d||8;
      if((tail&56)===8)this.setReg(tail,this.getReg(tail)+(sub?-val:val));
      else {
        const dst=this.ea(tail,s);
        this.write(dst,s,this.math(this.read(dst,s),val,s,sub))
      }
      return
    }
    if(h===4){
      if(op===0x4e75){this.pc=this.pop();return}
      if(op===0x4e71)return;
      if((op&0xfff8)===0x4e50){
        this.push(this.getReg(8+r));this.setReg(8+r,this.stack);
        this.stack+=this.offset();return
      }
      if((op&0xfff8)===0x4e58){
        this.stack=this.getReg(8+r);this.setReg(8+r,this.pop());return
      }
      if(op===0x48e7||op===0x4cdf){
        const list=this.word();
        for(let i=0;i<16;i++)if(list&(1<<i)){
          if(op===0x48e7)this.push(this.getReg(15-i));
          else this.setReg(i,this.pop())
        }
        return
      }
      if((op&0xff80)===0x4e80){
        const target=this.ea(tail,4);
        if(!(op&64))this.push(this.pc);
        this.pc=target;return
      }
      if((op&0xf1c0)===0x41c0){this.setReg(8+d,this.ea(tail,4));return}
      if((op&0xffc0)===0x4840){
        if(tail<8){
          const v=this.getReg(r);this.setReg(r,this.flags((v<<16)|(v>>>16),4))
        }else this.push(this.ea(tail,4));
        return
      }
      if((op&0xffb8)===0x4880){
        const n=op&64?4:2;this.write(reg(r,n),n,this.flags(signed(this.getReg(r),n/2),n));return
      }
      if(s!==8&&[0x42,0x44,0x4a].includes(op>>>8)){
        const dst=this.ea(tail,s),v=this.read(dst,s);
        if((op>>>8)===0x42)this.write(dst,s,this.flags(0,s));
        else if((op>>>8)===0x44)this.write(dst,s,this.math(0,v,s,true));
        else this.flags(v,s);
        return
      }
    }
    if(h===0){
      if(op&256){
        const n=tail<8?4:1,bit=1<<(this.getReg(d)%(8*n)),a=this.ea(tail,n),v=this.read(a,n);
        this.z=!(v&bit);
        if((mid&3)===3)this.write(a,n,v|bit);
        else if(mid&3)throw Error('Unsupported bit instruction.');
        return
      }
      const imm=this.read(this.ea(60,s),s),addr=this.ea(tail,s),v=this.read(addr,s);
      if(d===6)this.math(v,imm,s,true,true);
      else if(d===0||d===1||d===5)this.write(addr,s,this.flags(d===0?v|imm:d===1?v&imm:v^imm,s));
      else throw Error('Unsupported immediate instruction.');
      return
    }
    if(h===14&&s===2){
      const count=op&32?this.getReg(d)&63:d||8;
      let v=this.read(reg(r,s),s),out=false;
      for(let i=0;i<count;i++){
        if(op&256){out=!!(v&32768);v=(v<<1)&65535}
        else{out=!!(v&1);v>>>=1;if((op&24)===24&&out)v|=32768}
      }
      this.write(reg(r,s),s,this.flags(v,s));this.c=out;
      if((op&24)!==24)this.x=out;
      return
    }
    if([8,9,11,12,13].includes(h)){
      if(s===8){
        const n=(h===9||h===13)&&mid===7?4:2;
        const val=this.read(this.ea(tail,n),n);
        if(h===9||h===13){
          this.setReg(8+d,this.getReg(8+d)+(h===9?-1:1)*signed(val,n));return
        }
        const v=this.getReg(d);
        if(h===12){
          this.setReg(d,this.flags(signed(val,2)*signed(v,2),4));return
        }
        if(h===8&&val!==0){
          const a=mid===7?signed(v,4):v,b=mid===7?signed(val,2):val;
          const q=Math.trunc(a/b);
          if(q<(mid===7?-32768:0)||q>(mid===7?32767:65535)){this.v=true;return}
          this.flags(q,2);this.setReg(d,((a%b)<<16)|(q&65535));return
        }
        throw Error('Unsupported arithmetic operation.')
      }
      const rev=mid>=4,adr=this.ea(tail,s);
      const dest=rev?adr:reg(d,s),src=rev?reg(d,s):adr;
      const a=this.read(dest,s),b=this.read(src,s);
      if(h===11&&!rev)this.math(a,b,s,true,true);
      else if(h===13||h===9){
        const carry=rev&&tail<8&&this.x?1:0;
        this.write(dest,s,this.math(a,b+carry,s,h===9))
      }else this.write(dest,s,this.flags(h===11?a^b:h===12?a&b:a|b,s));
      return
    }
    throw Error('Unsupported 68000 instruction '+op.toString(16))
  }
}
