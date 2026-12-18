// Decodes verified pages away from the page's main thread, so the reader
// opening and the page stay smooth while JBIG2, JPEG 2000 and the full-size
// page photographs are prepared. tools/build.mjs bundles this file into its
// own script under /reader/.
import {renderMagazine} from './decode.mjs';

const canvases=typeof OffscreenCanvas!=='undefined'&&typeof FileReaderSync!=='undefined';
async function uri(canvas){
 return new FileReaderSync().readAsDataURL(await canvas.convertToBlob({type:'image/jpeg',quality:.95}))
}
// The same photograph and cleaned copy as processPage in sources.ts.
async function sheets(canvas){
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d',{willReadFrequently:true});
 const original=await uri(canvas);
 const layer=ctx.getImageData(0,0,w,h),d=layer.data;
 for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=(Math.max(d[i],d[i+1],d[i+2])-25)*1.18;
 ctx.putImageData(layer,0,0);
 const clean=await uri(canvas);
 return {original,clean,width:w,height:h}
}
function gray({width,height,image}){
 const c=new OffscreenCanvas(width,height),ctx=c.getContext('2d',{willReadFrequently:true}),img=ctx.createImageData(width,height);
 for(let p=0,j=0;p<image.length;p++,j+=4){img.data[j]=img.data[j+1]=img.data[j+2]=image[p];img.data[j+3]=255}
 ctx.putImageData(img,0,0);return c
}
async function photo(blob,limit){
 const image=await createImageBitmap(blob);
 const scale=Math.min(1,limit/Math.max(image.width,image.height));
 const c=new OffscreenCanvas(Math.round(image.width*scale),Math.round(image.height*scale));
 const ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
 image.close();return c
}
self.onmessage=async({data:{id,op,raw,record,blob,limit,pictures}})=>{
 try{
  if(op==='picture'){
   if(!canvases)throw Error('worker');
   self.postMessage({id,result:await sheets(await photo(blob,limit))});return
  }
  const page=await renderMagazine(raw,record);
  const picture=pictures&&canvases?await sheets(gray(page)):null;
  self.postMessage({id,result:{page,picture}},[page.image.buffer])
 }catch(err){
  self.postMessage({id,error:String(err?.message||err)})
 }
};
