import {$,local,escape as e} from '../settings';
import {icon} from '../icons';
import {featureSheet,localThumbnail,loadArchiveImage,printInfo} from '../print/sources';
import {bands,issueStrips,join,letterPin,stripColor} from '../magazine/passage';
import {showClipping} from './scans';
import {whenVisible} from './visible';

type RecordFor=(id:string)=>any;
const address=(id:string,strip:number)=>'#item/'+id+(id==='grand-prix'&&strip===2?'/2':'');

function magazines(find:RecordFor){
 const rack=$('stripFeature');
 const items=['red2blue','sound-of-pascal'].map(find);
 rack.innerHTML=items.map(r=>{
  const p=r.printings[0];
  return `<a class="issueLink" href="#item/${r.id}" data-open="${r.id}" aria-label="${e(p.publication)} · ${e(p.printed)}. Open ${e(r.title)}. ${local?'Stored on this device':'Scan from archive.org'}">
   <span class="issuePaper"><span>${e(p.publication)}<small>${e(p.printed)}</small></span></span>
   <span class="issueCredit">${e(p.publication)} · ${e(p.printed)}</span>
   <span class="issueTitle">${e(r.title)} ${icon('right')}</span>
  </a>`
 }).join('')+'<small class="archiveByline">'+(local?'Original pages stored locally':'Scans from archive.org')+'</small>';
 return items.map((r,i)=>{
  const slot=rack.querySelectorAll<HTMLElement>('.issuePaper')[i];
  let pending=false;
  return whenVisible(slot,async()=>{
   if(pending||slot.querySelector('img'))return;
   pending=true;
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),18000);
   try{
    const thumbnail=localThumbnail(r),info=printInfo(r);
    const photo=thumbnail?new Image():await loadArchiveImage({...info,jpeg:info.jpeg.replace(/(_w1600)?\.jpg$/,'_w512.jpg')},controller.signal);
    if(thumbnail){photo.src=thumbnail;await photo.decode()}
    photo.alt=i?'Blue scanner above the green Strip Show headline and five barcodes':'Two computers and a Cauzin scanner beside the Red to Blue strip';
    slot.replaceChildren(photo)
   }catch{
    slot.querySelector('small')!.textContent='Scan unavailable'
   }finally{clearTimeout(timer);pending=false}
  })
 })
}

function mapRow(find:RecordFor,i:number){
 const links=bands[i].map(({id,start,end})=>{
  const title=e(find(id).title);
  return `<a href="${address(id,i+1)}" data-open="${id}" ${id==='grand-prix'?'data-trace="'+join[i].name+'"':''} class="fileZone" style="left:${start*100}%;width:${(end-start)*100}%;--file-ink:${stripColor(id)}"
   aria-label="Play ${title} from strip ${i+1}${id==='grand-prix'?(i?' at the R':' at the E'):''}" aria-describedby="printOrigin">
   <span>${title} ${icon('right')}</span>
  </a>`
 }).join('');
 return `<div class="stripLine"><span class="stripID">${i+1}</span>
  <div class="horizontalStrip"><div class="stripPhoto"><canvas width="2686" height="220" role="img" aria-label="Strip ${i+1}, turned sideways to read from left to right"></canvas></div>${links}</div></div>`
}

// Take both strips and both magnified letters from the same verified
// magazine image. No re-encoding, invented patterns or program execution.
function details(page:HTMLCanvasElement){
 const [w,h]=[page.width,page.height];
 issueStrips.forEach(([x,y,width,height],i)=>{
  const strip=$('issueFeature').querySelectorAll<HTMLCanvasElement>('.horizontalStrip canvas')[i];
  strip.width=Math.round(h*height);strip.height=Math.round(w*width);
  const ctx=strip.getContext('2d')!;
  ctx.translate(0,strip.height);ctx.rotate(-Math.PI/2);
  ctx.drawImage(page,Math.round(x*w),Math.round(y*h),strip.height,strip.width,0,0,strip.height,strip.width);
  const patch=$('issueFeature').querySelectorAll<HTMLCanvasElement>('.letterPatch')[i],letter=join[i];
  const X=(x+width*letter.x)*w+.5,Y=(y+height*letter.y)*h+.5;
  const dx=letter.width*width*w,dy=letter.height*height*h;
  // Include neighboring rows and frame just the 8 pairs for this byte.
  const W=60,H=18;
  patch.width=W*8;patch.height=H*8;
  const lens=patch.getContext('2d')!;lens.imageSmoothingEnabled=false;
  lens.drawImage(page,X+(dx-W)/2,Y+(dy-H)/2,W,H,0,0,patch.width,patch.height);
  const frame=patch.nextElementSibling as HTMLElement;
  frame.style.width=100*dx/W+'%';frame.style.height=100*dy/H+'%'
 });
}

export function frontPages(find:RecordFor){
 const covers:ReturnType<typeof whenVisible>[]=[],r=find('grand-prix'),story=$('issueFeature');
 const source=local?'Original scan stored locally':'Scan from mirrors.apple2.org.za';
 const boxes=issueStrips.map(([x,y,width,height],i)=>bands[i].map(part=>
  `<i data-game="${part.id}" style="left:${100*x}%;top:${100*(y+part.start*height)}%;width:${100*width}%;height:${100*(part.end-part.start)*height}%;--file-ink:${stripColor(part.id)}"></i>`
 ).join('')).join('');
 story.innerHTML=`<div class="issueIntro">
  <div class="over">inCider · May 1986 · Apple II</div>
  <h2 id="issueTitle">Three games on two strips</h2>
  <p>Each black dot helped you line up the scanner. A list at the top of the first strip told the Apple II how long each game was. Robot Minefield fit, Grand Prix spilled onto the second strip, and Kentucky Derby filled the rest.</p>
 </div>
 <figure class="issueOriginal">
  <button type="button" id="viewClipping" aria-label="Enlarge the original inCider page" disabled>
   <span class="pageMounted" aria-hidden="true"><span class="sheetInk"></span>${boxes}</span>
   <span class="openCorner">${icon('expand')}</span>
  </button>
  <figcaption id="printOrigin">${source}</figcaption>
 </figure>
 <div class="issueReader">
  <div class="mapGuide">The same strips, turned sideways. <b>Choose a game to play.</b></div>
  ${mapRow(find,0)}${mapRow(find,1)}
  <div class="wordBreak">
   <div><h3>A word cut in two</h3><p>The finish message in Grand Prix breaks in the middle of <strong>OVER</strong>. The E ends strip 1. The R picks up on strip 2.</p>
    <p class="traceTip">Point to a letter or use the arrow keys to trace it. Select it to play.</p></div>
   <div class="wordEnds" role="group" aria-label="Trace the end of the race message">${join.map((letter,i)=>`<a href="${address(r.id,i+1)}" data-open="grand-prix" data-trace="${letter.name}" aria-label="Play Grand Prix with the lens on the ${letter.name} on strip ${i+1}" aria-describedby="printOrigin">
    <small>Strip ${i+1}</small><span class="finishLine">${i?'':'THE RACE IS OV'}<b>${letter.name}</b>${i?'....':''}</span>
    <span class="joinLens"><canvas class="letterPatch" aria-hidden="true" width="480" height="144"></canvas><i></i></span></a>`).join('')}</div>
  </div>
 </div>`;
 const view=$('viewClipping') as HTMLButtonElement;
 const slot=story.querySelector<HTMLElement>('.sheetInk')!;
 const words=story.querySelectorAll<HTMLAnchorElement>('.wordEnds a');
 words.forEach((link,i)=>{
  link.onkeydown=ev=>{
   if(ev.key!=='ArrowLeft'&&ev.key!=='ArrowRight')return;
   ev.preventDefault();words[1-i].focus({preventScroll:true})
  };
  const pin=letterPin(i,'horizontal');
  pin.onclick=()=>link.click();
  story.querySelectorAll('.stripPhoto')[i].append(pin);
  story.querySelector('.pageMounted')!.append(letterPin(i,'page'))
 });
 // The most recent pointer or keyboard action wins, even when the mouse
 // rests on the other letter during keyboard navigation.
 const highlight=(target:EventTarget|null)=>{
  const mark=target instanceof Element?target.closest<HTMLElement>('[data-trace]'):null;
  const value=mark?.dataset.trace||'';
  if(story.dataset.tracing!==value)story.dataset.tracing=value
 };
 story.onpointerover=ev=>highlight(ev.target);
 story.onpointerleave=()=>highlight(null);
 story.addEventListener('focusin',ev=>highlight(ev.target));
 story.addEventListener('focusout',ev=>highlight(ev.relatedTarget));
 let pending=false,photo='';
 async function load(){
  if(pending||photo)return;
  pending=true;
  slot.textContent='Opening the magazine…';view.disabled=true;
  try{
   const sheet=await featureSheet(r);
   details(sheet);
   const img=new Image();
   img.alt='Original inCider page, with reader instructions at left and two long program strips at right.';
   img.src=sheet.toDataURL('image/jpeg',.96);
   sheet.width=sheet.height=1;
   await img.decode();photo=img.src;
   slot.replaceChildren(img);story.classList.add('pageReady');
   view.setAttribute('aria-label','Enlarge the original inCider page')
  }catch{
   slot.textContent='Page unavailable. Retry scan';
   view.setAttribute('aria-label','Retry the inCider scan')
  }finally{pending=false;view.disabled=false}
 }
 view.onclick=()=>photo?showClipping(photo):void load();
 const scans=[...covers,whenVisible(story,load)];
 return {open(){for(const scan of scans)scan.open()},leave(){for(const scan of scans)scan.close()}}
}
