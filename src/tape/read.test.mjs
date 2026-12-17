import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {decode,byteAt,dataSound,readDisk,diskURL,readRecording} from './read.js';

const json=p=>JSON.parse(readFileSync(new URL('../../'+p,import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const tapes=json('catalog/tapes.json');
test('Each cassette has distinct printed identity, matching output and bounded disk locations',()=>{
 const catalog=json('docs/catalog.json').filter(r=>r.medium==='cassette');
 assert.deepEqual(catalog.map(r=>r.id).sort(),Object.keys(tapes).sort());
 for(const r of catalog){
  const meta=tapes[r.id];
  assert.equal(r.programHashes[0],json('assets/output/manifest.json')[r.id].edition);
  assert(r.diskMatch&&r.player==='graphics'&&!r.printings);
  assert.equal(meta.first.length,8);assert(meta.starts.length===2&&meta.ends[0]<meta.starts[1]);
  assert.equal(meta.sectors.length,Math.ceil(meta.bytes/256));
  assert(meta.sectors.every((off,i)=>off===meta.sectors[0]-i*256&&off%256===0&&off>=0&&off<143360));
  for(const path of [meta.recording,meta.photo])assert.equal(new URL(path).origin,'https://www.brutaldeluxe.fr')
 }
});

function signal(wrong=false){
 const durations=[];
 const block=values=>{
  durations.push(...Array(2200).fill(14),5,6);
  const check=values.reduce((a,b)=>a^b,255);
  for(const v of [...values,check^(wrong?1:0)])for(let i=7;i>=0;i--){
   if(v>>i&1)durations.push(11,11);else durations.push(5,6)
  }
 };
 for(let copy=0;copy<2;copy++){
  block([10,0,85]);block([91,2,3,4,5,6,7,0,0,0,63])
 }
 durations.push(...Array(2100).fill(14),125);
 const samples=Uint8Array.from(durations.flatMap((n,i)=>Array(n).fill(i%2?220:35)).concat([35,220]));
 return samples
}
test('Decode two copies and ignore a long tone without a short sync pulse',()=>{
 const copies=decode(signal());
 assert.deepEqual([...copies[0].file],[10,0,91,2,3,4,5,6,7,0,0,0]);
 assert.deepEqual(copies[1].file,copies[0].file);
 assert.deepEqual(byteAt(copies[0].times,0).periods,[11,22,11,22,22,11,22,22]);
 assert.equal(byteAt(copies[1].times,20).index,9);
 assert.throws(()=>decode(signal(true)),/checksum/);
 assert.throws(()=>decode(signal().slice(0,5000)));
});
test('The disk player reads only file bytes in reverse-sector order and rejects a changed byte',async()=>{
 const prior=global.fetch;
 try{
  const disk=Uint8Array.from({length:1024},(_,i)=>(i*7+(i>>8))%256);
  disk.set([9,1],512);
  const file=Uint8Array.of(...disk.subarray(512,768),...disk.subarray(256,267));
  const meta={sectors:[512,256],bytes:267};const requested=[];
  global.fetch=async(url,params)=>{
   assert.equal(url,diskURL);assert.equal(params.credentials,'omit');assert.equal(params.redirect,'error');
   const [a,b]=params.headers.Range.slice(6).split('-').map(Number);
   requested.push([a,b]);return new Response(disk.slice(a,b+1),{status:206})
  };
  // A failed fresh read must never enter the cache.
  disk[522]^=1;
  await assert.rejects(readDisk(meta,hash(file)),/do not match/);
  disk[522]^=1;
  assert.deepEqual(requested.splice(0),[[256,266],[512,767]]);
  const loaded=await readDisk(meta,hash(file));
  assert.deepEqual(requested,[[256,266],[512,767]]);assert.deepEqual(loaded,file);
  const sound=dataSound(loaded);
  assert.equal(sound.times.length,265*8+1);
  assert.equal(sound.blob.size,sound.times.at(-1)+44);
  // A later read in this tab reuses a separate copy of the verified bytes.
  disk[522]^=1;loaded[10]^=1;
  assert.deepEqual(await readDisk(meta,hash(file)),file);
  assert.equal(requested.length,2);
  await assert.rejects(readRecording(Uint8Array.of(80,75,3,4),tapes['brians-theme'],hash(file)))
 }finally{global.fetch=prior}
})
