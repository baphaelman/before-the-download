import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const bundle=await build({entryPoints:[fileURLToPath(new URL('track.ts',import.meta.url))],
 bundle:true,write:false,platform:'node',format:'esm'});
const {renderTrack,rate,frequency}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

// A new two-click experiment. Delay one switch read by the number
// of iterations selected in byte 8. No scan, music or ROM required.
function experiment(){
 const lines=[];
 const routine=[0xad,0x30,0xc0,0xa4,8,0x88,0xd0,0xfd,0xad,0x30,0xc0,0x60];
 const poke=(n,v)=>[0xb9,n+','+v];
 routine.forEach((v,i)=>lines.push(poke(768+i,v)));
 lines.push(poke(8,40),[0x8c,'768'],[0x81,'Z',0xd0,'1',0xc1,'6:',0x82,'Z'],
  poke(8,80),[0x8c,'768'],[0x80]);
 const data=[0,0];
 lines.forEach((parts,index)=>{
  const body=parts.flatMap(p=>typeof p==='number'?[p]:Array.from(p,k=>k.charCodeAt(0)));
  const next=2049+data.length+body.length+3;
  data.push(next&255,next>>8,index+1,0,...body,0)
 });
 data.push(0,0);
 data[0]=(data.length-2)&255;data[1]=(data.length-2)>>8;
 return Uint8Array.from(data)
}

test('Switch timing determines pitch and silent gaps in the audio player',async()=>{
 const {notes,duration,blob}=await new Promise((resolve,reject)=>{
  renderTrack(experiment(),(notes,duration,blob)=>resolve({notes,duration,blob}),reject)
 });
 assert.equal(notes.length,2);
 assert.equal(notes[0].start,0);
 assert(notes[0].hz>notes[1].hz);
 assert.equal(frequency({edges:[0,.0005,.001],seconds:.002}),1000);
 assert(notes[1].start-notes[0].tone.seconds>.03);
 assert.equal(blob.type,'audio/wav');
 const bytes=Buffer.from(await blob.arrayBuffer());
 assert.equal(bytes.toString('ascii',0,4),'RIFF');
 assert.equal(bytes.toString('ascii',8,12),'WAVE');
 assert.equal(bytes.readUInt32LE(24),rate);
 assert.equal(bytes.readUInt32LE(40),Math.ceil(duration*rate)*2);
 assert.equal(bytes.length,44+Math.ceil(duration*rate)*2);
 assert(bytes.some((v,i)=>i>=44&&i<90&&v!==0));
 assert(bytes.subarray(100,bytes.length-100).every(v=>v===0));
 assert(bytes.subarray(-50).some(v=>v!==0))
});
