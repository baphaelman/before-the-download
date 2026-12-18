// Heavy page work runs in its own worker (one per tab): the anthology
// decoder and the full-size page photographs. A browser that cannot start
// the worker does the same work on the main thread, exactly as before.
import {data} from '../settings';
import {renderMagazine as here} from './decode.mjs';

type Page={width:number,height:number,image:Uint8ClampedArray};
export type Picture={original:string,clean:string,width:number,height:number};
let worker:Worker|null|undefined;
let serial=0;
const waiting=new Map<number,{resolve:(p:any)=>void,reject:(e:Error)=>void}>();
function start(){
 if(worker!==undefined)return worker;
 worker=null;
 if(typeof Worker==='undefined'||!data.decoder)return worker;
 try{
  const w=new Worker(data.decoder);
  w.onmessage=({data:{id,result,error}})=>{
   const job=waiting.get(id);if(!job)return;waiting.delete(id);
   if(error)job.reject(Error(error));else job.resolve(result)
  };
  w.onerror=e=>{
   e.preventDefault();
   // The script failed to load or crashed: the waiting pages finish here.
   worker=null;w.terminate();
   for(const [,job] of waiting)job.reject(Error('worker'));
   waiting.clear()
  };
  worker=w
 }catch{worker=null}
 return worker
}
function ask(message:any):Promise<any>{
 const w=start();
 if(!w)return Promise.reject(Error('worker'));
 const id=++serial;
 const job=new Promise((resolve,reject)=>waiting.set(id,{resolve,reject}));
 // Copy, never transfer: fetched bytes stay cached for the other views.
 w.postMessage({...message,id});
 return job
}
const plain=(record:any)=>JSON.parse(JSON.stringify(record));
const local=(err:Error)=>err.message==='worker';
export function renderMagazine(raw:Uint8Array,record:any):Promise<Page>{
 return ask({op:'magazine',raw,record:plain(record)}).then(r=>r.page,err=>{if(local(err))return here(raw,record);throw err})
}
// The decoded page, and its photograph and cleaned copy when the worker can draw them.
export function magazinePicture(raw:Uint8Array,record:any):Promise<{page:Page,picture:Picture|null}>{
 return ask({op:'magazine',raw,record:plain(record),pictures:true}).catch(async err=>{if(local(err))return {page:await here(raw,record),picture:null};throw err})
}
// A photographed page's full-size photograph and cleaned copy, or null to draw them here.
export function photoPicture(file:Blob,limit=2600):Promise<Picture|null>{
 return ask({op:'picture',blob:file,limit}).catch(()=>null)
}
