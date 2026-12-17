import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const source = new URL('./index.ts', import.meta.url);
const table = name=>JSON.parse(readFileSync(new URL(name,source),'utf8'));
const tables = {...table('./geometry.json'),...table('./expanded.json')};
const refs=table('../../catalog/locations.json').records;
const book=table('../../catalog/sampler-pages.json');

// The optical functions are private in the release bundle. Expose them only
// in this in-memory test bundle for the synthetic black-and-white fixture.
const code = await build({
  stdin: {
    contents: readFileSync(source, 'utf8') + '\nexport {readStrip}',
    resolveDir: fileURLToPath(new URL('./', source)),
    loader: 'ts'
  },
  platform: 'node', format: 'esm', target: 'es2020', bundle: true, write: false
});
const {available, recover, readStrip} = await import(
  'data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64')
);

test('all calibrated points fit their source crops and map to public catalog hashes', () => {
  for (const [id,g] of Object.entries(tables)) {
    const record = JSON.parse(readFileSync(new URL('../../catalog/editions/'+id+'.json',source)));
    assert(available(id));
    assert.deepEqual(record.programHashes,[g.file]);
    assert(refs[id].some(ref=>ref.key==='sampler-'+g.page));
    const page=book[g.page];
    assert.deepEqual([g.jpeg,g.offset,g.size],[page.sha256,page.offset,page.length]);
    assert.equal(g.points.length, Math.ceil((g.rows-1)/g.step)+1);
    assert.equal(g.cells,g.shift.length);
    assert.match(g.jpeg,/^[a-f0-9]{64}$/);
    const [left,top,right,bottom]=g.box;
    for (const [first,y,last] of g.points) {
      for (const x of [first,last]) {
        assert(x/8 > left+2 && x/8 < right-2);
        const cy=(y+(x-first)*g.tilt)/8;
        assert(cy > top+2 && cy < bottom-2);
      }
    }
  }
});

test('a mismatched JPEG, unrelated PDF or invalid entry fails before decoding', async () => {
  assert(!available('constructor'));
  await assert.rejects(recover(new Blob(),'constructor'),/offline reader/);
  await assert.rejects(recover(new Blob(['%PDF-1.7']),'mugwump'),/original Apple Sampler/);
  const blank=new Blob([new Uint8Array(tables.mugwump.size)]);
  await assert.rejects(recover(blank,'mugwump'),/original Apple Sampler/);
});

test('a synthetic file can be read from pixels without stored program data in the grid', () => {
  const file=[2,0,0,0];
  const raw=[0,0,0,0,0,0,84,69,83,84,32,32,1,0,0,0,16,1,0,2,4,0,0,65,0,0,...file];
  raw[3]=raw.length-5;
  let sum=0;
  for(const byte of raw.slice(6))sum=(sum&255)+byte+(sum>>8);
  raw[5]=(-(sum&255)-(sum>>8))&255;

  const rows=raw.length/2, cells=36, w=4*cells+4;
  const pixels=new Uint8Array(w*(rows*4+4));
  for(let y=0;y<rows;y++){
    const data=Array.from({length:16},(_,k)=>(raw[2*y+(k>>3)]>>(k%8))&1);
    const parity=p=>data.reduce((acc,b,k)=>acc^(k%2===p?b:0),0);
    const bits=[parity(1),...data,parity(0)];
    for(const [j,bit] of bits.entries()) {
      const x=2+8*j+(bit?0:4);
      for(let t=-1;t<=1;t++){
        const p=(2+4*y+t)*w+x;
        pixels.fill(255,p-1,p+2);
      }
    }
  }
  const point=y=>[16,(2+4*y)*8,8*(2+(cells-1)*4)];
  const g={box:[0,0,w,rows*4+4],rows,cells,step:rows-1,points:[point(0),point(rows-1)],shift:new Array(cells).fill(0),tilt:0};
  assert.deepEqual(Array.from(readStrip(pixels,g,0)),file);
  assert.deepEqual(Array.from(readStrip(pixels,g,1)),file);
  assert.equal(readStrip(new Uint8Array(pixels.length),g,0),undefined);
});
