import {packerScans} from './packer';
import {icon} from '../icons';

// These are the actual three images already requested to read the missing
// routine. Keep the barcode viewer and the running computer in place.
export function showListing(images:Blob[]){
 const host=document.getElementById('issueLinks')!;
 const urls=images.map(image=>URL.createObjectURL(image));
 const dialog=document.createElement('dialog');
 dialog.className='hexPage';
 dialog.setAttribute('aria-label','Hi-res Packer · Printed listing');
 dialog.innerHTML=`<div class="listBar"><button aria-label="Previous page">${icon('prev')}</button>
 <span></span><button aria-label="Next page">${icon('next')}</button>
 <a target="_blank" rel="noreferrer">Source ${icon('external')}</a>
 <button aria-label="Close">Close</button></div><div class="listScroll" tabindex="0"><img></div>`;
 host.innerHTML=`<section class="hexStory"><h3>Where was the rest?</h3>
 <p>The strip holds the menu. We read 780 printed digits in Michael Ackerman’s earlier article to get the compressor itself.</p>
 <p class="note">Call-A.P.P.L.E. · October 1985</p>
 <div>${urls.map((url,i)=>`<button type="button"><img alt="" src="${url}">Page ${packerScans[i].page}</button>`).join('')}</div></section>`;
 host.append(dialog);
 const [prev,next,done]=dialog.querySelectorAll('button');
 const area=dialog.querySelector<HTMLDivElement>('.listScroll')!;
 const img=area.querySelector('img')!;
 let index=0;
 function turn(n:number){
  index=(n+images.length)%images.length;
  const scan=packerScans[index];
  dialog.querySelector('span')!.textContent='Page '+scan.page;
  dialog.querySelector('a')!.href=scan.source;
  img.width=scan.width;img.height=scan.height;img.src=urls[index];
  img.alt='Call-A.P.P.L.E., October 1985, page '+scan.page;
  if(!dialog.open)dialog.showModal();
  const [x,y,w]=scan.rect,scale=img.clientWidth/scan.width;
  area.scrollTop=Math.max(0,y*scale-45);area.scrollLeft=Math.max(0,(x+w/2)*scale-area.clientWidth/2)
 }
 host.querySelectorAll<HTMLButtonElement>('.hexStory button').forEach((b,i)=>b.onclick=()=>turn(i));
 prev.onclick=()=>turn(index-1);next.onclick=()=>turn(index+1);done.onclick=()=>dialog.close();
 dialog.onkeydown=e=>{
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();turn(index+(e.key==='ArrowRight'?1:-1))}
 };
 return ()=>{dialog.close();host.replaceChildren();urls.forEach(url=>URL.revokeObjectURL(url))}
}
