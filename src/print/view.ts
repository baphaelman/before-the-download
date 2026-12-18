import {data,escape as esc,$,local,entries,readingStarted} from '../settings';
import {fileBands,focusPoint,issueKey,join,letterPin,stripColor} from '../magazine/passage';
import {icon} from '../icons';
import {printInfo,refs,fetchPrinting,stored,localPages,ownPage} from './sources';
import {readable} from '../museum/capabilities';

export function pagesOf(r:any){
 return localPages(r)?.length || refs(r).length || 1
}
export const external=(r:any)=>!!printInfo(r)&&!printInfo(r).embedded&&!localPages(r);
// While a page is still on its way from the archive, the preview shows the
// reader passing along this program's strips one at a time, as the opening
// does. Without measured strips it stays still.
const tidy=new WeakMap<HTMLElement,()=>void>();
function stripMarks(host:HTMLElement,img:HTMLImageElement,page:any){
 const boxes:number[][]=page?.boxes||[];
 if(!boxes.length)return;
 const layer=document.createElement('div');layer.className='stripReading';layer.setAttribute('aria-hidden','true');
 for(const [j,[x,y,w,h]] of boxes.entries()){
  const turn=page.key==='magazine-3'?270:page.rotations?.[j]||0;
  const mark=document.createElement('i');
  mark.dataset.turn=String(turn);
  Object.assign(mark.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});
  mark.append(document.createElement('b'));layer.append(mark)
 }
 img.after(layer);
 const fit=()=>{
  const nw=img.naturalWidth,nh=img.naturalHeight,cw=img.clientWidth,ch=img.clientHeight;
  if(!nw||!nh||!cw||!ch)return;
  const scale=Math.min(cw/nw,ch/nh),dw=nw*scale,dh=nh*scale;
  Object.assign(layer.style,{left:img.offsetLeft+(cw-dw)/2+'px',top:img.offsetTop+(ch-dh)/2+'px',width:dw+'px',height:dh+'px'})
 };
 const watch=new ResizeObserver(fit);watch.observe(img);
 img.addEventListener('load',fit);fit();
 tidy.set(host,()=>watch.disconnect())
}
function paceStrips(host:HTMLElement,loading:boolean){
 const marks=Array.from(host.querySelectorAll<HTMLElement>('.stripReading i'));
 for(const m of marks)for(const a of m.getAnimations({subtree:true}))a.cancel();
 if(!loading||!marks.length||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 const slot=1150,n=marks.length,end=1/n;
 marks.forEach((mark,j)=>{
  const timing={duration:slot*n,delay:slot*j,iterations:Infinity};
  mark.animate([{opacity:0,offset:0},{opacity:1,offset:end*.08},{opacity:1,offset:end*.92},{opacity:0,offset:end},{opacity:0,offset:1}],timing);
  // Transform only, so the line keeps its pace while the page is being decoded.
  const turn=Number(mark.dataset.turn),axis=turn===90||turn===270?'X':'Y',back=turn===180||turn===270;
  const at=(p:string)=>'translate'+axis+'('+p+')',from=at(back?'100%':'0%'),to=at(back?'0%':'100%');
  mark.querySelector('b')!.animate([{transform:from,offset:0,easing:'ease-in-out'},{transform:to,offset:end*.92},{transform:to,offset:1}],timing)
 })
}
const graphic=(url:string,alt:string)=>{
 const img=new Image();img.referrerPolicy='no-referrer';img.decoding='async';img.alt=alt;
 img.src=url;img.draggable=false;return img
}
function cover(){
 const source=$('sheet').cloneNode(true) as HTMLElement;
 source.removeAttribute('id');
 for(const el of source.querySelectorAll('[id]'))el.id='insert-'+el.id;
 for(const el of source.querySelectorAll('[fill],[clip-path]')){
  for(const key of ['fill','clip-path'])if(el.hasAttribute(key))el.setAttribute(key,el.getAttribute(key)!.replace('url(#','url(#insert-'))
 }
 return source
}
// A magnifier uses the same original image as the page, including when the
// archive permits display in an <img> but disallows copying to a canvas.
type Crop={url:string,box:number[],turn:number,ratio:number,direct?:boolean};
function cutout(el:HTMLElement,crop:Crop,zoomed=false){
 const [x,y,w,h]=crop.box;
 const box=document.createElement('div');box.className='cutout';
 const img=graphic(crop.url,'');
 if(crop.direct)img.onload=()=>{
   if(img.naturalWidth&&img.naturalHeight)el.style.aspectRatio=String(img.naturalWidth/img.naturalHeight);
 };
 Object.assign(img.style,{width:100/w+'%',height:100/h+'%',left:-100*x/w+'%',top:-100*y/h+'%'});
 box.append(img);
 const quarterTurn=crop.turn===90||crop.turn===270;
 if(crop.turn)box.style.transform='rotate('+crop.turn+'deg)';
 if(quarterTurn){box.classList.add('quarter');box.style.width='100cqh';box.style.height='100cqw'}
 el.replaceChildren(box);
 if(!zoomed)el.style.aspectRatio=String(crop.ratio);
}
function cropsFor(v:any){
 const a:Crop[]=[];
 const n=Math.max(v.strips?.length||0,v.boxes?.length||0);
 for(let i=0;i<n;i++){
  if(v.strips?.[i]){
   const ratio=v.ratios?.[i]||.105;
   a.push({url:v.strips[i],box:[0,0,1,1],turn:0,ratio,direct:true});
  }else{
   const box=v.boxes[i],turn=v.rotations?.[i]||0;
   const ratio=box[2]*(v.width||1)/(box[3]*(v.height||1));
   a.push({url:v.original,box,turn,ratio:turn%180?1/ratio:ratio})
  }
 }
 return a
}
// A sixteen-byte header is non-program metadata. Draw its actual byte
// pairs in a normalized grid, with a visible cut at the end of the header.
export function headerGraphic(hex:string){
 if(!hex||!/^[a-f0-9]{32}$/.test(hex))return '';
 let d='';
 for(let i=0;i<8;i++){
  let bytes=parseInt(hex.slice(i*4,i*4+2),16)+256*parseInt(hex.slice(i*4+2,i*4+4),16);
  const bits=Array.from({length:16},(_,j)=>bytes>>j&1);
  const parity=(s:number)=>bits.reduce((p,b,j)=>j%2===s?p^b:p,0);
  [0,1,3+(i%2),...[parity(1),...bits,parity(0)].map((b,j)=>5+j*2+b),43,44,...(i%2?[45]:[])].forEach(x=>d+='M'+x+' '+i+'h1v1h-1Z');
 }
 return '<svg class="headerInk" viewBox="0 0 46 8" preserveAspectRatio="none" role="img" aria-label="Redrawn header of the first strip, showing only the identifying bytes" shape-rendering="crispEdges"><rect width="46" height="8" fill="#fff"/><path fill="#141d2c" d="'+d+'"/></svg>'
}
function blankStrip(r:any){
 if(r.stripHeader)return headerGraphic(r.stripHeader);
 return '<div class="ticketName">'+icon('page')+esc(r.title)+'</div>'
}
function fallback(r:any){
 if(r.id==='star-catch')return {isCover:true,strips:[($('stripPNG') as HTMLImageElement).src],ratios:[398/1908],caption:'The 160-byte game fits in the strip on the right.'};
 const demo=data.facsimiles[r.id];if(!demo)return null;
 return {drawn:true,strips:demo.strips.map((s:any)=>s.uri),ratios:demo.strips.map((s:any)=>s.width/s.height),source:demo.label,caption:demo.caption};
}
const getPages=(r:any)=>local?.views?.[r.id];
let closing:(()=>void)|undefined;
export function stopSource(){
 closing?.();closing=undefined
}
function hintSource(r:any,n:number){
 const s=printInfo(r,n);
 if(!s)return '';
 if(r.id==='demo'&&!s.embedded)return 'Apple II mirror + Internet Archive · 4 pages + system';
 if(r.engine==='apple2'&&!s.embedded)return (s.batch?s.batch.length+' page'+(s.batch.length===1?'':'s')+' · ':'')+s.mb+' MB + system from Apple II mirror';
 return s.host+' · '+s.mb+' MB';
}
export function mountSource(root:HTMLElement,r:any,opts:{direct?:boolean,printing?:number,firstStrip?:number,pageChanged?:(index:number,pending:number,original?:string,failure?:string)=>void,loaded?:(file?:Blob)=>void|Promise<void>,failed?:(msg:string)=>void,started?:(host:string,index:number)=>void}={}){
 const runnable=readable(r)||r.status==='music';
 // The private emulator still runs its own disk. For the three games its
 // old reduced display strips lack enough rows to point at one letter.
 const precise=printInfo(r)?.key===issueKey&&printInfo(r)?.embedded;
 const initial=precise?undefined:getPages(r),temp=fallback(r),recent=stored(r);
 // A remembered URL may require a new request. Shared links still wait
 // for a selection even if a different issue was viewed earlier.
 const saved=recent?.remote||opts.printing!==undefined&&recent?.index!==opts.printing?undefined:recent;
 let i=opts.printing||saved?.index||0,current=precise&&!saved?.sequence?undefined:saved||temp,which=opts.firstStrip||0,mode='page',pos=38;
 let abort:AbortController|undefined;
 let loading=false,dead=false,message='',request=0,pending=-1;
 const total=pagesOf(r);
 const modal=$('zoom') as HTMLDialogElement;
 let expanded=false;

 const mounts=[root];
 const number=(n=which)=>current?.sequence?.[n]??n+1;
 const parts=(n=which)=>current&&!current.isOwner&&current.sequence?fileBands(refs(r)[i]?.key,number(n),r.id):undefined;
 const portion=(n=which)=>parts(n)?.find(part=>part.id===r.id);
 function aim(n:number){
  which=n;
  const part=portion();
  pos=part?focusPoint(part,number()):38
 }
 aim(which);
 function identify(){
  const digit=number();
  const part=parts()?.find(p=>p.start<=pos/100&&pos/100<=p.end);
  if(!part)return 'Strip '+digit+' · '+(pos<3?'Start marks':pos>99.6?'End of strip':'Outside this program');
  if(part.id==='grand-prix'&&r.id===part.id&&Math.abs(pos-focusPoint(part,digit))<.06){
   return digit===1?'The box marks the E in OVER. Strip 2 holds the R.':'The box marks the R that finishes OVER from strip 1.'
  }
  const title=entries.find(row=>row.id===part.id)?.title||'BLOCK';
  return 'Strip '+digit+' · '+title+(part.id==='grand-prix'?(digit===1?' begins here.':' continues here.'):'')
 }
 function label(){
  const names=r.printings||[],item=names.length===total?names[i]:refs(r)[i]?.key==='magazine-36'?names.at(-1):names[0];
  if(r.id==='star-catch')return 'Star Catch · Game strip';
  if(current?.drawn)return current.source;
  if(!item)return r.source;
  return item.publication+' · '+item.printed+(total>1&&names.length===1?' · Sheet '+(i+1):'');
 }
 function caption(){
  if(message)return message;
  if(loading)return printInfo(r,i).embedded?'Reading your local copy…':'Reading the page from '+printInfo(r,i).host+'…';
  if(!current)return 'Open the full scan to inspect the printed strips.';
  if(current.drawn)return external(r)?'Redrawn from the file. Original at '+hintSource(r,0)+'.':current.caption;
  if(current.isCover)return 'The strip on the right contains the game. Move the slider to explore its dots.';
  if(portion())return identify();
  if(mode==='strip')return current.strips?.length&&!current.manual?'The scan follows the printed rows, turned upright.':'Use the slider to move along the enlarged strip.';
  if(mode==='clean')return current.remote?'A high-contrast view of the same scan.':'Color and paper shading are reduced so the black ink is easier to see.';
  return 'Move the slider to explore the highlighted barcode.'
 }
 function button(label:string,action:()=>void,cls=''){
   const b=document.createElement('button');b.type='button';b.className=cls;b.innerHTML=label;b.onclick=action;return b
 }
 function shell(host:HTMLElement,big:boolean){
  host.innerHTML='<div class="plateTop"><div class="plateTabs" role="group" aria-label="Print view"></div><button class="enlarge source-icon" aria-label="Enlarge the printed source" title="Enlarge the printed source">'+icon('expand')+'</button></div>'+
   '<div class="plateWindow"><div class="plateStage"></div><div class="glass"><div class="sample"></div></div></div>'+
   '<div class="inspectLine"><label><span>Scan line</span><input aria-label="Position along the printed strip" type="range" min="0" max="100" value="'+pos+'"></label><div class="stripSteps"></div></div>'+
   '<div class="plateFoot"><b></b><div class="pageSteps"></div></div><div class="plateNote" aria-live="polite"></div>';
  const enlarge=host.querySelector('.enlarge') as HTMLButtonElement;
  if(big){enlarge.hidden=true;host.classList.add('largePlate')}else enlarge.onclick=zoom;
  const slider=host.querySelector('input')!;
  slider.oninput=()=>{pos=+slider.value;for(const el of mounts)move(el)};
  slider.onkeydown=ev=>{
   if(!portion()||!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(ev.key)||ev.altKey||ev.metaKey||ev.ctrlKey)return;
   // The decimal step keeps a measured letter centered. An arrow still
   // travels one percent per press, or about one row with Shift.
   ev.preventDefault();
   const sign=ev.key==='ArrowRight'||ev.key==='ArrowUp'?1:-1;
   pos=Math.max(0,Math.min(100,pos+sign*(ev.shiftKey ? .12 : 1)));
   for(const el of mounts)move(el)
  };
  const glass=host.querySelector('.glass') as HTMLElement;
  const track=(evt:PointerEvent)=>{
   const box=glass.getBoundingClientRect();pos=Math.round(Math.min(1,Math.max(0,(evt.clientX-box.left)/box.width))*100);
   for(const el of mounts)move(el)
  };
  glass.onpointerdown=ev=>{glass.setPointerCapture(ev.pointerId);track(ev)};
  glass.onpointermove=ev=>{if(glass.hasPointerCapture(ev.pointerId))track(ev)};

 }
 function zoom(){
  if(expanded||dead)return;
  modal.dispatchEvent(new Event('paper-inspect'));expanded=true;
  const holder=$('zoomView');
  modal.classList.add('paperDialog');holder.className='plate largePlate';holder.removeAttribute('tabindex');
  setTimeout(()=>{$('closeZoom').focus({preventScroll:true})},0);
  $('zoomName').textContent=r.title+' · Printed source';
  shell(holder,true);mounts.push(holder);modal.showModal();render(holder);
  modal.addEventListener('close',()=>{
   expanded=false;mounts.pop();modal.classList.remove('paperDialog');holder.className='';holder.tabIndex=0;
   holder.replaceChildren()
  },{once:true})
 }
 function sync(){
  opts.pageChanged?.(current?i:-1,pending,current?.original,message);
  for(const el of mounts)render(el)
 }
 function loadingNotice(){
  opts.pageChanged?.(current?i:-1,pending,current?.original,message);
  for(const el of mounts){
   el.querySelector('.plateNote')!.textContent=caption();
   el.querySelector('.plateWindow')?.classList.toggle('pending',loading);paceStrips(el,loading);
   const load=el.querySelector<HTMLButtonElement>('.pullSheet');if(load){load.disabled=loading;load.textContent=loading?'Reading…':message?'Retry':runnable?'Read & run':'Show page'}
  }
 }
 async function load(n=0){
  if(dead||n===pending)return;
  // A new issue selection supersedes a slow request for the other printing.
  if(loading)abort?.abort();
  if(initial){i=n;current=initial[n];aim(0);mode='page';sync();return}
  const info=printInfo(r,n);if(!info)return;
  opts.started?.(info.host,n);pending=n;loading=true;message='';const id=++request;
  const controller=new AbortController();abort=controller;
  const stop=setTimeout(()=>controller.abort(),30000);
  loadingNotice();
  try{
    const view=await fetchPrinting(r,n,controller.signal);
    if(dead||id!==request)return;
    if(controller.signal.aborted)throw Error('Cancelled');
    i=n;current=view;aim(n===0?opts.firstStrip||0:0);mode='page';sync();
    if(n===0&&runnable){
     if(view.file)await opts.loaded?.(view.file);
     else opts.failed?.('These strips did not pass verification. You can still explore the page or use your own copy.')
    }
  }catch(err){
    if(dead||id!==request)return;
    message=controller.signal.aborted?'The archive took too long. Retry the scan or use the source link below.':'Couldn’t read this copy. You can retry or use the source link below.';
    opts.failed?.(message);
  }finally{
    clearTimeout(stop);
    if(!dead&&id===request){loading=false;pending=-1;loadingNotice()}
  }
 }
 function setMode(key:string){
  mode=key;sync()
 }
 function shift(delta:number){
  const n=cropsFor(current).length;
  aim((which+delta+n)%n);
  sync()
 }
 function stepper(host:HTMLElement,key:string,n:number,count:number,go:(x:number)=>void){
  const parent=host.querySelector('.'+key+'Steps') as HTMLElement;parent.replaceChildren();
  if(count===1){
    parent.textContent=key==='strip'?(portion()?'Strip '+number()+(refs(r)[i]?.key===issueKey?' of 2':''):'1 strip'):'';return
  }
  if(!count)return;
  const back=button(icon('prev'),()=>go(-1),'source-icon'),next=button(icon('next'),()=>go(1),'source-icon');
  back.setAttribute('aria-label','Previous '+key);next.setAttribute('aria-label','Next '+key);
  const value=document.createElement('span');
  value.textContent=key==='strip'&&current?.sequence?.[0]>1?'Strip '+number():(key==='page'?'Page ':'Strip ')+(n+1)+' / '+count;
  parent.append(back,value,next)
 }
 function move(host:HTMLElement){
  const slider=host.querySelector('input')!;
  slider.step=portion()?'.01':'1';
  slider.value=String(pos);
  if(!current)return;
  if(portion()){
   slider.setAttribute('aria-valuetext',identify());
   host.querySelector('.plateNote')!.textContent=caption()
  }else slider.removeAttribute('aria-valuetext');
  const mark=host.querySelector<HTMLElement>('.locator');
  if(mark)mark.style.top=pos+'%';
  const section=host.querySelector<HTMLElement>('.sample-image');
  if(section){
   section.style.top='0';
   section.style.transform='translateY(clamp(calc(100cqh - 100%), calc(50cqh - '+pos+'%), 0px))'
  }
  const large=host.querySelector<HTMLElement>('.largeRoll');
  if(large){
   large.style.top='0';
   large.style.transform='translateY(clamp(calc(100cqh - 100%), calc(50cqh - '+pos+'%), 0px))'
  }
 }
 function markLetter(host:HTMLElement){
  if(r.id!=='grand-prix'||!portion())return;
  const {name,x,y,width,height}=join[which];
  const tag=document.createElement('span');tag.className='raceLetter';
  tag.dataset.letter=name;
  Object.assign(tag.style,{left:x*100+'%',top:y*100+'%',width:width*100+'%',height:height*100+'%'});
  host.append(tag)
 }
 function render(host:HTMLElement){
  const big=host!==root;
  const tabs=host.querySelector('.plateTabs') as HTMLElement,stage=host.querySelector('.plateStage') as HTMLElement;
  const sample=host.querySelector('.sample') as HTMLElement,glass=host.querySelector('.glass') as HTMLElement;
  const slider=host.querySelector('input')!;
  const old=host.contains(document.activeElement)?(document.activeElement as HTMLElement)?.getAttribute('aria-label'):null;

  tidy.get(host)?.();tidy.delete(host);
  stage.replaceChildren();sample.replaceChildren();tabs.replaceChildren();
  const rules=current?.drawn?[['page','Full strip'+(current.strips.length>1?'s':'')],['strip','Detail']]:current?.isCover?[['page','Cover'],['strip','Barcode']]:[['page','Original'],['clean','Cleaned'],['strip','Barcode']];
  if(!current){tabs.innerHTML='<strong class="smallLabel">Printed source</strong>'}
  else{
   const buttons=rules.map(([key,title])=>{
    const b=button(title,()=>setMode(key));
    b.setAttribute('aria-pressed',String(mode===key));b.setAttribute('aria-label',title);
    b.dataset.look=key;tabs.append(b);return b
   });
   buttons.forEach((b,j)=>b.onkeydown=evt=>{
    if(!['ArrowLeft','ArrowRight'].includes(evt.key))return;
    evt.preventDefault();const next=buttons[(j+(evt.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length];
    next.focus({preventScroll:true});next.click()
   })
  }
  host.querySelector<HTMLElement>('.plateFoot b')!.textContent=label();
  const crops=current?cropsFor(current):[],choice=crops[which];
  host.querySelector<HTMLElement>('.plateNote')!.textContent=caption();
  stepper(host,'strip',which,crops.length,shift);
  stepper(host,'page',i,current&&!current.drawn?total:0,delta=>load((i+total+delta)%total));
  host.querySelector<HTMLElement>('.plateWindow')!.classList.toggle('pending',loading);
  host.classList.toggle('noSource',!current);host.classList.toggle('showInk',mode==='clean'&&!!current?.remote);
  host.classList.toggle('showDetail',mode==='strip');
  slider.disabled=!choice;
  host.querySelector<HTMLElement>('.inspectLine')!.style.visibility=choice?'visible':'hidden';
  glass.hidden=!choice;
  if(!current){
    const info=printInfo(r,i),preview=data.objects?.[info?.key];
    stage.innerHTML='<div class="paperPlaceholder'+(preview?' withPage':'')+'">'+
      (preview?'<img src="'+esc(preview)+'" alt="Preview of '+esc(label())+'">':blankStrip(r))+
      '<p>'+esc(info?.name||'Scan unavailable')+'</p><small>'+esc(hintSource(r,i))+'</small></div>';
    if(info){
      const act=button(loading?'Reading…':runnable?'Read &amp; run':'Show page',()=>load(i),'cta pullSheet');
      act.onclick=ev=>{if(runnable&&!message)readingStarted(ev);void load(i)};
      if(!big)act.id='readArchive';act.disabled=loading;
      stage.firstElementChild!.append(act)
    }
    const page=stage.querySelector<HTMLImageElement>('.paperPlaceholder.withPage img');
    if(page)stripMarks(host,page,refs(r)[i])
  }else{
   if(mode==='strip'&&choice){
    const shell=document.createElement('div');shell.className='largeRoll';shell.style.aspectRatio=String(choice.ratio);
    cutout(shell,choice,true);markLetter(shell);stage.append(shell)
   }else if(current.isCover)stage.append(cover());
   else if(current.drawn){
    const roll=document.createElement('div');roll.className='plateStack';
    const max=Math.max(...data.facsimiles[r.id].strips.map((s:any)=>s.height));
    for(const [k,url] of current.strips.entries()){
     const img=graphic(url,r.title+' · strip '+(k+1));img.style.height=100*data.facsimiles[r.id].strips[k].height/max+'%';
     const part=button('',()=>{which=k;sync()},'packet');part.setAttribute('aria-label','Select strip '+(k+1));part.setAttribute('aria-pressed',String(which===k));part.append(img);
     if(k===which)part.classList.add('chosen');
     roll.append(part)
    }
    stage.append(roll)
   }else{
    const page=document.createElement('div');page.className='sourceImage';
    const original=graphic(mode==='clean'?current.clean:current.original,'Scanned page from '+label());
    page.append(original);
    for(const [j,[x,y,w,h]] of (current.boxes||[]).entries()){
      const part=portion(j),from=part?.start??0,to=part?.end??1;
      const marker=button('',()=>{aim(j);sync()},'boxMark'+(which===j?' here':''));
      if(part)marker.style.setProperty('--file-ink',stripColor(r.id));
      marker.setAttribute('aria-label','Inspect strip '+number(j)+(part?' · '+r.title+(part.id==='grand-prix'?' · '+join[j].name:''):''));marker.setAttribute('aria-pressed',String(which===j));
      const top=current.rotations?.[j]===180?1-to:from;
      Object.assign(marker.style,{left:x*100+'%',top:(y+h*top)*100+'%',width:w*100+'%',height:h*(to-from)*100+'%'});page.append(marker)
    }
    if(r.id==='grand-prix'&&portion()){
     for(const j of [0,1]){
      const pin=letterPin(j,'page');
      pin.classList.toggle('current',j===which);
      pin.onclick=ev=>{ev.stopPropagation();aim(j);sync()};
      page.append(pin)
     }
    }
    const fit=()=>{if(original.naturalWidth)page.style.setProperty('--shape',String(original.naturalWidth/original.naturalHeight))};
    original.onload=fit;if(original.complete)fit();
    stage.append(page);
    if(choice){
     const stripe=document.createElement('div');stripe.className='barcodeSample';cutout(stripe,choice);
     const part=portion();
     if(part){
      const region=document.createElement('span');region.className='fileSpan';
      Object.assign(region.style,{top:part.start*100+'%',height:(part.end-part.start)*100+'%',color:stripColor(r.id)});
      stripe.append(region)
     }
     if(r.id==='grand-prix'&&part)stripe.append(letterPin(which,'strip'));
     stage.append(stripe)
    }
   }
   if(choice){
    const image=document.createElement('div');image.className='sample-image';image.style.aspectRatio=String(choice.ratio);cutout(image,choice,true);markLetter(image);sample.append(image);
    const target=stage.querySelector('.barcodeSample,.chosen,.printCode');if(target){
     const mark=document.createElement('span');mark.className='locator';target.append(mark)
    }
   }

  }
  if(current?.drawn&&external(r)){
    const box=host.querySelector('.pageSteps')!;
    const ext=button('Original '+icon('external'),()=>load(0),'quiet pullSheet');
    ext.title='Open the original page from '+hintSource(r,0);ext.setAttribute('aria-label',ext.title);
    box.replaceChildren(ext)
  }
  if(!big){
    for(const im of stage.querySelectorAll<HTMLElement>('.sourceImage img,.sheet,.barcodeSample,.largeRoll')){
     im.onclick=zoom;im.style.cursor='zoom-in'
    }
  }
  paceStrips(host,loading);
  move(host);
  if(old)Array.from(host.querySelectorAll<HTMLElement>('button[aria-label]')).find(b=>b.getAttribute('aria-label')===old)?.focus({preventScroll:true})
 }
 shell(root,false);sync();
 closing=()=>{dead=true;abort?.abort();for(const el of mounts)tidy.get(el)?.();if(expanded)modal.close()};
 if(!initial&&(printInfo(r)?.embedded||opts.direct&&external(r)))void load(i);
 return {
  load,
  add:async(file:Blob,index:number,calibrated=false)=>{
    const item=await ownPage(r,file,index,calibrated);
    if(!dead){current=item;i=index;mode='page';aim(0);message='';sync()}
    return item
  },
  zoom
 }
}
