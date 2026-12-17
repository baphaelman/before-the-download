import {digest} from './zip.js';
// The September 1978 disc's second and third cuts are separate recordings of
// absolute and relocatable versions. Both are read directly from their samples.
export const sourceKeys=[
 '2e0aa62da01156da0ff8a6b1acc3c2b138a1342262fa2cc9a8facdee6dbad229',
 '4e57626a639d53f2df88619cb03de77affc498805782ff2851bb44e8c6e86d2b'
];
export const programKey='b09cd10270f006ddbfe01ad7182a94ee500d09d8beab5f54e2f2307ebcc128b1';
function check(ok,msg='Unexpected address or damaged record.'){if(!ok)throw Error(msg)}
function envelope(samples){
 const width=44;
 const [a,b,c,d]=[0,1,2,3].map(k=>Float64Array.from({length:width},(_,i)=>{
  const f=k<2?1170:2340;
  return (k%2?Math.sin:Math.cos)(2*Math.PI*f*i/16000)*(.5-.5*Math.cos(2*Math.PI*i/(width-1)))
 }));
 const y=new Float32Array(samples.length);
 for(let i=0;i<samples.length-width;i++){
  let ar=0,ai=0,br=0,bi=0;
  for(let j=0;j<width;j++){
   const v=samples[i+j];
   ar+=v*a[j];ai+=v*b[j];br+=v*c[j];bi+=v*d[j]
  }
  const lo=Math.sqrt(ar*ar+ai*ai),hi=Math.sqrt(br*br+bi*bi);
  y[i+width/2]=(hi-lo)/(hi+lo+.032768);
 }
 return y
}

export function demodulate(samples,reloc=false){
 const y=envelope(samples),period=reloc?54.5:55,shift=reloc?6:2;
 const pos=[],chars=[];
 let allow=0;
 for(let i=0;i<y.length-800;i++){
  if(i<allow||y[i]<=0||y[i+1]>0)continue;
  pos.push(i);
  let byte=0;
  for(let bit=0;bit<8;bit++)if(y[i+Math.round((bit+1.5)*period)+shift]>.06)byte|=1<<bit;
  chars.push(byte);
  allow=i+10.48*period
 }
 const raw=String.fromCharCode(...chars);
 const at=raw.indexOf(reloc?'\r\n;18':'\r\n:18')+2;
 const end=raw.indexOf(reloc?';0000000000':':0000000000',at)+11;
 check(at>1&&end>at,'Incomplete transfer.');
 return {text:raw.slice(at,end),times:pos.slice(at,end).map(p=>p/16000)}
}

export function records({text,times},reloc){
 const memory=new Uint8Array(669),flags=[],covered=new Uint8Array(669);
 const rows=text.split('\r\n');let first=0;
 check(rows.at(-1)===(reloc?';0000000000':':0000000000'),'End marker is missing.');
 const blocks=[];
 for(const [i,line] of rows.entries()){
  check(line[0]===(reloc?';':':')&&/^(?:[0-9A-F]{2})+$/.test(line.slice(1)),'Non-hex digit in the transfer.');
  const data=Uint8Array.from(line.slice(1).match(/../g),x=>parseInt(x,16));
  check(data.length===data[0]+5 && (data.reduce((a,v)=>a+v,0)&255)===0,'Bad length or checksum.');
  if(data[0]===0){check(i===rows.length-1);break}
  check(data[3]===Number(reloc));
  const addr=data[1]*256+data[2]-(reloc?0:0x700);
  const block={start:addr,stamp:times[first],to:times[first+line.length-1],line};
  let to=addr,mask=0;
  for(let j=0;j<data[0];j++){
   if(reloc&&j%9===0){mask=data[j+4];continue}
   check(to>=0 && to<memory.length && !covered[to]);
   if(mask&128)flags.push(to);
   mask<<=1;
   covered[to]=1;memory[to++]=data[j+4]
  }
  first+=line.length+2;blocks.push({...block,end:to});
 }
 for(const offset of flags){
  check(offset+1<memory.length);
  // TDL marks the low byte of each word that must move. Load at 0700h.
  memory[offset+1]+=7
 }
 const omitted=[];
 for(let i=0;i<covered.length;i++)if(!covered[i])omitted.push(i);
 check(blocks.length===(reloc?32:28)&&flags.length===(reloc?49:0)&&omitted.join(',')===(reloc?'459,460,461':''));
 return {memory,flags,omitted,blocks}
}
export async function recoverLetters(sides){
 check(sides.length===2);
 const pair=[];
 for(const [index,file] of sides.entries()){
  check(await digest(file)===sourceKeys[index],'The recording does not match the archived WAV.');
  const samples=new Int16Array(file.buffer,file.byteOffset+44,(file.byteLength-44)/2);
  const {text,times}=demodulate(samples,index===1);
  const parsed=records({text,times},index===1);
  check(await digest(parsed.memory)===programKey,'The two editions do not match.');
  pair.push(parsed)
 }
 check(pair[0].memory.every((v,i)=>v===pair[1].memory[i]));
 return {program:pair[0].memory,pair}
}
