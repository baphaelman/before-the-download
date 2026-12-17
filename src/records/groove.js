// Read selected transfers on Apple side 1 of Interface Age Floppy ROM #5.
// The measurements bind to the unmodified 16 kHz PCM tracks archived by
// Random Tek.  This does not accept files merely having the right name.
const mainFilter=[[.1570192971006624,.3140385942013248,.1570192971006624,.07562894812391502,.37257516159641557],
 [1,0,-1,-.8973405572758807,.01963747777137711],[1,-2,1,-1.881825557986328,.8955939804010591]];
const tools = {
  1:{
    wav:'4c10bcbbaa8d51fd28908e651b900bd95aeb91960aaa8d3a34169887179487be',
    hash:'4d19fc675f6cf421850f3088747ba969fc6d7c2f8f8ff45bfd4b1b68e437dcb0',
    sos:mainFilter,header:64602,near:64590,body:137141,from:137060,weight:.55,harm:.17,phase:.05
  },
  2:{
    wav:'3d0c4a66e0e06412335648cb312ad14e06e331ebbf717b8d3f34c97bd91a7146',
    hash:'7afbd0de903b7a3606e9f3356810ee32e2e1e464136da662f332bc0a440adb41',
    // Third-order Butterworth 300–4200 Hz, applied both ways.
    sos:mainFilter,
    header:87815,near:87810,body:160368,from:160297,weight:1.5,harm:.4,join:332306
  },
  3:{
    wav:'936e279bfea3485d72dc109354b253451776cb3bbaf4ba5bce38b1da074bf4e4',
    hash:'ee418e1477ba192f8ca677d56c2cddf0393f190415fb90723ca247319bf7860f',
    // Third-order Butterworth 380–3200 Hz, applied both ways.
    sos:[[.07299031043662754,.14598062087325508,.07299031043662754,-.4921157878521095,.43478098198433296],
      [1,0,-1,-1.1085975655328173,.23592931582194648],[1,-2,1,-1.8558812144171615,.8783961408619368]],
    header:54004,near:54000,body:223471,from:223398,weight:.55,harm:.22
  }
};
function check(ok,why){if(!ok)throw Error(why)}
async function sha(bytes){
 const sum=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('')
}
function filter(y,sos){
 // These measured intervals are all thousands of samples from the edges.
 for(const [p,q,r,u,v] of sos){
  let a=0,b=0;
  for(let i=0;i<y.length;i++){
   const sample=y[i],x=sample*p+a;
   a=q*sample-u*x+b;b=r*sample-v*x;y[i]=x
  }
 }
}
// A zero occupies one short cycle, a one a long cycle. Fit a succession
// of cycles, allowing the stylus speed and waveform to change. A second
// harmonic helps with the lopsided positive and negative parts of each turn.
function fit(y,start,stop,first,phase,weight,harm){
 const forms=[];
 for(const bit of [0,1])for(let d=bit?14:6;d<=(bit?18:10);d++){
  const ref=Float64Array.from({length:d},(_,j)=>{
   const angle=2*Math.PI*(j/d+phase);
   return -Math.sin(angle)-(bit?harm*Math.sin(2*angle):0)
  });
  forms.push({d,ref,norm:Math.hypot(...ref),penalty:weight*(7.84*(bit+1)-d)**2})
 }
 const length=stop-start;
 const cost=new Float64Array(length),prev=new Uint8Array(length);
 for(let pos=8;pos<length;pos++){
  let best=Infinity,width=0;
  for(let t=0;t<forms.length;t++){
   const {d,ref,norm,penalty}=forms[t];
   if(d>pos)break;
   let dot=0,energy=0;
   for(let j=0;j<d;j++){
    const x=y[start+pos-d+j];
    dot+=x*ref[j];energy+=x*x
   }
   const score=cost[pos-d]+penalty+d*(1-dot/(norm*Math.sqrt(energy)+1e-9));
   if(score<best){best=score;width=d}
  }
  cost[pos]=best;prev[pos]=width
 }
 const ticks=[];
 for(let p=length-1;p>=8;p-=prev[p])ticks.push(start+p-prev[p]);
 ticks.reverse();
 let i=0;
 while(i+1<ticks.length&&Math.abs(ticks[i+1]-first)<Math.abs(ticks[i]-first))i++;
 check(Math.abs(ticks[i]-first)<=2,'Missing block start.');
 return ticks.slice(i)
}
function unpack(ticks,len){
 check(len>0&&len<12000&&ticks.length>len*8,'Truncated block.');
 const bytes=new Uint8Array(len);let sum=255;
 for(let j=0;j<len;j++){
  for(let i=j*8;i<j*8+8;i++)bytes[j]=2*bytes[j]+Number(ticks[i+1]-ticks[i]>=12);
  sum^=bytes[j]
 }
 check(!sum,'Original Apple tape checksum failed.');
 return bytes
}
function wholeProgram(bytes,lastLine=10003){
 let i=0,last=-1;
 while(i<bytes.length){
  const length=bytes[i],line=bytes[i+1]+256*bytes[i+2];
  check(length>=4&&i+length<=bytes.length&&line>last&&bytes[i+length-1]===1,'Damaged line in Integer BASIC.');
  i+=length;last=line
 }
 check(last===lastLine,'Missing tail of program.')
}
export async function readDress(bytes,side=2){
 const d=tools[side];
 check(d&&bytes instanceof Uint8Array&&await sha(bytes)===d.wav,'Different record transfer.');
 const wave=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const rate=wave.getUint32(24,true);
 check(rate===16000&&wave.getUint16(22,true)===1&&wave.getUint16(34,true)===16,'Different PCM format.');
 const y=Float64Array.from({length:(bytes.length-44)/2},(_,i)=>wave.getInt16(44+i*2,true)/32768);
 filter(y,d.sos);y.reverse();filter(y,d.sos);y.reverse();
 const h=fit(y,d.near-500,d.near+1200,d.header,.03,.55,.22);
 const header=unpack(h,3);
 const encoded=header[0]+256*header[1];
 const size=side<=2?encoded:encoded-0x1002+1;
 const ticks=fit(y,d.from,y.length,d.body,d.phase??.58,d.weight,d.harm);
 let repairs=0,comparison=null;
 if(d.join){
  // One damaged long cycle near the closing quote in line 7100 is
  // mistaken for two short ones. No program byte is inserted here.
  const at=ticks.findIndex(sample=>Math.abs(sample-d.join)<=2);
  check(at>=0&&ticks[at+1]-ticks[at]<12&&ticks[at+2]-ticks[at+1]<12&&
   Math.abs(ticks[at+2]-ticks[at]-16)<=2,'Unrecognized closing quote.');
  const origin=at-at%8,byte=origin/8,before=ticks.slice(origin,origin+10);
  // The first reading adds one bit. Apply the same Apple check to both
  // candidate streams, over exactly the number of bytes in the header.
  function inspect(intervals){
   let value=0,sum=255,here;
   for(let j=0;j<(size+1)*8;j++){
    value=value*2+Number(intervals[j+1]-intervals[j]>=12);
    if(j%8===7){
     if(Math.floor(j/8)===byte)here=value;
     sum^=value;value=0
    }
   }
   return {value:here,sum};
  }
  const first=inspect(ticks);
  ticks.splice(at+1,1);repairs++;
  const after=ticks.slice(origin,origin+9);
  comparison={before,after,first,last:inspect(ticks),byte,bit:at-origin,sample:ticks[at],rate};

 }
 const block=unpack(ticks,size+1);
 const body=block.slice(0,size);
 if(side===2)wholeProgram(body);
 if(side===1)wholeProgram(body.subarray(0,body.length-8192),10);
 const file=side<=2?body:Uint8Array.of(header[0],header[1],...body);
 check(await sha(file)===d.hash,'Unexpected file fingerprint.');
 const times=Float64Array.from({length:file.length},(_,i)=>
  (side>2&&i<2?h[8*i]:ticks[(side<=2?i:i-2)*8])/rate);
 return {file,times,start:ticks[0]/rate,end:ticks[8*size]/rate,header:header.slice(0,2),headerStart:h[0]/rate,
  headerChecksum:header[2],checksum:block[size],repairs,comparison}
}
