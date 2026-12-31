import {openShelf,browserStore} from '../museum/visits';
import {$,entries,data,set,escape as esc} from '../settings';
import {icon} from '../icons';
import {symbol} from './marks.mjs';

const key='before-the-download.v1';
export const historyShelf=openShelf(key,entries.map(r=>({id:r.id,runs:!r.cannotRun})),browserStore('localStorage'),browserStore('sessionStorage'));
export const find=(id:string)=>entries.find(r=>r.id===id);
export const inPlayer=(r:any)=>false;
export const saved=(id:string)=>historyShelf.favorites.includes(id);
export const nice=(r:any)=>r.id==='m-battleship'?'Modem Battleship':r.id==='demo'?'Hi-res Packer':r.title;
export const year=(r:any)=>r.printings?.[0]?.printed.match(/[12]\d{3}/)?.[0]??r.dated?.year;
export const object=(r:any)=>r.medium==='cassette'?'Cassette':r.medium==='flexi'?('Flexi disc'):r.printings?.[0]?.publication||r.source;
export const label=(r:any)=>esc(nice(r));

export function saveButton(r:any,inside=false){
 return `<button type="button" class="favoriteKey${inside?' detailKey':''}" data-save="${r.id}" aria-label="Save ${label(r)}" aria-pressed="${saved(r.id)}">${symbol('heart')}${inside?'<span>'+(saved(r.id)?'Saved':'Save')+'</span>':''}</button>`
}
function syncSaved(){
 const count=historyShelf.favorites.length;
 const display=$('savedLink').querySelector('i')!;
 display.hidden=!count;display.textContent=String(count);
 for(const b of document.querySelectorAll<HTMLElement>('[data-save]')){
  const yes=saved(b.dataset.save!);
  b.setAttribute('aria-pressed',String(yes));b.title=yes?'Remove from saved':'Save program';
  const text=b.querySelector('span');if(text)text.textContent=yes?'Saved':'Save'
 }
 const counter=document.querySelector<HTMLElement>('[data-filter="saved"] span');
 if(counter)counter.textContent=String(count)
}
export function connectSaves(savedChanged:()=>void){
 syncSaved();
 document.addEventListener('click',event=>{
  const b=(event.target as Element).closest<HTMLButtonElement>('[data-save]');
  if(!b)return;
  historyShelf.toggle(b.dataset.save!);
  syncSaved();savedChanged()
 });
 window.addEventListener('storage',e=>{if(e.key===key||!e.key){historyShelf.sync();syncSaved();savedChanged()}});
}
export function backLabel(path:string){
 const [area,section]=path.split('/');
 if(area==='library')return ({saved:'Saved',picks:'Curator’s picks',discs:'Records',search:'Search',print:'Paper',tapes:'Tapes'} as Record<string,string>)[section]||'Library';
 return ({home:'Home',incider:'inCider',exhibits:'Exhibits',paper:'Paper Programs',tapes:'Cassette Tapes',flexi:'Flexi Discs',how:'How it works',about:'About',contribute:'Contribute'} as Record<string,string>)[area]||'Library'
}
export function galleryControls(r:any){
 return `<div class="myActions"><button class="noteButton" id="addNote" type="button" aria-label="Private note">${icon('note')}<span>${historyShelf.note(r.id)?'My note':'Note'}</span></button>${saveButton(r,true)}</div>`
}
export function openExhibit(r:any){
 historyShelf.mark(r.id);syncSaved();
 const open=$('addNote'),field=$('privateText') as HTMLTextAreaElement;
 const dialog=$('visitorNote') as HTMLDialogElement;
 open.onclick=()=>{
  set('noteHeading','Your note on '+nice(r));
  set('noteStorage',historyShelf.persistent?'This note stays in this browser.':'This note lasts until the page reloads.');
  field.value=historyShelf.note(r.id);
  dialog.showModal();field.focus({preventScroll:true})
 };
 $('visitorForm').onsubmit=e=>{
  e.preventDefault();historyShelf.write(r.id,field.value);open.querySelector('span')!.textContent=historyShelf.note(r.id)?'My note':'Note';dialog.close()
 };
 $('cancelNote').onclick=()=>dialog.close();
 if(r.medium==='flexi'){$('moreFrom').replaceChildren();return}
 const medium=r.medium==='cassette'?'tapes':'paper';
 const other=r.medium==='cassette'?entries.find(x=>x.id!==r.id&&x.medium==='cassette'):entries.find(x=>x.id!==r.id&&x.id!=='floppy-dress'&&x.category===r.category&&!historyShelf.seen.includes(x.id));
 $('moreFrom').innerHTML=`<div class="related"><a href="#${medium}" class="lineLink">${symbol('left')}${medium==='paper'?'Paper Programs':'Cassette Tapes'}</a>${other?`<a class="lineLink" href="#item/${other.id}">Try ${label(other)} ${symbol('right')}</a>`:''}</div>`
}
