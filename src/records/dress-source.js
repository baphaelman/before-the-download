import {readDress} from './groove.js';
import {digest,readFloppyFiles} from './zip.js';

// Measured against INTBASIC in Apple's August 1980 DOS 3.3 master.
// Fetch just the 12,288 bytes of the file body. The 4-byte DOS header,
// directory, boot tracks, and disk controller are not needed.
import {diskURL} from '../tape/read.js';
const firmwareHash='ace32cd0df6921f6c7c967de837d73be459097daa9a0c7e066195ff1b3e44c2d';
// Runs in file order. Whole 256-byte sectors within each run are stored backwards.
const spans=[[65028,65279],[61440,65023],[24576,27903],[28672,32767],[35840,36863],[35584,35587]];
import {checked} from '../checked.ts';
export async function readIntegerBasic(signal){
 return checked('intbasic:'+firmwareHash,signal,requestIntegerBasic)
}
async function requestIntegerBasic(signal){
 signal?.throwIfAborted();
 const blocks=await Promise.all(spans.map(async ([a,b])=>{
  const r=await fetch(diskURL,{signal,headers:{Range:'bytes='+a+'-'+b},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(r.status!==206||Number(r.headers.get('content-length')??b-a+1)!==b-a+1){
   await r.body?.cancel();throw Error('Apple II system software unavailable.')
  }
  const bytes=new Uint8Array(await r.arrayBuffer());
  if(bytes.length!==b-a+1)throw Error('Incomplete Apple II system software.');
  return bytes
 }));
 const system=new Uint8Array(12288);
 let at=0;
 for(const bytes of blocks){
  for(let end=bytes.length;end>0;end-=256){
   const part=bytes.subarray(Math.max(0,end-256),end);
   system.set(part,at);at+=part.length
  }
 }
 if(at!==system.length||await digest(system)!==firmwareHash)throw Error('Apple II system verification failed.');
 return system
}

// Independently read from Interface Age, September 1978, p. 81. Only
// fingerprints are included. All pattern bytes come from the selected ZIP.
const listings={
 3:[202,'74d3ede7a12f9ca9e62607ab418357426ef0fdcb5225112aa3d24600691821da'],
 4:[102,'8f3e434bf2ce04ad0452a1a55d0911338171a3e1e7d7e28c67c1fbcd7cf2fcce'],
 5:[209,'b9eab2f3b225cb9bb15107afdfa76e44abd58dc1d2f5df2ba3a2a75499dbdfc8'],
 6:[695,'e2d89cf9b47b9c97464019eebb7fe22b9774c3574dcba0223be8d3e281b1f9f4']
};
async function listing(bytes,n){
 const check=ok=>{if(!ok)throw Error('Listing '+n+' does not match the September 1978 issue.')};
 const raw=[];
 for(const line of new TextDecoder().decode(bytes).split(/\r?\n/)){
  if(!line||line==='*')continue;
  const m=line.match(/^([0-9A-Fa-f]{4}): ((?:[0-9A-Fa-f]{2} ?)+)$/);
  check(m);
  // The ZIP labels the row at 10A8 as 10AB. Its data match the printed listing.
  check(parseInt(m[1],16)===0x1000+raw.length||(n===5&&raw.length===0xa8&&m[1]==='10AB'));
  raw.push(...m[2].trim().split(/ +/).map(s=>parseInt(s,16)))
 }
 const data=Uint8Array.from(raw),[length,hash]=listings[n];
 check(data.length===length&&await digest(data)===hash);
 return data
}

// This step is entirely local and gives the original title, processor,
// one recorded yoke, and four pieces from text in the selected archive.
// The tracks retain their waveform and timing data for optional listening.
export async function readDressArchive(file,signal){
 const files=await readFloppyFiles(file,1,signal);
 const tracks=[];
 for(const n of [1,2,3]){
  signal?.throwIfAborted();
  const raw=files['DRESS'+n];
  tracks.push({raw,...await readDress(raw,n)})
 }
 const [intro,processor,yoke]=tracks;
 const patterns=[{name:'Front yoke · record',data:yoke.file}];
 for(const n of [3,4,5,6]){
  signal?.throwIfAborted();
  patterns.push({name:'Listing '+n+' · ZIP text',data:await listing(files['dress'+n],n)})
 }
 // The recordings and the printed lists have one different, unused final byte.
 if(!yoke.file.slice(0,-1).every((value,i)=>value===patterns[2].data[i]))throw Error('The yoke differs from the magazine.');
 return {intro:intro.file,program:processor.file,patterns,startWithIntro:true,tracks}
}
