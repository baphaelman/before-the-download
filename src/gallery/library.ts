import roomPrograms from './room-programs.json';
import {preview} from './plates';
import {address} from './navigation';
import {sourceLabel} from './images';
import may from './issue.json';
import {$,entries,data,escape as e} from '../settings';
import {symbol} from './marks.mjs';
import {excerpt} from './finds-player';
import {find,saveButton,year,object,label,nice,saved,historyShelf} from './visitor';

type Filter='all'|'print'|'discs'|'tapes'|'air'|'picks'|'listen'|'saved'|'unseen'|'seen'|'notes'|'new';
const groups:Record<Filter,string>={all:'All',print:'Paper',tapes:'Tapes',discs:'Records',air:'Over the air',picks:'Curator’s picks',listen:'Music & sound',saved:'Saved',unseen:'Unseen',seen:'Seen',notes:'Notes',new:'New'};
const isIn=(r:any,filter:string)=>{
 switch(filter){
  case 'print':return !r.medium;
  case 'discs':return r.medium==='flexi';
  case 'tapes':return r.medium==='cassette';
  case 'air':return false;
  case 'picks':return data.picks.includes(r.id);
  case 'listen':return r.player==='music'||r.status==='music';
  case 'saved':return saved(r.id);
  case 'seen':return historyShelf.seen.includes(r.id);
  case 'unseen':return !historyShelf.seen.includes(r.id);
  case 'notes':return !!historyShelf.note(r.id);
  case 'new':return [...historyShelf.changed.added,...historyShelf.changed.enabled].includes(r.id);
  default:return true
 }
};
// Programs encountered in other rooms share the library's search and counts.
const roomMatch=(r:typeof roomPrograms[number],id:string)=>id==='all'||id===(r.medium==='record'?'discs':'air');
function roomTile(a:typeof roomPrograms[number]){
 // Broadcasts without a surviving physical object use their own output.
 const shown=a.caption==='Program screen'?a.image:view!=='object'&&a.screen,image=shown||a.image,caption=shown?'Program screen':a.caption;
 return `<article class="programTile airTile">
  <a class="cardLink" href="${a.href}">
   <div class="cardFace ${shown?'showOut':'showLeaf'}"><img loading="lazy" src="${excerpt(image as any)}" alt="${caption} for ${e(a.title)}"><small>${caption}</small></div>
   <div class="tileMeta">${a.year} <i>/</i> ${e(a.platform)}</div>
   <h3>${e(a.title)} ${symbol('right')}</h3>
   <p>${e(a.author)}</p><span class="cardOrigin">${e(a.source)}</span>
  </a>
 </article>`
}
const priority=[...data.picks,'floppy-dress','floppy-letters','brians-theme','masterguess','love','poster-printer','color-demosoft','ladybug','grand-prix','demo','starwatch','disk-doctor','algebra'];
let view='output';
export function tile(r:any,layout=view){
 const item=preview(r,layout==='object');
 const seen=historyShelf.seen.includes(r.id);
 const image=({cassette:'showReel',flexi:'showRecord',page:'showLeaf',paper:'showOut whiteSheet',window:'showOut windowImage'} as Record<string,string>)[item.kind]||'showOut';
 return `<article class="programTile">
  <a class="cardLink" href="#item/${r.id}" data-open="${r.id}">
   <div class="cardFace ${image} plate-${r.category}"><img loading="lazy" src="${item.src}" alt="${item.caption} for ${label(r)}"><small>${item.caption}</small></div>
   <div class="tileMeta">${e(String(year(r)))} <i>/</i> ${e(r.platform)} ${seen?'<span>Seen</span>':''}</div>
   <h3>${label(r)} ${symbol('right')}</h3>
   <p>${e(object(r))}</p><span class="cardOrigin">${e(sourceLabel(r))}</span>
  </a>${saveButton(r)}
 </article>`
}

export function collections(){
 const spotlight=$('selectedWorks');
 const samples=data.picks.map(find);
 spotlight.innerHTML=`<div class="pickView"><a class="pickCanvas" href="#item/${samples[0].id}">${samples.map((r:any,i:number)=>{
  const shot=preview(r);
  return `<img src="${shot.src}" class="${shot.kind==='paper'?'print':shot.kind==='window'?'windowImage':'raster'}" alt="${shot.caption} for ${label(r)}" ${i?'hidden':''}>`
 }).join('')}</a>
 <div class="objectCaption"><span id="previewName"></span><span id="previewMode"></span></div></div>
 <div class="pickTitles">${samples.map((r:any,i:number)=>`<a href="#item/${r.id}" class="pickLine" data-pick="${i}">
 <span class="indexNumber">${String(i+1).padStart(2,"0")}</span><b>${label(r)}</b><small>${year(r)}</small>${symbol('right')}</a>`).join('')}</div>`;
 const links=[...spotlight.querySelectorAll<HTMLAnchorElement>('.pickLine')];
 const pictures=[...spotlight.querySelectorAll<HTMLImageElement>('.pickCanvas img')];
 function activate(i:number){
  const r=samples[i];
  const frame=spotlight.querySelector<HTMLAnchorElement>('.pickCanvas')!;
  frame.dataset.dest='item/'+r.id;frame.href=address(frame.dataset.dest);frame.setAttribute('aria-label','Run '+nice(r));
  for(const [k,item]of links.entries()){item.classList.toggle('current',k===i);pictures[k].hidden=k!==i}
  $('previewName').textContent=nice(r);$('previewMode').textContent=preview(r).caption
 }
 for(const [i,item]of links.entries()){
  item.onpointerenter=()=>activate(i);item.onfocus=()=>activate(i);
  item.onkeydown=ev=>{if(ev.key==='ArrowUp'||ev.key==='ArrowDown'){ev.preventDefault();links[(i+(ev.key==='ArrowDown'?1:-1)+links.length)%links.length].focus({preventScroll:true})}}
 }
 activate(0);
 $('newsstand').innerHTML=['organ-apple','sound-of-pascal','demo'].map(id=>tile(find(id),'output')).join('');
 const input=$('search') as HTMLInputElement,category=$('genre') as HTMLSelectElement,system=$('system') as HTMLSelectElement;
 for(const kind of [...new Set(entries.map(r=>r.category))].sort())category.add(new Option(kind,kind));
 let filter='all';
 const filters=document.querySelector<HTMLElement>('.shelfFilters')!;
 const options=Object.entries(groups);
 const letters=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const order=(r:any)=>priority.includes(r.id)?priority.indexOf(r.id):500;
 function cards(){
  const terms=letters(input.value).split(' ');
  let results=entries.filter(r=>isIn(r,filter)&&(!category.value||category.value===r.category)&&(!system.value||system.value===r.platform));
  if(terms[0])results=results.filter(r=>{
   const record=letters([nice(r),r.id===may.programId?may.aliases.join(' '):'',r.title,r.source,r.description,data.introductions[r.id],r.category,r.platform,r.author,r.medium,object(r),
    r.medium==='flexi'?'record flexi disc':r.medium==='cassette'?'tape':'paper print',
    ...(r.printings||[]).flatMap((p:any)=>[p.publication,p.printed]),year(r)].join(' '));
   return terms.every(term=>record.includes(term))
  });
  const ids=filter==='saved'?historyShelf.favorites:filter==='seen'?historyShelf.seen:filter==='picks'?data.picks:null;
  results.sort((a,b)=>ids?ids.indexOf(a.id)-ids.indexOf(b.id):order(a)-order(b)||nice(a).localeCompare(nice(b)));
  const other=roomPrograms.filter(a=>{
   if(!roomMatch(a,filter))return false;
   const medium=a.medium==='record'?'vinyl record disc':a.platform==='BBC Micro'?'television tv broadcast air':'radio broadcast air';
   return (!category.value||category.value===a.category)&&(!system.value||system.value===a.platform)&&terms.every(t=>!t||letters([a.title,a.author,a.platform,a.source,a.description,a.category,medium,a.year].join(' ')).includes(t))
  });
  $('catalog').innerHTML=results.map(r=>tile(r)).join('')+other.map(roomTile).join('');
  const total=results.length+other.length;
  $('resultCount').textContent=total+' '+(total===1?'program':'programs');
  const elsewhere=$('foundElsewhere');
  const matches=terms[0]&&filter==='all'&&!category.value&&!system.value?[
   ['incider','Before Doom · John and Ralph Romero in the May 1986 issue of inCider',[...may.searchTerms,...may.aliases].join(' ')],
   ['stories/after-the-song','After the song · What Fun! and Mainframe','single vinyl b-side talk to me the message mainframe radio will bring me home apple ii music visualiser'],
   ['cards/flower','A knitted flower · Brother 19D','knitting machine knit punch card yarn stitches wool pattern']
  ].filter(list=>terms.every(t=>letters(list.join(' ')).includes(t))):[];
  elsewhere.hidden=!matches.length;
  elsewhere.innerHTML=matches.map(([id,title])=>{
   const section=id==='incider'?'On paper':id.startsWith('stories/')?'Stories':'Punch cards';
   return '<a href="#'+id+'"><span class="objectLabel">'+section+'</span>'+title+symbol('right')+'</a>'
  }).join('');
  $('nothing').hidden=!!total||!!matches.length;
  if(matches.length&&!total)$('resultCount').textContent=matches.length+(matches.length===1?' story':' stories');
  $('nothing').textContent=filter==='saved'&&!historyShelf.favorites.length?'Choose the heart on a program to save it here.':filter==='notes'&&!entries.some(r=>historyShelf.note(r.id))?'Open a program and choose Note to save a thought.':'No programs in this view. Try another search or clear the filters.';
  $('resetSearch').style.visibility=filter==='all'&&!input.value&&!system.value&&!category.value?'hidden':'visible';
  for(const b of filters.querySelectorAll<HTMLButtonElement>('button')){
   const id=b.dataset.filter!;
   b.setAttribute('aria-pressed',String(id===filter));
   b.querySelector('span')!.textContent=String(entries.filter(r=>isIn(r,id)).length+roomPrograms.filter(r=>roomMatch(r,id)).length)
  }
 }
 filters.innerHTML=options.filter(([k])=>k!=='new'||entries.some(r=>isIn(r,k))).map(([k,title])=>`<button data-filter="${k}" type="button">${title}<span></span></button>`).join('');
 filters.onclick=ev=>{
  const b=(ev.target as Element).closest<HTMLButtonElement>('[data-filter]');
  if(!b||filter===b.dataset.filter)return;filter=b.dataset.filter!;cards()
 };
 input.oninput=system.onchange=category.onchange=cards;
 function reset(){
  filter='all';input.value='';category.value='';system.value='';
 }
 $('resetSearch').onclick=()=>{reset();cards();input.focus({preventScroll:true})};
 $('returnUp').onclick=()=>{window.scrollTo(0,0);input.focus({preventScroll:true})};
 for(const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')){
  b.onclick=()=>{
   if(view===b.dataset.view)return;
   view=b.dataset.view!;
   $('imageGuide').textContent=view==='object'?'See the original page, tape or record where available. Broadcasts also have screen captures.':'See program screens and printouts. Choose Originals for the pages, tapes and records.';
   for(const opt of document.querySelectorAll('[data-view]'))opt.setAttribute('aria-pressed',String(opt===b));
   cards()
  }
 }
 // Rebuild only a live Saved view. Other shelves can update their hearts
 // in place while keeping the current keyboard position and scroll offset.
 function savedChanged(){
  if(filter!=='saved'||$('library').hidden)return;
  const catalog=$('catalog');
  const active=document.activeElement as HTMLElement;
  const current=active?.closest<HTMLElement>('.programTile');
  const index=current?[...catalog.children].indexOf(current):-1;
  const id=current?.querySelector<HTMLElement>('[data-save]')?.dataset.save;
  const wasHeart=!!active?.closest('[data-save]');
  cards();
  if(index<0)return;
  const items=[...catalog.querySelectorAll<HTMLElement>(wasHeart?'[data-save]':'[data-open]')];
  const next=items.find(t=>(t.dataset.save||t.dataset.open)===id)||items[Math.min(index,items.length-1)]||filters.querySelector<HTMLElement>('[data-filter="saved"]');
  next?.focus({preventScroll:true})
 }
 function open(sub:string,keep:boolean){
  if(!keep){
   reset();filter=Object.hasOwn(groups,sub)?sub:'all'
  }
  cards();
  if(sub==='search'&&!keep)input.focus({preventScroll:true})
 }
 return {open,savedChanged}
}
