import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {verifiedText} from '../src/gallery/basicode.mjs';
const read=path=>readFileSync(path,'utf8');
const json=path=>JSON.parse(read(path));

test('BASICODE matches the recovered bytes and normalises only CRLF pairs',async()=>{
 const raw=Buffer.from('A\rB\r');
 const entry={bytes:raw.length,sha:createHash('sha256').update(raw).digest('hex')};
 for(const b of [raw,Buffer.from('A\r\nB\r\n')])assert.equal(await verifiedText(b,entry),'A\nB\n');
 for(const bad of ['A\nB\n','A\rC\r','A\rB','A\rB\r ',''])await assert.rejects(verifiedText(Buffer.from(bad),entry),/changed/);
});

test('The two new BASICODE texts match the off-air and vinyl recoveries',()=>{
 const sources=json('src/gallery/basicode-sources.json');
 assert.deepEqual(sources.race,{file:'Chip_Shop_Basicode_2/16_Car_Race.bc2',bytes:7411,sha:'b1713da700afc23b5ce5d119e564bbc0b85d5b8bd884e67fba0eb4dd864d2331'});
 assert.deepEqual(sources.digital,{file:'Various/LetsGetDigital.bc2',bytes:1396,sha:'70a6817dccbcd41253d9eb78edd82d102f5a00405faa039bed310b72bd0c7ec9'});
});

test('All room programs have a working destination and a fingerprinted preview',()=>{
 const routes=json('assets/brand/paths.json'),media=json('src/gallery/finds-media.json');
 const programs=json('src/gallery/room-programs.json');
 assert.equal(new Set(programs.map(p=>p.id)).size,programs.length);
 for(const p of programs){
  const [room,slug]=p.href.slice(1).split('/');
  assert(routes.some(r=>r.route===room+'/'+slug),p.id);
  assert(read('src/gallery/'+room+'.html').includes('data-slug="'+slug+'"'));
  for(const name of [p.image,p.screen].filter(Boolean))assert(media[name],name)
 }
});
test('The four right-hand strips show Font Tester without bundling it or assigning it a player',()=>{
 const r=json('catalog/editions/font-tester.json');
 assert.equal(r.permission,'catalog');
 assert(r.cannotRun&&!r.player&&!r.engine);
 assert(!json('assets/output/manifest.json')[r.id]);
 const prints=json('catalog/locations.json').records;
 const [page]=prints[r.id];
 assert.equal(page.key,prints['world-clock'][0].key);
 assert.deepEqual(page.rotations,[180,180,180,180]);
 assert.deepEqual(page.sequence,[1,2,3,4]);
 const x=page.boxes.map(box=>box[0]);
 x.push(prints['world-clock'][0].boxes[0][0]);
 assert(x.slice(1).every((v,i)=>v<x[i]));
});
