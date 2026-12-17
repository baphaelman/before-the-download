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
const {availableMagazine,supportsPage,recoverMagazine,assembleMagazine,linkedPages,pages}=await import(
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

// One packet set from arbitrary DOS files: [name, Cauzin format, DOS type, bytes].
function packets(entries,split){
  const directory=[16,entries.length];
  for(const [i,[name,format,type,data]] of entries.entries())
    directory.push(format,type,data.length,0,0,...Buffer.from(name),i?0:255,0);
  const stream=entries.flatMap(e=>Array.from(e[3]));
  const packet=(seq,body)=>Uint8Array.of(0,0,0,body.length+11,0,0,...Buffer.from('MIXED '),seq,0,0,0,...body);
  const raw=[packet(129,[...directory,...stream.slice(0,split)]),packet(2,stream.slice(split))];
  const strips=raw.map(bytes=>{
    let sum=0;
    for(const b of bytes.slice(6))sum=(sum&255)+(sum>>8)+b;
    bytes[5]=-(sum&255)-(sum>>8);
    return {bytes:bytes.length,sha256:hash(bytes)};
  });
  return {raw,strips}
}

test('a title may own a binary (BRUN) or text (EXEC) file, still checked against the catalog',async()=>{
  const binary=Uint8Array.of(0,3,3,0,96,234,234),text=Buffer.from('10 HOME\r20 END\r');
  const shapes=Uint8Array.of(0,64,1,0,7);
  const {raw,strips}=packets([['RUN.ME',2,4,binary],['EXEC.ME',1,0,text],['SHAPES',2,4,shapes]],9);
  const sheet={titles:['bin-title','text-title'],strips,files:[
    {name:'RUN.ME',type:[2,4],id:'bin-title'},{name:'EXEC.ME',type:[1,0],id:'text-title'},
    {name:'SHAPES',type:[2,4],sha256:hash(shapes)}]};
  const catalog=[{id:'bin-title',programHashes:[hash(binary)]},{id:'text-title',programHashes:[hash(text)]}];
  const result=await assembleMagazine(raw,sheet,catalog);
  assert.deepEqual(result['bin-title'],binary);
  assert.deepEqual(Buffer.from(result['text-title']),text);
  await assert.rejects(assembleMagazine(raw,sheet,[catalog[0],{id:'text-title',programHashes:[hash(binary)]}]),/differs from the catalog/);
  await assert.rejects(assembleMagazine(raw,{...sheet,titles:['bin-title']},catalog),/fingerprint/);
  const wrong={...sheet,files:[{...sheet.files[0],type:[4,2]},...sheet.files.slice(1)]};
  await assert.rejects(assembleMagazine(raw,wrong,catalog),/Applesoft/);
});

test('Applesoft saved above the hi-res page ($4001) passes the line check; the bytes stay as printed',async()=>{
  // 10 HOME : 20 END, linked from $4001 the way DOS saves it after LOMEM moves.
  const lines=[[0x4007,10,151],[0x400d,20,128]];
  const body=lines.flatMap(([link,n,token])=>[link&255,link>>8,n,0,token,0]);
  const file=Uint8Array.of(body.length+2,0,...body,0,0);
  const {raw,strips}=packets([['HIGH',4,2,file]],4);
  const sheet={titles:['high'],strips};
  const result=await assembleMagazine(raw,sheet,[{id:'high',programHashes:[hash(file)]}]);
  assert.deepEqual(result.high,file);
  const broken=file.slice();broken[8]++; // one link no longer fits the common offset
  const bad=packets([['HIGH',4,2,broken]],4);
  await assert.rejects(assembleMagazine(bad.raw,{titles:['high'],strips:bad.strips},
    [{id:'high',programHashes:[hash(broken)]}]),/line link/);
});

test('a set continuing on the next anthology page needs that page render and never releases without it',async()=>{
  const {raw,files,titles,catalog,seal}=fixture();
  const sheet=seal(),size=[180,200],renders=[];
  for(const [i,strip] of raw.entries()){
    const [width,height]=i?size:[170,240],image=new Uint8ClampedArray(width*height);
    const rows=Math.ceil(strip.length/2),left=12,top=5;
    for(let y=0;y<rows;y++){
      const bits=Array.from({length:16},(_,k)=>(strip[2*y+(k>>3)]>>(k%8))&1);
      const parity=p=>bits.reduce((v,b,k)=>v^(k%2===p?b:0),0);
      for(const [j,b] of [parity(1),...bits,parity(0)].entries())image[(top+2+4*y)*width+left+2+j*8+(b?0:4)]=255;
    }
    const anchor=y=>[(left+2)*8,(top+2+4*y)*8,(left+142)*8];
    Object.assign(sheet.strips[i],{page:7+i,box:[left,top,left+148,top+rows*4+4],rows,cells:36,
      step:rows-1,tilt:0,shift:Array(36).fill(0),points:[anchor(0),anchor(rows-1)],aperture:0});
    renders.push({image,width,height});
  }
  pages['synthetic-7']={...sheet,width:170,height:240,sizes:{'8':size}};
  assert.deepEqual(linkedPages('synthetic-7'),['synthetic-8']);
  assert.deepEqual(linkedPages('synthetic'),[]);
  const result=await recoverMagazine('synthetic-7',renders[0],catalog,{'synthetic-8':renders[1]});
  titles.forEach((id,i)=>assert.deepEqual(result[id],files[i]));
  await assert.rejects(recoverMagazine('synthetic-7',renders[0],catalog),/Missing source page/);
  await assert.rejects(recoverMagazine('synthetic-7',renders[0],catalog,{'synthetic-8':renders[0]}),/dimensions/);
  await assert.rejects(recoverMagazine('synthetic-7',renders[0],catalog,{'synthetic-9':renders[1]}),/Missing source page/);
});

test('cross-page sets in sets.json name pages the anthology record has, at their measured size',()=>{
  const {pages:locations,records}=json('../../catalog/locations.json');
  for(const [key,sets] of Object.entries(json('sets.json'))){
    if(!key.startsWith('magazine-'))continue;
    const own=Number(key.split('-')[1]);
    for(const sheet of sets)for(const g of sheet.strips){
      if(!g.page||g.page===own)continue;
      const other=locations['magazine-'+g.page],paper=other.parts.find(p=>p.role==='paper');
      assert.deepEqual(sheet.sizes[String(g.page)],[paper.width,paper.height]);
      assert(g.box[2]<=paper.width&&g.box[3]<=paper.height);
      for(const id of sheet.titles)assert(records[id].some(r=>r.key==='magazine-'+g.page),id);
    }
  }
});

test('a declared print correction repairs only its exact misreading, then the strip is checked in full',async()=>{
  const {raw,files,titles,catalog,seal}=fixture(),sheet=seal();
  const at=20,meant=raw[1][at];
  raw[1][at]=meant^4;raw[1][at+2]^=4; // two flipped bits in one row: the checksum fails
  await assert.rejects(assembleMagazine(raw.map(b=>b.slice()),sheet,catalog),/checksum/);
  sheet.strips[1].corrections=[[at,meant^4,meant],[at+2,raw[1][at+2],raw[1][at+2]^4]];
  const result=await assembleMagazine(raw.map(b=>b.slice()),sheet,catalog);
  titles.forEach((id,i)=>assert.deepEqual(result[id],files[i]));
  raw[1][at]=meant^8; // a different misreading is not corrected
  await assert.rejects(assembleMagazine(raw,sheet,catalog),/checksum|fingerprint/);
});
