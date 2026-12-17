import {Macintosh} from './toolbox.js';
import './windows.js';
import {browserFont,screenPainter,fromMac,toMac} from './screen.js';
import {verifiedFork} from './files.js';
// Mad Menus by Howard Katz (1985). The program draws its own menu bar
// and pulls down menus word by word from its TEXT resource, then quits.
// Everything on the screen comes from its 68000 code; the page only
// supplies the clock, the mouse button and an optional replacement text.
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
export function playMadMenus(host,bytes){
 let alive=true,stop=()=>{};
 host.replaceChildren(el('p','macStatus','Checking the printed edition…'));
 const start=data=>verifiedFork('mad-menus',data).then(fork=>{if(alive)stop=mount(host,fork)}).catch(e=>{if(alive)host.replaceChildren(el('p','macStatus',e.message))});
 if(bytes)start(bytes);
 else{
  const box=el('div','macOwnFile');
  box.innerHTML='<p>This page does not include the program file yet. If you have a copy of Mad Menus (the printed 1986 edition, 3,190-byte resource fork, MacBinary or raw), open it here. Nothing leaves your computer.</p><label class="load">Open a file on this device<input type="file" accept=".bin,.rsrc,application/octet-stream"></label>';
  box.querySelector('input').onchange=async e=>{const f=e.target.files[0];if(f)start(new Uint8Array(await f.arrayBuffer()))};
  host.replaceChildren(box)
 }
 return {dispose(){alive=false;stop();host.replaceChildren()}}
}
function mount(host,fork){
 const root=el('section','macRun');
 root.setAttribute('aria-label','Mad Menus, original Macintosh program');
 root.innerHTML=`<div class="macFrame"><canvas class="macScreen" role="img" aria-label="Macintosh screen drawn by Mad Menus"></canvas></div>
 <p class="macStatus" role="status" aria-live="polite"></p>
 <div class="macButtons">
  <button type="button" class="cta macAgain">Run again</button>
  <button type="button" class="secondary macFast" aria-describedby="madFastNote">Run with the button held</button>
  <button type="button" class="secondary macPause" aria-pressed="false">Pause</button>
 </div>
 <p class="note" id="madFastNote">Holding the mouse button while Mad Menus starts was the author’s way to skip its pauses. This button does that for you.</p>
 <details class="macMessage"><summary>Put your own message in the menus</summary>
  <p>The program’s own text asks you to replace it using ResEdit. Here you can swap in new words for its TEXT resource. The 68000 code stays the same. Up to 1,024 characters.</p>
  <label for="madText">Message</label><textarea id="madText" rows="5" maxlength="1024"></textarea>
  <div class="macButtons"><button type="button" class="secondary macOwn">Run with this message</button><button type="button" class="link macRestore">Restore the printed text</button></div>
 </details>
 <details><summary>Read the message as text</summary><pre class="macText"></pre></details>
 <p class="note macInfo">The original 68000 code from the printed strip, running in a small simulated Macintosh with no Apple ROM or System file. The desktop pattern, rounded corners and letter shapes are approximations, since the System file and Chicago font are not included.</p>`;
 host.replaceChildren(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),paint=screenPainter(canvas),status=q('.macStatus');
 const again=q('.macAgain'),fast=q('.macFast'),pause=q('.macPause'),area=q('textarea'),pre=q('.macText');
 const font=browserFont();
 let mac=null,frame=0,began=0,paused=false,pausedAt=0,text=null;
 const say=s=>{if(status.textContent!==s)status.textContent=s};
 const original=()=>{const m=new Macintosh({fork,font});return m.resources.find(r=>r.type==='TEXT').data};
 const printed=fromMac(String.fromCharCode(...original())).replace(/\r/g,'\n');
 area.value=printed;
 function show(message){
  const credit='MadMenus by Howard Katz @Burnaby, British Columbia 1_April_85 ';
  pre.textContent=credit+'\n'+message.trim()
 }
 function boot(held=false,replacement=null){
  cancelAnimationFrame(frame);
  mac=new Macintosh({fork,font,seed:1});
  if(replacement){mac.resources.find(r=>r.type==='TEXT').data=Uint8Array.from(toMac(replacement).slice(0,1024))}
  mac.button=held;
  show(replacement??printed);
  began=performance.now();paused=false;pause.textContent='Pause';pause.setAttribute('aria-pressed','false');pause.disabled=false;
  say(held?'Running with the mouse button held: no pauses between words.':'Running Mad Menus. Watch the menus open by themselves.');
  frame=requestAnimationFrame(tick)
 }
 function tick(now){
  frame=0;
  if(paused)return;
  mac.ticks=Math.floor((now-began)*0.06);
  if(mac.ticks>20)mac.button=false;
  try{mac.run(300000)}catch{say(mac.error||'The program stopped on an operation this player does not provide.');pause.disabled=true;paint(mac);return}
  if(mac.qd.dirty)paint(mac);
  if(mac.finished){
   pause.disabled=true;
   say('Mad Menus has finished. On a 1986 Macintosh it would now return to the Finder.');
   return
  }
  frame=requestAnimationFrame(tick)
 }
 again.onclick=()=>boot(false,text);
 fast.onclick=()=>boot(true,text);
 pause.onclick=()=>{
  if(!mac||mac.finished)return;
  paused=!paused;pause.textContent=paused?'Resume':'Pause';pause.setAttribute('aria-pressed',String(paused));
  if(paused){pausedAt=performance.now();say('Paused.')}
  else{began+=performance.now()-pausedAt;say('Running Mad Menus.');frame=requestAnimationFrame(tick)}
 };
 q('.macOwn').onclick=()=>{text=area.value.trim()?area.value:null;boot(false,text)};
 q('.macRestore').onclick=()=>{area.value=printed;text=null;boot(false,null)};
 boot();
 return ()=>cancelAnimationFrame(frame)
}
