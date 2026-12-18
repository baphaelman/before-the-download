// Align the rows by following the same geometric fit as the optical reader.
// Copy original pixels, including noise. No bit values are rendered here.
import {calibration,type Grid} from './index';

export async function dataStrip(id:string,file:Blob,g:Grid|undefined=calibration(id)){
 if(!g)return null;
 const [left,top,right,bottom]=g.box,w=right-left,h=bottom-top;
 const crop=await createImageBitmap(file,left,top,w,h);
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d')!;
 ctx.drawImage(crop,0,0);crop.close();
 const photo=ctx.getImageData(0,0,w,h).data;
 const first=g.points[0],last=g.points[g.points.length-1];
 const width=Math.round(Math.abs(first[2]-first[0])/8)+50,height=Math.round(Math.abs(last[1]-first[1])/8)+8;
 c.width=width;c.height=height;
 const aligned=ctx.createImageData(width,height),d=aligned.data;
 for(let y=0;y<height;y++){
  const row=(y-4)*(g.rows-1)/(height-8);
  const j=Math.min(Math.max(0,Math.floor(row/g.step)),g.points.length-2);
  const f=(row-j*g.step)/Math.min(g.step,g.rows-1-j*g.step);
  const read=(k:number)=>(g.points[j][k]*(1-f)+g.points[j+1][k]*f)/8;
  const start=read(0),base=read(1),dx=read(2)-start;
  for(let x=0;x<width;x++){
   const q=(x-25)*dx/(width-50);
   const u=Math.round(start+q-left),v=Math.round(base+q*g.tilt-top);
   const i=4*(y*width+x),p=4*(v*w+u),valid=u>=0&&u<w&&v>=0&&v<h;
   for(let t=0;t<3;t++)d[i+t]=valid?photo[p+t]:255;
   d[i+3]=255
  }
 }
 ctx.putImageData(aligned,0,0);
 // Encode asynchronously: a synchronous encode would freeze the reader's line.
 const blob=await new Promise<Blob|null>(done=>c.toBlob(done,'image/webp',.95));
 c.width=c.height=1;
 if(!blob)return null;
 return await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(blob)})
}
