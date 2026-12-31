// Motorola 6800 interpreter for Super-Wumpus (Jack Emmerichs, PAPERBYTE 1978).
// ROM-free CPU. The four MIKBUG console entry points use the register
// conventions in the Rev. 9 listing. No monitor code is included.
const H=32,I=16,N=8,Z=4,V=2,C=1;
const signed=x=>x<<24>>24;
const hex=x=>x.toString(16).toUpperCase().padStart(4,'0');

export class M6800 {
  constructor(image,{start=0x20,seed=null}={}){
    this.image=image.slice();this.start=start;this.seed=seed;
    this.ram=new Uint8Array(65536);
    this.restart();
  }
  restart(){
    this.a=this.b=this.x=0;this.sp=0xa042;this.cc=I|0xc0;this.count=0;
    this.ram.fill(0);this.ram.set(this.image,0);
    if(this.seed)for(const [addr,bytes] of this.seed)this.ram.set(bytes,addr);
    this.pc=this.start;
    this.input='';this.output='';this.waiting=this.halted=false;this.reason='';
    return this;
  }
  screen(){return this.output}
  type(text){
    this.input+=String(text).replace(/\r\n?|\n/g,'\r').toUpperCase();
    if(this.input)this.waiting=false;
    return this
  }
  run(maxInstructions=200000){
    let n=0;
    while(!this.waiting&&!this.halted&&n<maxInstructions){this.step();this.count++;n++}
    return n
  }
  word(p){return this.ram[p]<<8|this.ram[p+1&65535]}
  next(){let p=this.pc;this.pc=p+1&65535;return this.ram[p]}
  wide(){return this.next()<<8|this.next()}
  push(v){this.ram[this.sp]=v;this.sp=this.sp-1&65535}
  pull(){this.sp=this.sp+1&65535;return this.ram[this.sp]}
  ret(){this.pc=this.pull()<<8|this.pull()}
  call(p){this.push(this.pc);this.push(this.pc>>8);this.pc=p}
  nz(v,bits=8){
    const sign=1<<(bits-1);v&=2*sign-1;
    this.cc=(this.cc&~(N|Z|V))|(v&sign?N:0)|(v===0?Z:0);return v
  }
  add(u,v,k=0){
    const raw=u+v+k,r=this.nz(raw);
    this.cc=(this.cc&~(C|H))|(raw>255?C:0)|((~(u^v)&(u^r)&128)?V:0)|((u^v^r)&16?H:0);
    return r
  }
  sub(u,v,k=0){
    const raw=u-v-k,r=this.nz(raw);
    this.cc=(this.cc&~C)|(raw<0?C:0)|(((u^v)&(u^r)&128)?V:0);
    return r
  }
  halt(reason){
    this.reason=reason;this.halted=true
  }
  outputChar(b){
    b&=127;
    if(b===13)this.output+='\n';
    if(b>=32&&b<127)this.output+=String.fromCharCode(b);
    if(this.output.length>200000)this.output=this.output.slice(-150000);
  }
  // MIKBUG Rev. 9 entries. OUTEEE leaves A=FF (ten SEC/ROR A), restores B and X,
  // flags from LDX XTEMP. INEEE returns the character with parity cleared and
  // skips rubouts; the terminal echoes locally. PDATA1 stops with X on the 04.
  monitor(){
    const p=this.pc;
    if(p===0xe1ac){
      let c;
      do{
        if(!this.input){this.waiting=true;return}
        c=this.input.charCodeAt(0)&127;this.input=this.input.slice(1);
      }while(c===127);
      this.a=c;if(c>=32||c===13)this.outputChar(c);
    }else if(p===0xe1d1){
      this.outputChar(this.a);this.a=255
    }else if(p===0xe07e){
      for(let k=0;k<4096&&this.ram[this.x]!==4;k++){this.outputChar(this.ram[this.x]);this.x=this.x+1&65535}
      this.a=4;this.cc=(this.cc&~(N|V|C))|Z;this.ret();return
    }else if(p===0xe0cc){
      this.outputChar(32);this.a=255
    }else if(p===0xe0e3){this.halt('Returned to the MIKBUG monitor.');return}
    else{this.halt('Unsupported monitor entry at '+hex(p));return}
    this.nz(this.x,16);this.ret()
  }
  unary(n,v){
    let c=this.cc&C,r=v;
    switch(n){
      case 0:return this.sub(0,v);
      case 3:this.cc|=C;return this.nz(~v);
      case 4:r=v>>1;break;
      case 6:r=(v>>1)|(c<<7);break;
      case 7:r=(v>>1)|(v&128);break;
      case 8:r=v<<1;break;
      case 9:r=(v<<1)|c;break;
      case 10:r=this.nz(v-1);if(v===128)this.cc|=V;return r;
      case 12:r=this.nz(v+1);if(v===127)this.cc|=V;return r;
      case 13:this.cc&=~C;return this.nz(v);
      case 15:this.cc&=~C;return this.nz(0);
      default:this.halt('Unknown shift or register operation.');return v
    }
    c=n>=8?v>>7:v&1;r=this.nz(r);
    this.cc=(this.cc&~C)|c|(c!==(r>>7)?V:0);
    return r
  }
  executable(p){return p<0x1000}
  step(){
    const here=this.pc;
    if(here>=0xe000)return this.monitor();
    if(!this.executable(here)){this.halt('Unexpected transfer to '+hex(here));return}
    const op=this.next(),h=op>>4,l=op&15,cc=this.cc;
    if(h===2){
      const off=signed(this.next()),lt=!!(cc&N)!==!!(cc&V);
      let take;
      switch(l>>1){
        case 0:take=true;break;
        case 1:take=!(cc&(Z|C));break;
        case 2:take=!(cc&C);break;
        case 3:take=!(cc&Z);break;
        case 4:take=!(cc&V);break;
        case 5:take=!(cc&N);break;
        case 6:take=!lt;break;
        case 7:take=!lt&&!(cc&Z);break;
      }
      if((l&1)?!take:take)this.pc=this.pc+off&65535;
      return
    }
    if(h<4){
      switch(op){
        case 1:return;
        case 6:this.cc=this.a&63;return;
        case 7:this.a=cc|192;return;
        case 8:case 9:this.x=(this.x+(op===8?1:-1))&65535;this.cc=(cc&~Z)|(this.x?0:Z);return;
        case 10:this.cc&=~V;return;
        case 11:this.cc|=V;return;
        case 12:this.cc&=~C;return;
        case 13:this.cc|=C;return;
        case 14:this.cc&=~I;return;
        case 15:this.cc|=I;return;
        case 16:this.a=this.sub(this.a,this.b);return;
        case 17:this.sub(this.a,this.b);return;
        case 22:this.b=this.nz(this.a);return;
        case 23:this.a=this.nz(this.b);return;
        case 25:{
          const v=this.a;
          let adjust=((v&15)>9||(cc&H))?6:0;
          if(v>0x99||(cc&C))adjust+=96;
          this.a=this.nz(v+adjust);
          if(v+adjust>255)this.cc|=C;
          return
        }
        case 27:this.a=this.add(this.a,this.b);return;
        case 48:this.x=this.sp+1&65535;return;
        case 49:this.sp=this.sp+1&65535;return;
        case 50:this.a=this.pull();return;
        case 51:this.b=this.pull();return;
        case 52:this.sp=this.sp-1&65535;return;
        case 53:this.sp=this.x-1&65535;return;
        case 54:this.push(this.a);return;
        case 55:this.push(this.b);return;
        case 57:this.ret();return;
        default:this.halt('Unknown instruction '+hex(op)+' at '+hex(here));return;
      }
    }
    if(h<8){
      if(h===4)this.a=this.unary(l,this.a);
      else if(h===5)this.b=this.unary(l,this.b);
      else{
        const p=h===6?(this.x+this.next())&65535:this.wide();
        if(l===14)this.pc=p;
        else{const r=this.unary(l,this.ram[p]);if(l!==13)this.ram[p]=r}
      }
      return
    }
    if(op===0x8d){const off=signed(this.next());this.call(this.pc+off&65535);return}
    const second=h>=12,mode=h&3;
    const word=l===14||l===15||(!second&&l===12);
    let p;
    if(mode===0){p=this.pc;this.pc+=word?2:1}
    else if(mode===1)p=this.next();
    else if(mode===2)p=this.x+this.next()&65535;
    else p=this.wide();
    if(l===13&&!second){this.call(p);return}
    if(word){
      if(l===15){
        const v=this.nz(second?this.x:this.sp,16);
        this.ram[p]=v>>8;this.ram[p+1&65535]=v;
      }else if(l===14){
        const v=this.nz(this.word(p),16);
        if(second)this.x=v;else this.sp=v
      }else{
        const v=this.word(p);
        // Original 6800 CPX preserves carry. N and V depend on high bytes only.
        this.sub(this.x>>8,v>>8);
        this.cc=(this.cc&~(C|Z))|(cc&C)|(this.x===v?Z:0)
      }
      return
    }
    const u=second?this.b:this.a,v=this.ram[p];
    let r;
    switch(l){
      case 0:r=this.sub(u,v);break;
      case 1:this.sub(u,v);return;
      case 2:r=this.sub(u,v,cc&C);break;
      case 4:r=this.nz(u&v);break;
      case 5:this.nz(u&v);return;
      case 6:r=this.nz(v);break;
      case 7:{this.ram[p]=this.nz(u);return}
      case 8:r=this.nz(u^v);break;
      case 9:r=this.add(u,v,cc&C);break;
      case 10:r=this.nz(u|v);break;
      case 11:r=this.add(u,v);break;
      default:this.halt('Unknown instruction '+hex(op)+' at '+hex(here));return;
    }
    if(second)this.b=r;else this.a=r;
  }
}
