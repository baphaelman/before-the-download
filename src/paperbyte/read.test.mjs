import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFrame,assemble,pages,scanURL} from './read.mjs';
import {M6800} from './cpu.js';

// Synthetic patterns only. No part of the historical program is needed.
function bars(id,data){
 const bytes=[id,data.length,...data];
 const check=(-bytes.reduce((a,b)=>a+b))&255;
 return [3,...[0x96,check,...bytes].flatMap(x=>Array.from({length:8},(_,i)=>x&(128>>i)?10:4)),4]
}
test('Paperbyte reads high bit first and requires sync, checksum, sequence and a stop bar',()=>{
 const widths=bars(42,[0,2,0xf1]);
 assert.deepEqual(parseFrame(widths,42,7),Uint8Array.of(0,2,0xf1));
 assert.equal(parseFrame(widths,43,7),undefined);
 assert.equal(parseFrame(widths.slice(0,-1),42,7),undefined);
 for(const place of [1,9,33,52,widths.length-1]){
  const bad=widths.slice();
  bad[place]=bad[place]===10?4:10;
  assert.equal(parseFrame(bad,42,7),undefined)
 }
 assert.deepEqual(parseFrame(bars(159,[]),159,7),new Uint8Array());
 assert.equal(parseFrame(bars(158,[]),158,7),undefined);
 assert.equal(parseFrame(bars(159,[0,0,42]),159,7),undefined)
});
test('Paperbyte scans cover four distinct pages of forty columns each',()=>{
 assert.equal(pages.length,4);
 for(const [i,page] of pages.entries()){
  assert.equal(page.x.length,40);
  assert.ok(page.x.every((v,j)=>v>11&&v<2221&&(!j||page.x[j-1]<v)));
  assert.ok(scanURL(i).endsWith('_00'+(66+i)+'.jp2/full/2233,/0/default.jpg'))
 }
});
test('Paperbyte requires a continuous image and an end frame',()=>{
 let next=0;
 const frames=Array.from({length:159},(_,i)=>{
  const n=i<80?25:24;
  const frame=Uint8Array.of(next>>8,next&255,...Array(n).fill(i));
  next+=n;return frame
 });
 frames.push(new Uint8Array());
 const image=assemble(frames);
 assert.equal(image.length,3896);
 assert.equal(image.at(-1),158);
 assert.throws(()=>assemble(frames.slice(0,-1)),/last frame/);
 const short=frames.slice();
 short[158]=short[158].slice(0,-1);
 assert.throws(()=>assemble(short),/Incomplete/);
 frames[2][1]++;
 assert.throws(()=>assemble(frames),/address/)
});
test('6800 waits at the terminal, echoes the input, prints and exits to the monitor',()=>{
 const cpu=new M6800(Uint8Array.of(0xbd,0xe1,0xac,0xbd,0xe1,0xd1,0x7e,0xe0,0xe3),{start:0});
 cpu.run();assert.ok(cpu.waiting);
 cpu.type('d');cpu.run();
 assert.equal(cpu.screen(),'DD');
 assert.ok(cpu.halted);
 cpu.restart();cpu.run();
 assert.ok(cpu.waiting);
 assert.equal(cpu.screen(),'')
});
