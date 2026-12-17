import {$,repo} from './settings';
import {library,list,find,record,pennants} from './museum/library';
import {stopPreviews} from './museum/previews';
import {inkExample,inspect} from './museum/scans';
import {frontPages} from './museum/feature';
import {dispose,concert} from './museum/play';
import {about,contribute} from './museum/help';
import {showGame,leaveGame} from './arcade/play';
import {stopSource} from './print/view';

document.querySelectorAll<HTMLAnchorElement>('[data-repo]').forEach(link=>{link.href=repo+'/'+link.dataset.repo;link.target='_blank';link.rel='noreferrer'});
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>b.onclick=inspect);
document.querySelector<HTMLAnchorElement>('.skip')!.onclick=e=>{e.preventDefault();$('content').focus()};
const labels:any={collection:'Collection',home:'The printed software archive',help:'Contribute',how:'How it works',about:'Credits',extras:'Modern examples',game:'Star Catch',pennants:'Paper Pennants'};
library();
const ink=inkExample();
const front=frontPages(find);

let prior='',collectionSlug='',oldY=0,explicit='',previousTitle='';
let fromHome:HTMLAnchorElement|undefined,returnY=0;
document.addEventListener('click',e=>{
 const a=(e.target as Element)?.closest<HTMLAnchorElement>('a[data-open]');
 if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 // Only a named archive link counts as a request. Pasting or sharing the URL
 // opens the same workspace with a local header preview and the load button.
 explicit=a.dataset.open||'';
 if(a.closest('#home')){fromHome=a;returnY=window.scrollY}
 else fromHome=undefined;
 if(a.closest('#shelf'))previousTitle=explicit;
});
function route(){
 const [key,slug,strip]=location.hash.slice(1).split('/');
 const r=key==='pennants'?pennants:find(slug);
 const request=!!explicit&&key==='item'&&slug===explicit;
 explicit='';
 if(prior==='collection'&&key==='item')oldY=window.scrollY;
 const back=['item','run'].includes(prior)&&key==='collection'&&(!slug||slug===collectionSlug&&!!previousTitle);
 const root=(key==='item'||key==='run'||key==='pennants')&&r?'record':key==='about'?'help':['home','collection','help','how','game','extras'].includes(key)?key:'home';
 const dialog=$('zoom') as HTMLDialogElement;
 if(dialog.open)dialog.close();
 const note=$('visitorNote') as HTMLDialogElement;if(note.open)note.close();
 stopPreviews();stopSource();dispose();if(root!=='game')leaveGame();
 for(const p of document.querySelectorAll<HTMLElement>('.page'))p.hidden=p.id!==root;
 for(const a of document.querySelectorAll<HTMLAnchorElement>('.mast nav a')){
   if(a.hash==='#'+(root==='record'?'collection':root))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
 }
 document.title=((root==='record'?r.title:'')||labels[key]||'The printed software archive')+' · Paper Programs';
 window.scrollTo(0,0);
 if(prior)$('content').focus({preventScroll:true});
 if(root==='home'){
  if(fromHome&&prior==='item'&&((slug==='incider')===!!fromHome.closest('#issueFeature'))){
   window.scrollTo(0,returnY);fromHome.focus({preventScroll:true})
  }else if(slug==='incider')$('issueFeature').scrollIntoView();
  front.open()
 }else front.leave();
 if(root==='record'){
  const back=fromHome?.dataset.open===r.id?(fromHome?.closest('#issueFeature')?'home/incider':'home'):'collection';
  record(r,request,r.id==='grand-prix'&&strip==='2'?1:0,back)
 }
 if(root==='collection'){
  collectionSlug=slug||'';
  list(back?undefined:slug);
  if(back){
   window.scrollTo(0,oldY);
   document.querySelector<HTMLElement>('#shelf [data-open="'+previousTitle+'"]')?.focus({preventScroll:true})
  }
 }
 if(root==='game')showGame();
 if(root==='how')ink.open();else ink.leave();
 if(root==='extras')concert($('modernRecording'));
 if(root==='help'){if(key==='about')about();else contribute(r)}
 prior=key||'home';
}
window.addEventListener('hashchange',route);route()
