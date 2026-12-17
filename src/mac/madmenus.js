import {Macintosh} from './toolbox.js';
import './windows.js';
import {browserFont,screenPainter,fromMac,toMac} from './screen.js';
import {verifiedFork} from './files.js';
// Mad Menus by Howard Katz (1985). The program draws its own menu bar
// and pulls down menus word by word from its TEXT resource, then quits.
// Everything on the screen comes from its 68000 code; the page only
// supplies the clock, the mouse button and an optional replacement text.
// The clock is the page's: pausing stops it, and a step runs the
// program's own ticks until it has drawn its next word.
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const CREDITS=8;// the credit line in CODE 1 fills eight titles first
export function playMadMenus(host,bytes){
 let alive=true,stop=()=>{};
 host.replaceChildren(el('p','macStatus','Checking the printed edition…'));
 const start=data=>verifiedFork('mad-menus',data).then(fork=>{if(alive)stop=mount(host,fork)}).catch(e=>{if(alive)host.replaceChildren(el('p','macStatus',e.message))});
 start(bytes);
 return {dispose(){alive=false;stop();host.replaceChildren()}}
}
function mount(host,fork){
 const root=el('section','macRun macMenus');
 root.setAttribute('aria-label','Mad Menus, original Macintosh program');
 root.innerHTML=`<div class="macFrame"><canvas class="macScreen" tabindex="0" role="img" aria-label="Macintosh screen drawn by Mad Menus. Space pauses and resumes, the right and left arrows show the next and previous word."></canvas></div>
 <p class="macStatus" role="status" aria-live="polite"></p>
 <div class="macButtons">
  <button type="button" class="cta macAgain">Run again</button>
  <button type="button" class="secondary macPause" aria-pressed="false">Pause</button>
  <button type="button" class="secondary macPrev" aria-label="Previous word">← Word</button>
  <button type="button" class="secondary macNext" aria-label="Next word">Word →</button>
  <button type="button" class="secondary macFast" aria-describedby="madFastNote">Run with the button held</button>
 </div>
 <p class="note" id="madFastNote">Keys on the screen: Space pauses and resumes, → and ← step one word at a time, R runs it again. Holding the mouse button while Mad Menus starts was the author’s way to skip its pauses; “Run with the button held” does that for you.</p>
 <section class="macResource" aria-labelledby="madResTitle">
  <h3 id="madResTitle">The words inside the program</h3>
  <p class="note">Mad Menus keeps its message apart from its code, in a TEXT resource, and the message itself asks you to change it with ResEdit. Below are the printed words, with the one on the screen marked. Edit them and run again: the 68000 code stays the same. The credit line that comes first (<i>MadMenus by Howard Katz @Burnaby, British Columbia 1_April_85</i>) is part of the code and can’t be changed here.</p>
  <div class="macResText"><div class="macResBack" aria-hidden="true"></div><textarea id="madText" rows="7" maxlength="1024" spellcheck="false" aria-label="The program’s TEXT resource. ⌘Return runs the program with it."></textarea></div>
  <p class="macCount"></p>
  <div class="macButtons"><button type="button" class="secondary macOwn">Run with these words</button><button type="button" class="link macRestore">Restore the printed text</button></div>
 </section>
 <p class="note macInfo">The original 68000 code from the printed strip, running in a small simulated Macintosh with no Apple ROM or System file. The desktop pattern, rounded corners and letter shapes are approximations, since the System file and Chicago font are not included.</p>`;
 host.replaceChildren(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),paint=screenPainter(canvas),status=q('.macStatus');
 const again=q('.macAgain'),fast=q('.macFast'),pause=q('.macPause'),prev=q('.macPrev'),next=q('.macNext');
 const area=q('textarea'),back=q('.macResBack'),count=q('.macCount');
 const font=browserFont();
 // run: the words and launch of the current run; drawn: DrawText calls so
 // far; moments: ticks in which the program drew text (a new menu title
 // and its first word come in the same tick); mark: where the last drawn
 // word sits in the run's words.
 let mac=null,frame=0,last=0,clock=0,paused=false,run={held:false,text:null},drawn=0,moments=0,textTick=-1,pos=0,mark=null,word='';
 const say=s=>{if(status.textContent!==s)status.textContent=s};
 const original=()=>{const m=new Macintosh({fork,font});return m.resources.find(r=>r.type==='TEXT').data};
 const printed=fromMac(String.fromCharCode(...original())).replace(/\r/g,'\n');
 area.value=printed;
 const words=()=>run.text??printed;
 function backdrop(){
  // The marked word, under the transparent text field. Hidden while the
  // field holds words that are not the ones running.
  const t=area.value,m=mark&&t===words()?mark:null;
  back.replaceChildren(...(m?[t.slice(0,m[0]),el('mark','',t.slice(m[0],m[1])),t.slice(m[1])]:[t]),'\n');
  back.scrollTop=area.scrollTop;
  count.textContent=area.value.length.toLocaleString('en')+' / 1,024 characters'+(area.value===words()?'':' · not run yet')
 }
 function drewText(s){
  drawn++;word=fromMac(s);
  if(mac.ticks!==textTick){moments++;textTick=mac.ticks}
  if(drawn<=CREDITS)return;
  const i=words().indexOf(word,pos);
  if(i>=0){mark=[i,i+word.length];pos=i+word.length}
 }
 function boot(){
  cancelAnimationFrame(frame);
  mac=new Macintosh({fork,font,seed:1});
  if(run.text!=null)mac.resources.find(r=>r.type==='TEXT').data=Uint8Array.from(toMac(run.text).slice(0,1024));
  mac.button=run.held;mac.onText=drewText;
  clock=0;drawn=0;moments=0;textTick=-1;pos=0;mark=null;word=''
 }
 function start(options){
  Object.assign(run,options);boot();backdrop();
  paused=false;controls();
  say(run.held?'Running with the mouse button held: no pauses between words.':'Running Mad Menus. Space pauses; → and ← step word by word.');
  last=performance.now();frame=requestAnimationFrame(tick)
 }
 function tickOnce(){
  clock=Math.floor(clock)+1;mac.ticks=clock;
  if(mac.ticks>20)mac.button=false;
  mac.run(300000)
 }
 function tick(now){
  frame=0;
  if(paused)return;
  clock+=Math.min(250,now-last)*0.06;last=now;
  mac.ticks=Math.floor(clock);
  if(mac.ticks>20)mac.button=false;
  const before=drawn;
  try{mac.run(300000)}catch{return failed()}
  if(mac.qd.dirty)paint(mac);
  if(drawn!==before)backdrop();
  if(mac.finished)return ended();
  frame=requestAnimationFrame(tick)
 }
 function failed(){say(mac.error||'The program stopped on an operation this player does not provide.');paint(mac);paused=true;controls()}
 function ended(){
  paint(mac);backdrop();controls();
  say('Mad Menus has finished. On a 1986 Macintosh it would now return to the Finder. ← steps back through its words.')
 }
 // Run the program's own ticks until it has drawn text in `target`
 // ticks, then two ticks more so the word's highlight is on screen.
 function reach(target){
  try{
   for(let guard=0;moments<target&&!mac.finished&&guard<20000;guard++)tickOnce();
   for(let i=0;i<2&&!mac.finished;i++)tickOnce()
  }catch{return failed()}
  paint(mac);backdrop()
 }
 function hold(){
  cancelAnimationFrame(frame);frame=0;paused=true;controls()
 }
 function shown(){
  if(mac.finished)return ended();
  say(drawn?`Paused on “${word}”. → next word, ← previous, Space runs on.`:'Paused. → shows the first word, Space runs on.')
 }
 function step(dir){
  if(!mac)return;
  hold();
  if(dir>0){if(mac.finished)return ended();reach(moments+1)}
  else{
   // Back: the program only runs forward, so run it again from the
   // start, unseen, to one word earlier.
   const target=Math.max(1,moments-1);boot();reach(target)
  }
  shown()
 }
 function toggle(){
  if(!mac)return;
  if(mac.finished){start({});return}
  if(paused){paused=false;controls();say('Running Mad Menus.');last=performance.now();frame=requestAnimationFrame(tick)}
  else{hold();shown()}
 }
 function controls(){
  const done=mac?.finished;
  pause.textContent=paused&&!done?'Resume':'Pause';pause.setAttribute('aria-pressed',String(paused&&!done));pause.disabled=!!done;
  next.disabled=!!done;prev.disabled=moments<=1
 }
 function key(e){
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
  if(e.target!==canvas&&e.target!==document.body&&e.target?.id!=='content')return;
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  if(k===' '){e.preventDefault();if(!e.repeat)toggle()}
  else if(k==='ArrowRight'){e.preventDefault();step(1)}
  else if(k==='ArrowLeft'){e.preventDefault();step(-1)}
  else if(k==='r'){e.preventDefault();start({})}
 }
 const focus=()=>canvas.focus({preventScroll:true});
 again.onclick=()=>{start({held:false});focus()};
 fast.onclick=()=>{start({held:true});focus()};
 pause.onclick=()=>toggle();
 prev.onclick=()=>step(-1);
 next.onclick=()=>step(1);
 const own=()=>{start({held:false,text:area.value.trim()&&area.value!==printed?area.value:null});focus()};
 q('.macOwn').onclick=own;
 q('.macRestore').onclick=()=>{area.value=printed;start({held:false,text:null});focus()};
 area.oninput=backdrop;
 area.onscroll=()=>{back.scrollTop=area.scrollTop};
 area.onkeydown=e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();own()}};
 document.addEventListener('keydown',key);
 start({});
 return ()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',key)}
}
