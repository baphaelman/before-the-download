import {local,bytes,escape as esc,download,readingStarted} from '../settings';
import {icon} from '../icons';
import {detokenize} from '../interpreter/index.js';
import {Apple,hz,makeDisk,type Parts,type DiskFile} from './computer';
import {practiceDisk} from './drive.js';
import {rebased} from '../magazine/index';
import {font} from './display';
import {bindKeys,pads} from './controls';
import {touchPanel,wireTouch} from '../museum/touch-keys';
import {guide} from './guide';
import {Columns} from './columns';
import {LocalLink,listening} from './link';
import {readPacker,packerPicture} from './packer';
import {showListing} from './listing';
import {readSystem} from './archive';
import {Sound} from './audio';
import {mountParty} from './party';

// Only volatile RAM. A restart reuses the same disk, a page reload drops it.
// Disks for different exhibits never share writable sectors.
const disks=new Map<string,Uint8Array[]>();
let system:Parts|undefined;
let listing:Awaited<ReturnType<typeof readPacker>>|undefined;

export function playMachine(r:any,files:DiskFile[],focus:boolean,root=document.getElementById('panel')!){
 let session:{dispose:()=>void}|undefined,dead=false;
 let closeListing:(()=>void)|undefined;
 const task=new AbortController();
 async function begin(){
  const trial=new AbortController();
  const stop=()=>trial.abort();
  const timeout=setTimeout(stop,30000);
  task.signal.addEventListener('abort',stop,{once:true});
  root.innerHTML=`<div class="booting"><div class="monitorText" role="status"><div class="bootMessage">
   <div class="over">Apple II · ${esc(r.title)}</div>
   <p>${r.id==='demo'&&!local?'Reading the listing from the Internet Archive and Apple II files from the Apple II mirror…':system||local?'Starting the Apple II…':'Reading Apple II system files from the Apple II mirror…'}</p>
   <span>${local?'Stored on this device':r.id==='demo'?'3.7 MB · Kept in this tab':'25 KB · Kept in this tab'}</span></div></div></div>`;
  try{
   if(!system){
    const offline=local?{system:bytes(local.system.system),controller:bytes(local.system.controller),boot:bytes(local.system.boot)}:undefined;
    const verified=await readSystem(trial.signal,offline);
    if(dead)return;
    system=verified
   }
   if(dead)return;
   let disk=files;
   if(r.id==='demo'){
    listing??=await readPacker(trial.signal,local?.packer?.map(bytes));
    if(dead)return;
    closeListing=showListing(listing.pages);
    disk=[...disk,listing.file,packerPicture(true),packerPicture(false)]
   }
   session=(r.id==='tele-psych'?mountParty:mount)(root,r,disk,system,focus)
  }catch{
   if(dead)return;
   if(!root.querySelector('.bootMessage')){
    root.innerHTML='<div class="booting"><div class="monitorText"><div class="bootMessage"></div></div></div>'
   }
   root.querySelector('.bootMessage')!.innerHTML=`<p>${r.broadcast?'The Apple II’s system files couldn’t be read from the Apple II mirror.':'The page was read, but the Apple II couldn’t start.'}</p>
    <button class="cta" type="button">${local?'Retry':r.id==='demo'?'Retry archives':'Retry Apple II mirror'}</button>`;
   root.querySelector('button')!.onclick=()=>void begin()
  }finally{
   clearTimeout(timeout);task.signal.removeEventListener('abort',stop)
  }
 }
 // A cancelled launch can leave a verified strip in the page cache.
 // Following a shared link back must not retry an external request silently.
 if(!focus&&!local&&(!system||r.id==='demo'&&!listing)){
  root.innerHTML=`<div class="booting"><div class="monitorText"><div class="bootMessage">
   <p>The strip is ready. Start the Apple II using system files from the Apple II mirror${r.id==='demo'?' and three listing pages from the Internet Archive':''}.</p>
   <button class="cta" type="button">Read &amp; run</button></div></div></div>`;
  root.querySelector('button')!.onclick=ev=>{readingStarted(ev);focus=true;void begin()}
 }else void begin();
 return {dispose(){dead=true;task.abort();session?.dispose();closeListing?.()}}
}

// Skip the disk bootstrap and slow initialization. Exit at a known guest
// prompt, never by sending a response. Continuous animations keep their intro.
const opening:Record<string,number>={
 demo:30,'ecto-blaster':430,ladybug:120,'scroll-demo':200,
 'ant-race':1730,'apple-badminton':7190,'beep-customizer':250,'bongo-bash':1170,'cash-budget':145,
 'castle-game':9595,'cauzin-demo':225,'cider-zap':9100,'comet-halley':520,'comet-quiz':650,
 concentration:320,'dino-math':5100,'disk-doctor':580,'flash-math':220,'happy-birthday':140,
 heading:1000,lunatic:170,'mailing-list':100,'marble-mania':160,menumaker:15,'mouse-busters':1840,
 'one-liners':100,'organ-apple':850,orrery:240,scramble:535,'softball-stats':130,
 'spinner-demo1':820,'stack-attack':240,starwatch:40,'tiny-typer':20,tornado:250,'tower-puzzle':1105,typeright:10290,'tomorrows-world':20
};
const startName:Record<string,string>={'disk-doctor':'DISK DOCTOR','catalog-plus':'CATALOG.PLUS','prepayment-plan':'PREPAYMENT PLAN.T'};
function mount(root:HTMLElement,r:any,files:DiskFile[],parts:Parts,focus:boolean){
 const id=r.id;
 const name=startName[id]||id.toUpperCase().replace(/-/g,'.');
 // Catalog Plus waits at the prompt for BRUN, and Mortgage Prepayment Plan
 // is typed in by EXEC from its listing before the prompt returns.
 const prompt=id in startName&&id!=='disk-doctor';
 const program=files.find(f=>f.name===name&&f.type===(id==='catalog-plus'?4:id==='prepayment-plan'?0:2));
 if(!program)throw Error('No matching startup file.');
 const practice=id==='disk-doctor'||id==='cider-zap';
 const make=()=>practice?practiceDisk(parts.boot,files,name):makeDisk(parts,files,name);
 const printer=r.player==='printer',duel=id==='m-battleship',wide=id==='ant-race';
 const memory=printer||id==='demo'||wide||['happy-birthday','comet-halley','beep-customizer','menumaker'].includes(id);
 const speech=new Sound();
 let muted=false,busy=false,paused=false,onPaper=false;
 let link:LocalLink|undefined,columns:Columns|undefined;
 let m:Apple,raf=0,last=0,nextKey=0,queued:number[]=[],tornDown=false,starting=true;
 let lastPaper='',lastText='',lastGuide='',handoff=false;
 const mainKeys=['Space','Return','Esc','⌫'];
 // A touch screen gets this program's own keys instead of the two rows above.
 const phone=touchPanel(id);
 root.innerHTML=`<section class="machine" aria-label="Apple II player">
 <div class="monitorText"><div class="appleDisplay">
  <canvas id="picture" width="${wide?560:280}" height="192" role="img" aria-label="${esc(r.title)} on the Apple II" aria-describedby="appleTextOut"></canvas>
  <input id="line" class="screenKeys" aria-label="Type on the Apple II screen" aria-describedby="keyMode" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="enter">
  <div class="startDrive" role="status">${duel?'Connecting two Apple IIs…':'Starting the Apple II…'}</div>
  ${printer?'<pre id="paperOutput" tabindex="0" aria-label="Printout" hidden></pre>':''}
  ${duel?'<div id="passCover" hidden><p></p><button class="cta" type="button"></button></div>':''}
 </div></div>
 <div class="machineStatus"><span class="driveStatus" role="status"></span>
 <button type="button" id="toneSwitch" class="quiet" aria-pressed="false">Sound off</button></div>
 <p id="keyMode" class="controlsHelp" role="status">${esc(r.hint)}</p>
 ${printer?`<div class="printerTools"><div class="tabs" role="group" aria-label="Display">
 <button id="monitor" aria-pressed="true">Screen</button><button id="paper" aria-pressed="false" disabled>Paper</button></div>
 <button id="paperZoom" class="quiet" disabled>Enlarge</button><button id="savePaper" class="quiet" disabled>Save printout ${icon('down')}</button></div>`:''}
 ${phone||`${pads(id)}
 <div class="guestKeys"><label for="line" class="typeHere">Type on screen</label>
 ${mainKeys.map(k=>`<button type="button" class="secondary" data-key="${k}" aria-label="${k==='⌫'?'Backspace':k}">${k}</button>`).join('')}</div>`}
 <div class="drawActions">
 <button class="secondary" id="freeze">Pause</button>
 <label>Speed<select id="pace" aria-label="Apple II speed">${[.5,1,2,4,8,16].map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select></label>
 <button class="secondary" id="runAgain">${icon('reset')} Restart</button>
 </div>
 ${id==='add-in-out'?'<button class="secondary" id="wrapDemo">Compare word wrap</button>':''}
 ${memory?`<p class="note diskNote">${practice?'We added a deleted note called PAPER for you to recover. ':''}Restart keeps this program’s disk. Reloading the page clears it. ${practice?'<button class="quiet" id="newExercise">New practice disk</button>':''}</p>`:''}
 ${duel?'<p class="note">The player connects two computers through virtual modems in slot 2. Both run here, without placing a call.</p>':''}
 <details class="transcript"><summary>Read screen as text</summary><pre id="appleTextOut"></pre></details>
 <div class="afterScreen"><button class="quiet" id="listing">Save readable listing ${icon('down')}</button></div>
 </section>`;
 const get=(id:string)=>root.querySelector<HTMLElement>('#'+id)!;
 const button=(id:string)=>get(id) as HTMLButtonElement;
 const canvas=get('picture') as HTMLCanvasElement,graphics=canvas.getContext('2d')!;
 const image=graphics.createImageData(canvas.width,192);
 const input=get('line') as HTMLInputElement,curtain=root.querySelector<HTMLElement>('.startDrive')!;
 const status=root.querySelector<HTMLElement>('.driveStatus')!,instructions=get('keyMode'),transcript=get('appleTextOut');
 const sheet=get('paperOutput'),pace=get('pace') as HTMLSelectElement;
 const sound=button('toneSwitch'),freeze=button('freeze');
 const keys=bindKeys(root,id,()=>m,send,()=>{if(r.player==='music'&&!muted&&!speech.enabled)void toggle()});
 wireTouch(root.querySelector('.machine')!,id,()=>input);
 async function toggle(){
  if(busy||tornDown)return;
  busy=true;
  try{
   await speech.toggle();const enabled=speech.enabled;
   sound.textContent=enabled?'Sound on':'Sound off';
   sound.setAttribute('aria-pressed',String(enabled))
  }catch{sound.textContent='No sound';sound.disabled=true}
  finally{busy=false}
 }
 sound.onclick=()=>{muted=true;void toggle();keys.focus()};
 function send(text:string){
  if(handoff||onPaper||tornDown)return;
  if(paused)pause();
  const direct=id==='mouse-busters'||id==='bongo-bash'&&m.line<1000||id==='organ-apple'&&m.line===890;
  for(const ch of text.slice(0,512).replace(/\r\n|\n/g,'\r').toUpperCase()){
   const n=ch.charCodeAt(0);
   if(n>0&&n<128&&queued.length<512){
    if(direct&&text.length===1&&!starting&&!queued.length){m.press(n);return}
    queued.push(n)
   }
  }
 }
 function pause(){
  paused=!paused;freeze.textContent=paused?'Resume':'Pause';
  last=0;speech.reset();keys.clear()
 }
 freeze.onclick=()=>{pause();keys.focus()};
 pace.onchange=()=>{speech.reset();keys.focus()};
 button('listing').onclick=()=>{
   // A text listing (EXEC file) is already readable: clear the high bits.
   const text=files.filter(f=>f.type===2||f===program&&f.type===0).map(f=>f.name+'\n'+(f.type===0?Array.from(f.data,b=>String.fromCharCode(b&127)).join('').replace(/\r/g,'\n').replace(/\0+$/,'').trimEnd():detokenize(rebased(f.data)))).join('\n\n');
   download(id+'.txt',new TextEncoder().encode(text+'\n'),'text/plain')
 };
 if(id==='add-in-out')button('wrapDemo').onclick=()=>{
   send('A$="THE CAT CROSSED THE ROAD TO MEET THE POSTMAN"\rPRINT A$\r&PRINT A$\r');keys.focus()
 };
 function paperView(visible:boolean){
  onPaper=visible;
  if(!printer)return;
  button('monitor').setAttribute('aria-pressed',String(!visible));
  button('paper').setAttribute('aria-pressed',String(visible));
  sheet.hidden=!visible;input.hidden=visible;
  if(visible)sheet.focus({preventScroll:true});else if(!starting)keys.focus()
 }
 if(printer){
  button('monitor').onclick=()=>paperView(false);button('paper').onclick=()=>paperView(true);
  button('paperZoom').onclick=()=>{
   paperView(true);button('paperZoom').textContent=sheet.classList.toggle('enlarged')?'Reduce':'Enlarge'
  };
  button('savePaper').onclick=()=>download(id+'-print.txt',new TextEncoder().encode(lastPaper),'text/plain')
 }
 function start(fresh=false){
  starting=true;paused=false;handoff=false;queued=[];nextKey=0;last=0;lastText=lastPaper='';
  curtain.hidden=false;transcript.textContent='';speech.reset();freeze.textContent='Pause';
  if(duel)get('passCover').hidden=true;
  if(printer){
   paperView(false);sheet.textContent='';sheet.classList.remove('enlarged');button('paperZoom').textContent='Enlarge';
   for(const name of ['paper','savePaper','paperZoom'])button(name).disabled=true
  }
  if(fresh||!disks.has(id))disks.set(id,make());
  m=new Apple(parts,disks.get(id)!);
  // Place queued characters on the latch when the program reads it.
  // Cider Zap clears the strobe at the beginning of every question.
  if(!duel)m.keyboard=()=>{
   if(starting||!queued.length||m.cycles<nextKey)return;
   // Ignore incidental keyboard polls between Applesoft statements
   // and during scrolls, except when forwarding a break.
   if((m.cpu.getPC()===0xd85b||m.cpu.getPC()===0xfb7f)&&queued[0]!==3)return;
   nextKey=m.cycles+(wide?92000:14000);
   return queued.shift()
  };
  columns=wide?new Columns(m):undefined;
  link=duel?new LocalLink([m,new Apple(parts,make())]):undefined;
  keys.clear();input.hidden=false;
  status.textContent=duel?'Linking two computers':'Reading disk';
  if((raf||focus)&&matchMedia('(pointer:fine)').matches)keys.focus()
 }
 button('runAgain').onclick=()=>start();
 if(practice)button('newExercise').onclick=()=>start(true);
 if(duel)get('passCover').querySelector('button')!.onclick=()=>{
  if(!handoff||!link)return;
  link.side=1-link.side;
  m.speaker=undefined;m=link.ends[link.side];m.speaker=speech.edge;
  keys.clear();queued=[];speech.reset();handoff=false;last=0;nextKey=0;
  get('passCover').hidden=true;input.hidden=false;keys.focus();draw()
 };
 function boot(){
  // Yield between bursts so navigation, cancellation and the page magnifier
  // stay responsive even on a slow device.
  const until=performance.now()+13;
  do{
   if(link)link.step(12000);else m.step(16000);
   const line=opening[id];
   const pc=m.cpu.getPC();
   const ready=link?link.ready:prompt?m.cycles>hz*2&&pc>=0xfd1b&&pc<=0xfd2f&&m.lines().filter(Boolean).at(-1)===']':line?m.line===line:
     m.cycles>hz*4&&m.word(103)===2049&&m.word(105)>2060&&m.line>0&&m.line<64000;
   if(ready||m.cycles>hz*(prompt?90:38)){
    starting=false;curtain.hidden=true;m.speaker=speech.edge;
    if(!link)m.step(95000);
    draw();return
   }
  }while(performance.now()<until)
 }
 function draw(){
  const wideMode=!!columns?.active;
  let display='';
  if(wideMode){
   columns!.draw(image.data,font,listening(m)&&Math.floor(m.cycles/(hz*.27))%2===0);
   display=columns!.lines().join('\n').trimEnd()
  }else{
   m.draw(image.data,font);
   display=m.display()
  }
  graphics.putImageData(image,0,0);
  if(display!==lastText){
   transcript.textContent=display||'Graphics only.';lastText=display
  }
  const tip=guide(r,m.line,display,!m.text);
  if(tip!==lastGuide){instructions.textContent=tip;lastGuide=tip}
  if(printer&&m.paper!==lastPaper){
   lastPaper=m.paper;sheet.textContent=m.paper;
   for(const name of ['paper','savePaper','paperZoom'])button(name).disabled=!m.paper
  }
  if(link?.pass&&!handoff){
   handoff=true;queued=[];input.hidden=true;transcript.textContent='';
   const cover=get('passCover'),next=2-link.side;
   cover.hidden=false;cover.querySelector('p')!.textContent='Pass the screen to Player '+next;
   const go=cover.querySelector('button')!;
   go.textContent='Show Player '+next+'’s screen';go.focus({preventScroll:true})
  }
 }
 function loop(now:number){
  if(tornDown)return;
  raf=requestAnimationFrame(loop);
  const stopped=document.hidden||document.querySelector('dialog[open]')||handoff||paused;
  const dt=last?Math.min(now-last,70):16;
  last=stopped?0:now;
  const label=paused?'Paused':handoff?'Pass the screen':starting?'Reading disk':link?'Player '+(link.side+1):
   printer&&lastPaper?'Printout ready':wide?'80 columns':memory?'Temporary disk':'Apple II Plus';
  if(status.textContent!==label)status.textContent=label;
  if(stopped)return;
  if(starting){boot();return}
  const speed=Number(pace.value);
  const end=m.cycles+Math.round(dt*hz/1000*speed);
  // Allow the keyboard latch to clear between characters when typing
  // quickly. A serial guest also reads keys while waiting for the other end.
  while(m.cycles<end){
   if(link&&queued.length&&m.cycles>=nextKey&&listening(m)){
    m.press(queued.shift()!);nextKey=m.cycles+13000
   }
   const step=Math.min(link||queued.length?4000:100000,end-m.cycles);
   if(link)link.step(step);else m.step(step)
  }
  speech.play(m.cycles,speed);draw()
 }
 start();
 raf=requestAnimationFrame(loop);
 return {dispose(){
  tornDown=true;cancelAnimationFrame(raf);keys.dispose();speech.dispose();m.speaker=undefined
 }}
}
