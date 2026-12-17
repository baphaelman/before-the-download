import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const json=path=>JSON.parse(read(path));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const bundle=await build({
  stdin:{contents:read('index.ts')+'\nexport {pages}',
         loader:'ts',resolveDir:fileURLToPath(new URL('./',import.meta.url))},
  platform:'browser',target:'es2020',format:'esm',bundle:true,write:false
});
const {availableMagazine,supportsPage,recoverMagazine,assembleMagazine,pages}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

test('calibrated sheets agree with the catalog and the original layer coordinates',()=>{
  const {records,pages:locations}=json('../../catalog/locations.json');
  assert(!supportsPage('constructor'));
  assert(!availableMagazine('__proto__'));
  for(const [key,sheet] of Object.entries(json('geometry.json'))){
    assert(supportsPage(key));
    const paper=locations[key].parts.find(p=>p.role==='paper');
    assert.equal(paper.width,sheet.turn===90?sheet.height:sheet.width);
    assert.equal(paper.height,sheet.turn===90?sheet.width:sheet.height);
    for(const id of sheet.titles){
      assert(availableMagazine(id));
      assert(records[id].some(location=>location.key===key));
      const edition=json('../../catalog/editions/'+id+'.json');
      assert.equal(edition.programHashes.length,1);
      assert.match(edition.programHashes[0],/^[0-9a-f]{64}$/);
    }
    for(const grid of sheet.strips){
      const [left,top,right,bottom]=grid.box;
      assert(left>=0 && top>=0 && right<=sheet.width && bottom<=sheet.height);
      assert.equal(grid.rows,Math.ceil(8*grid.bytes/(grid.cells/2-2)));
      assert.equal(grid.points.length,Math.ceil((grid.rows-1)/grid.step)+1);
      assert.equal(grid.shift.length,grid.cells);
      assert.match(grid.sha256,/^[a-f0-9]{64}$/);
      for(const [a,y,b] of grid.points)for(const x of [a,b]){
        const cy=(y+(x-a)*grid.tilt)/8;
        assert(x/8>left+2 && x/8<right-2 && cy>top+2 && cy<bottom-2);
      }
    }
  }
});

// Synthetic single-line END programs with distinct line numbers. The middle
// program straddles a strip boundary. No historical files or scans are used.
function fixture(){
  const titles=['test-one','test-two','test-three'];
  const files=titles.map((_,k)=>Uint8Array.of(8,0,7,8,10*(k+1),0,128,0,0,0));
  const catalog=titles.map((id,i)=>({id,programHashes:[hash(files[i])]}));
  const directory=[16,3];
  for(const [i,id] of titles.entries()){
    const name=Buffer.from(id.toUpperCase().replace('-','.'));
    directory.push(4,2,files[i].length,0,0,...name,i?0:255,0);
  }
  const stream=files.flatMap(f=>Array.from(f));
  const packet=(seq,body)=>Uint8Array.of(0,0,0,body.length+11,0,0,...Buffer.from('TEST  '),seq,0,0,0,...body);
  const raw=[packet(129,[...directory,...stream.slice(0,15)]),packet(2,stream.slice(15))];
  function seal(){
    const strips=raw.map(bytes=>{
      let sum=0;
      for(const b of bytes.slice(6))sum=(sum&255)+(sum>>8)+b;
      bytes[5]=-(sum&255)-(sum>>8);
      return {bytes:bytes.length,sha256:hash(bytes)};
    });
    return {strips,titles};
  }
  return {raw,files,titles,catalog,seal};
}

test('reads both synthetic strips from one grayscale page, including a split file',async()=>{
  const {raw,files,titles,catalog,seal}=fixture();
  const sheet=seal(), width=340,height=180,image=new Uint8ClampedArray(width*height);
  for(const [i,strip] of raw.entries()){
    const rows=Math.ceil(strip.length/2),left=12+160*i,top=5;
    for(let y=0;y<rows;y++){
      const bits=Array.from({length:16},(_,k)=>(strip[2*y+(k>>3)]>>(k%8))&1);
      const parity=p=>bits.reduce((v,b,k)=>v^(k%2===p?b:0),0);
      for(const [j,b] of [parity(1),...bits,parity(0)].entries()){
        const x=left+2+j*8+(b?0:4);
        image[(top+2+4*y)*width+x]=255;
      }
    }
    const anchor=y=>[(left+2)*8,(top+2+4*y)*8,(left+142)*8];
    Object.assign(sheet.strips[i],{box:[left,top,left+148,top+rows*4+4],rows,cells:36,
      step:rows-1,tilt:0,shift:Array(36).fill(0),points:[anchor(0),anchor(rows-1)],aperture:0});
  }
  pages.synthetic={...sheet,width,height};
  const page={image,width,height};
  const result=await recoverMagazine('synthetic',page,catalog);
  assert.deepEqual(Object.keys(result),titles);
  titles.forEach((id,i)=>assert.deepEqual(result[id],files[i]));
  await assert.rejects(recoverMagazine('unknown',page,catalog),/No reader/);
  await assert.rejects(recoverMagazine('synthetic',{...page,width:width-1},catalog),/dimensions/);
  for(let y=0;y<height;y++)image.fill(0,y*width+160,(y+1)*width);
  await assert.rejects(recoverMagazine('synthetic',page,catalog),/Incomplete/);
});

test('valid checksums never excuse missing strips, broken headers or a bad directory',async()=>{
  for(const [change,expected] of [
    [a=>{a[12]=1},/sequence/],
    [(_,b)=>{b[12]=130},/sequence/],
    [(_,b)=>{b[6]++},/identifiers/],
    [(_,b)=>{b[14]=128},/header/],
    [(_,b)=>{b[3]++},/Incomplete/],
    [a=>{a[16]=8},/platform/],
    [a=>{a[17]--},/count/],
    [a=>{a[19]=1},/Applesoft/],
    [a=>{a[23]++},/entry/],
    [a=>{a[32]=255},/Truncated/],
    [a=>{a[22]=1},/length mismatch/],
    [(_,b)=>{b[21]++},/truncated program/]
  ]){
    const {raw,catalog,seal}=fixture();
    change(...raw);
    await assert.rejects(assembleMagazine(raw,seal(),catalog),expected);
  }
  const {raw,catalog,seal}=fixture();
  const sheet=seal();
  await assert.rejects(assembleMagazine([raw[0]],sheet,catalog),/Missing/);
  await assert.rejects(assembleMagazine(raw,sheet,catalog.slice(0,2)),/fingerprint/);
  raw[1][5]++;
  await assert.rejects(assembleMagazine(raw,sheet,catalog),/checksum/);
});

test('a checksum collision fails the strip fingerprint and independently the file check',async()=>{
  const {raw,files,catalog,seal}=fixture(),sheet=seal();
  const checksum=raw[1][5];
  raw[1][23]++; raw[1][25]--;
  const changed=seal();
  assert.equal(raw[1][5],checksum);
  await assert.rejects(assembleMagazine(raw,sheet,catalog),/Strip fingerprint/);
  await assert.rejects(assembleMagazine(raw,changed,catalog),/differs from the catalog/);
  const last=files[2].slice();
  last[2]++; last[4]--;
  catalog[2].programHashes=[hash(last)];
  await assert.rejects(assembleMagazine(raw,changed,catalog),/line link/);
});

test('a four-strip set needs both intermediate continuation flags and a final marker',async()=>{
  const {raw,files,titles,catalog,seal}=fixture();
  const last=raw.pop();
  const parts=[last.slice(16,18),last.slice(18,24),last.slice(24)];
  for(const [i,body] of parts.entries()){
    const header=last.slice(0,16);
    header[3]=body.length+11;
    header[12]=[130,131,4][i];
    raw.push(Uint8Array.of(...header,...body));
  }
  const result=await assembleMagazine(raw,seal(),catalog);
  titles.forEach((id,i)=>assert.deepEqual(result[id],files[i]));
  raw[2][12]=3;
  await assert.rejects(assembleMagazine(raw,seal(),catalog),/sequence/);
  raw[2][12]=131;
  raw[3][12]=132;
  await assert.rejects(assembleMagazine(raw,seal(),catalog),/sequence/);
});
