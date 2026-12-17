import {$,data,local,escape as e} from '../settings';
import {preview} from '../gallery/plates';
import {firstScreen,type Output} from './first-screen';
import {readable} from './capabilities';
import {localThumbnail,printInfo,previewPrinting,previewFiles,retainedRange} from '../print/sources';
import {icon} from '../icons';

type Picture={label:string,html:string};
const cached=new Map<string,string>();
const firstFrames=new Map<string,Output>();
const sample=(r:any)=>data.outputs[r.id]??local?.outputs?.[r.id]??firstFrames.get(r.id);
const names:Record<string,string>={screen:'Screen',text:'Screen',paper:'Sample print',notes:'Pitch chart',window:'Player view'};
const picture=(kind:string,src:string,label:string,alt:string):Picture=>({
 label,html:`<span class="previewPhoto ${kind}"><img referrerpolicy="no-referrer" alt="${e(alt)}" src="${e(src)}"></span>`
});
function originalCard(r:any):Picture{
 const p=preview(r,true);
 return picture('scanPhoto',p.src,p.caption,p.caption+' for '+r.title)
}
function output(r:any):Picture|undefined{
 const image=sample(r);
 if(!image)return;
 const kind=image.kind==='screen'&&r.player!=='graphics'?'text':image.kind;
 if(r.id==='love'&&kind==='paper')return picture(kind,image.uri,'Page example','Love run with the message printed on page 60. The gaps in the text spell LOVE.');
 return picture(kind,image.uri,names[kind],names[kind]+' from a sample run of '+r.title)
}
function page(r:any,url:string):Picture{
 const p=r.printings[0];
 return picture('scanPhoto',url,'Scan','Scanned page from '+p.publication+', '+p.printed)
}
export function thumb(r:any){
 return '<span class="previewWindow" data-preview-id="'+r.id+'"></span>'
}
export const previewLabel='<span class="mediaKind"></span>';

function card(root:HTMLElement,r:any){
 const box=root.querySelector<HTMLElement>('[data-preview-id="'+r.id+'"]')!;
 const label=box.closest('[data-open]')!.querySelector<HTMLElement>('.mediaKind')!;
 return (src?:string,status='')=>{
  const result=output(r);
  const views=src?result?[page(r,src),result]:[page(r,src)]:[result??originalCard(r)];
  const tag=views.map(v=>v.label).join(' + ');
  if(box.dataset.showing!==tag){
   box.innerHTML=views.map(v=>v.html).join('');
   box.dataset.showing=tag;box.classList.toggle('paired',views.length===2)
  }
  label.textContent=status||tag
 }
}
export function displayOutput(root:HTMLElement,r:any){card(root,r)()}

let cancel:(()=>void)|undefined,localPagesShown=true;
export function stopPreviews(){cancel?.();cancel=undefined}

// Looking at a page only fetches its image. Reading the strips is a separate
// action on images already on hand. Neither path starts a visitor's session.
export function previews(toolbar:string,region:string,records:any[]){
 const bar=$(toolbar),root=$(region);
 stopPreviews();
 // Tape records have their own output and no print scan. Fetching a
 // group of paper pages never requests tape images or disk sectors.
 for(const item of records)if(item.medium==='cassette'||item.medium==='flexi')displayOutput(root,item);
 records=records.filter(item=>item.medium!=='cassette'&&item.medium!=='flexi');
 bar.hidden=!records.length;
 if(!records.length)return;
 const unique=new Map<string,any>(),urls=new Map<string,string>();
 // Silent samples only use the simple interpreter. Never fetch system
 // software or initialize a writable disk for a group of gallery cards.
 const canRead=(r:any)=>!sample(r)&&!r.engine&&r.id!=='telephone-suite'&&readable(r);
 const needsReader=new Set(records.filter(canRead).map(r=>printInfo(r).key));
 const nodes=records.map(r=>{
  const key=printInfo(r).key;
  unique.set(key,r);
  const uri=localThumbnail(r)??(needsReader.has(key)&&!retainedRange(key)?undefined:cached.get(key));
  if(uri)urls.set(key,uri);
  return {r,key,paint:card(root,r)}
 });
 const allLocal=records.every(r=>!!localThumbnail(r));
 const missing=()=>[...unique.entries()].filter(([key])=>!urls.has(key));
 let showing=allLocal&&localPagesShown;
 let queue:AbortController|undefined,reading=false,finished=false;
 const errors=new Set<string>();
 cancel=()=>{queue?.abort();queue=undefined};
 bar.innerHTML=`<div class="compareActions"><button type="button" id="comparePages" class="secondary" aria-describedby="${toolbar}Hint"></button>
  <button type="button" id="previewPrograms" class="quiet" aria-describedby="${toolbar}Hint">Read strips</button></div>
  <span class="viewHint" id="${toolbar}Hint" role="status"></span>`;
 const note=bar.querySelector<HTMLElement>('.viewHint')!;
 const compare=$('comparePages') as HTMLButtonElement,preview=$('previewPrograms') as HTMLButtonElement;
 const consent=()=>{
  const want=missing().map(([,r])=>printInfo(r));
  const hosts=[...new Set(want.map(info=>info.name))].join(' and ');
  const size=(want.reduce((sum,x)=>sum+x.length,0)/1e6).toFixed(1);
  return want.length+(want.length===1?' scan':' scans')+' from '+hosts+' · ~'+size+' MB'
 };
 function render(only?:string){
  for(const {key,paint} of nodes){
   if(only&&key!==only)continue;
   const src=showing?urls.get(key):undefined;
   paint(src,!showing?'':errors.has(key)?'Scan unavailable':!src&&queue?'Loading page…':'')
  }
  compare.setAttribute('aria-pressed',String(showing));
  compare.innerHTML=icon('page')+(queue?'Stop':showing?'Hide printed pages':'Show printed pages');
  const retry=showing&&!queue&&errors.size>0;
  const pending=nodes.some(({key,r})=>urls.has(key)&&canRead(r));
  preview.hidden=!showing||!!queue||!pending||finished;
  note.textContent=queue?reading?'Reading the strips and making silent previews…':'Loading pages · '+urls.size+' of '+unique.size:
   retry||!showing&&missing().length?consent():
   !showing?'Sample runs and original pages.':
   !finished&&pending?'Read the strips on these pages to see more program previews.':
   finished&&pending?'Some strips could not be verified. Their pages are still visible.':
   'Original pages, paired with sample runs where available.';
  if(retry){
   const message=document.createElement('span');
   message.textContent=note.textContent+' · ';
   const again=document.createElement('button');again.type='button';again.textContent='Retry scans';
   again.onclick=()=>{compare.focus({preventScroll:true});void pages()};
   message.append(again);note.replaceChildren(message)
  }
 }
 function stop(){
  queue?.abort();queue=undefined;reading=false;errors.clear();showing=false;render()
 }
 async function pages(){
  showing=true;errors.clear();finished=false;
  const pending=missing();
  if(!pending.length){render();return}
  const batch=queue=new AbortController();
  render();
  const images=pending.filter(([,r])=>printInfo(r).jpeg);
  const documents=pending.filter(([,r])=>!printInfo(r).jpeg);
  async function fetchNext(items:typeof pending){
   while(items.length&&!batch.signal.aborted){
    const [key,r]=items.shift()!;
    const current=new AbortController(),stop=()=>current.abort();
    batch.signal.addEventListener('abort',stop,{once:true});
    const timeout=setTimeout(stop,30000);
    try{
     const url=await previewPrinting(r,current.signal);
     if(batch.signal.aborted)return;
     if(current.signal.aborted)throw Error('Cancelled');
     urls.set(key,url);
     if(url.startsWith('data:')){
      cached.set(key,url);
      while(cached.size>24)cached.delete(cached.keys().next().value!)
     }
    }catch{if(!batch.signal.aborted)errors.add(key)}
    finally{clearTimeout(timeout);batch.signal.removeEventListener('abort',stop)}
    if(!batch.signal.aborted)render(key)
   }
  }
  await Promise.all([fetchNext(documents),fetchNext(images),fetchNext(images)]);
  if(batch.signal.aborted)return;
  queue=undefined;render()
 }
 async function read(){
  const batch=queue=new AbortController();
  reading=true;render();
  for(const key of unique.keys()){
   if(batch.signal.aborted)return;
   const wanted=nodes.filter(x=>x.key===key&&canRead(x.r)).map(x=>x.r);
   if(!urls.has(key)||!wanted.length)continue;
   try{
    const files=await previewFiles(wanted,batch.signal);
    for(const r of wanted){
     if(batch.signal.aborted)return;
     const bytes=files.get(r.id);
     if(bytes){
      const view=await firstScreen(r,bytes,batch.signal);
      if(view&&!batch.signal.aborted)firstFrames.set(r.id,view)
     }
    }
   }catch{/* A failed program verification must never obscure the source. */}
   if(!batch.signal.aborted)render(key)
  }
  if(batch.signal.aborted)return;
  queue=undefined;reading=false;finished=true;render()
 }
 compare.onclick=()=>{
  if(allLocal)localPagesShown=!showing;
  if(showing)stop();else void pages()
 };
 preview.onclick=()=>{
  if(!showing||queue)return;
  compare.focus({preventScroll:true});
  void read()
 };
 render()
}
