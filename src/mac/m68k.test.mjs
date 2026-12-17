import test from 'node:test';
import assert from 'node:assert/strict';
import {M68000} from './m68k.js';
import {Rgn,ovalRgn} from './region.js';

// Small hand-assembled programs. The full instruction set was also
// compared privately with an independent 68000 core on random cases.
function run(words,setup=()=>{}){
 const mem=new Uint8Array(0x10000),cpu=new M68000(mem,()=>{throw Error('trap')});
 words.forEach((w,i)=>{mem[0x1000+2*i]=w>>8;mem[0x1001+2*i]=w&255});
 cpu.pc=0x1000;cpu.a[7]=0x8000;setup(cpu,mem);
 while(cpu.pc<0x1000+2*words.length)cpu.step();
 return cpu
}
test('Arithmetic, flags and extension words follow the 68000',()=>{
 // moveq #-5,d0; muls.w #7,d0; divs.w #4,d0; move.l d0,d1; swap d1
 const c=run([0x70fb,0xc1fc,0x0007,0x81fc,0x0004,0x2200,0x4841]);
 assert.equal(c.d[0]>>>0,((-3&0xffff)<<16|(-8&0xffff))>>>0);// remainder -3, quotient -8
 assert.equal(c.d[1]&0xffff,0xfffd);
 // move.w #$7fff,d2; addq.w #1,d2 overflows
 const v=run([0x343c,0x7fff,0x5242]);
 assert.equal(v.d[2]&0xffff,0x8000);assert(v.v&&v.n&&!v.c);
 // lsl.l #1 moves the top bit into X; roxr.l #1 brings it back
 const s=run([0x263c,0x8000,0x0001,0xe38b,0xe293]);
 assert.equal(s.d[3]>>>0,0x80000001);
});
test('MOVEM, LINK and UNLK keep the stack balanced',()=>{
 const c=run([0x4e56,0xfff8,0x48e7,0xc0c0,0x4cdf,0x0303,0x4e5e],(cpu)=>{cpu.d[0]=1;cpu.d[1]=2;cpu.a[0]=3;cpu.a[1]=4;cpu.a[6]=0x1234});
 assert.equal(c.a[7],0x8000);assert.equal(c.a[6],0x1234);assert.deepEqual([c.d[0],c.d[1],c.a[0],c.a[1]],[1,2,3,4])
});
test('Unsupported operations stop instead of guessing',()=>{
 assert.throws(()=>run([0xf000]),/F-line/);
 assert.throws(()=>run([0x7000,0x81c0]),/Division by zero/)
});
test('Regions survive the Macintosh inversion-point format',()=>{
 const shape=Rgn.combine(ovalRgn(10,10,40,60),Rgn.rect(20,0,25,80),'or');
 const bytes=shape.encode(),view=new DataView(bytes.buffer);
 assert.equal(view.getUint16(0),bytes.length);
 const back=Rgn.decode(view,0);
 for(let y=0;y<50;y++)for(let x=0;x<90;x++)assert.equal(back.has(y,x),shape.has(y,x));
 assert.equal(Rgn.rect(1,2,3,4).encode().length,10)
});
