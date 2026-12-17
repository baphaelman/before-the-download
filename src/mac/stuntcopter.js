import {Macintosh,SCREEN} from './toolbox.js';
import './windows.js';
import './managers.js';
import './sound.js';
import {RATE} from './sound.js';
import {browserFont} from './screen.js';
import {verifiedFork} from './files.js';
// StuntCopter 1.2 by Duane Blehm (1986). The game's own 68000 code runs
// in the small Macintosh environment: it draws every picture, reads the
// pointer, plays its four-tone sounds and keeps score. This page supplies
// the screen, the pointer, the keyboard and the speaker. The menus are
// the program's own, drawn and tracked on the Mac screen.
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const ROWS=SCREEN.height;
export function playStuntCopter(host,bytes){
 let alive=true,stop=()=>{};
 host.replaceChildren(el('p','macStatus','Checking the preserved edition…'));
 const start=data=>verifiedFork('stuntcopter',data).then(fork=>{if(alive)stop=mount(host,fork)}).catch(e=>{if(alive)host.replaceChildren(el('p','macStatus',e.message))});
 start(bytes);
 return {dispose(){alive=false;stop();host.replaceChildren()}}
}
function mount(host,fork){
 const root=el('section','macRun macGame');
 root.setAttribute('aria-label','StuntCopter, original Macintosh program');
 root.innerHTML=`<div class="macFrame"><div class="macView"><canvas class="macScreen" tabindex="0" aria-label="StuntCopter screen. Arrow keys move the pointer, Space clicks, M opens the menus, B moves the pointer to the next button, Backspace pauses."></canvas><span class="macPointer" hidden></span></div></div>
 <p class="macStatus" role="status" aria-live="polite"></p>
 <div class="macButtons">
  <button type="button" class="secondary macSound" aria-pressed="true">Speaker on</button>
  <button type="button" class="secondary macRestart">Restart</button>
 </div>
 <p class="note macInfo">Everything happens on the Mac screen. A mouse or finger works as the Macintosh mouse: press a menu title and drag to an item, or click the title once to leave its menu open. Keys: the arrow keys move the pointer (hold Shift to move faster), Space clicks, B jumps the pointer to the next button on the screen, and Backspace pauses, as the game’s own help says. M opens the menus; then the arrow keys move through them, Return chooses and Esc closes.</p>
 <p class="note">The original 68000 code of StuntCopter 1.2 runs in a small simulated Macintosh with no Apple ROM or System file. The game paces itself on the Mac’s 60 ticks a second; a 1986 Mac may have drawn some moments more slowly. Window frames, menus, buttons, the pointer and letter shapes are approximations, since the System file and Chicago font are not included. Sound comes from the game’s own waveforms, played through a simulated Sound Driver.</p>`;
 host.replaceChildren(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),status=q('.macStatus'),pointer=q('.macPointer'),soundBtn=q('.macSound');
 canvas.width=SCREEN.width;canvas.height=ROWS;
 const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(SCREEN.width,ROWS),px=new Uint32Array(image.data.buffer);
 const font=browserFont();
 let mac,frame=0,began=0,offset=0,hiddenAt=0,audio=null,soundOn=true,next=0,held=new Set(),target=-1;
 const say=s=>{if(status.textContent!==s)status.textContent=s};
 function paint(){
  const ram=mac.ram;let i=0;
  for(let y=0;y<SCREEN.height;y++){
   const row=SCREEN.base+y*SCREEN.row;
   for(let b=0;b<SCREEN.row;b++){const v=ram[row+b];for(let k=128;k;k>>=1)px[i++]=v&k?0xff1a1a1a:0xffffffff}
  }
  ctx.putImageData(image,0,0);mac.qd.dirty=false
 }
 // Sound: chunks of samples from the guest's synthesizer, scheduled
 // back to back on a Web Audio clock.
 // The Mac's speaker output was AC-coupled, so a DC-blocking filter
 // removes the constant offset of the 8-bit waves.
 let dcIn=0,dcOut=0;
 function speaker(samples){
  if(!soundOn||!samples.length||!audio||audio.state!=='running')return;
  try{
   const out=new Float32Array(samples.length);
   for(let i=0;i<samples.length;i++){dcOut=samples[i]-dcIn+.995*dcOut;dcIn=samples[i];out[i]=dcOut}
   const buf=audio.createBuffer(1,out.length,RATE);buf.copyToChannel(out,0);
   const src=audio.createBufferSource();src.buffer=buf;
   const gain=audio.createGain();gain.gain.value=.35;src.connect(gain).connect(audio.destination);
   const t=Math.max(audio.currentTime+.05,next);src.start(t);next=t+buf.duration
  }catch{}
 }
 function boot(){
  cancelAnimationFrame(frame);
  mac=new Macintosh({fork,font,seed:(crypto.getRandomValues(new Uint32Array(1))[0]|1)});
  mac.audio=speaker;mac.mouse=[256,180];
  began=performance.now();offset=0;
  say('StuntCopter is starting.');
  frame=requestAnimationFrame(tick)
 }
 function tick(now){
  frame=0;
  if(document.hidden){if(!hiddenAt)hiddenAt=now;frame=requestAnimationFrame(tick);return}
  if(hiddenAt){offset+=now-hiddenAt;hiddenAt=0}
  movePointer();
  mac.ticks=Math.floor((now-began-offset)*0.06);
  try{
   for(let i=0;i<4&&!mac.finished;i++){mac.run(250000);if(mac.yielded)break}
  }catch{
   paint();say(mac.error||'The program stopped on an operation this player does not provide.');return
  }
  if(mac.qd.dirty)paint();
  refresh();
  if(mac.finished){say('StuntCopter has quit. On a 1986 Macintosh you would be back at the Finder. Choose Restart to play again.');return}
  frame=requestAnimationFrame(tick)
 }
 function buttons(){
  // Push buttons the program shows on screen right now, in screen order.
  const front=mac.frontWindow(),list=[];
  if(!front)return list;
  const info=mac.winInfo(front);
  for(const ch of mac.controls(front)){
   const c=mac.control(ch);
   if(mac.ram[c+16]&&mac.ram[c+17]!==255){const [t,l,b,r]=mac.qd.rect(c+8);list.push([Math.round((l+r)/2+info.content[1]),Math.round((t+b)/2+info.content[0])])}
  }
  return list.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
 }
 function refresh(){
  const [h,v]=mac.mouse;
  const show=mac.cursorLevel>=0||!!mac.track;
  pointer.hidden=!show;
  if(show){pointer.style.left=h/SCREEN.width*100+'%';pointer.style.top=v/ROWS*100+'%'}
  if(mac.track)say(mac.track.keys?'A menu is open: ↑ ↓ pick an item, ← → change menus, Return chooses, Esc closes.':'A menu is open: release or click on an item to choose it.');
  else if(mac.modal)say('A dialog is open: press Return or click one of its buttons.');
  else if(mac.cursorLevel<0)say('Fly over the hay wagon and click (or press Space) to make the stuntman jump. Backspace pauses.');
  else say(buttons().length?'Click a button on the StuntCopter screen (B moves the pointer to it, Space clicks), or open the menus (M).':'StuntCopter is running. M opens its menus.')
 }
 function click(at=mac.mouse){
  mac.mouse=at;
  mac.post({what:1,where:at,modifiers:0});mac.post({what:2,where:at,modifiers:0x80})
 }
 // Pointer from the mouse or a finger on the screen.
 const local=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(511,Math.round((e.clientX-r.left)*SCREEN.width/r.width))),Math.max(0,Math.min(341,Math.round((e.clientY-r.top)*ROWS/r.height)))]};
 canvas.onpointermove=e=>{mac.mouse=local(e)};
 // While a menu is being tracked, the Menu Manager reads the button
 // directly, as on the Mac, and the clicks are not queued as events.
 canvas.onpointerdown=e=>{if(e.button)return;canvas.focus({preventScroll:true});mac.mouse=local(e);mac.button=true;mac.pressed=true;if(!mac.track)mac.post({what:1,where:mac.mouse,modifiers:0});canvas.setPointerCapture(e.pointerId);startSound()};
 canvas.onpointerup=e=>{if(!mac.button)return;mac.mouse=local(e);mac.button=false;if(!mac.track)mac.post({what:2,where:mac.mouse,modifiers:0x80})};
 canvas.onpointercancel=()=>{mac.button=false};
 function movePointer(){
  if(!held.size)return;
  const step=held.has('Shift')?9:4;
  let [h,v]=mac.mouse;
  if(mac.track?.keys)return;
  if(held.has('ArrowLeft'))h-=step;if(held.has('ArrowRight'))h+=step;
  if(held.has('ArrowUp'))v-=step;if(held.has('ArrowDown'))v+=step;
  mac.mouse=[Math.max(0,Math.min(511,h)),Math.max(0,Math.min(341,v))]
 }
 const keyCodes={Backspace:[8,0x33],Enter:[13,0x24],Tab:[9,0x30],Escape:[27,0x35]};
 function key(e){
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
  if(e.target!==canvas&&e.target!==document.body&&e.target?.id!=='content')return;
  if(mac.track){menuKey(e);return}
  const letter=e.key.length===1?e.key.toLowerCase():'';
  if(letter==='m'){e.preventDefault();startSound();if(mac.cursorLevel>=0&&!mac.modal)mac.openMenusByKey();return}
  if(letter==='b'){
   e.preventDefault();const list=buttons();
   if(list.length){target=(target+(e.shiftKey?list.length-1:1))%list.length;if(target<0)target=0;mac.mouse=list[target]}
   return
  }
  if(e.key.startsWith('Arrow')||e.key==='Shift'){held.add(e.key);if(e.key!=='Shift')e.preventDefault();return}
  if(e.key===' '){e.preventDefault();startSound();if(!e.repeat)click();return}
  const special=keyCodes[e.key],ch=special?special[0]:e.key.length===1?e.key.charCodeAt(0):0;
  if(!ch||ch>127)return;
  e.preventDefault();startSound();
  mac.post({what:e.repeat?5:3,message:((special?special[1]:0)<<8)|ch,modifiers:e.shiftKey?0x200:0})
 }
 function keyUp(e){held.delete(e.key)}
 function startSound(){
  if(!soundOn)return;
  try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume()}catch{}
 }
 // Keys while a menu is open steer the Menu Manager's tracking.
 function menuKey(e){
  const k={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Enter:'choose',' ':'choose',Escape:'cancel',m:'cancel',M:'cancel'}[e.key];
  if(!k)return;
  e.preventDefault();held.clear();if(!e.repeat)mac.menuKey(k)
 }
 soundBtn.onclick=()=>{soundOn=!soundOn;soundBtn.textContent=soundOn?'Speaker on':'Speaker off';soundBtn.setAttribute('aria-pressed',String(soundOn));if(!soundOn&&audio){audio.close();audio=null;next=0}else startSound()};
 q('.macRestart').onclick=()=>{startSound();boot();canvas.focus({preventScroll:true})};
 document.addEventListener('keydown',key);document.addEventListener('keyup',keyUp);
 window.addEventListener('blur',()=>held.clear());
 boot();
 return ()=>{cancelAnimationFrame(frame);audio?.close();document.removeEventListener('keydown',key);document.removeEventListener('keyup',keyUp)}
}
