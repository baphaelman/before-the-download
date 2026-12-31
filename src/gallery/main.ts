import {plates} from './plates';
import {excerpt} from './finds-player';
import {stories} from "./stories";
import {watchImages,tapes,picture,thumbnail,replacePhoto} from './images';
import {links,routeKey,address,markLinks} from './navigation';
import {symbol} from './marks.mjs';
import {fold,handleObject,replayButton} from './handling';
import {$,data,local,entries,escape as esc,repo,set} from '../settings';
import {frontPages} from '../museum/feature';
import {record} from '../museum/library';
import {stopSource} from '../print/view';
import {dispose} from '../museum/play';
import {inkExample} from '../museum/scans';
import {collections,tile} from './library';
import storylines from './storylines.json';
import {backLabel,find,connectSaves,historyShelf,nice} from './visitor';
import {originals} from './originals';
import {countPage} from './count';
import {broadcast} from './broadcast';
const photo=$('photo') as HTMLDialogElement,inspection=$('inspectPhoto');
const inspector=inspection.querySelector('img')!;
function otherStrip(){
 const note=document.createElement('section');
 note.className='madMenus';
 note.innerHTML='<button type="button" class="madPage" data-photo="madstrip" aria-label="Enlarge the October page and locate Mad Menus"><img data-photo-src="mac10-171" alt="MacUser, October 1986, with the leftmost strip outlined"><span></span></button><div><h2>What’s on the fifth strip?</h2><p>The short strip on the left holds <em>Mad Menus</em>. Howard Katz made it so people could send a personal message that appeared in the Mac’s menus.</p><p>Parts of the strip are hard to read in both issues. Three CD-ROMs preserved the same message. A <a href="https://archive.org/details/BMUGPDROMVolume1Macintosh" target="_blank" rel="noreferrer">user group’s copy</a> has different words. <a href="#item/mad-menus">Run Mad Menus</a> to watch the words appear, or write your own.</p><button class="link" type="button" data-photo="madstrip">See the strip on page 163 '+symbol('expand')+'</button></div>';
 $('facts').prepend(note)
}
function fit(big:boolean){
 inspection.classList.toggle('magnified',big);
 $('scalePhoto').textContent=big?'Fit image':'Zoom in';
 if(inspection.dataset.area==='madstrip'&&big)inspection.scrollTo((inspection.scrollWidth-inspection.clientWidth)/2,0);
 else inspection.scrollTo(0,0);
 inspection.focus({preventScroll:true})
}
$('scalePhoto').onclick=inspector.onclick=()=>fit(!inspection.classList.contains('magnified'));
$('closePhoto').onclick=()=>photo.close();
photo.addEventListener('close',()=>inspector.removeAttribute('src'));
let showRequest=0;
async function see(name:string){
 const request=++showRequest;
 const ceefax=$('broadcast') as HTMLImageElement;
 const samples:Record<string,[string,string,string]>={
  'flower-card':['Brother 19D · Punch card',excerpt('flower-card.png'),'https://mkmanuals.com/downloadable/download/sample/sample_id/836/#page=32'],
  'flower-swatch':['Brother 19D · Knitted swatch',excerpt('flower-swatch.jpg'),'https://mkmanuals.com/downloadable/download/sample/sample_id/836/#page=9'],
  'ceefax':['Ceefax '+$('tvStatus').textContent,ceefax.src,'https://github.com/teletext-restoration/teletext-restoration/tree/master/1985/1985-12-28/BBC1/restored'],
  'cd-cover':['The Best of Basicode 5 · 1988',excerpt('cover.gif'),'https://ub.fnwi.uva.nl/computermuseum/hobbyscoop.html']
 };
 const pages:Record<string,[string,string,string]>={
  byte:['BYTE · July 1986 · p. 183','byte7-187',find('red2blue').url],
  mac10:['MacUser · October 1986 · p. 163','mac10-171','https://archive.org/details/MacUser8610October1986/page/n170/mode/1up'],
  madstrip:['Mad Menus · First strip on the left','mac10-171','https://archive.org/details/MacUser8610October1986/page/n170/mode/1up'],
  'cvg36-cover':['Computer & Video Games · October 1984 · Cover','cvg36-cover','https://archive.org/details/Computer_Video_Games_Issue_036_1984-10_EMAP_Publishing_GB/page/n0/mode/1up'],
  'cvg36-11':['Computer & Video Games · October 1984 · p. 11','cvg36-11','https://archive.org/details/Computer_Video_Games_Issue_036_1984-10_EMAP_Publishing_GB/page/n10/mode/1up']
 };
 const leaf=Number(name.slice(7));
 if(/^incider2[3-8]$/.test(name))pages[name]=['inCider · May 1986 · Scan '+leaf,'magazine-'+leaf,find('bongo-bash').url.split('#')[0]+'#page='+leaf];
 const [title,key,source]=samples[name]||pages[name]||[];
 if(!key)return;
 inspection.dataset.area=name;inspector.alt='Loading '+title;
 set('photoName',title);photo.querySelector('a')!.href=source;
 const instant=samples[name]?key:plates[key];
 if(instant){inspector.src=instant;inspector.alt=title}
 photo.showModal();fit(false);
 if(samples[name])return;
 try{
  const url=picture(key)||await thumbnail(key,true);
  const copy=new Image();copy.referrerPolicy='no-referrer';copy.src=url;await copy.decode();
  if(photo.open&&request===showRequest){inspector.src=url;inspector.alt=title}
 }catch{if(photo.open&&request===showRequest&&!instant)inspector.alt='Image unavailable. Open the source below to see the original.'}
}
const lead=$('leadForm') as HTMLFormElement;
const field=(id:string)=>$(id) as HTMLInputElement;
const museumEmail='hello@beforethedownload.org';
$('copyMuseum').onclick=async()=>{
 try{
  await navigator.clipboard.writeText(museumEmail);
  $('copyMuseum').textContent='Copied';
  set('copyResult','Address copied.');
  window.setTimeout(()=>{$('copyMuseum').textContent='Copy address'},2500)
 }catch{
  const range=document.createRange();
  range.selectNodeContents(document.querySelector('#contribute .letterAddress')!);
  const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
  set('copyResult','The address is selected. Use the Copy command.')
 }
};
const draft=$('draft').querySelector('textarea')!;
const leadFields=['leadTitle','leadSource','leadKind','leadText'];
const drafts=new Map<string,string[]>();
let activeLead:string|undefined;
const leadSubjects:Record<string,[string,string,string]>={
 flexi:['Floppy ROM No. 1 · Interface Age, May 1977','A flexi disc','What’s on your label? Have you played or recorded your copy?'],
 reader:['Cauzin Softstrip reader · inCider, May 1986','A memory','What did you try to scan? What happened when you lined up the reader?'],
 menus:['Mad Menus · MacUser, 1986','A program in print','Which issue do you have? Can you make a close scan of the short strip?'],
 bubbles:['BBC1 · Ceefax and home recordings','A television recording','What did you tape, on which date and channel? A handwritten label is a start.'],
 stereo:['Hobbyscoop · NOS radio','A radio recording','What did the presenter say? Do you remember the date or what the program did?'],
 flower:['Brother · Punch card 19D','A knitting pattern','Did you keep the card, a swatch or a garment? Which machine did you use?'],
 disk:['Disk 303B · a Softstrip reader’s floppy','A memory','Did you own a Cauzin reader or a disk like this one? What was on it?'],
 memory:['','A memory','What do you remember about getting a program into your computer?'],
 'thompson-twins':['The Thompson Twins Adventure · C&VG flexi disc, October 1984','A flexi disc','Do you have the Commodore 64 disc that came by post, or a clean recording of the Spectrum disc?']
};
function prepare(id=''){
 if(activeLead===id)return;
 if(activeLead!==undefined)drafts.set(activeLead,leadFields.map(k=>field(k).value));
 activeLead=id;
 const target=id&&find(id);
 lead.reset();$('draft').hidden=true;
 for(const id of ['leadTitle','leadText'])field(id).setCustomValidity('');
 const subject=Object.hasOwn(leadSubjects,id)?leadSubjects[id]:null;
 field('leadTitle').value=subject?subject[0]:target?nice(target):'';
 if(target)field('leadSource').value='https://beforethedownload.org'+address('item/'+target.id);
 field('leadKind').value=subject?subject[1]:target?'A correction':'A program in print';
 field('leadText').placeholder=subject?subject[2]:'What do you remember about loading it?';
 drafts.get(id)?.forEach((value,i)=>field(leadFields[i]).value=value);
 updateLead()
}
$('fillRecord').onclick=()=>{
 if(activeLead!=='flexi'){
  history.pushState(null,'',address('contribute/flexi'));route()
 }
 field('leadSource').focus({preventScroll:true})
};
function buildDraft(){
 for(const id of ['leadTitle','leadText']){
  const input=field(id);
  input.setCustomValidity(input.value.trim()?'':'Please enter a few words.')
 }
 if(!lead.reportValidity())return false;
 const title=field('leadKind').value+' — '+field('leadTitle').value.trim();
 const notes=[title,field('leadSource').value.trim(),field('leadText').value.trim()].filter(Boolean).join('\n\n');
 draft.value=notes;
 return {title,notes}
}
function restrictedLead(){
 return ['A credit or removal request','I worked on this'].includes(field('leadKind').value)
}
function updateLead(){
 $('draft').hidden=true;
 ($('sendLead') as HTMLButtonElement).disabled=restrictedLead();
 set('leadStatus',restrictedLead()?'Please send this message privately by email.':'The draft stays here until you open your email app or copy it.')
}
lead.addEventListener('input',e=>{(e.target as HTMLInputElement).setCustomValidity('');updateLead()});
lead.onsubmit=e=>{
 e.preventDefault();const content=buildDraft();if(!content)return;
 const uri='mailto:'+museumEmail+'?subject='+encodeURIComponent(content.title)+'&body='+encodeURIComponent(content.notes.replace(/\n/g,'\r\n'));
 if(uri.length>1950){
  $('draft').hidden=false;draft.focus();draft.select();
  set('leadStatus','This message is long. Copy it into an email to '+museumEmail+'.');
  return
 }
 set('leadStatus','Send from your email app. If it didn’t open, copy your message and email '+museumEmail+'.');
 window.location.href=uri
};
$('sendLead').onclick=()=>{
 if(restrictedLead())return;
 const content=buildDraft();if(!content)return;
 const target=new URL(repo+'/issues/new');
 target.searchParams.set('title',content.title);target.searchParams.set('body',content.notes);
 window.open(target.href,'_blank','noopener,noreferrer')
};
$('copyLead').onclick=async()=>{
 const content=buildDraft();if(!content)return;
 try{await navigator.clipboard.writeText(content.notes);set('leadStatus','Message copied. Paste it into an email to '+museumEmail+'.')}
 catch{$('draft').hidden=false;draft.focus();draft.select();set('leadStatus','Use the Copy command for the selected text.')}
};
$('licenses').innerHTML=data.notices.map(([title,v]:[string,string])=>'<h3>'+esc(title)+'</h3><pre>'+esc(v)+'</pre>').join('');

let ink:ReturnType<typeof inkExample>|undefined,three:ReturnType<typeof frontPages>|undefined;
const library=collections();
// Each story's shelf holds the real programs it talks about.
for(const shelf of document.querySelectorAll<HTMLElement>('[data-shelf]'))shelf.innerHTML=shelf.dataset.shelf!.split(' ').map(id=>tile(find(id),'output')).join('');
tapes();const discoveries=stories();originals();broadcast();
const sides=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-face-id]'));
for(const btn of sides){
 btn.onclick=()=>{
  const side=btn.dataset.faceId!,dress=side==='dress';
  $('headlineCover').dataset.face=side;
  for(const b of sides)b.setAttribute('aria-pressed',String(btn===b));
  for(const t of document.querySelectorAll<HTMLElement>('.leadA'))t.hidden=!dress;
  for(const t of document.querySelectorAll<HTMLElement>('.leadB'))t.hidden=dress;
  for(const [id,key,alt] of [['frontArt',dress?'sep80':'sep94',dress?'Dress pattern in Interface Age':'The 1978 letter writer article'],['recordArt',dress?'sep85':'sep86',dress?'Side one':'Side two']]){
    const img=$(id) as HTMLImageElement;replacePhoto(img,key,alt)
  }
  for(const link of document.querySelectorAll<HTMLAnchorElement>('#onCover,.runCover')){
   link.setAttribute('href','#item/floppy-'+side);
   link.setAttribute('aria-label',dress?'Run the dress pattern from the Internet Archive and Apple II mirror':'Open the letter writer from the Internet Archive')
  }
  markLinks()
 };
 btn.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();const t=sides.find(b=>b!==btn)!;t.focus({preventScroll:true});t.click()}}
}
connectSaves(library.savedChanged);
const headings:Record<string,string>={
 stories:'Stories',air:'Over the Air',cards:'Punch Cards',originals:'Looking for originals',incider:'Bongo’s Bash · inCider, May 1986', home:'',exhibits:'Exhibits',library:'Library',paper:'Paper Programs',tapes:'Cassette Tapes',flexi:'Flexi Discs',contribute:'Contribute',about:'About',how:'From ink to instructions',sources:'Sources & credits'
};
let previous='',returnTo='library',y=0,lastViewed='',serial=0;
let trigger:HTMLElement|null=null;
// The program on screen, so a start button pressed on a shared link plays
// the same opening as a click from inside the site.
let opened:{r:any,alt:boolean}|null=null;
window.addEventListener('medium-read',()=>{
 const film=$('objectFilm') as HTMLDialogElement|null;
 if(!opened||opened.r.engine==='paperbyte'||$('record').hidden||document.body.dataset.program!==opened.r.id||film?.open)return;
 handleObject(opened.r,opened.alt).finish()
});
history.scrollRestoration='manual';
const rooms=Array.from(document.querySelectorAll<HTMLElement>('[data-room]'));
const part=(room:string,slug:string)=>document.querySelector<HTMLElement>('#'+room+' [data-slug="'+slug+'"]');
function showOnly(id:string){
 rooms.forEach(room=>room.hidden=room.id!==id)
}
function fresh(){
 const unseen=entries.filter(r=>r.id!==lastViewed&&!historyShelf.seen.includes(r.id));
 const options=unseen.length?unseen:entries.filter(r=>r.id!==lastViewed);
 return options[Math.floor(Math.random()*options.length)].id
}
function route(explicit=false){
 const token=++serial;
 const path=routeKey();
 const [hash,slug='',strip]=path.split('/');
 if(hash==='content'){$('content').focus();return}
 const r=hash==='item'&&find(slug);
 const root=r?'record':Object.hasOwn(headings,hash)?hash:hash==='collection'?'library':'home';
 const back=previous.startsWith('item/')&&path===returnTo;
 if(r&&!previous.startsWith('item/')){
  returnTo=previous||'library';y=window.scrollY
 }
 const leaveHome=previous!=='';
 previous=path;
 window.dispatchEvent(new Event('gallery-leave'));fold();
 for(const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))d.close();
 stopSource();dispose();three?.leave();ink?.leave();opened=null;
 const pane=root==='exhibits'?'home':root;
 document.body.classList.toggle('subpage',pane!=='home');
 document.body.dataset.program=r?.id||'';showOnly(pane);
 discoveries.route(pane==='air');
 const title=links.get(path)?.headline||(r?nice(r):headings[root]);
 document.title=(title?title+' · ':'')+'Before the Download';
 countPage(path);
 for(const a of document.querySelectorAll<HTMLAnchorElement>('.exNav a,.tools a')){
  const active=pane==='library'&&['saved','search'].includes(slug)?'library/'+slug:
   ['exhibits','paper','incider','tapes','flexi','how','air','cards'].includes(root)?'exhibits':
   pane==='record'?(returnTo.startsWith('library')?'library':'exhibits'):pane==='sources'?'about':pane==='originals'?'contribute':pane;
  if(a.dataset.dest===active||a.hash==='#'+active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
 }
 if(leaveHome)$('content').focus({preventScroll:true});
 if(pane==='library')library.open(slug,back);
 if(pane==='contribute')prepare(slug);
 if(pane==='paper'){three??=frontPages(find);three.open()}
 if(pane==='how'){ink??=inkExample();ink.open()}
 if(r){
  lastViewed=r.id;
  const alt=strip==='reprint'&&['sound-of-pascal','red2blue'].includes(r.id);
  const film=explicit&&r.engine!=='paperbyte'?handleObject(r,alt):undefined;opened={r,alt};
  record(r,explicit,r.id==='grand-prix'&&strip==='2'?1:0,returnTo,alt?1:0);
  if(r.id==='sound-of-pascal')otherStrip();
  const author=document.createElement('p');author.className='makerLink';
  const ask=document.createElement('a');ask.textContent='Email Raphaël about '+nice(r);
  ask.href='mailto:'+museumEmail+'?subject='+encodeURIComponent('About '+nice(r))+'&body='+encodeURIComponent('Exhibit: https://beforethedownload.org'+(links.get(path)?.path||address('item/'+r.id))+'\r\n\r\n');
  author.append('Did you help make or preserve this program? ',ask,'.');
  const parts=storylines.filter(s=>s.ids.includes(r.id));
  if(parts.length){
   const line=document.createElement('p');line.className='partOf';
   line.append(parts.length>1?'Part of the stories: ':'Part of the story: ');
   parts.forEach((s,i)=>{
    const a=document.createElement('a');a.href='#stories/'+s.slug;a.textContent=s.title;
    if(i)line.append(i===parts.length-1?' and ':', ');line.append(a)
   });
   $('facts').append(line)
  }
  $('facts').append(author);
  if(r.id==='bongo-bash'){
   const readOn=document.createElement('a');readOn.className='lineLink issueLink';readOn.href='#incider';
   readOn.innerHTML='How the Romero brothers put the game in a magazine '+symbol('right');
   $('facts').prepend(readOn)
  }
  $('programHeader').querySelector('h1')!.textContent=nice(r);
  const link=$('programHeader').querySelector('a')!;
  link.lastChild!.textContent=' '+backLabel(returnTo);link.dataset.return='1';
  if(r.engine!=='paperbyte')replayButton(r,alt);
  film?.finish()
 }
 markLinks();watchImages();
 if(back){
  window.scrollTo(0,y);
  const from=trigger?.isConnected&&trigger.getClientRects().length?trigger:document.querySelector<HTMLElement>('[data-room]:not([hidden]) a[href="#item/'+lastViewed+'"]');
  (from||$('content')).focus({preventScroll:true});trigger=null
 }else if(['air','cards','stories','originals','sources'].includes(root)&&slug&&part(root,slug)){
  const story=part(root,slug)!;story.focus({preventScroll:true});story.scrollIntoView({block:'start'})
 }else if(root==='contribute'&&slug){
  lead.scrollIntoView({block:'start'});field(field('leadTitle').value?'leadSource':'leadTitle').focus({preventScroll:true})
 }else if(root==='exhibits')$('exhibits').scrollIntoView({block:'start'});
 else window.scrollTo(0,0)
}
document.addEventListener('click',e=>{
 const node=e.target as Element;
 const photoButton=node.closest<HTMLElement>('[data-photo]');
 if(photoButton){void see(photoButton.dataset.photo!);return}
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return;
 const surprise=node.closest<HTMLElement>('[data-random]');
 const a=node.closest<HTMLAnchorElement>('a[data-dest],a[href^="#"]');
 if(!a&&!surprise)return;
 e.preventDefault();
 const raw=surprise?'item/'+fresh():a!.dataset.dest||a!.hash.slice(1);
 if(raw==='content'){$('content').focus();return}
 if(raw==='library/search'&&!$('library').hidden){$('search').focus({preventScroll:true});$('search').scrollIntoView({block:'nearest'});return}
 if(raw===previous){
  if(raw==='exhibits')$('exhibits').scrollIntoView();
  else if(/^(air|cards|stories|originals|sources)\//.test(raw))part(raw.split('/')[0],raw.split('/')[1])?.scrollIntoView();
  else if(raw.startsWith('contribute/'))lead.scrollIntoView();
  else if(raw==='library/saved'){library.open('saved',false);window.scrollTo(0,0)}
  else if(!raw.startsWith('item/'))window.scrollTo(0,0);
  return
 }
 if(raw.startsWith('item/')&&!previous.startsWith('item/'))trigger=surprise||a;
 history.pushState(null,'',address(raw));route(true)
});
window.addEventListener('popstate',()=>route());
window.addEventListener('hashchange',()=>{if(previous!==routeKey())route()});
route();
const changed=new MutationObserver(entries=>{
 for(const r of entries)if(r.type==='childList'&&r.addedNodes.length&&Array.from(r.addedNodes).some(n=>n instanceof Element&&(n.matches('a,img')||n.querySelector('a,img')))){
  markLinks();watchImages();break
 }
});
changed.observe($('content'),{childList:true,subtree:true});
