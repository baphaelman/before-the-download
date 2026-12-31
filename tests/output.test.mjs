import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PNG} from 'pngjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const json=p=>JSON.parse(readFileSync(p,'utf8'));

test('A published preview identifies a verified edition and its exact display bytes',()=>{
 const samples=json('assets/output/manifest.json');
 for(const [id,item] of Object.entries(samples)){
  const edition=json('catalog/editions/'+id+'.json');
  assert(edition.programHashes.includes(item.edition));
  const png=readFileSync('assets/output/'+id+'.png');
  assert.equal(sha(png),item.image);
  const {width,height,data}=PNG.sync.read(png);
  if(item.capture){
   assert.match(item.capture,/^[a-f0-9]{64}$/);
   assert(item.method.length>0);
   assert.deepEqual([width,height],[item.width,item.height],id);
   assert(width<=680&&height<=680);
   assert.equal(sha(data),item.pixels,id);
   assert(new Set(new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4)).size>1,id);
   switch(item.kind){
    case 'window':assert(['masterguess','red2blue','switch','sound-of-pascal','mad-menus','stuntcopter','solitaire','world-clock','push','explorer'].includes(id));break;
    case 'notes':assert.equal(id,'home-on-range');break;
    case 'paper':assert(edition.player==='printer'||edition.medium==='flexi');break;
    case 'screen':assert(edition.engine==='paperbyte'||['music','text','graphics','printer'].includes(edition.player));break;
    default:assert.fail('Unknown capture type '+id)
   }
   continue
  }
  if(item.kind==='paper'){
   assert.equal(edition.player,'printer');
   assert.match(item.text,/^[a-f0-9]{64}$/);
   assert.equal(width*3,height*4);
   continue
  }
  assert.equal(edition.player,'graphics');
  assert.equal(item.kind,'screen');
  assert(width===280&&height===192||width===40&&height===48);
  assert.equal(sha(data),item.pixels,id);
  for(let i=3;i<data.length;i+=4)assert.equal(data[i],255);
  assert(item.instruction>0);
  assert.equal(typeof item.input,'string')
 }
});
