import {checked} from '../../checked';
import {sampleText,transcribe,samplePatterns} from './ink.js';
import {tokenize} from './integer.js';

// Interface Age, September 1978, printed pp. 79–81. The record between
// pp. 80 and 81 accounts for the jump in the manifest's leaf numbers.
const base='https://iiif.archive.org/image/iiif/3/197809InterfaceAgeV03I09%2F197809%20Interface%20Age%20V03%20I09_jp2.zip%2F197809%20Interface%20Age%20V03%20I09_jp2%2F197809%20Interface%20Age%20V03%20I09_00';
export const dressPages=[
  [79,82,3374145,4870,6502,'446111bbf3d5f7fbcc9749d2d22f84bd091771b88ea21d19c96a42dc7b5426eb'],
  [80,83,2638996,4750,6449,'6cae45495f7dd2512f4742a2b46d60e3c073c3cb4ffc714b20360542de6693f5'],
  [81,86,3337381,4849,6546,'e81a02fa9c8d30211a02fdac5dafed6d17540cd8e3b7cd4a6c49fc522f7eda93']
].map(([page,leaf,size,width,height,hash])=>({page,leaf,size,width,height,hash,url:base+leaf+'.jp2/full/max/0/default.jpg'}));
const patterns=[
  [202,'74d3ede7a12f9ca9e62607ab418357426ef0fdcb5225112aa3d24600691821da'],
  [102,'8f3e434bf2ce04ad0452a1a55d0911338171a3e1e7d7e28c67c1fbcd7cf2fcce'],
  [209,'b9eab2f3b225cb9bb15107afdfa76e44abd58dc1d2f5df2ba3a2a75499dbdfc8'],
  [695,'e2d89cf9b47b9c97464019eebb7fe22b9774c3574dcba0223be8d3e281b1f9f4']
];
// Tokenized with Apple Integer BASIC. The 110 lines on paper lack a
// nonprinting control key in one line, and combine the final credits.
const printHash='0e04615816c519a5bea3f0bc10a30dba5acc589338c1fd7aef8766eedb5a5306';
async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
async function fetchPage(source,signal){
  const {page,url,size,hash}=source;
  const fail=()=>{throw Error('Could not verify the scan of page '+page+'.')};
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
  if(!r.ok||!r.body){await r.body?.cancel();fail()}
  const bytes=new Uint8Array(size),reader=r.body.getReader();
  let used=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(used+value.length>size){await reader.cancel();fail()}
    bytes.set(value,used);used+=value.length;
  }
  if(used!==size||await digest(bytes)!==hash)fail();
  signal?.throwIfAborted();
  return bytes;
}
async function readPage(source,bytes,signal){
  signal?.throwIfAborted();
  const {page,width,height}=source;
  const photo=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
  try{
    if(photo.width!==width||photo.height!==height)throw Error('Unexpected dimensions for the scan of page '+page+'.');
    return page===81?samplePatterns(photo,patterns.map(([n])=>n)):sampleText(photo,page);
  }finally{photo.close()}
}

// The caller controls the separate Apple software request and player.
export async function readDressPages(signal,onPage){
  signal?.throwIfAborted();
  // Request all three files together. Keep only one full-resolution
  // decoded image in memory and hand off each verified JPEG on arrival.
  const controller=new AbortController(),stop=()=>controller.abort(signal?.reason);
  signal?.addEventListener('abort',stop,{once:true});
  let pages;
  try{
    pages=await Promise.all(dressPages.map(async source=>{
      const bytes=await checked('print:'+source.hash,controller.signal,job=>fetchPage(source,job));
      await onPage?.(source,bytes);
      return bytes;
    }));
  }finally{
    signal?.removeEventListener('abort',stop);
    controller.abort();
  }
  const page=i=>readPage(dressPages[i],pages[i],signal);
  const cells=await page(0);
  cells.push(...await page(1));
  const program=tokenize(transcribe(cells));
  if(program.length!==3428||await digest(program)!==printHash)throw Error('The magazine dress program did not match the checked printing.');
  const sheets=await page(2),choices=[];
  for(const [i,data] of sheets.entries()){
    const [size,hash]=patterns[i];
    if(data.length!==size||data[0]+256*data[1]!==0x1000+size-1||await digest(data)!==hash)
      throw Error('The printed pattern data did not match the checked printing.');
    choices.push({name:'Listing '+(3+i)+' · page 81',data});
  }
  signal?.throwIfAborted();
  return {program,patterns:choices};
}
