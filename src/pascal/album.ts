import {$,local,set,escape as e} from '../settings';
import {printInfo} from '../print/sources';
import {icon} from '../icons';

export function issues(r:any){
 return `<div class="issueButtons" role="group" aria-label="Enlarge either printing">${r.printings.map((p:any,i:number)=>
  `<button type="button" data-issue="${i}" aria-haspopup="dialog" aria-pressed="false">
   <span><b>${e(p.printed)}</b> · p. ${e(p.page)}</span>
   <small>Enlarge scan ${icon('expand')}</small>
   <span>${local?'Stored locally':'archive.org · '+printInfo(r,i).mb+' MB'}</span>
  </button>`).join('')}</div>`
}

// The small source panel and full-page viewer share one request, including
// when the visitor asks to enlarge the issue that is still loading.
export function album(r:any,request:(i:number)=>void){
 const modal=$('zoom') as HTMLDialogElement,holder=$('zoomView');
 const original=document.querySelectorAll<HTMLButtonElement>('#issueLinks [data-issue]');
 const photos=new Map<string,HTMLImageElement>();
 let wanted=-1,shown=-1,busy=-1,src='',error='',current='',large=false;
 const tab=(i:number)=>i?'December':'October';
 function render(){
  original.forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i===shown));
   b.setAttribute('aria-busy',String(i===busy))
  });
  if(wanted<0||!modal.classList.contains('issueDialog'))return;
  const record=r.printings[wanted],caption='MacUser · '+record.printed;
  set('zoomName',caption);
  set('zoomNote','Page '+record.page+' · '+(wanted?'The four music strips are upside down on the left. The short strip on the right is a different program.':
   'The four strips on the right contain the music listings. The short one on the left holds Mad Menus.'));
  const ready=shown===wanted&&busy<0&&!!src;
  const link=$('fullImage') as HTMLAnchorElement;
  link.href=printInfo(r,wanted).jpeg;
  link.textContent='Open '+tab(wanted)+' image at archive.org';
  document.querySelectorAll<HTMLButtonElement>('[data-printing]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===wanted)));
  const toggle=$('paperSize') as HTMLButtonElement;
  toggle.disabled=!ready;
  toggle.textContent=large?'Fit page':'Zoom in';
  holder.classList.toggle('enlarged',large);
  if(ready&&current===src)return;
  current='';
  holder.replaceChildren();
  if(!ready){
   const progress=document.createElement('div');progress.className='issueMessage';progress.setAttribute('role','status');
   progress.textContent=busy!==-1||!error?'Opening '+tab(wanted)+'…':'The archive didn’t return this page.';
   if(busy===-1&&error){
    const retry=document.createElement('button');retry.className='secondary';retry.textContent='Retry scan';
    retry.onclick=()=>request(wanted);progress.append(retry)
   }
   holder.append(progress);return
  }
  const frame=document.createElement('div'),img=photos.get(src)??new Image();
  frame.className='magazine';
  if(!photos.has(src)){
   img.referrerPolicy='no-referrer';img.alt=caption+' · Full magazine page';img.src=src;
   photos.set(src,img)
  }
  frame.append(img);holder.replaceChildren(frame);
  current=src;
  img.onclick=()=>toggle.click();
  holder.scrollTo(0,0)
 }
 function open(i:number){
  wanted=i;
  if(!modal.open){
   large=false;current='';
   modal.classList.add('issueDialog');
   holder.tabIndex=0;
   $('zoomControls').innerHTML=`<div class="tabs" role="group" aria-label="Printing"><button data-printing="0">October</button><button data-printing="1">December</button></div><button class="secondary" id="paperSize">Zoom in</button>`;
   $('zoomEnd').innerHTML='<a id="fullImage" class="link" target="_blank" rel="noreferrer"></a>';
   $('paperSize').onclick=()=>{
    large=!large;render();holder.scrollTo(0,0);
    holder.focus({preventScroll:true})
   };
   $('zoomControls').querySelectorAll<HTMLButtonElement>('[data-printing]').forEach((b,n)=>b.onclick=()=>open(n));
   modal.addEventListener('close',()=>{
    modal.classList.remove('issueDialog');holder.classList.remove('enlarged');current='';wanted=-1
   },{once:true});
   modal.showModal();
   holder.style.setProperty('--height',Math.max(120,holder.clientHeight-1)+'px')
  }
  if((shown!==i||busy!==-1)&&busy!==i)request(i);
  render()
 }
 original.forEach((b,i)=>b.onclick=()=>open(i));
 return (i:number,pending:number,original?:string,failure?:string)=>{
  shown=i;busy=pending;src=original||'';error=failure||'';render()
 }
}
