import {$,data,entries,local,escape as e,set,download} from '../settings';
import {icon} from '../icons';
import {openShelf,browserStore} from './visits';
import {preview} from '../gallery/plates';
import {printInfo,localPages} from '../print/sources';
import {external} from '../print/view';
import {readable} from './capabilities';
import {hasTape,tapeHost} from '../tape/exhibit';

export const inPlayer=(r:any)=>r.platform==='Apple II'&&!!localPages(r);
export const playable=(r:any)=>r.medium==='flexi'||inPlayer(r)||readable(r)||r.engine==='mac68k'||r.id==='red2blue'||r.status==='music'||hasTape(r);
export function origin(r:any){
 if(r.medium==='flexi')return r.engine==='dress'?'Your ZIP + Apple II mirror · 12 KB on request':'Internet Archive · 3.1 MB page or your own ZIP';
 if(hasTape(r))return tapeHost();
 const src=printInfo(r);
 if(!src||!external(r))return 'Scan stored locally';
 const host=src.name||src.host;
 if(r.id==='demo')return 'Apple II mirror + Internet Archive · 4 pages + system';
 if(r.engine==='apple2')return (src.batch?'Internet Archive + Apple II mirror':'Apple II mirror')+' · '+(src.batch?.length===2?'Two pages':'Page')+' + system';
 return 'Scan from '+host+' · '+src.mb+' MB'
}
const key='paper-programs.shelf.v1'+(local?'.owner':'');
const shelf=openShelf(key,entries.map(r=>({id:r.id,runs:playable(r)})),browserStore('localStorage'),browserStore('sessionStorage'));
const select=$('historyFilter') as HTMLSelectElement;
const editorial:string[]=data.picks;
const choices=()=>local?shelf.picks(editorial):editorial;
const sets=()=>({
 picks:choices(),
 all:entries.map(r=>r.id),
 favorites:shelf.favorites,
 unseen:entries.filter(r=>!shelf.seen.includes(r.id)).map(r=>r.id),
 seen:shelf.seen,
 notes:entries.filter(r=>shelf.note(r.id)).map(r=>r.id),
 new:[...shelf.changed.added,...shelf.changed.enabled]
});
type Visit=keyof ReturnType<typeof sets>;
const labels:Record<Visit,string>={picks:'Curator’s picks',all:'All visits',favorites:'Favorites',unseen:'Unseen',seen:'Seen',notes:'With notes',new:'New since last visit'};
let visit:Visit='all';
const favorite=$('favorites');
const note=$('visitorNote') as HTMLDialogElement;

export function visitMode(value?:string){
 if(value&&Object.hasOwn(labels,value))visit=value as Visit;
 return visit
}
export function visitorResults(rows:any[]){
 if(visit==='all')return rows;
 const order=sets()[visit],items=rows.filter(r=>order.includes(r.id));
 if(visit==='seen'||visit==='favorites'||visit==='picks')items.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
 return items
}
function personal(){
 return shelf.persistent?'Favorites, notes and history stay in this browser.':'Browser storage is unavailable. Your favorites, notes and history last until you close or reload this page.'
}
export function heart(r:any,detail=false){
 const saved=shelf.favorites.includes(r.id);
 return `<button type="button" class="heartButton${detail?' inTitle':''}" data-favorite="${r.id}" aria-label="Favorite ${e(r.title)}" aria-pressed="${saved}" title="${saved?'Remove from favorites':'Add to favorites'}">${icon('heart')}${detail?'<span>'+(saved?'Saved':'Favorite')+'</span>':''}</button>`
}
export function visitMark(id:string){
 const seen=shelf.seen.includes(id),change=shelf.changed.added.includes(id)?'Just added':shelf.changed.enabled.includes(id)?'Now playable':'';
 return `<span class="visitMarks">${change?'<span class="change">'+change+'</span>':''}${seen?'<span class="opened">'+icon('check')+' Seen</span>':''}${shelf.note(id)?'<span title="You have a note" aria-label="You have a note">'+icon('note')+'</span>':''}</span>`
}
export function star(r:any,detail=false){
 if(!local)return '';
 const saved=choices().includes(r.id);
 return '<button type="button" aria-label="Curator’s pick · '+e(r.title)+'" class="starButton'+(detail?' inTitle':'')+'" aria-pressed="'+saved+'" data-star="'+r.id+'" title="'+(saved?'Remove from':'Add to')+' Curator’s Picks">'+icon('pick')+(detail?'<span>Pick</span>':'')+'</button>'
}
export function galleryControls(r:any){
 return `<div class="myActions">${star(r,true)}<button class="noteButton" id="addNote" aria-label="My note">${icon('note')}<span>${shelf.note(r.id)?'My note':'Note'}</span></button>${heart(r,true)}</div>`
}
export function galleryStatus(refreshPick=true){
 const counts=sets();
 const picks=$('picks');
 picks.innerHTML=icon('pick')+' Curator’s picks <span>'+counts.picks.length+'</span>';
 picks.setAttribute('aria-pressed',String(visit==='picks'));
 document.querySelectorAll('button[data-star]').forEach(btn=>{
  const starred=counts.picks.includes(btn.getAttribute('data-star')!);
  btn.setAttribute('aria-pressed',String(starred));
  btn.setAttribute('title',(starred?'Remove from':'Add to')+' Curator’s Picks')
 });
 if(refreshPick)spotlight();
 if(local){
  $('pickTools').hidden=false;
  const publish=$('publishPicks') as HTMLAnchorElement;
  publish.hidden=!local.publisher;
  if(local.publisher)publish.href=local.publisher+'://publish?ids='+encodeURIComponent(counts.picks.join(','));
  set('picksInfo',shelf.persistent?'Stars stay local until you confirm publication on this Mac. Hearts and notes stay private.':'Stars last only in this tab. Use Save picks to keep a copy.')
 }
 set('seenCount',shelf.seen.length+' of '+entries.length+' seen');
 const meter=$('seenMeter') as HTMLProgressElement;meter.max=entries.length;meter.value=shelf.seen.length;
 favorite.innerHTML=icon('heart')+' Favorites <span>'+counts.favorites.length+'</span>';
 favorite.setAttribute('aria-pressed',String(visit==='favorites'));
 select.replaceChildren(...(Object.keys(labels) as Visit[]).map(k=>new Option(labels[k]+(k==='all'?'':' · '+counts[k].length),k)));
 select.value=visit;
 set('shelfPrivacy',personal()+' Open an entry to mark it seen. New additions and programs that become playable appear under “New since last visit”.');
 document.querySelectorAll('button[data-favorite]').forEach(btn=>{
  const saved=shelf.favorites.includes(btn.getAttribute('data-favorite')!);
  btn.setAttribute('aria-pressed',String(saved));btn.setAttribute('title',saved?'Remove from favorites':'Add to favorites');
  const label=btn.querySelector('span');if(label)label.textContent=saved?'Saved':'Favorite'
 });
 const home=$('returnVisit');
 home.hidden=!shelf.seen.length&&!shelf.favorites.length&&!counts.new.length;
 if(!home.hidden)home.innerHTML=`<span><b>Your collection</b> · ${shelf.seen.length} of ${entries.length} seen</span>
 <div>${counts.new.length?'<a class="link" href="#collection/new">'+counts.new.length+' new since last visit '+icon('right')+'</a>':''}
 <a class="link" href="#collection/favorites">${icon('heart')} Favorites ${shelf.favorites.length}</a>
 <a class="link" href="#collection/unseen">Explore unseen ${icon('right')}</a></div>`
}
export function emptyLabel(){
 if(sets()[visit].length)return 'No matches. Try another title or clear the filters.';
 return {picks:local?'Use a gold star to add a program to Curator’s Picks.':'The next selection is coming soon.',favorites:'Tap the heart on a program to save it here.',notes:'Open a program and choose Note to leave a reminder for yourself.',new:'You’re up to date. When you return, look here for new editions and newly playable programs.',unseen:'You’ve visited the whole collection.',seen:'Open a program to start your history.',all:'No matching entries.'}[visit]
}
function spotlight(){
 const id=choices()[0];
 const box=$('curated');
 if(box.dataset.choice===(id||'-'))return;
 box.dataset.choice=id||'-';
 const pick=entries.find(r=>r.id===id);
 const priorHeight=box.getBoundingClientRect().height;
 if(priorHeight)box.style.minHeight=priorHeight+'px';
 if(!pick){box.innerHTML='<p class="callout">'+(local?'Use a gold star to feature a program here.':'The next curator’s selection is coming soon.')+'</p>';return}
 const description=id==='pyramid'?'Press Return at READY and watch a line drawing start to spin.':pick.description;
 box.innerHTML=`<a class="housePick" href="#item/${id}" data-open="${id}"><div><img alt="" src="${preview(pick).src}"></div>
 <section><span class="mono">${icon('pick')} Curator’s pick</span><h2>${e(pick.title)} ${icon('right')}</h2>
 <p>${e(description)}</p><small>${e(origin(pick))}</small></section></a>`
}
export function setupGallery(onChange:(reset?:boolean)=>void){
 select.onchange=()=>{visitMode(select.value);onChange()};
 favorite.onclick=()=>{visit=visit==='favorites'?'all':'favorites';onChange(true)};
 $('picks').onclick=()=>{visit=visit==='picks'?'all':'picks';onChange(true)};
 if(local){
  const file=$('picksFile') as HTMLInputElement;
  $('publishPicks').onclick=()=>{
   set('picksInfo','Open Paper Programs Publisher if asked. Check the order and confirm on your Mac.')
  };
  $('savePicks').onclick=()=>{
   download('paper-programs-picks.json',new TextEncoder().encode(JSON.stringify(choices(),null,2)+'\n'),'application/json');
   set('picksInfo','Save picks downloads a backup. Use Publish picks on this Mac to update the site.')
  };
  $('loadPicks').onclick=()=>file.click();
  file.onchange=async()=>{
   const f=file.files?.[0];file.value='';if(!f)return;
   try{
    if(f.size>64000)throw Error();
    const data=JSON.parse(await f.text());
    if(!Array.isArray(data)||data.some(id=>!entries.some(r=>r.id===id)))throw Error();
    shelf.addPicks(data,editorial);visit='picks';onChange(true);
    set('picksInfo','Imported picks. Your earlier stars are still here.')
   }catch{set('picksInfo','Choose a picks file saved from this collection. Your stars are unchanged.')}
  }
 }
 document.addEventListener('click',ev=>{
  const star=(ev.target as Element).closest<HTMLButtonElement>('button[data-star]');
  if(star&&local){shelf.star(star.dataset.star!,editorial);galleryStatus();set('picksInfo',choices().includes(star.dataset.star!)?'Added to your local Curator’s Picks. Nothing was published.':'Removed from your local Curator’s Picks.');return}
  const b=(ev.target as Element).closest<HTMLButtonElement>('button[data-favorite]');
  if(!b)return;
  shelf.toggle(b.dataset.favorite!);
  // Keep an unfavorited card in place here for an immediate undo.
  galleryStatus(false)
 });
 window.addEventListener('storage',ev=>{if(ev.key===key||!ev.key){shelf.sync();galleryStatus()}});
}
export function openExhibit(r:any){
 const more=$('moreFrom');more.replaceChildren();
 if(!entries.includes(r))return;
 shelf.mark(r.id);galleryStatus();
 const open=$('addNote'),field=$('privateText') as HTMLTextAreaElement;
 const refresh=()=>{const label=open.querySelector('span')!;label.textContent=shelf.note(r.id)?'My note':'Note'};
 refresh();
 open.onclick=()=>{
  set('noteHeading','Your note on '+r.title);set('noteStorage',personal());
  field.value=shelf.note(r.id);
  note.showModal();field.focus({preventScroll:true})
 };
 $('visitorForm').onsubmit=event=>{
  event.preventDefault();shelf.write(r.id,field.value);
  refresh();galleryStatus();note.close();open.focus({preventScroll:true})
 };
 $('cancelNote').onclick=()=>note.close();
 const pool=entries.filter(x=>x.id!==r.id&&!shelf.seen.includes(x.id)&&
   (playable(x)||(local&&x.status==='music')));
 const preferred=pool.filter(x=>x.category===r.category||x.player===r.player&&x.player);
 const options=preferred.length?preferred:pool;
 if(options.length){
  const next=options[Math.floor(Math.random()*options.length)];
  more.innerHTML=`<a href="#item/${next.id}" data-open="${next.id}" class="nextDiscovery">
   <div><img alt="" src="${preview(next).src}"></div><section><span class="over">Try something unseen</span>
   <h3>${e(next.title)} ${icon('right')}</h3><small>${e(origin(next))}</small></section><p>${e(next.description)}</p></a>`
 }
}
