// A fixed optical calibration for the full-resolution October 1986
// MacUser page. The only inputs to the sampler are the visitor's pixels,
// four sparse coordinate grids and one shared reflection-symmetric filter.
// All packet and file checks happen after sampling. No repair table.
import layout from './geometry.json';
import service from './iiif.json';

async function digest(data:Uint8Array){
 const value=await crypto.subtle.digest('SHA-256',new Uint8Array(data));
 return Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('')
}

async function pixels(file:Blob){
 const [left,top,w,h]=layout.crop;
 const image=await createImageBitmap(file,left,top,w,h);
 const canvas=document.createElement('canvas');
 try{
  if(image.width!==w||image.height!==h)throw Error('Different page dimensions.');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Not enough memory to read this page.');
  ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,w,h).data;
  const plane=new Uint8Array(w*h);
  for(let j=0;j<plane.length;j++)plane[j]=Math.max(rgba[4*j],rgba[4*j+1],rgba[4*j+2]);
  return plane
 }finally{image.close();canvas.width=canvas.height=1}
}

function packet(plane:Uint8Array,g:typeof layout.strips[number],calibration:typeof layout){
 const [left,top,width]=layout.crop;
 const out=new Uint8Array(g.bytes),signal=new Float64Array(38);
 let bit=0;
 // Every pair is represented by the contrast between its two sides.
 // A single kernel combines neighboring samples to compensate for ink spread.
 function contrast(x:number,y:number){
  const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
  let sum=0;
  for(let j=0;j<calibration.kernel.length;j++){
   const weights=calibration.kernel[j],p=(iy+j-calibration.heightRadius)*width+ix;
   for(let k=1;k<=weights.length;k++){
    const r=p+k,l=p-k;
    const a=(1-u)*(plane[r]-plane[l])+u*(plane[r+1]-plane[l+1]);
    const b=(1-u)*(plane[r+width]-plane[l+width])+u*(plane[r+width+1]-plane[l+width+1]);
    sum+=weights[k-1]*((1-v)*a+v*b)
   }
  }
  return sum
 }
 for(let i=0;i<g.rows;i++){
  const j=Math.min(Math.floor(i/g.step),g.knots.length-2);
  const f=(i-j*g.step)/Math.min(g.step,g.rows-1-j*g.step);
  const coord=(k:number)=>(g.knots[j][k]*(1-f)+g.knots[j+1][k]*f)/16;
  const x=coord(0)-left,y=coord(2)-top;
  const dx=(coord(1)-coord(0))/75,dy=(coord(3)-coord(2))/75;
  for(let n=0;n<signal.length;n++){
   const t=n*2+.5;
   signal[n]=contrast(x+t*dx,y+t*dy)
  }
  // The two interleaved parity groups each correct their weakest pair.
  for(let start=0;start<=1;start++){
   let parity=0,weak=start;
   for(let n=start;n<38;n+=2){
    parity^=Number(signal[n]>0);
    if(Math.abs(signal[n])<Math.abs(signal[weak]))weak=n
   }
   if(parity)signal[weak]=signal[weak]>0?-1:1
  }
  for(let n=1;n<=36&&bit<g.bytes*8;n++,bit++){
   if(signal[n]>0)out[bit>>3]|=1<<(bit&7)
  }
 }
 return out
}

async function pastedImage(file:Blob){
 // Browsers convert an explicitly copied photo to PNG. Limit decoding
 // to the original pixel dimensions. All four packet hashes still apply.
 if(file.type!=='image/png'||file.size>48000000||file.size<24)return false;
 const head=new DataView(await file.slice(0,24).arrayBuffer());
 return head.getUint32(0)===0x89504e47&&head.getUint32(4)===0x0d0a1a0a&&
  head.getUint32(12)===0x49484452&&head.getUint32(16)===layout.width&&head.getUint32(20)===layout.height
}
export async function readPascalPage(file:Blob):Promise<Uint8Array>{
 const accepted=[service,layout].find(c=>file.size===c.size);
 const png=await pastedImage(file);
 if(!png&&(!accepted||await digest(new Uint8Array(await file.arrayBuffer()))!==accepted.sha256)){
  throw Error('Choose the full-size October 1986 JPEG from the Internet Archive, saved without changes.')
 }
 const plane=await pixels(file);
 if(png){
  try{return await assemble(plane,service)}catch{return assemble(plane,layout)}
 }
 return assemble(plane,accepted!)
}
async function assemble(plane:Uint8Array,calibration:typeof layout){
 const raw=new Uint8Array(11648);
 let offset=0;
 for(const [i,grid] of calibration.strips.entries()){
  const data=packet(plane,grid,calibration);
  let sum=0;
  for(const value of data.subarray(6))sum=(sum&255)+(sum>>8)+value;
  if(5+data[3]+256*data[4]!==grid.bytes||data[12]!==i+1+(i<3?128:0)||
     ((sum&255)+(sum>>8)+data[5])%256!==0||await digest(data)!==grid.sha256){
   throw Error('Could not verify strip '+(i+1)+' of 4. The page can still be viewed.')
  }
  const part=data.subarray(grid.prefix);
  raw.set(part,offset);offset+=part.length
 }
 if(offset!==raw.length||await digest(raw)!==layout.fileHash)throw Error('The recovered listing did not match this printing.');
 return raw
}
