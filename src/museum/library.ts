import {openBook} from '../paperbyte/player';
import {fetchVerified} from '../sampler/archive';
import {$,show,set,data,local,entries,escape as e,repo,download,bytes} from '../settings';
import {playRecord,playMac,playPascal,pcDemo,runTitle,readBasic,savedTitle,playTape} from './play';
import {hasTape,tapeSources,tapeHome} from '../tape/exhibit';
import {previews,thumb,previewLabel,displayOutput} from './previews';
import {supports,readable} from './capabilities';
import {availableMagazine,needsSet,linkedPages} from '../magazine/index';
import {isLesson} from '../lessons/index';
import {icon} from '../icons';
import {howToHTML} from '../gallery/howto.mjs';
import {inPlayer,galleryControls,openExhibit} from '../gallery/visitor';
import {mountSource} from '../print/view';
import {printInfo,localPages,stored,refs} from '../print/sources';
import latest from '../../catalog/latest.json';
import {album,issues} from '../pascal/album';

const query=$('search') as HTMLInputElement,computer=$('system') as HTMLSelectElement,genre=$('genre') as HTMLSelectElement;
const count=9;
const allPlayable=true;
let filter='all',start=0;
function matches(r:any,key:string){
 switch(key){
  case 'all':return true;
  case 'play':return playable(r);
  case 'latest':return latest.includes(r.id)&&playable(r);
  case 'files':return !!data.files[r.id];
  case 'verify':return r.status==='wait';
  case 'text':return r.player==='text';
  case 'printer':return r.player==='printer'||r.medium==='flexi';
  case 'records':return r.medium==='flexi';
  case 'graphics':return r.player==='graphics';
  case 'sound':return r.player==='music'||r.status==='music';
  case 'tapes':return hasTape(r);
  default:return false
 }
}
const categories=[...new Set(entries.map(r=>r.category))].sort();
const jump=(r:any)=>'#item/'+r.id;
const link=(url:string,name:string)=>'<a href="'+e(url)+'" target="_blank" rel="noreferrer">'+e(name)+' '+icon('external')+'</a>';
const first=(r:any)=>r.printings?.[0]||{publication:r.source,printed:'',page:'',url:r.url};
const year=(r:any)=>hasTape(r)?r.dated.year:first(r).printed.match(/[12]\d{3}/)?.[0]||'';
const selected=()=>entries.filter(r=>{
 const haystack=[r.title,r.platform,r.author,r.id,r.credit,r.medium,r.description,r.dated?.year,
   ...(r.printings||[]).map((p:any)=>p.printed+' '+p.publication+' '+p.page),
   ...(r.sources||[]),r.source,r.player,r.question].join(' ').replaceAll('’',"'").toLowerCase();
 return matches(r,filter)&&(!computer.value||r.platform===computer.value)&&(!genre.value||r.category===genre.value)&&query.value.trim().replaceAll('’',"'").toLowerCase().split(/\s+/).every(w=>haystack.includes(w))
});
export const find=(id:string)=>entries.find(r=>r.id===id);
function badge(r:any){
 if(r.medium==='flexi')return ['open',r.engine==='dress'?'Use record ZIP':'Read &amp; run'];
 if(hasTape(r))return ['open','Load &amp; run'];
 if(inPlayer(r))return ['open','Run program'];
 if(r.id==='poster-printer')return ['open','Make poster'];
 if(r.engine==='apple2'&&r.player==='music')return ['open','Read &amp; play'];
 if(r.player==='music')return ['open',r.id==='music-composer'?'Play music':'Listen'];
 if(readable(r))return ['open','Read &amp; run'];
 if(r.id==='red2blue')return ['open','Try utility'];
 if(r.status==='music')return ['open','Play music'];
 if(r.engine==='mac68k')return ['open',r.id==='switch'?'Try Switch':r.id==='mad-menus'?'Run here':'Play here'];
 if(r.status==='archive')return ['open','View file'];
 if(r.status==='wait')return ['pending','In review'];
 if(supports(r))return ['','Use a file'];
 return ['','View page']
}
function pageLabel(p:any){
 return !p.page?'':/^\d/.test(p.page)?'p. '+p.page:p.page.replace('Archive leaf ','scan ').replace('Archive leaves ','scans ').replace('Clipping ','scan ')
}
function frontGallery(){
 const firstLook=['polar-coords','poster-printer','kaleidoscope'].map(find);
 const copy:Record<string,[string,string]>={
  'polar-coords':['Draw a curve','Choose how intricate the pattern should be, then watch the Apple II trace it.'],
  'poster-printer':['Make a poster','Type a message. The program prints it sideways, one column of asterisks at a time.'],
  kaleidoscope:['Watch it run','A tiny program turns a handful of colored squares into a changing patchwork.']
 };
 set('count',String(entries.length));
 $('browseCollection').insertAdjacentHTML('beforeend',icon('right'));
 $('browsePicks').insertAdjacentHTML('afterbegin',icon('pick'));
 $('runAll').innerHTML='See all '+entries.filter(playable).length+' '+icon('right');
 $('highlights').innerHTML=firstLook.map(r=>{
  const edition=first(r),[action,intro]=copy[r.id];
  return `<article class="galleryItem"><a class="feature" data-open="${r.id}" href="${jump(r)}">
   <div class="featureArt">${thumb(r)}</div>
   <div class="printCaption"><span>${e(edition.publication)} · ${e(edition.printed)}</span>${previewLabel}</div>
   <h3>${e(r.title)}${icon('right')}</h3><p>${intro}</p>
   <span class="featureHost"><b>${action}</b>${e(origin(r))}</span></a>${star(r)}${heart(r)}</article>`
 }).join('');
 for(const r of firstLook)displayOutput($('highlights'),r);
 $('tapeFeature').innerHTML=tapeHome();
 if(!local)$('recordFeature').innerHTML=`<section class="flexiLead" aria-labelledby="floppyTitle">
  <div><span class="over">Interface Age · September 1978</span>
  <h2 id="floppyTitle">What’s a record doing in a computer magazine?</h2>
  <p>Readers put it on the turntable and copied the sound to tape. One side printed a dress pattern. Turn it over and the other side wrote letters.</p></div>
  <div><a href="#item/floppy-letters" data-open="floppy-letters"><b>Try the letter writer ${icon('right')}</b><span>Side 2 · Internet Archive · 3.1 MB page</span></a>
  <a href="#item/floppy-dress" data-open="floppy-dress"><b>Print the dress pattern ${icon('right')}</b><span>Side 1 · Your ZIP + Apple II mirror · 12 KB on request</span></a></div></section>`;
 if(local)$('returnVisit').insertAdjacentHTML('afterend','<div class="callout localBar"><b>Personal collection</b> · '+entries.filter(r=>r.platform==='Apple II'&&playable(r)).length+' Apple II programs and both magazine performances stored offline. <a href="#collection">Open your collection '+icon('right')+'</a></div>');
}
export function library(){
 frontGallery();
 setupGallery(reset=>{
  if(reset){filter='all';query.value=genre.value=computer.value=''}
  start=0;list()
 });
 set('collectionIntro',local?'This collection opens offline. The printed pages and cassette recordings are stored in this copy.':'Open a program to explore its printed page, cassette or record. Each card names the archive that supplies it.');
 for(const name of categories)genre.add(new Option(name,name));
 const options=[['all','All'],['play','Run here'],['latest','Apple II expansion'],['graphics','Graphics'],['printer','Print'],['text','Text'],['sound','Listen'],['tapes','Cassettes'],['records','Records'],['files','Files'],['verify','In review']];
 for(const [id,label] of options){
  if((id==='verify'||id==='latest'||id==='records')&&!entries.some(r=>matches(r,id)))continue;
  if(id==='play'&&allPlayable)continue;
  const b=document.createElement('button');b.dataset.filter=id;b.innerHTML=e(label)+' <span>'+entries.filter(x=>matches(x,id)).length+'</span>';
  b.onclick=()=>{filter=id;start=0;list()};$('filters').append(b)
 }
 const extra=$('extraFilters');
 const optionsOpen=(open:boolean)=>extra.setAttribute('aria-expanded',String(open));
 extra.onclick=()=>optionsOpen(extra.getAttribute('aria-expanded')!=='true');
 document.addEventListener('click',ev=>{
  if(!(ev.target as Element).closest('.search'))optionsOpen(false)
 });
 document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&extra.getAttribute('aria-expanded')==='true'){optionsOpen(false);extra.focus()}
 });
 $('filterMenu').addEventListener('focusout',ev=>{
  if(!(ev.relatedTarget instanceof Element&&ev.relatedTarget.closest('.search')))optionsOpen(false)
 });
 query.oninput=computer.onchange=genre.onchange=()=>{start=0;list()};
 $('clear').onclick=()=>{computer.value='';genre.value='';query.value='';filter='all';visitMode('all');start=0;list();query.focus({preventScroll:true})};
 const priorities=['mugwump','floppy-letters','music-composer','poster-printer','pyramid','algebra','kaleidoscope','sound-of-pascal','red2blue','grand-prix','love','home-on-range','bubble-sort','hour-glass','paint-brush','switch','masterguess'];
 const rank=(r:any)=>priorities.includes(r.id)?priorities.indexOf(r.id):r.status==='wait'?200:100;
 entries.sort((a,b)=>rank(a)-rank(b)||a.title.localeCompare(b.title,'en'));
 list()
}
export function list(subset?:string){
 if(subset&&['seen','unseen','favorites','new','notes','picks'].includes(subset)){
  filter='all';visitMode(subset);start=0;query.value=genre.value=computer.value=''
 }else if(subset&&['all','play','latest','sound','tapes','records','files','text','graphics','printer','verify'].includes(subset)){
  filter=(subset==='verify'&&!entries.some(r=>matches(r,'verify'))||subset==='play'&&allPlayable)?'all':subset;visitMode('all');start=0;query.value=genre.value=computer.value=''
 }
 const rows=selected();
 if(filter==='latest')rows.sort((a,b)=>latest.indexOf(a.id)-latest.indexOf(b.id));
 const results=visitorResults(rows),n=results.length;
 if(start>=n)start=Math.max(0,Math.floor((n-1)/count)*count);
 galleryStatus();
 const numFilters=Number(!!computer.value)+Number(!!genre.value);
 set('extraFilters','Filters'+(numFilters?' · '+numFilters:''));
 $('filters').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 set('total',n?('Showing '+(start+1)+'–'+Math.min(start+count,n)+' of '+n):'No programs in this view');
 show('shelfEmpty',!n);set('shelfEmpty',n?'':emptyLabel());
 $('shelf').innerHTML=results.slice(start,start+count).map(r=>{
  const [cls,s]=badge(r),p=first(r);
  return `<article class="galleryItem"><a class="entryRow" href="${jump(r)}" data-open="${r.id}">
   <div class="editionThumb">${thumb(r)}<span class="cardCaption"><span class="printYear"><span>${hasTape(r)?'Cassette':r.medium==='flexi'?'Flexi disc':'Printed'}</span> <b>${e(year(r))||'—'}</b></span>${previewLabel}${visitMark(r.id)}</span></div>
   <div class="rowTitle"><h3>${e(r.title)}</h3><p>${e(r.description)}</p><small>${e(origin(r))}</small></div>
   <div class="origin"><b>${e(r.platform)}</b>${e(p.publication)}</div>
   <span class="pill ${cls}">${s}${icon('right')}</span></a>${star(r)}${heart(r)}</article>`
 }).join('');
 previews('cardDisplay','shelf',results.slice(start,start+count));
 $('pages').innerHTML='<button class="secondary" id="previous" aria-label="Previous page">'+icon('prev')+' Previous</button><span>Page '+(n?1+Math.floor(start/count):0)+' of '+Math.ceil(n/count)+'</span><button class="secondary" id="next" aria-label="Next page">Next '+icon('next')+'</button>';
 function change(delta:number){
  start+=delta*count;list();
  const next=$(delta<0?'previous':'next') as HTMLButtonElement;
  (next.disabled?$(delta<0?'next':'previous'):next).focus({preventScroll:true});
 }
 const bottom=$('returnPages');bottom.hidden=n<=count;
 bottom.innerHTML=bottom.hidden?'':$('pages').innerHTML.replace('id="previous"','id="lowerPrev"').replace('id="next"','id="lowerNext"');
 for(const [id,delta,off] of [['previous',-1,start===0],['next',1,start+count>=n]] as const){
  const b=$(id) as HTMLButtonElement;b.disabled=off;b.onclick=()=>change(delta);
  const lower=$(delta<0?'lowerPrev':'lowerNext') as HTMLButtonElement;
  if(lower){
   lower.disabled=off;lower.onclick=()=>{change(delta);$('pages').scrollIntoView({block:'start'})}
  }
 }
}
const shortDated=(d:any)=>d.label.includes('copyright')?'© '+d.year:d.label==='Author release'?'Released '+d.year:d.label==='Program date'||d.label==='Author credit'?'Program · '+d.year:d.label+' · '+d.year;
function head(r:any,back:string,printing=0){
 const p=r.printings?.[printing]||first(r),by=r.author?[r.author]:[];
 if(r.dated)by.push(shortDated(r.dated));
 by.push((r.id==='pennants'?'Made in 2026':p.publication+(p.printed?' · '+p.printed:'')+(p.page?' · '+pageLabel(p):'')));
 return `<div class="trail"><a class="link" href="${r===pennants?'#extras':'#'+back}">${icon('left')} ${r===pennants?'Modern examples':back==='home/incider'?'Two strips':back==='home'?'Home':'Collection'}</a><span class="mono">${e(r.platform)} / ${e(r.category)}</span>${r.id==='pennants'?'':galleryControls(r)}</div>
 <header class="exhibitHead"><div><h1>${e(r.title)}</h1><div class="factsLine">${by.map(k=>'<span>'+e(k)+'</span>').join('')}</div></div>
 <p class="programIntro">${e(data.introductions?.[r.id]||r.description)}</p></header>`
}
// Programs found again on disks in the Ron Fenley Apple II floppy collection.
// Links go to the archive and its index. We don't host the disks.
const fenleyDisk='https://discmaster.textfiles.com/browse/16417/RonFenley1980sAppleFloppyCollection.zip/Ron%20Fenley%201980s%20Apple%20Floppy%20Collection/';
const nibble84='BOX%203%20NUMBER%202%20-%20FONTRIX%20AND%20NIBBLE%20AND%20APPS/';
const fenley:Record<string,string>={
 ...Object.fromEntries(['bubble-sort','car-cost','castle-game','kentucky-derby','lunatic','orrery','spinner-demo1','starwatch','tower-puzzle','comp-bio'].map(id=>[id,'BOX%201/303B.dsk/'])),
 'organ-apple':nibble84+'09%20-%20JUNE%20NIBBLE.dsk/','ant-race':nibble84+'08%20-%20MAY%20NIBBLE.dsk/'
};
function credits(r:any){
 if(r.id==='pennants')return '<div class="footnotes"><div><h2>Made for this archive</h2><p>This 2026 example uses the Applesoft BASIC file format. It stores its letters as instructions in the barcode. The text interpreter reads the same program in this browser.</p></div><div><h2>Try another</h2><a class="link" href="#collection/play">Browse original programs '+icon('right')+'</a></div></div>';
 const recordLink=link(repo+'/blob/main/catalog/editions/'+r.id+'.json','Catalog entry');
 const hashes=r.programHashes||[];
 const printings=(r.printings||[first(r)]).map((p:any)=>link(p.url,[p.publication,p.printed,pageLabel(p)].filter(Boolean).join(' · '))).join('<br>');
 const mention=r.dated?'<div><dt>'+e(r.dated.label)+'</dt><dd>'+r.dated.year+'</dd></div>':'';
 const file=data.files[r.id];
 const notes=r.dateNote||r.creditNote||'';
 return `<div class="footnotes">
 <section><h2>About this edition</h2><dl class="meta">
 ${r.author?'<div><dt>Credited to</dt><dd>'+e(r.author)+'</dd></div>':''}
 ${mention}<div><dt>${hasTape(r)?'Tape manual':'Printed in'}</dt><dd>${printings}</dd></div>
 ${r.credit?'<div><dt>Source credit</dt><dd>'+e(r.credit)+'</dd></div>':''}
 <div><dt>Computer</dt><dd>${e(r.platform)}</dd></div></dl>
 ${notes?'<p class="note">'+e(notes)+'</p>':''}
 ${hasTape(r)?tapeSources(r):''}
 ${r.id==='mugwump'?'<p class="note">The <a href="https://mirrors.apple2.org.za/ftp.apple.asimov.net/unsorted/Basic_Computer_Games_Microcomputer_Edition_1978_Creative_Computing.pdf#page=129">1978 book</a> credits Project SOLO students and modifications by Bob Albrecht. The Apple II port has no separate credit.</p>':''}
 ${r.status==='music'?'<p>'+link('https://vintageapple.org/macuser/pdf/MacUser_8610_October_1986.pdf#page=112','Assembly instructions')+' · '+link('https://vintageapple.org/macuser/pdf/MacUser_8610_October_1986.pdf#page=113','Original menu')+' · '+link('https://vintageapple.org/macuser/pdf/MacUser_8612_December_1986.pdf#page=206','Reprint notice')+'</p>':''}
 </section>
 <section><h2>${r.trial||r.diskMatch?'What we checked':'What’s missing'}</h2>
 <p>${e(r.trial||r.review||'We’re looking for another printing or an independent disk copy to help check this recovery.')}</p>
 ${r.diskMatch&&fenley[r.id]?'<p class="diskLinks">'+(fenley[r.id]==='BOX%201/303B.dsk/'?'<a href="#finds/disk">A reader’s disk from the 1980s '+icon('right')+'</a> · ':'')+link(fenleyDisk+fenley[r.id],'See the disk at discmaster')+' · '+link('https://archive.org/details/RonFenley1980sAppleFloppyCollection','The collection')+'</p>':''}
 ${file?'<p>'+e(file.filename)+' · '+bytes(file.data).length.toLocaleString('en-US')+' bytes</p><p class="note">“'+e(r.notice)+'” '+link(r.evidence,'Notice source')+'</p><div class="actions"><button id="download" class="secondary">Save archival copy '+icon('down')+'</button></div><p class="note">Saved as a .bin file for study. Nothing is installed.</p>':''}
 ${hashes.length?'<details><summary>File fingerprints</summary><p>A SHA-256 fingerprint identifies the contents of a file, even if its name changes.</p>'+hashes.map((s:string)=>'<p class="codehash">'+e(s)+'</p>').join('')+'<p>'+recordLink+'</p></details>':''}
 ${!localPages(r)&&r.pageRefs?.length?'<details><summary>Compare an image from your copy</summary><label class="load">Choose a whole page with its margins. It stays in your browser.'+(r.pageRefs.length>1?'<select aria-label="Printing" id="refIdx">'+r.pageRefs.map((q:any,i:number)=>'<option value="'+i+'">'+e(q.publication)+'</option>').join('')+'</select>':'')+'<input type="file" id="uploadPage" accept="image/jpeg,image/png,image/webp"></label><p class="uploadNote" id="scanMessage" role="status"></p></details>':''}
 <a class="link" href="#contribute/${r.id}">Help with this entry ${icon('right')}</a></section></div>`
}
function pc(){
 return `<div class="pcShell"><div class="instrumentName"><h2>Try Red to Blue</h2><span class="mono">IBM PC</span></div><p>Apple and PC files used different line breaks. Enter a couple of lines and let the original utility convert them.</p>
 <form id="convertForm"><label for="appleText">Apple text</label><textarea id="appleText" rows="3" maxlength="4096" spellcheck="false">Greetings from 1986!\nWish you were here.</textarea><button class="cta" type="submit">Convert text ${icon('right')}</button>
 <div id="conversion"><b>PC text</b><pre id="pcResult" role="status">The converted text will appear here.</pre><p id="convertedRaw">The words should stay the same. Watch the byte count change.</p></div></form></div>`
}
function sound(){
 return `<article class="printingStory">
  <div id="printedRecording"></div>
  <h2>Why two issues?</h2>
  <p>Black blotches kept readers from scanning October’s music. In December, <em>MacUser</em> reprinted the four strips upside down.</p>
  <p class="note">The magazine supplied Pascal code to add to an earlier project. We run those listings in a reconstructed window and simulate the Macintosh sound hardware. The original menu played two pieces and let you quit.</p>
 </article>`
}
// Four programs from the Softstrip insert of Nibble Mac, May/June 1986.
const nibbleMac=['solitaire','world-clock','push','explorer'];
function archive(r:any){
 const sw=r.id==='switch';
 return `<section id="macGuest" aria-label="Original Macintosh program"></section>
  <div class="archiveTrail"><p>${nibbleMac.includes(r.id)?'The program runs from the bytes printed on the strips. The printed page is for comparison.':r.id==='mad-menus'?'The program runs from the bytes printed on the strip. The printed page is for comparison.':r.id==='stuntcopter'?'The program runs from the preserved copy of the printed edition. The printed pages are for comparison.':'The program runs from the preserved file. The magazine scan is for comparison.'}</p>
  <div class="actions">${sw?link(repo+'/blob/main/archive/Switch.ras','Read the author’s source'):['mad-menus','stuntcopter',...nibbleMac].includes(r.id)?link(r.url,'See the printed page'):link(r.evidence,'Compare the disk source')}${r.id==='mad-menus'?link(repo+'/blob/main/archive/README.md#mad-menus--macintosh','Where each byte comes from'):''}</div>${nibbleMac.includes(r.id)?'<p class="note">Nibble Mac printed it from the Boston Computer Society’s Software Exchange Library. If you hold rights in this program, write to <a href="mailto:hello@beforethedownload.org">hello@beforethedownload.org</a>.</p>':''}</div>${r.id==='stuntcopter'?installments():''}${r.id==='mad-menus'?oldMac():''}`;
}
// Mad Menus asks its reader to change its words with ResEdit. A plain link to a
// whole old Mac at Infinite Mac (no embed) and the program alone on a floppy image.
function oldMac(){
 return `<article class="printingStory oldMac" aria-labelledby="oldMacTitle">
  <h2 id="oldMacTitle">Pass it on, on an old Mac</h2>
  <p>To change the words, the program tells you to “Use RESEDIT and CUT the current TEXT resource.” You can do just that on a whole Macintosh in your browser at Infinite Mac, Mihai Parparita’s site.</p>
  <div class="actions">${link('https://infinitemac.org/run?disk=System+6.0.2&machine=Mac+Plus+%28Snow%29&infinite_hd=true','Open a Mac Plus at Infinite Mac')}<a href="/disks/mad-menus.dsk" download>Mad Menus floppy · 400 KB ${icon('down')}</a></div>
  <ol>
   <li>When the Mac’s desktop appears, drag the floppy file onto its screen, or choose More… › Load File… below the screen.</li>
   <li>Open the Mad Menus disk, then Mad Menus. On this later system it leaves smudges on the screen when it ends. They’re harmless.</li>
   <li>Open Infinite HD › Developer › ResEdit › ResEdit. In its Open window, click Drive until Mad Menus shows, and open it.</li>
   <li>Open TEXT, then −32768. Select all, type your own memo, then Save and Quit.</li>
   <li>Open Mad Menus again. The menus now pull down your words.</li>
  </ol>
  <p class="note">That Mac runs System 6.0.2 from 1988 with ResEdit 2.1.3 from 1994, the oldest ResEdit Infinite Mac has. The floppy holds only Mad Menus, made from the bytes on the strip. Nothing is kept when you close the tab.</p>
 </article>`
}
// StuntCopter reached readers in two issues. Show both printed pages.
function installments(){
 const page=(key:string,month:string,strips:string,url:string,alt:string)=>`<figure><a href="${e(url)}" target="_blank" rel="noreferrer"><img src="${e(data.objects[key])}" width="457" height="640" alt="${e(alt)}"></a>
  <figcaption><b>${month}</b>${strips}</figcaption></figure>`;
 return `<article class="printingStory installments" aria-labelledby="installmentsTitle">
  <h2 id="installmentsTitle">One game, two months</h2>
  <div class="installmentPages">
   ${page('mac8702-180','February 1987 · p. 170','Strips 1 to 3','https://archive.org/details/MacUser8702February1987/page/n179/mode/1up','MacUser, February 1987, page 170: three strips numbered 1 to 3 beside the Strip Show column.')}
   ${page('mac8703-184','March 1987 · p. 178','Strips 4 to 9','https://archive.org/details/MacUser8703March1987/page/n183/mode/1up','MacUser, March 1987, page 178: six strips numbered 4 to 9 beside the Strip Show column.')}
  </div>
  <p>Read the end of February’s column: “This superb game is too long to fit in one installment, so we’re giving you part one this month and part two next month. When you convert it to disk, you’ll need both pages.” March picks up with “the rest of StuntCopter 1.2.”</p>
  <p>It was one file of 28,800 bytes, cut where the page ran out rather than between parts of the game. The numbers above the strips carry on from one issue to the next.</p>
  <p>The cut even falls inside a single instruction. February’s three strips stop 9,236 bytes into the game’s 14,818 bytes of code, halfway through the test at the end of each level: compare the number of stuntmen who landed in the hay with 5, and end the game if it’s fewer. February printed “compare”. March began with the 5, and brought everything that moves during play, the menus, the Help and About boxes and every picture.</p>
  <p class="note">Duane Blehm finished version 1.2 in November 1986. The preserved file is dated 7 and 29 November. Its About box, printed in March, gives the address of his own HomeTown Software in Ulysses, Kansas. Copies of 1.2 on 1990s CDs are a later UpTime reissue with a different About box.</p>
 </article>`
}
function startPanel(r:any,direct:boolean){
 const page=printInfo(r);
 let source='Source · '+page.host;
 if(!page.embedded&&r.engine==='apple2'){
  if(r.id==='demo')source='Apple II mirror · page and system files. Internet Archive · 3 listing pages (3.7 MB).';
  else if(page.batch)source='Internet Archive · '+page.batch.length+(page.batch.length===1?' page':' pages')+' and Apple II system files from the Apple II mirror (25 KB)';
  else source=(linkedPages(page.key).some(k=>refs(r).some((x:any)=>x.key===k))?'Two pages':'Page')+' and Apple II system files from the Apple II mirror (25 KB)';
 }
 const loading=page.batch?.length===2?'Reading three strips across two pages…':page.key==='magazine-28'?'Reading three programs from two strips…':page.boxes.length>1?'Reading all '+page.boxes.length+' strips…':'Reading the barcode from the page…';
 return `<div class="booting"><div class="monitorText" role="status"><div class="bootMessage">
 <div class="over">${icon('scan')} Apple II · ${e(r.title)}</div>
 <p id="archiveStatus">${direct||page.embedded?loading:'Choose “Read &amp; run” on the printed page to start.'}</p>
 <span>${e(source)}</span>
 </div></div>
 ${ownFile(r)}</div>`
}
function notHere(r:any){
 if(r.id==='font-tester')return `<section class="review fontPage">
 <h2>The fonts came from the Mac</h2><p>${e(r.cannotRun)}</p>
 <p class="note">Try the desk accessory from the fifth strip on the same page.</p>
 <a class="lineLink" href="#item/world-clock">Open World Clock ${icon('right')}</a>
 </section>`;
 return `<section class="review notHere"><div class="over">Page only · Not runnable here</div><h2>Why it doesn’t run here</h2>
 <p>${e(r.cannotRun)}</p>
 <p class="note">The strips beside you are the whole program, read and checked. Do you remember using it, or have a Micromodem II story?</p>
 <a class="link" href="#contribute/${r.id}">Share a memory ${icon('right')}</a></section>`
}
function review(r:any){
 return `<section class="review"><div class="over">In review · Page only</div><h2>Help verify this copy</h2>
 <p>${e(r.question||'Can you point us to another printing or an original disk?')}</p>
 <p class="note">The program isn’t ready to run here. A detail from the printed page, a manual or a working copy can help.</p>
 <a class="link" href="#contribute/${r.id}">Share a finding ${icon('right')}</a></section>`
}
function ownFile(r:any){
 const magazine=availableMagazine(r.id),lesson=isLesson(r.id);
 const info=printInfo(r);
 if(info?.batch||r.id==='demo')return '';
 const complete=needsSet(r.id,info?.key);
 const source=magazine?'Magazine Strips':'Apple Sampler Library',basic=printInfo(r)?.source==='basic';
 const choose=basic?'Choose a matching program file or the original JPEG from the Internet Archive image service.':
  'Choose the original '+source+' PDF'+(lesson?' or the full page JPEG. Both parts of the lesson must match.':', or a matching program file.');
 return `<details class="ownFile" ${readable(r)?'':'open'}><summary>${readable(r)?'Use your own file instead':'Run your copy'}</summary>
 <p>${complete?'Choose the complete Magazine Strips PDF so we can read the companion files.':readable(r)?choose:'Internet Archive lets us display this scan, but the browser can’t read its pixels. Open the matching .bin file made with '+link(repo+'/tree/main/reader','the offline reader')+'.'}${r.engine==='apple2'&&!info?.embedded?' This also reads Apple II system files from the Apple II mirror.':''}</p>
 <label class="load">Open a file on this device<input type="file" id="loadFile" accept="${complete?'application/pdf':magazine?'application/pdf,.bin':lesson?'application/pdf,.jpg,.jpeg':readable(r)?'application/pdf,.jpg,.jpeg,.bin':'.bin'}"></label>
 <p id="fileMessage" role="status"></p></details>`
}
export const pennants={id:'pennants',platform:'Apple II',category:'Example',title:'Paper Pennants',author:'Paper Programs',description:'Type a word and watch a short BASIC program turn it into a string of flags.',source:'2026',printings:[{publication:'Original example',printed:'2026'}]};
let generation=0;
export function record(r:any,direct=false,firstStrip=0,back='library',printing=0){
 const token=++generation,live=()=>token===generation&&!$('record').hidden;
 $('programHeader').innerHTML=head(r,back,printing);$('facts').innerHTML=credits(r);openExhibit(r);
 $('howTo').innerHTML=howToHTML(data.howto?.[r.id]);
 show('play',false);show('work',true);
 const canPlay=supports(r)&&!inPlayer(r);
 const start=(focus=false)=>{
  if(!live())return;
  show('work',false);runTitle(r,r===pennants,focus)
 };
 const ready=inPlayer(r)||r===pennants||savedTitle(r.id);
 const panel=$('work');
 $('issueLinks').innerHTML=r.status==='music'?issues(r):'';
 panel.replaceChildren();
 const source=$('printView');
 source.className='plate';source.setAttribute('aria-label','Printed source and barcode');
 if(r.engine==='paperbyte'){openBook(source,panel,r);return}
 if(r.medium==='flexi'){playRecord(r,direct);return}
 if(hasTape(r)){playTape(r,direct);return}
 if(ready)start(direct);
 else if(r.id==='red2blue'){panel.innerHTML=pc();pcDemo()}
 else if(r.status==='music'){
  panel.innerHTML=sound()
 }
 else if(r.status==='archive'){
  panel.innerHTML=archive(r);
  if(r.engine==='mac68k')playMac($('macGuest'),r)
 }
 else if(r.cannotRun)panel.innerHTML=notHere(r);
 else if(readable(r))panel.innerHTML=startPanel(r,direct);
 else panel.innerHTML=canPlay?ownFile(r):review(r);
 const music=r.status==='music'?playPascal($('printedRecording'),r,file=>view.add(file,0),()=>void view.load(0)):undefined;
 function progress(text:string){
  if(!live())return;
  if($('archiveStatus'))set('archiveStatus',text);
  music?.status(text)
 }
 async function startFile(file?:Blob,requested=true){
  if(music&&file&&live())return music.accept(file);
  if(!live()||!file||ready||!readable(r)||savedTitle(r.id))return;
  progress('Checking the program…');
  try{await readBasic(r,file);if(live())start(requested)}
  catch{progress('Could not verify the program. The printed page is still available.')}
 }
 const handleIssue=r.status==='music'?album(r,n=>void view.load(n)):undefined;
 let comparing=!!music&&direct&&printing===1;
 const view=mountSource($('printView'),r,{
   direct,firstStrip,printing,loaded:startFile,failed:text=>{if(!comparing)progress(text)},
   pageChanged:handleIssue,
   started:(host,index)=>{
    if(comparing&&index===1)music?.status('Showing the December reprint. Reading the music from the October scan…',true);
    else if(music)music.status(index===0?'Reading the October page from '+host+'…':'Choose Read & play for the October page.',index===0);
    else if(!music&&!direct&&!printInfo(r)?.embedded)progress('Reading the page from '+host+'…')
   }
 });
 // The December reprint can stay in view while the checked October scan supplies the music.
 if(comparing&&music){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),30000);
  const leave=()=>controller.abort();
  window.addEventListener('gallery-leave',leave,{once:true});
  void fetchVerified(printInfo(r,0),controller.signal).then(bytes=>{
   if(live())return startFile(new Blob([bytes],{type:'image/jpeg'}));
  }).catch(()=>progress('Choose Read & play to retry the October scan.')).finally(()=>{
   clearTimeout(timeout);window.removeEventListener('gallery-leave',leave)
  })
 }
 if(!direct&&!printInfo(r)?.embedded&&stored(r)?.file)void startFile(stored(r).file,false);
 function bindFile(){
  const file=$('loadFile') as HTMLInputElement;if(!file)return;
  file.onchange=async()=>{
   const f=file.files?.[0];if(!f)return;
   try{
    const blob=availableMagazine(r.id)&&f.size>50000?(await view.add(f,0,true)).file:f;
    const image=await readBasic(r,blob);
    if(!live())return;
    if(image)await view.add(image,0,true);
    if(live())start(true)
   }catch{if(live()&&$('fileMessage'))set('fileMessage','Could not match this file with the listed edition.')}
   file.value=''
  }
 }
 bindFile();
 if($('download'))$('download').onclick=()=>download(r.id+'-archive.bin',bytes(data.files[r.id].data));
 const upload=$('uploadPage') as HTMLInputElement;
 if(upload)upload.onchange=async()=>{
  const file=upload.files?.[0];if(!file)return;
  try{
   if(file.size>24000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Size');
   await view.add(file,Number(($('refIdx') as HTMLSelectElement)?.value||0));if(live()){set('scanMessage','Image opened on this device.');view.zoom()}
  }catch{if(live())set('scanMessage','Choose a JPEG, PNG or WebP under 24 MB.')}
  upload.value=''
 }
}
