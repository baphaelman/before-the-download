// For the specified scan of Table III only. Learn digit shapes from the
// address column, then read 41 full rows and the final 13-byte row.
import {digest} from './zip.js';
import {programKey} from './audio.js';
export const pageURL='https://iiif.archive.org/image/iiif/3/197809InterfaceAgeV03I09%2F197809%20Interface%20Age%20V03%20I09_jp2.zip%2F197809%20Interface%20Age%20V03%20I09_jp2%2F197809%20Interface%20Age%20V03%20I09_0099.jp2/full/max/0/default.jpg';
export const pageSize=3128758;
export const pageHash='a14023cc5825a2b7ca1d56f3021248a23142e91a53155ecb0a468850b4fb2be2';

export async function readTable(blob){
 if(blob.size!==pageSize||await digest(await blob.arrayBuffer())!==pageHash)throw Error('Unrecognised page.');
 const img=await createImageBitmap(blob);
 try{
  if(img.width!==4892||img.height!==6537)throw Error('Unexpected dimensions.');
  const canvas=document.createElement('canvas');
  canvas.width=1825;canvas.height=2802;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(img,-465,-548);
  const code=classify(ctx.getImageData(0,0,canvas.width,canvas.height));
  canvas.width=canvas.height=1;
  if(await digest(code)!==programKey)throw Error('Incomplete reading.');
  return code
 }finally{img.close()}
}

const group=(limit,min,hit)=>{
 const parts=[];let start=-1;
 for(let i=0;i<=limit;i++){
  if(i<limit&&hit(i)){if(start===-1)start=i}
  else if(start>=0){if(i-start>=min)parts.push([start,i]);start=-1}
 }
 return parts
}
function classify({data:pixels,width:w,height:h}){
 const dark=(x,y)=>pixels[(y*w+x)*4+1]<140;
 const rows=group(h,28,y=>{let cnt=0;for(let x=0;x<w;x++)if(dark(x,y))cnt++;return cnt>28});
 if(rows.length!==42)throw Error('Row count '+rows.length);
 const train=Array.from({length:16},()=>[]),test=[];
 function norm(sample){
  const mag=Math.sqrt(sample.reduce((s,x)=>s+x*x,0));return sample.map(x=>x/mag)
 }
 function read(x,y){
  const a=[];
  for(let j=y-24;j<y+24;j+=2)for(let i=x-16;i<x+16;i+=2)a.push(Math.max(0,195-pixels[(j*w+i)*4+1]));
  return norm(a)
 }
 for(const [r,[a,b]] of rows.entries()){
  const cols=group(w,5,x=>{for(let y=a;y<b;y++)if(dark(x,y))return true;return false});
  if(cols.length!==(r===41?30:36))throw Error('Glyphs in row '+r+' '+cols.length);
  const address=(0x700+16*r).toString(16).padStart(4,'0');
  for(const [j,[x1,x2]] of cols.entries()){
   let top=b,bottom=a;
   for(let y=a;y<b;y++)for(let x=x1;x<x2;x++)if(dark(x,y)){top=Math.min(y,top);bottom=Math.max(y,bottom)}
   const x=(x1+x2)>>1,y=(top+bottom+1)>>1;
   if(j<4)train[parseInt(address[j],16)].push(read(x,y));
   else test.push([x,y,x1,x2,top,bottom+1])
  }
 }
 const alphabet=train.map(chars=>norm(chars[0].map((v,j)=>chars.reduce((a,x)=>a+x[j],0))));
 const data=new Uint8Array(669);
 // For this particular low-resolution scan check for the open right side
 // of C/E, and for the middle horizontal stroke that separates B from D.
 // These geometry thresholds were calibrated on the known sept. 1978 edition.
 function density(x1,x2,y1,y2,start,stop){
  let ink=0,count=0;
  for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
   const u=(x+.5-x1)/(x2-x1),v=(y+.5-y1)/(y2-y1);
   if(u>=start && u<stop && v>=.375 && v<.625){
    ink+=Math.max(0,202-pixels[(y*w+x)*4+1]);count++;
   }
  }
  return ink/count
 }
 for(const [i,[x,y,x1,x2,top,end]] of test.entries()){
  let best=-1,n=-1;
  for(const dy of [-2,0,2])for(const dx of [-2,0,2]){
   const sample=read(x+dx,y+dy);
   for(let letter=0;letter<16;letter++){
    const ref=alphabet[letter];let score=0;
    for(let k=0;k<ref.length;k++)score+=sample[k]*ref[k];
    if(score>best){best=score;n=letter}
   }
  }
  const right=density(x1,x2,top,end,2/3,1),center=density(x1,x2,top,end,1/3,2/3);
  if(n===0||n===12)n=right<22?12:0;
  if(n===11||n===13||n===14)n=right<32?14:center<42?13:11;
  data[i>>1]|=i%2?n:n*16
 }
 if(test.length!==1338)throw Error('Incomplete table.');
 return data
}
