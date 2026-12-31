import {excerpt} from './finds-player';
import photos from './photos.json';
import {$,entries,data} from '../settings';
import {plates,preview} from './plates';
import {refs,previewPrinting,printInfo} from '../print/sources';
import locations from '../../catalog/locations.json';

export const picture=(key:string)=>(photos as Record<string,string>)[key];
export const pageFor=(key:string)=>picture(key)||(locations.pages as any)[key]?.jpeg||'';
export const sourceLabel=(r:any)=>{
 if(r.engine==='paperbyte')return 'Internet Archive · pp. 65–68';
 if(r.medium==='cassette')return 'Apple II mirror · Photo by Brutal Deluxe';
 if(r.engine==='letters')return 'Internet Archive · Page 94';
 if(r.engine==='dress')return 'Internet Archive + Apple II mirror';
 const info=printInfo(r);
 return (info?.name||'Internet Archive')+(r.engine==='apple2'?' + Apple II system':'')
};
export async function thumbnail(key:string,full=false){
 if(pageFor(key))return pageFor(key);
 const target=entries.find(r=>refs(r)[0]?.key===key)||entries.find(r=>refs(r).some(x=>x.key===key));
 if(!target&&!/^magazine-2[3-8]$/.test(key))throw Error('Unknown clipping');
 return previewPrinting(target||{},AbortSignal.timeout(26000),key,full)
}
export function replacePhoto(img:HTMLImageElement,key:string,alt:string){
 img.dataset.photoSrc=key;img.alt=alt;img.src=plates[key]
}
export function watchImages(){
 const scope='[data-room]:not([hidden]) img,dialog[open] img';
 for(const img of document.querySelectorAll<HTMLImageElement>(scope)){
  if(img.hasAttribute('src'))continue;
  const d=img.dataset;
  if(d.excerpt)img.src=excerpt(d.excerpt as Parameters<typeof excerpt>[0]);
  else if(d.photoSrc||d.page)img.src=plates[d.photoSrc||d.page!];
  else if(d.run)img.src=data.outputs[d.run].uri;
  else if(d.preview){
   const r=entries.find(x=>x.id===d.preview);
   const shot=preview(r);
   img.src=shot.src;img.alt=shot.caption+' for '+r.title;
  }
 }
}
export function tapes(){
 $('cassetteList').innerHTML=['brians-theme','color-demosoft'].map(id=>{
  const r=entries.find(x=>x.id===id);
  return `<div class="discEntry"><a href="#item/${id}" class="discPicture"><img data-photo-src="${id}" alt="${r.title} cassette"></a><div>
   <div class="objectLabel">Apple II Plus · 1979</div><h2>${r.title}</h2>
   <p>${r.description}</p>
   <a class="solid" href="#item/${id}">Run ${r.title} →</a><p class="cardOrigin">${sourceLabel(r)}</p></div></div>`
 }).join('')
}
