// The two supported Apple II Plus recordings use mono unsigned PCM.
// Detect transitions in the signal, not the timestamps on the labels.
function check(ok,reason='This recording did not match the catalog.'){
 if(!ok)throw Error(reason)
}
async function hash(bytes){
 const d=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,'0')).join('')
}
export function decode(samples){
 const edges=[],leaders=[];
 let sign=0,length=0;
 for(let i=0;i<samples.length;i++){
  const value=samples[i]-127.5;
  if(Math.abs(value)<=8)continue;
  const direction=Math.sign(value);
  if(direction===sign)continue;
  sign=direction;
  const n=edges.length,delta=i-edges[n-1];
  edges.push(i);
  if(delta>=10&&delta<=17){length++;continue}
  // A long tone without the short synchronization pulse is not a block.
  if(length>1800&&delta>=3&&delta<=8)leaders.push(n+1);
  length=0
 }
 function block(start,bytes){
  check(start+bytes*16<edges.length,'Incomplete tape record.');
  let checksum=255,at=start;
  const result=new Uint8Array(bytes);
  for(let i=0;i<bytes;i++){
   for(let bit=0;bit<8;bit++,at+=2){
    const period=edges[at+2]-edges[at];
    check(period>=8&&period<=26,'Unexpected tape speed.');
    result[i]=result[i]*2+Number(period>16)
   }
   checksum^=result[i]
  }
  check(checksum===0,'Tape checksum failed.');
  return result
 }
 check(leaders.length===4,'Expected two complete recordings.');
 return [0,2].map(i=>{
  const start=leaders[i+1],header=block(leaders[i],4);
  const size=header[0]+256*header[1];
  check(header[2]===85&&size>=9&&size<=32766);
  // The tape includes one unused byte between the BASIC end marker and
  // the checksum. Check it too, then follow the declared program length.
  const body=block(start,size+2);
  const file=new Uint8Array(size+2);
  file.set(header.subarray(0,2));file.set(body.subarray(0,size),2);
  const times=Uint32Array.from({length:size*8+1},(_,bit)=>edges[start+bit*2]-edges[start]);
  return {file,times,start:edges[start],end:edges[start+16*body.length]}
 })
}

export async function readRecording(raw,meta,fingerprint){
 let wav=raw;
 if(raw[0]===80&&raw[1]===75){
  // Only expand the first WAV member of a known, size-bounded ZIP.
  check(await hash(raw)===meta.zipHash);
  const v=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  const start=30+v.getUint16(26,true)+v.getUint16(28,true);
  check(v.getUint16(8,true)===8&&start+meta.compressed<=raw.length);
  const packed=new Blob([raw.slice(start,start+meta.compressed)]);
  const stream=packed.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  wav=new Uint8Array(await new Response(stream).arrayBuffer())
 }
 check(wav.length===meta.waveSize&&await hash(wav)===meta.waveHash);
 const samples=wav.subarray(44),copies=decode(samples);
 for(const [i,c] of copies.entries()){
  check(c.file.length===meta.bytes&&await hash(c.file)===fingerprint,'Different program on tape.');
  check(c.start===meta.starts[i]&&c.end===meta.ends[i])
 }
 return {file:copies[0].file,copies,samples}
}

export const diskURL='https://mirrors.apple2.org.za/ftp.apple.asimov.net/images/masters/Apple%20DOS%203.3%20August%201980.dsk';
import {checked} from '../checked.ts';
export async function readDisk(meta,fingerprint,signal){
 return checked('tape:'+fingerprint,signal,signal=>requestDisk(meta,fingerprint,signal))
}
async function requestDisk(meta,fingerprint,signal){
 const {sectors,bytes}=meta;
 check(sectors.length===Math.ceil(bytes/256)&&sectors.every((s,i)=>s===sectors[0]-256*i&&s>=0&&s+256<=143360));
 const read=async(from,length)=>{
  const response=await fetch(diskURL,{headers:{Range:'bytes='+from+'-'+(from+length-1)},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
  if(response.status!==206||Number(response.headers.get('content-length')??length)!==length){
   await response.body?.cancel();throw Error('Disk range unavailable.')
  }
  const block=new Uint8Array(await response.arrayBuffer());check(block.length===length);
  return block
 };
 // Sectors run backwards. Fetch the short last sector separately to avoid
 // retrieving the surrounding bytes or any operating system material.
 const [tail,whole]=await Promise.all([read(sectors.at(-1),bytes%256),read(sectors.at(-2),bytes-bytes%256)]);
 const file=new Uint8Array(bytes);
 for(let i=0;i<sectors.length-1;i++){
  const at=sectors[i]-sectors.at(-2);
  file.set(whole.subarray(at,at+256),i*256)
 }
 file.set(tail,whole.length);
 check(file[0]+file[1]*256===bytes-2&&await hash(file)===fingerprint,'Disk contents do not match the tape.');
 return file
}

// Build an explicitly identified listening aid from the matching program
// bits, or play the actual tape samples if the recording is available.
export function dataSound(file,recording,which=0){
 let payload,times;
 if(recording){
  const {start,end}=recording.copies[which];
  times=recording.copies[which].times;
  payload=recording.samples.subarray(start,end)
 }else{
  const samples=[],offsets=[0];
  let end=0;
  for(const b of file.subarray(2))for(let bit=7;bit>=0;bit--){
   const period=(b>>bit)&1?22.05:11.025;
   end+=period;
   const n=Math.round(end)-samples.length;
   for(let j=0;j<n;j++)samples.push(128+110*Math.sin(2*Math.PI*j/n))
   offsets.push(samples.length)
  }
  times=Uint32Array.from(offsets);
  payload=Uint8Array.from(samples)
 }
 const buffer=new ArrayBuffer(44+payload.length),v=new DataView(buffer);
 const tag=(i,s)=>[...s].forEach((ch,k)=>v.setUint8(i+k,ch.charCodeAt(0)));
 const u32=(i,n)=>v.setUint32(i,n,true),u16=(i,n)=>v.setUint16(i,n,true);
 tag(0,'RIFF');u32(4,36+payload.length);tag(8,'WAVEfmt ');u32(16,16);
 u16(20,1);u16(22,1);u32(24,22050);u32(28,22050);u16(32,1);u16(34,8);
 tag(36,'data');u32(40,payload.length);
 for(let i=0;i<payload.length;i++)v.setUint8(44+i,Math.round(128+(payload[i]-128)*.11*Math.min(1,i/140,(payload.length-i-1)/140)));
 return {times,blob:new Blob([buffer],{type:'audio/wav'})}
}

// Keep the display tied to actual cycle boundaries during playback and
// seeking. The one trailing byte and the checksum are not part of BASIC.
export function byteAt(times,seconds){
 let lo=0,hi=(times.length-1)/8;
 while(hi-lo>1){
  const middle=(hi+lo)>>1;
  if(times[middle*8]<=seconds*22050)lo=middle;else hi=middle
 }
 return {index:lo,periods:Array.from({length:8},(_,b)=>times[lo*8+b+1]-times[lo*8+b])}
}
