import {$,escape as esc} from '../settings';
import {refs} from '../print/sources';
import {fileBands} from '../magazine/passage';
import {nice} from './visitor';
import envelopes from './levels.json';
import {symbol} from './marks.mjs';
import rings from './rings.json';
import {plates} from './plates';

const fraction=(t:number)=>Math.min(1,Math.max(0,t));
const pct=(t:number)=>(t*100).toFixed(4)+'%';
const pctneg=(t:number)=>(-t*100).toFixed(5)+'%';
let closing:(()=>void)|null=null;
export function fold(){closing?.();closing=null}
function tracks(r:any,alternate:boolean){
 const pages=refs(r),i=alternate&&['red2blue','sound-of-pascal'].includes(r.id)?1:0;
 const selected=['disk-doctor','masterguess'].includes(r.id)?pages:[pages[i]];
 return selected.flatMap(page=>page.boxes.map((box:number[],j:number)=>{
   const n=page.sequence?.[j]??j+1,turn=page.key==='magazine-3'?270:page.rotations?.[j]||0;
   const part=fileBands(page.key,n,r.id)?.find(f=>f.id===r.id);
   return {key:page.key,n,turn,box,part}
 }))
}
function bars(values:number[]){
 return '<div class="sampleAudio" aria-hidden="true"><div>'+values.map(x=>'<i style="height:'+pct(Math.max(.07,x))+'"></i>').join('')+'</div><b></b></div>'
}
function credit(r:any,alt:boolean){
 if(r.medium==='cassette')return 'The Apple Tapes · 1979';
 if(r.medium==='flexi')return r.source;
 const item=r.printings?.[alt?1:0]||r.printings?.[0];
 return item?[item.publication,item.printed].filter(Boolean).join(' · '):r.source
}
function insert(r:any,alternative:boolean){
 const basic=false,record=r.medium==='flexi',tape=r.medium==='cassette',press=!record&&!tape;
 const kind=press?'paper':tape?'tape':basic?'listing':'groove';
 const stripList=press?tracks(r,alternative):[],count=stripList.length;

 let stage='',readout='',note='',label='';
 if(press){
  stage=`<div class="openedLeaf"><img alt="Original printed page" class="mountPage" >
   <div class="readerBody" aria-hidden="true">
    <div class="barShell"><div class="glass"><div class="carriage"></div></div><span class="probe"></span><b class="loop"></b><span class="alignmentEye"></span><i class="strap"></i></div>
   </div></div>`;
  readout=`<div class="barTrack"><div class="readingCrop"></div><div class="lengthMark" hidden></div><i></i></div>`;
  label='Softstrip reader';
  note=r.id==='grand-prix'?'Three games share these strips. Grand Prix starts near the foot of the first and finishes near the top of the second.':
   r.id==='sound-of-pascal'?'The four music strips belong together. The short strip on the same page carries a different program, Mad Menus.':
   stripList.some(x=>x.part)?'More than one program shares this printing. The blue line marks the part that belongs to '+nice(r)+'.':
   count>1?'Line up the hole with each black dot in turn. The computer joins the strips in the order printed on the page.':
   'The hole fits over the black dot. Inside the reader, a moving sensor turns pairs of dark and light marks into bits.';
 }else if(tape){
  stage=`<div class="tapeWell"><div class="deckFloor"><div class="cassObject ${r.id}"><img src="${plates[r.id]}" alt="Original cassette">
   <b class="tapeReel reelOne"></b><b class="tapeReel reelTwo"></b></div></div>
   <div class="deckNose"><b></b> PLAY <i></i><small>CASSETTE &nbsp; / &nbsp; DATA</small></div></div>`;
  label='Cassette input';
  readout=bars((envelopes as any)[r.id]);
  note='An ordinary cassette cable connected the player to an Apple II. The first steady tone gave the computer time to get ready.';
 }else if(!basic){
  stage=`<div class="discSource recordMount"><div class="platter"><span class="spindle"><img src="${plates[r.id==='floppy-dress'?'sep85':'sep86']}" alt="Original 1978 record"></span></div></div>`;
  label='Floppy ROM 5 · Side '+(r.id==='floppy-dress'?1:2);
  note='Readers copied this side to a cassette and played it into the computer. The printed numbers let us check what survived in the grooves.';
  readout=bars((envelopes as any)[r.id]);
 }
 return {kind,stripList,label,stage,readout,note}
}
export function handleObject(r:any,alt:boolean,replay=false){
 const dialog=$('objectFilm') as HTMLDialogElement;
 if(!dialog)return {finish:()=>{},cancel:()=>{}};
 fold();
 const mode=insert(r,alt),steps=Math.max(1,mode.stripList.length),paper=mode.kind==='paper';
 const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const seconds=replay?(paper?4.2*steps:6):(paper?1.58+Math.min(5,steps-1)*.38:1.95);
 dialog.className='carry '+mode.kind+'Film';
 dialog.dataset.edition=r.id;
 delete dialog.dataset.direction;delete dialog.dataset.page;delete dialog.dataset.strip;
 dialog.innerHTML=`<div class="filmSheet widthHouse">
   <div class="filmHead"><span>${esc(mode.label)}</span><button type="button" class="skipFilm">${replay?'Return to program':'Skip animation'} ${symbol(replay?'close':'right')}</button></div>
   <div class="applyObject"><div class="workMat">${mode.stage}</div>
    <div class="objectNotes">
     <p class="sourceOf">${esc(credit(r,alt))}</p><h1 id="objectTitle" autofocus tabindex="-1">${esc(nice(r))}</h1>
     <div class="sensor">${mode.readout}</div>
     <div class="objectLegend"><span class="stageName"></span><span>${esc(r.platform)}</span></div>
     <p class="objectStory">${esc(mode.note)}</p>
     <div class="movieControl"><button type="button" class="holdFilm">Pause</button><input type="range" value="0" min="0" max="1000" step="1" aria-label="Position in demonstration"><button type="button" class="repeatFilm">Replay</button></div>
     <p class="filmNote">${paper?'Reader cutaway · Shown at faster speed':mode.kind==='listing'?'Reconstructed signal · Shown at faster speed':'Original photo · Signal shown at faster speed'}</p>
    </div>
   </div>
  </div>`;
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>dialog.querySelector<T>(s)!;
 const hold=get<HTMLButtonElement>('.holdFilm'),range=get<HTMLInputElement>('input'),repeat=get<HTMLButtonElement>('.repeatFilm');
 const label=get('.stageName'),holder=get('.workMat'),cut=get('.readingCrop');
 let ready=replay,done=false,paused=reduced&&replay,frozen=replay,skip=reduced&&!replay,last=-1,clock=0,stopped=false,frame=0,start=0;
 const mark=()=>{hold.textContent=done?'End':paused?'Resume':'Pause';hold.disabled=done;hold.setAttribute('aria-pressed',String(paused));repeat.disabled=false};
 function showStrip(n:number){
  const item=mode.stripList[n];
  const [x,y,w,h]=item.box,turn=item.turn;
  const page=get<HTMLImageElement>('.mountPage'),body=get('.readerBody');
  page.src=plates[item.key];page.alt='Original printed page';
  Object.assign(body.style,{left:pct(x),top:pct(y),width:pct(w),height:pct(h)});
  body.classList.toggle('crosswise',turn===90||turn===270);
  body.style.setProperty('--reverse',turn===180||turn===270?'180deg':'0deg');
  const eye=(rings as any)[item.key+':'+x+':'+y];
  const metal=get('.barShell');
  const sight=get('.alignmentEye');
  sight.hidden=get('.strap').hidden=!eye;
  if(eye){
   const a=(eye[0]-x)/w,b=(eye[1]-y)/h;
   const cx=turn===270?b:turn===180?1-a:a;
   const cy=turn===270?1-a:turn===180?1-b:b;
   const diameter=turn===270?.42:eye[2]*2.15/w;
   metal.style.setProperty('--hole',pct(cx));
   metal.style.setProperty('--pin',pct(cy));
   metal.style.setProperty('--lens',pct(diameter));
  }
  dialog.dataset.strip=String(item.n);
  dialog.dataset.page=item.key;
  dialog.dataset.direction=String(turn);
  const rot=turn-90;
  cut.classList.toggle('quarter',turn===0||turn===180);
  cut.style.transform='translate(-50%,-50%) rotate('+rot+'deg)';
  const pic=document.createElement('img');pic.alt='';
  Object.assign(pic.style,{width:pct(1/w),height:pct(1/h),left:pctneg(x/w),top:pctneg(y/h)});
  cut.replaceChildren(pic);
  pic.src=page.src;
  get('.filmNote').textContent='Original page · Reader cutaway at faster speed';
  const band=get('.lengthMark');
  band.hidden=!item.part;
  if(item.part){band.style.left=pct(item.part.start);band.style.width=pct(item.part.end-item.part.start)}
  label.textContent='Strip '+item.n+(steps>1&&mode.stripList[0].n===1?' of '+steps:'');
 }
 function show(t:number){
  clock=fraction(t);
  const index=Math.min(steps-1,Math.floor(clock*steps)),portion=clock*steps-index;
  if(paper&&last!==index)showStrip(index);
  last=index;
  const head=fraction((portion-.08)/.86);
  dialog.style.setProperty('--scan',pct(head));
  dialog.style.setProperty('--insert',String(Math.min(1,portion*10)));
  dialog.style.setProperty('--lift',fraction(1-portion*10)*-14+'px');
  if(!paper){
   if(mode.kind==='tape'){
    holder.style.setProperty('--reels',clock*570+'deg');
    label.textContent=head<.20?'Alignment tone':'Program data'
   }else if(mode.kind==='groove'){
    holder.style.setProperty('--turn',clock*seconds*200+'deg');
    label.textContent=head<.1875?'Alignment tone':'Program data'
   }else label.textContent=head<.25?'Rebuilt tone':'Rebuilt data';
  }
  range.value=String(Math.round(clock*1000));
  range.setAttribute('aria-valuetext',label.textContent+' · '+Math.round(head*100)+' percent');
 }
 const finish=()=>{
  if(stopped)return;
  stopped=true;cancelAnimationFrame(frame);
  dialog.oncancel=null;dialog.onclose=null;dialog.onkeydown=null;
  if(dialog.open)dialog.close();
  dialog.replaceChildren();
  if(closing===finish)closing=null;
 };
 function maybeEnd(){
  if(ready&&(skip||done&&!frozen)){
   finish();
   if(!replay&&!document.querySelector('dialog[open]')){
    const editor=document.querySelector<HTMLElement>('#groove:not([hidden]) .drsKeys,#groove:not([hidden]) #ruKeys,#record:not([hidden]) #line:not([disabled]),#record:not([hidden]) .party .active .screenKeys');
    if(matchMedia('(pointer:fine)').matches&&editor?.getClientRects().length)editor.focus({preventScroll:true});
    else $('content').focus({preventScroll:true})
   }
  }
 }
 function run(now:number){
  if(stopped||paused||done||!dialog.open)return;
  // Do not jump straight to the end if the emulator occupied the UI thread.
  const t=clock+(start?Math.max(0,Math.min(75,now-start)):0)/(seconds*1000);
  start=now;
  if(!skip)show(t);
  if(t>=1||skip){
   done=true;mark();
   if(frozen&&!replay)get('.skipFilm').innerHTML='Continue '+symbol('right');
   maybeEnd()
  }
  else frame=requestAnimationFrame(run)
 }
 function rerun(){
  cancelAnimationFrame(frame);start=0;done=false;paused=false;skip=false;show(0);mark();frame=requestAnimationFrame(run)
 }
 const skipFilm=()=>{
  skip=true;cancelAnimationFrame(frame);show(1);done=true;mark();maybeEnd()
 };
 hold.onclick=()=>{
  if(done)return;
  paused=!paused;cancelAnimationFrame(frame);start=0;mark();
  if(!paused)frame=requestAnimationFrame(run)
 };
 repeat.onclick=()=>{frozen=true;if(!replay)get('.skipFilm').innerHTML='Continue '+symbol('right');rerun()};
 range.oninput=()=>{cancelAnimationFrame(frame);start=0;skip=false;paused=true;done=false;show(Number(range.value)/1000);mark()};
 get('.skipFilm').onclick=skipFilm;
 dialog.oncancel=e=>{e.preventDefault();skipFilm()};
 dialog.onkeydown=e=>{
  if(e.key==='Escape'||(e.key==='Enter'&&e.target===get('#objectTitle'))){e.preventDefault();skipFilm();return}
  if(e.key===' '&&e.target===get('#objectTitle')){e.preventDefault();hold.click();return}
  if(e.target===range||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();range.value=String(Number(range.value)+(e.key==='ArrowRight'?1:-1)*Math.round(100/steps));
   range.dispatchEvent(new Event('input'))
  }
 };
 dialog.onclose=()=>{if(!dialog.open)finish()};closing=finish;
 show(skip?1:0);mark();
 dialog.showModal();dialog.scrollTop=0;
 if(!paused)frame=requestAnimationFrame(run);
 return {finish:()=>{
  if(stopped)return;
  ready=true;maybeEnd()
 },cancel:finish}
}
export function replayButton(r:any,alt:boolean){
 const parent=document.querySelector<HTMLElement>('#programHeader .myActions');
 if(!parent||!$('objectFilm'))return;
 const btn=document.createElement('button');btn.type='button';
 btn.className='replayObject';
 btn.dataset.medium=r.medium==='cassette'?'tape':r.proof==='print'?'listing':r.medium==='flexi'?'record':'paper';
 if(r.medium==='cassette')btn.innerHTML=symbol('tape');btn.append(r.medium?'Replay loading':'Replay scan');
 btn.onclick=()=>handleObject(r,alt,true);
 parent.prepend(btn)
}
