import index from '../../catalog/locations.json';
import sampler from '../../catalog/sampler-pages.json';
import {entries,local,bytes,sha} from '../settings';
import {fetchVerified} from '../sampler/archive';
import {renderMagazine,magazinePicture,photoPicture} from './decoder';
import {dataStrip} from '../sampler/align';
import {lessonPage,gridsForLesson,isLesson,recoverLesson} from '../lessons/index';
import {calibration,recover,basicImage} from '../sampler/index';
import october from '../pascal/iiif.json';
import {recoverMagazine,supportsPage,archiveScans,recoverPhotographs,programBlob,linkedPages} from '../magazine/index';

const pages:Record<string,any>=index.pages;
const locations:Record<string,any[]>=index.records;
const cache=new Map<string,any>();
export const memory=new Map<string,any>();
export const localPages=(r:any)=>local?.views?.[r.id];
export const refs=(r:any)=>locations[r.id]||[];
export const stored=(r:any)=>memory.get(r.id)??localPages(r)?.[0];
export const printInfo=(r:any,n=0)=>{
 const ref=refs(r)[n];if(!ref)return;
 const [source,part]=ref.key.split('-'),info=source==='sampler'?(sampler as any)[part]:pages[ref.key];
 if(!info)return;
 const embedded=!!local?.scans?.[ref.key];
 const batch=archiveScans(refs(r)[0]?.key);
 const imagePage=batch.find(p=>p.key===ref.key);
 if(imagePage)return {...info,...ref,source,part:imagePage.page,embedded,batch,iiif:imagePage.url,
  width:imagePage.width,height:imagePage.height,sha256:imagePage.jpeg,length:imagePage.size,
  name:embedded?'Your copy':'Internet Archive',host:embedded?'Stored locally':'iiif.archive.org',
  mb:(batch.reduce((sum,p)=>sum+p.size,0)/1000000).toFixed(1)};
 const basic=basicImage(r.id);
 const image=ref.key==='mac10-171'?october:basic&&ref.key==='basic-'+basic.page?{...basic,sha256:basic.jpeg}:null;
 if(image&&!localPages(r))return {...info,...ref,source,part:Number(part),embedded:false,
  iiif:image.url,width:image.width,height:image.height,sha256:image.sha256,length:image.size,
  name:'Internet Archive',host:'iiif.archive.org',mb:(image.size/1000000).toFixed(1)};
 return {...info,...ref,source,part:Number(part),embedded,name:embedded?'Your copy':info.jpeg?'Internet Archive':'Apple II mirror',host:embedded?'Stored locally':info.jpeg?'archive.org':'mirrors.apple2.org.za',mb:(info.length/1000000).toFixed(1)};
}
export function remember(r:any,page:any){
 const entry=memory.get(r.id);
 if(entry?.index===page.index)memory.delete(r.id);
 memory.set(r.id,page);
 // Keep recent photographs in this tab only. The small BASIC files are cached independently.
 while(memory.size>5)memory.delete(memory.keys().next().value!);
}
const thumb=(c:HTMLCanvasElement)=>c.toDataURL('image/jpeg',.95);
async function jpegSheet(file:Blob,limit=2600){
 const image=await createImageBitmap(file);
 const c=document.createElement('canvas'),scale=Math.min(1,limit/Math.max(image.width,image.height));
 c.width=Math.round(image.width*scale);c.height=Math.round(image.height*scale);
 const ctx=c.getContext('2d',{willReadFrequently:true})!;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
 image.close();return c
}
// A strip set that continues on the next anthology page needs that page too.
// Only a program printed across both pages asks for it.
type Linked=(name:string)=>Promise<Uint8Array>;
const needsLinked=(r:any,key:string)=>linkedPages(key).some(name=>refs(r).some((x:any)=>x.key===name));
async function linkedRenders(key:string,linked?:Linked){
 const extra:Record<string,any>={};
 if(linked)for(const name of linkedPages(key))extra[name]=await renderMagazine(await linked(name),{...pages[name],source:'magazine',key:name});
 return extra
}
async function magazineSheet(bytes:Uint8Array,s:any,linked?:Linked){
 const {page,picture}=await magazinePicture(bytes,s);
 // Keep the page legible even when the optical reading fails. Never
 // release a partial set or sample a resized canvas or compressed preview.
 const programs=supportsPage(s.key)?await linkedRenders(s.key,linked).then(extra=>recoverMagazine(s.key,page,entries,extra)).catch(()=>null):null;
 return {...(picture??processPage(grayCanvas(page))),programs}
}
function grayCanvas({width,height,image}:{width:number,height:number,image:Uint8ClampedArray}){
 const c=document.createElement('canvas');c.width=width;c.height=height;
 const ctx=c.getContext('2d',{willReadFrequently:true})!,img=ctx.createImageData(width,height);
 for(let p=0,j=0;p<image.length;p++,j+=4){
  img.data[j]=img.data[j+1]=img.data[j+2]=image[p];img.data[j+3]=255
 }
 ctx.putImageData(img,0,0);return c
}
function processPage(canvas:HTMLCanvasElement){
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d')!;
 const original=thumb(canvas);
 const layer=ctx.getImageData(0,0,w,h),d=layer.data;
 for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=(Math.max(d[i],d[i+1],d[i+2])-25)*1.18;
 ctx.putImageData(layer,0,0);
 const clean=thumb(canvas);canvas.width=1;canvas.height=1;
 return {original,clean,width:w,height:h}
}
async function alignedStrips(id:string,file:Blob){
 const strips=[];
 // Process one crop at a time so the largest lesson never needs four
 // full-resolution image bitmaps in memory simultaneously.
 for(const grid of gridsForLesson(id)??[calibration(id)]){
  if(!grid)return [];
  const uri=await dataStrip(id,file,grid);
  if(!uri)return [];
  strips.push(uri)
 }
 return strips
}
export async function ownPage(r:any,file:Blob,i:number,calibrated=false){
 const ref=printInfo(r,i);
 if(calibrated&&supportsPage(ref?.key)){
  const bytes=new Uint8Array(await file.slice(ref.offset,ref.offset+ref.length).arrayBuffer());
  const fromFile=async(name:string)=>new Uint8Array(await file.slice(pages[name].offset,pages[name].offset+pages[name].length).arrayBuffer());
  const photo=await magazineSheet(bytes,ref,needsLinked(r,ref.key)?fromFile:undefined);
  if(!photo.programs?.[r.id])throw Error('Incomplete magazine set.');
  const item=await pageView(r,i,ref,photo);
  item.source='Your magazine PDF';remember(r,item);return item
 }
 const photo=await sheet(file);
 const strips=calibrated?await alignedStrips(r.id,file):[];
 const item={...photo,boxes:ref?.boxes||r.pageRefs?.[i]?.area||[],strips,rotations:ref?.rotations||[],index:i,source:'Your page image',url:r.printings?.[i]?.url||r.url,isOwner:true};
 remember(r,item);return item
}
export async function loadArchiveImage(info:{jpeg:string,width:number,height:number},signal:AbortSignal){
 const url=new URL(info.jpeg);
 if(url.origin!=='https://archive.org'||!url.pathname.startsWith('/download/'))throw Error('Unexpected archive location.');
 const img=new Image();img.referrerPolicy='no-referrer';
 // Removing src does not necessarily settle an image decode promptly.
 // Release the controls on timeout even if the image host never answers.
 let cancel:()=>void=()=>{};
 const stopped=new Promise<never>((_,reject)=>{
  cancel=()=>{reject(Error('Cancelled'));img.removeAttribute('src')};
  signal.addEventListener('abort',cancel,{once:true})
 });
 try{
  if(signal.aborted)throw Error('Cancelled');
  img.src=url.href;await Promise.race([img.decode(),stopped]);
  if(!img.naturalWidth||Math.abs(img.naturalWidth/img.naturalHeight-info.width/info.height)>.045)throw Error('Page layout changed.');
  return img
 }finally{signal.removeEventListener('abort',cancel)}
}
async function archiveImage(info:any,signal:AbortSignal){
 const img=await loadArchiveImage(info,signal);
 return {width:img.naturalWidth,height:img.naturalHeight,original:img.src,clean:img.src,remote:true}
}
// Retain the source bytes of a requested group or the visible inCider
// example. Neither operation runs the programs in the photograph.
const ranges=new Map<string,Uint8Array>();
export function retainedRange(key:string){
 const body=ranges.get(key);
 if(!body)return false;
 ranges.delete(key);ranges.set(key,body);
 return true
}
function retain(key:string,body:Uint8Array){
 ranges.delete(key);ranges.set(key,body);
 let size=Array.from(ranges.values()).reduce((sum,b)=>sum+b.byteLength,0);
 while(size>24_000_000||ranges.size>10){
  const first=ranges.keys().next().value!;
  size-=ranges.get(first)!.byteLength;ranges.delete(first)
 }
}
export function localThumbnail(r:any):string|undefined{
 const key=refs(r)[0]?.key;
 return local?.thumbs?.[key]||localPages(r)?.[0]?.thumb
}
// The feature and a fast click on one of its games share this request.
// A photograph is sufficient for the story. The player separately reads
// and verifies the files before it can start a game.
let clipping:Promise<Uint8Array>|undefined;
export async function featureSheet(r:any){
 const info=printInfo(r);
 if(info?.key!=='magazine-28')throw Error('Unexpected magazine page');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const previous=ranges.get(info.key);
  clipping??=info.embedded?Promise.resolve(bytes(local.scans[info.key])):
   previous?Promise.resolve(previous):fetchVerified(info,controller.signal);
  const raw=await clipping;
  if(!info.embedded)retain(info.key,raw);
  const page=await renderMagazine(raw,info);
  return grayCanvas(page)
 }finally{clipping=undefined;clearTimeout(timeout)}
}
// Read only a thumbnail of the primary printing. No optical reader,
// program, input, play history or personal file is involved in a batch.
export async function previewPrinting(r:any,signal:AbortSignal,key?:string,fullSize=false):Promise<string>{
 const info=key&&pages[key]?{...pages[key],source:key.split('-')[0],key}:printInfo(r);
 const offline=localThumbnail(r);
 if(offline)return offline;
 if(!info||signal.aborted)throw Error('No requested printing');
 if(info.jpeg&&!info.iiif)return (await archiveImage(info,signal)).original;
 const body=ranges.get(info.key)??await fetchVerified(info,signal);
 if(signal.aborted)throw Error('Cancelled');
 retain(info.key,body);
 let card:HTMLCanvasElement;
 if(info.source==='sampler'||info.iiif){
  card=await jpegSheet(new Blob([body],{type:'image/jpeg'}),720)
 }else{
  const page=await renderMagazine(body,info);
  if(signal.aborted)throw Error('Cancelled');
  const full=grayCanvas(page);
  const scale=Math.min(1,(fullSize?3500:720)/Math.max(full.width,full.height));
  card=document.createElement('canvas');
  card.width=Math.round(full.width*scale);card.height=Math.round(full.height*scale);
  const ctx=card.getContext('2d')!;
  ctx.imageSmoothingQuality='high';ctx.drawImage(full,0,0,card.width,card.height);
  full.width=full.height=1
 }
 const uri=card.toDataURL('image/jpeg',.93);card.width=card.height=1;
 return uri
}
// The photograph and cleaned copy are drawn in the page worker when it can.
const sheet=async(file:Blob)=>await photoPicture(file)??processPage(await jpegSheet(file));
async function archivePicture(file:Blob){
 const picture=await sheet(file);
 // Keep the archive JPEG for enlargement. Only the cleaned image uses a small canvas.
 picture.original=await new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file)
 });
 return picture
}
export async function fetchPrinting(r:any,n:number,signal:AbortSignal){
 const info=printInfo(r,n);
 if(!info)throw Error('No calibrated page');
 const cacheKey=info.key+(needsLinked(r,info.key)?'+linked':'');
 let photo=cache.get(cacheKey);
 if(!photo&&info.batch){
  const scans:Blob[]=[];
  for(const scan of info.batch){
   const body=info.embedded?bytes(local.scans[scan.key]):ranges.get(scan.key)??await fetchVerified({
    iiif:scan.url,length:scan.size,sha256:scan.jpeg
   },signal);
   if(signal.aborted)throw Error('Cancelled');
   if(info.embedded&&(body.length!==scan.size||await sha(body)!==scan.jpeg))throw Error('Different local page.');
   scans.push(new Blob([body],{type:'image/jpeg'}))
  }
  const programs=await recoverPhotographs(info.batch[0].key,scans,entries).catch(()=>null);
  for(const [i,scan] of info.batch.entries()){
   const picture=await archivePicture(scans[i]);
   if(signal.aborted)throw Error('Cancelled');
   cache.set(scan.key,{...picture,programs});
   if(cache.size>4)cache.delete(cache.keys().next().value!)
  }
  photo=cache.get(info.key)
 }
 if(!photo){
  if(info.embedded&&info.source==='nibble'){
   const file=new Blob([bytes(local.scans[info.key])],{type:'image/png'});
   photo=await archivePicture(file)
  }else if(info.jpeg&&!info.iiif)photo=await archiveImage(info,signal);
  else{
   const shared=info.key==='magazine-28'?clipping:undefined;
   const body=info.embedded?bytes(local.scans[info.key]):ranges.get(info.key)??await (shared??fetchVerified(info,signal));
   if(signal.aborted)throw Error('Cancelled');
   if(info.embedded&&(body.length!==info.length||await sha(body)!==info.sha256))throw Error('Different local page.');
   if(info.source==='sampler'||info.iiif){
    const file=new Blob([body],{type:'image/jpeg'});
    photo={...info.iiif?await archivePicture(file):await sheet(file),file};
   }else photo=await magazineSheet(body,info,needsLinked(r,info.key)?async name=>{
    const page=ranges.get(name)??await fetchVerified({...pages[name],source:'magazine',key:name},signal);
    retain(name,page);return page
   }:undefined);
  }
  if(signal.aborted)throw Error('Cancelled');
  cache.set(cacheKey,photo);if(cache.size>4)cache.delete(cache.keys().next().value!)
 }
 const view=await pageView(r,n,info,photo);
 if(!signal.aborted)remember(r,view);
 return view
}
async function pageView(r:any,n:number,info:any,photo:any){
 const {programs,...picture}=photo;
 const calibrated=(info.source==='sampler'||info.source==='basic')&&(calibration(r.id)?.page??lessonPage(r.id))===info.part;
 const file=programs?.[r.id]?programBlob(programs[r.id]):calibrated||info.iiif?photo.file:undefined;
 const strips=calibrated?await alignedStrips(r.id,photo.file):[];
 return {...picture,file,index:n,boxes:info.boxes,rotations:info.rotations,sequence:info.sequence,strips,source:info.name,url:r.printings?.[n]?.url||r.url}
}

// A side-by-side comparison may use an already requested range. It must
// never fetch a missing one, open a visitor's files or start a real session.
export async function previewFiles(records:any[],signal:AbortSignal){
 const files=new Map<string,Uint8Array>();
 const info=printInfo(records[0]);
 const bytes=info&&ranges.get(info.key);
 if(!bytes||signal.aborted)return files;
 if(info.source==='magazine'){
  const page=await renderMagazine(bytes,info);
  if(signal.aborted)return files;
  const programs=await recoverMagazine(info.key,page,entries);
  for(const {id} of records)if(programs[id])files.set(id,programs[id])
 }else if(info.source==='sampler'||info.source==='basic'){
  const file=new Blob([bytes],{type:'image/jpeg'});
  for(const r of records){
   if(signal.aborted)break;
   if(isLesson(r.id)){
    const lesson=await recoverLesson(file,r.id,r.programHashes);
    for(const [name,data] of lesson.programs)if(!name.endsWith('.INTRO'))files.set(r.id,data)
   }else files.set(r.id,(await recover(file,r.id)).bytes)
  }
 }
 return files
}
