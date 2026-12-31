import {M6800} from './cpu.js';
import {pages,scanURL,readColumn,assemble} from './read.mjs';
import {fetchIIIF} from '../print/iiif';
import {sha,data} from '../settings';
import {touchPanel,wireTouch} from '../museum/touch-keys';
import {plates} from '../gallery/plates';

const archive='https://archive.org/details/Super-Wumpus-Jack-Emmerichs-1978';
const turn=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

// Decode one image at a time to keep a phone from holding four full rasters.
async function readBook(signal:AbortSignal,display:(page:number,column:number)=>void){
 const frames:Uint8Array[]=[];
 const scans=pages.map((page,i)=>fetchIIIF(scanURL(i),page.size,page.sha,
  AbortSignal.any([signal,AbortSignal.timeout(45000)]))
  .then(bytes=>({bytes}),error=>({error})));
 for(const [i,page] of pages.entries()){
  display(i,0);
  const scan=await scans[i];
  if('error' in scan)throw scan.error;
  const {bytes}=scan;
  signal.throwIfAborted();
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
  const sheet=document.createElement('canvas');
  try{
   if(bitmap.width!==2233||bitmap.height!==3226)throw Error('Unexpected scan dimensions.');
   sheet.width=bitmap.width;sheet.height=bitmap.height;
   const ctx=sheet.getContext('2d',{willReadFrequently:true})!;
   ctx.drawImage(bitmap,0,0);
   const pixels=ctx.getImageData(0,0,sheet.width,sheet.height).data;
   for(const [j,x] of page.x.entries()){
    signal.throwIfAborted();
    frames.push(readColumn(pixels,x,frames.length));
    if(j%4===3){display(i,j+1);await turn()}
   }
  }finally{bitmap.close();sheet.width=sheet.height=0}
 }
 return assemble(frames)
}

export function openBook(source:HTMLElement,work:HTMLElement,record:any){
 const abort=new AbortController();
 window.addEventListener('gallery-leave',()=>abort.abort(),{once:true});
 const signal=abort.signal;
 const keys=['wumpus-cover',...pages.map((_,i)=>'wumpus-p'+(65+i))];
 source.className='pbBook';
 source.setAttribute('aria-label','The Paperbyte book and its four barcode pages');
 source.innerHTML=`<div class="pbPage"><a target="_blank" rel="noreferrer"><img></a><i hidden></i></div>
 <div class="pbLeaves" role="group" aria-label="Pages in the book">${keys.map((_,i)=>'<button type="button">'+(i?65+i-1:'Cover')+'</button>').join('')}</div>
 <p class="note">Open the selected page at the Internet Archive by clicking its image. Each narrow bar is a zero, each wide bar a one.</p>`;
 const img=source.querySelector('img')!,link=source.querySelector('a')!,line=source.querySelector('i')!;
 const leaves=Array.from(source.querySelectorAll('button'));
 function select(index:number){
  const label=index?'Page '+(index+64)+' of Super-Wumpus, printed barcodes':'Cover of Super-Wumpus, a 1978 Paperbyte book';
  img.src=plates[keys[index]];img.alt=label;
  link.href=index?archive+'/page/n'+(65+index)+'/mode/1up':archive;
  link.setAttribute('aria-label',label+' at the Internet Archive');
  leaves.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
 }
 leaves.forEach((button,index)=>{
  button.onclick=()=>select(index);
  button.onkeydown=e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
   e.preventDefault();
   const next=(index+(e.key==='ArrowLeft'?-1:1)+leaves.length)%leaves.length;
   select(next);leaves[next].focus({preventScroll:true})
  }
 });
 select(0);
 work.innerHTML=`<div class="pbPlayer">
 <div class="pbActions"><button type="button" class="cta">Read &amp; run</button><p role="status">Read four pages from the Internet Archive (5.7 MB) to play. Sample run below.</p></div>
 <div class="pbDisplay"><img src="${data.outputs[record.id].uri}" alt="Sample run of Super-Wumpus on the 6800">
 <pre tabindex="0" role="region" aria-label="Super-Wumpus terminal" hidden><span aria-live="polite" aria-atomic="false"></span><b></b></pre></div>
 ${touchPanel(record.id)}
 <p class="note">The book tells you to give the game a different starting number each time. We supply one when you start, so the rooms change. The 6800 and its terminal are simulated.</p>
 </div>`;
 const start=work.querySelector<HTMLButtonElement>('.pbActions button')!;
 const status=work.querySelector('.pbActions p')!;
 const screen=work.querySelector('pre')!,sample=work.querySelector('img')!;
 const output=screen.querySelector('span')!,entry=screen.querySelector('b')!;
 const keypad=work.querySelector<HTMLDivElement>('.touchKeys');
 let memory:Uint8Array|undefined,machine:M6800|undefined,input='';
 function enableKeys(yes:boolean){
  keypad?.querySelectorAll('button').forEach(button=>button.disabled=!yes)
 }
 enableKeys(false);
 function render(){
  const cpu=machine!;
  cpu.run(500000);
  output.textContent=cpu.screen().replace(/^\n/,'').replace(/\n{3,}/g,'\n\n').slice(-12000);
  entry.textContent='';
  const stopped=cpu.halted||!cpu.waiting;
  if(stopped){
   status.textContent=cpu.reason==='Returned to the MIKBUG monitor.'?'The program has finished.':'The program stopped. Start a new game to try again.';
   machine=undefined;enableKeys(false)
  }
  entry.hidden=stopped;
  screen.scrollTop=screen.scrollHeight
 }
 function press(k:string){
  if(!machine)return;
  if(k==='Enter'||k==='Return'){
   machine.type(input+'\r');input='';render();return
  }
  if(k==='⌫'||k==='Backspace')input=input.slice(0,-1);
  else if(/^[a-zA-Z0-9, ]$/.test(k)&&input.length<16)input+=k.toUpperCase();
  entry.textContent=input;
  screen.scrollTop=screen.scrollHeight
 }
 screen.onkeydown=e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
  if(!['Enter','Backspace'].includes(e.key)&&!/^[a-zA-Z0-9, ]$/.test(e.key))return;
  e.preventDefault();
  if(!e.repeat||e.key==='Backspace')press(e.key)
 };
 wireTouch(work,record.id,()=>null,press);
 function run(){
  // Page 10 describes starting with varying contents in STUF ($38–3B).
  // Set RAM only, leaving the checked program image untouched.
  machine=new M6800(memory!,{seed:[[0x38,crypto.getRandomValues(new Uint8Array(4))]]});
  input='';sample.hidden=true;screen.hidden=false;enableKeys(true);
  status.textContent='160 columns checked. Type on the screen and press Return.';
  start.textContent='Restart';
  render();screen.focus({preventScroll:true})
 }
 start.onclick=async()=>{
  if(start.disabled)return;
  if(memory){run();return}
  start.disabled=true;leaves.forEach(b=>b.disabled=true);
  start.textContent='Reading…';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  sample.hidden=true;screen.hidden=false;entry.hidden=true;
  output.textContent='';
  try{
   const image=await readBook(signal,(page,column)=>{
    if(!column){
     select(page+1);
     status.textContent='Reading page '+(65+page)+' of 68 from the Internet Archive…'
    }
    line.hidden=reduced;
    line.style.left=pages[page].x[Math.max(column-1,0)]/2233*100+'%';
    output.textContent='PAPERBYTE   /   MOTOROLA 6800\n\nPAGE '+(65+page)+'    '+(40*page+column)+' OF 160 COLUMNS CHECKED'
   });
   if(await sha(image)!==record.programHashes[0])throw Error('The program differs from the printed listing.');
   if(signal.aborted)return;
   memory=image;run()
  }catch(error){
   if(signal.aborted)return;
   output.textContent='The four pages could not be verified.\nNo program was started.';
   status.textContent='Check the archive and try again. Your browser needs all four scans.';
   start.textContent='Try again'
  }finally{
   line.hidden=true;start.disabled=false;leaves.forEach(b=>b.disabled=false)
  }
 }
}
