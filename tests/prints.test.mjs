import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pngjs from 'pngjs';

const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const records=Object.fromEntries(fs.readdirSync('catalog/editions').filter(p=>p.endsWith('.json')).map(p=>{const item=read('catalog/editions/'+p);return [item.id,item]}));
const map=read('catalog/locations.json'), book=read('catalog/sampler-pages.json'), programs=read('src/sampler/geometry.json');
const sha=b=>createHash('sha256').update(b).digest('hex');

test('Publication dates are distinct from program copyright, source books and early releases',()=>{
 for(const [id] of Object.entries(map.records)){
   const r=records[id];assert(r?.printings?.length,id);
   for(const p of r.printings){
     assert.match(p.printed,/\b(19|20)\d\d\b/,id);
     assert(p.publication&&p.page&&p.url.startsWith('https://'),id)
   }
   if(r.dated)assert(r.dated.label&&Number.isInteger(r.dated.year),id)
 }
 assert.deepEqual(records.mugwump.dated,{year:1978,label:'Source book'});
 assert.equal(records.mugwump.printings[0].printed,'1985');
 assert.equal(records.algebra.dated.year,1983);
 assert.equal(records['hour-glass'].dated.year,1982);
 assert.equal(records.red2blue.dated,undefined)
});

test('Every listed strip lands on an actual page with in-bounds coordinates',()=>{
 for(const [id,views] of Object.entries(map.records)){
  assert(views.length>0,id);
  for(const v of views){
   const [key,n]=v.key.split('-');
   const page=key==='sampler'?book[n]:map.pages[v.key];
   assert(page?.width>0&&page.height>0,id);
   assert(v.boxes.length&&v.boxes.length===v.sequence.length&&v.sequence.length===v.rotations.length,id);
   assert(v.rotations.every(t=>[0,90,180,270].includes(t)),id);
   assert(v.boxes.every(([x,y,w,h])=>x>=0&&y>=0&&w>0&&h>0&&x+w<1.00001&&y+h<1.00001),id);
   if(page.jpeg){
    const url=new URL(page.jpeg);
    assert.equal(url.origin,'https://archive.org');
    assert.match(url.pathname,/^\/download\/.+\/page\/n\d+(?:_w\d+)?[.]jpg$/);
   }else{
    assert(['magazine','sampler'].includes(key));
    assert.match(page.sha256,/^[a-f0-9]{64}$/);
    assert(page.offset>=0&&page.length>0&&page.length<12e6)
   }
   if(page.parts)for(const p of page.parts){
    assert(p.offset>=page.offset&&p.offset+p.length<=page.offset+page.length,id)
   }
  }
  const packet=records[id].stripHeader;
  if(packet){
   const b=Buffer.from(packet,'hex');
   assert.equal(b.length,16);assert.equal(b[12]&127,1)
  }
 }
 for(const [id,calibration] of Object.entries(programs)){
  assert.equal(map.records[id][0].key,'sampler-'+calibration.page);
  assert.equal(book[calibration.page].sha256,calibration.jpeg);
  assert(records[id].programHashes.includes(calibration.file))
 }
});

// Read reconstructed black/white pairs independently of the Python encoder.
test('Nine redrawn strips carry exactly the three redistributable files',()=>{
 const drawings=read('assets/strips/manifest.json');
 for(const [id,bundle] of Object.entries(drawings)){
  assert.equal(records[id].status,'archive');
  const payload=[];
  for(const strip of bundle.strips){
    const image=fs.readFileSync('assets/strips/'+strip.file);assert.equal(sha(image),strip.sha256);
    const {data,width}=pngjs.PNG.sync.read(image),g=bundle.grid;
    const packet=Buffer.alloc(strip.packetBytes);
    for(let i=0;i<packet.length*8;i++){
      const y=g.margin+g.headerHeight+(g.syncRows+Math.floor(i/(4*g.nibbles))+.5)*g.row;
      const x=g.margin+(7.5+2*(i%(4*g.nibbles)))*g.cell;
      const pos=(Math.floor(y)*width+Math.floor(x))*4;
      const bit=Number(data[pos]>data[pos+4*g.cell]);
      packet[i>>3]|=bit<<(i&7)
    }
    assert.equal(sha(packet),strip.packetSHA256);
    // The printable name can end in 00 or FF depending on the auto-run flag.
    const endName=packet.findIndex((b,j)=>j>=23&&(b===0||b===255));
    const start=strip.sequence===1?endName+2+packet[endName+1]:16;
    payload.push(packet.subarray(start));
  }
  assert.equal(sha(Buffer.concat(payload)),bundle.fileSHA256);
  assert(records[id].programHashes.includes(bundle.fileSHA256))
 }
});
