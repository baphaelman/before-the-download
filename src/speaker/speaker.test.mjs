import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const code=await build({entryPoints:[fileURLToPath(new URL('./index.ts',import.meta.url))],
 bundle:true,write:false,platform:'node',format:'esm'});
const {speakerPort,wave}=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'));
function portWith(code){
 const p=speakerPort();
 code.forEach((n,i)=>assert(p.write(i+770,n)));
 return p
}
test('A synthetic sequence of switch reads becomes a bounded sound buffer',()=>{
 const p=portWith([0xad,0x30,0xc0,0xad,0x30,0xc0,0x60]);
 const tone=p.play();
 assert.equal(tone.edges.length,2);
 assert(tone.edges[0]<tone.edges[1]&&tone.edges[1]<tone.seconds);
 const samples=wave({edges:[.01,.02],seconds:.03},48000);
 assert.equal(samples.length,1440);
 assert(samples[300]<0&&samples[700]>0&&samples[1100]<0);
 assert(samples[0]===0&&samples.at(-1)===0);assert(Math.max(...samples)<.06);
});
test('The virtual speaker rejects other operations, escapes and runaway loops',()=>{
 const p=speakerPort();
 assert(!p.write(767,1));assert(p.write(791,0));assert(!p.write(791,1));assert(!p.write(794,0));assert(!p.write(0xc030,1));
 assert.throws(()=>p.write(770,512),/Invalid/);
 for(const bad of [[0x00],[0x4c,0,0],[0x4c,2,3],[0xce,0,4,0x60]]){
  assert.throws(()=>portWith(bad).play(),/Unsupported/);
 }
});
