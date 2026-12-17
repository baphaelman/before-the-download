import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const {records}=json('../../catalog/locations.json');
const sheet=json('geometry.json')['magazine-28'];
const bundle=await build({
 entryPoints:[fileURLToPath(new URL('passage.ts',import.meta.url))],
 platform:'browser',bundle:true,write:false,format:'esm'
});
const {bands,fileBands,focusPoint,join,issueStrips}=await import(
 'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

test('A shared strip opens on the selected file, including a file split across two strips',()=>{
 const occupants=new Map();
 for(const [id,locations] of Object.entries(records)){
  for(const {key,sequence,boxes} of locations)for(const [i,crop] of boxes.entries()){
   const stripe=key+' '+crop.join(',');
   const entries=occupants.get(stripe)??[];
   const parts=fileBands(key,sequence[i],id);
   if(parts){
    const part=parts.find(p=>p.id===id);
    assert(part,id);
    const pos=focusPoint(part,sequence[i])/100;
    assert(part.start>=0&&part.end<=1&&part.start<=pos&&pos<=part.end,id+' lens');
    for(let n=1;n<parts.length;n++)assert(parts[n-1].end<=parts[n].start);
   }
   entries.push({id,parts});
   occupants.set(stripe,entries)
  }
 }
 for(const list of occupants.values()){
  if(list.length>1)for(const entry of list)assert(entry.parts?.some(p=>p.id===entry.id),entry.id+' shares a crop')
 }
 assert.equal(fileBands('magazine-45',2,'ant-race'),undefined);
 assert.equal(fileBands('magazine-45',2,'apple-badminton')[0].id,'apple-badminton');
 assert(fileBands('magazine-12',3,'add-in-out').find(p=>p.id==='add-in-out').start>.8);
 assert(fileBands('magazine-12',3,'prepayment-plan')[0].end<.5);
});

test('Grand Prix letter frames enclose the measured cells at the exact packet break',()=>{
 for(const [i,g] of sheet.strips.entries()){
  // Four bytes per row. E is at the end of packet 1, R just after header 2.
  const letter=join[i],byte=i===0?g.bytes-1:16;
  assert.equal(byte%4,0);
  assert.equal(letter.name,i===0?'E':'R');
  const row=Math.floor(byte/4),j=Math.min(Math.floor(row/g.step),g.points.length-2);
  const t=(row-j*g.step)/Math.min(g.step,g.rows-1-j*g.step);
  const c=k=>(g.points[j][k]*(1-t)+g.points[j+1][k]*t)/8;
  const [x,y,w,h]=issueStrips[i];
  for(let k=2;k<18;k++){
   const dx=(c(2)-c(0))*k/(g.cells-1)+g.shift[k]/8;
   const u=((c(0)+dx)/sheet.width-x)/w;
   const v=((c(1)+dx*g.tilt)/sheet.height-y)/h;
   assert(u>=letter.x&&u<=letter.x+letter.width&&v>=letter.y&&v<=letter.y+letter.height);
   const race=bands[i].find(p=>p.id==='grand-prix');
   assert(v>=race.start&&v<=race.end)
  }
 }
});
