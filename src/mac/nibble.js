import {Macintosh,SCREEN} from './toolbox.js';
import './windows.js';
import './managers.js';
import './scrollbar.js';
import './textedit.js';
import {deskHost,bostonClock} from './desk.js';
import {browserFont} from './screen.js';
import {verifiedFork} from './files.js';
import {touchPanel,wireTouch} from '../museum/touch-keys.ts';
// Four programs from the Softstrip insert of Nibble Mac, May/June 1986,
// run from their printed editions: Solitaire (an application) and three
// desk accessories, World Clock, Push and Explorer. The programs' own
// 68000 code draws everything on the screen. The page supplies the
// screen, the pointer, the keyboard and, for the accessories, a stand-in
// desktop whose Apple menu opens them.
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const ROWS=SCREEN.height;
const since1904=d=>Math.floor((d-Date.UTC(1904,0,1))/1000);
const COMMON='The original 68000 code runs in a small simulated Macintosh with no Apple ROM or System file. Window frames, menus, the pointer and letter shapes are approximations: a browser font reduced to black and white stands in for Chicago.';
const HOST='A desk accessory opened from the Apple menu of whatever application was running. Here a stand-in desktop with only an Apple menu plays that part; it is ours, not Apple’s Finder.';
const PROGRAMS={
 solitaire:{
  title:'Solitaire',accessory:false,
  // A real Mac's clock seeded the deal: use this computer's local time.
  clock:()=>since1904(Date.now()-new Date().getTimezoneOffset()*60000),
  label:'Solitaire screen. Arrow keys move the pointer, Space is the mouse button (hold it to drag a card), M opens the menus.',
  info:'Click the deck to turn cards over. Drag a card with the mouse, or hold Space and move it with the arrow keys, then let go. M opens the menus; the arrow keys move through them, Return chooses and Esc closes.',
  note:COMMON+' The deal is shuffled from the simulated Mac’s clock, set to your computer’s time.',
  idle:'Click the deck to turn a card, or drag a card to a pile. M opens the menus.'
 },
 'world-clock':{
  title:'World Clock',accessory:true,clock:()=>bostonClock(),
  label:'World Clock screen. Its window at the bottom shows five cities. M opens the Apple menu, the arrow keys move the pointer, Space clicks.',
  info:'World Clock opens at the bottom of the screen and updates itself every 30 seconds. Its close box closes it; the Apple menu opens it again (M, then ↓ and Return).',
  note:COMMON+' '+HOST+' The simulated Mac’s clock is set to the current time in Boston, as the accessory assumes; each city’s time comes from its own fixed offsets. The time format is the US one of the period’s International Utilities, reimplemented here.',
  idle:'World Clock shows the time in five cities, reckoned from Boston.'
 },
 push:{
  title:'Push',accessory:true,clock:null,
  label:'Push screen. A little man pushes the screen to the right. Restart brings the screen back.',
  info:'Push has no window and no controls: it starts pushing as soon as it opens. The author’s note: “You will have to restart the system after you’re through watching him!” Restart does that here.',
  note:COMMON+' '+HOST+' Push runs as often as the system lets it; its pace here is estimated from the work each push takes on a 1986 Mac (68000 instructions and pixels moved), so the speed is approximate.',
  idle:'Push is pushing the screen away. Restart brings it back.'
 },
 explorer:{
  title:'Explorer',accessory:true,clock:null,
  label:'Explorer screen. Type a start address in lowercase hex and press Return. Arrow keys move the pointer, Space clicks, M opens the menus.',
  info:'Type a start address in lowercase hexadecimal (0–9, a–f) and press Return; anything else beeps, as on the original. Scroll with the scroll bar. M opens the menus and → moves to Explorer’s own menu, which switches between Hexadecimal and Ascii and between Auto-Refresh and Hand-Refresh.',
  note:COMMON+' '+HOST+' The memory Explorer shows is the simulated Mac’s own, 1 MB laid out by this player: the accessory’s code, the screen at $FA700 and our stand-in system’s data. No Apple ROM or System is in it. TextEdit and the scroll bar are reimplementations.',
  idle:'Type a start address in hex (0–9, a–f) and press Return, or use the scroll bar.'
 }
};
export function playNibbleMac(id,host,bytes){
 let alive=true,stop=()=>{};
 host.replaceChildren(el('p','macStatus','Checking the printed edition…'));
 verifiedFork(id,bytes).then(fork=>{if(alive)stop=mount(host,id,fork)}).catch(e=>{if(alive)host.replaceChildren(el('p','macStatus',e.message))});
 return {dispose(){alive=false;stop();host.replaceChildren()}}
}
function mount(host,id,fork){
 const P=PROGRAMS[id];
 const root=el('section','macRun macGame');
 root.setAttribute('aria-label',P.title+', original Macintosh program');
 root.innerHTML=`<div class="macFrame"><div class="macView"><canvas class="macScreen" tabindex="0"></canvas><span class="macPointer" hidden></span></div></div>
 ${touchPanel(id)}
 <p class="macStatus" role="status" aria-live="polite"></p>
 <div class="macButtons">
  ${id==='explorer'?'<button type="button" class="secondary macSound" aria-pressed="true">Speaker on</button>':''}
  <button type="button" class="secondary macRestart">Restart</button>
 </div>
 <p class="note macInfo"></p>
 <p class="note macNote"></p>`;
 host.replaceChildren(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),status=q('.macStatus'),pointer=q('.macPointer'),soundBtn=q('.macSound');
 canvas.setAttribute('aria-label',P.label);q('.macInfo').textContent=P.info;q('.macNote').textContent=P.note;
 canvas.width=SCREEN.width;canvas.height=ROWS;
 const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(SCREEN.width,ROWS),px=new Uint32Array(image.data.buffer);
 const font=browserFont({cells:true});
 let mac,frame=0,began=0,offset=0,hiddenAt=0,audio=null,soundOn=true,held=new Set(),space=false;
 const say=s=>{if(status.textContent!==s)status.textContent=s};
 function paint(){
  const ram=mac.ram;let i=0;
  for(let y=0;y<SCREEN.height;y++){
   const row=SCREEN.base+y*SCREEN.row;
   for(let b=0;b<SCREEN.row;b++){const v=ram[row+b];for(let k=128;k;k>>=1)px[i++]=v&k?0xff1a1a1a:0xffffffff}
  }
  ctx.putImageData(image,0,0);mac.qd.dirty=false
 }
 // SysBeep: a short tone (the System's own beep sound is not included).
 const sound={beep(){
  if(!soundOn||!audio||audio.state!=='running')return;
  try{const o=audio.createOscillator(),g=audio.createGain();o.type='square';o.frequency.value=880;g.gain.value=.08;o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.12)}catch{}
 }};
 function boot(){
  cancelAnimationFrame(frame);
  const seed=crypto.getRandomValues(new Uint32Array(1))[0]|1;
  mac=P.accessory?new Macintosh({fork:null,font,seed,sound,host:true,system:[fork]}):new Macintosh({fork,font,seed,sound});
  mac.closeBoxes=true;
  if(P.clock)mac.clock=P.clock();
  if(P.accessory)mac.startHost(deskHost(mac));
  mac.mouse=[256,180];held.clear();space=false;
  began=performance.now();offset=0;
  say(P.title+' is starting.');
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
   mac.dragStep()
  }catch{
   paint();say(mac.error||'The program stopped on an operation this player does not provide.');return
  }
  if(mac.qd.dirty)paint();
  refresh();
  if(mac.finished){say(P.title+' has quit. On a 1986 Macintosh you would be back at the Finder. Choose Restart to run it again.');return}
  frame=requestAnimationFrame(tick)
 }
 function refresh(){
  const [h,v]=mac.mouse,show=mac.cursorLevel>=0||!!mac.track;
  pointer.hidden=!show;
  if(show){pointer.style.left=h/SCREEN.width*100+'%';pointer.style.top=v/ROWS*100+'%'}
  if(mac.track)say(mac.track.keys?'A menu is open: ↑ ↓ pick an item, ← → change menus, Return chooses, Esc closes.':'A menu is open: release or click on an item to choose it.');
  else if(P.accessory&&id!=='push'&&!mac.open?.length)say(P.title+' is closed. Open it again from the Apple menu: press M, then ↓ and Return.');
  else say(P.idle)
 }
 // Pointer from the mouse or a finger on the screen.
 const local=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(511,Math.round((e.clientX-r.left)*SCREEN.width/r.width))),Math.max(0,Math.min(341,Math.round((e.clientY-r.top)*ROWS/r.height)))]};
 const down=()=>{mac.button=true;mac.pressed=true;if(!mac.track)mac.post({what:1,where:mac.mouse,modifiers:0})};
 const up=()=>{if(!mac.button)return;mac.button=false;if(!mac.track)mac.post({what:2,where:mac.mouse,modifiers:0x80})};
 canvas.onpointermove=e=>{mac.mouse=local(e)};
 // While a menu is being tracked, the Menu Manager reads the button
 // directly, as on the Mac, and the clicks are not queued as events.
 canvas.onpointerdown=e=>{if(e.button)return;canvas.focus({preventScroll:true});mac.mouse=local(e);down();canvas.setPointerCapture(e.pointerId);startSound()};
 canvas.onpointerup=e=>{if(!mac.button)return;mac.mouse=local(e);up()};
 canvas.onpointercancel=()=>{mac.button=false};
 function movePointer(){
  if(!held.size||mac.track?.keys)return;
  const step=held.has('Shift')?9:4;
  let [h,v]=mac.mouse;
  if(held.has('ArrowLeft'))h-=step;if(held.has('ArrowRight'))h+=step;
  if(held.has('ArrowUp'))v-=step;if(held.has('ArrowDown'))v+=step;
  mac.mouse=[Math.max(0,Math.min(511,h)),Math.max(0,Math.min(341,v))]
 }
 const keyCodes={Backspace:[8,0x33],Enter:[13,0x24],Tab:[9,0x30],Escape:[27,0x35]};
 function postKey(name,repeat=false,shift=false){
  const special=keyCodes[name],ch=special?special[0]:name.length===1?name.charCodeAt(0):0;
  if(!ch||ch>127)return false;
  startSound();
  mac.post({what:repeat?5:3,message:((special?special[1]:0)<<8)|ch,modifiers:shift?0x200:0});
  return true
 }
 // The address stays in Explorer's own TextEdit field. A tap sends the same
 // Mac key as a physical keyboard, including lowercase a–f on this accessory.
 if(id==='explorer')wireTouch(root,id,()=>null,k=>{
  if(mac.track){if(k==='Return')mac.menuKey('choose');return}
  postKey(k==='Return'?'Enter':k==='⌫'?'Backspace':k.toLowerCase())
 });
 function key(e){
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
  if(e.target!==canvas&&e.target!==document.body&&e.target?.id!=='content')return;
  if(mac.track){menuKey(e);return}
  if(e.key==='m'||e.key==='M'){e.preventDefault();startSound();if(!mac.modal)mac.openMenusByKey();return}
  if(e.key.startsWith('Arrow')||e.key==='Shift'){held.add(e.key);if(e.key!=='Shift')e.preventDefault();return}
  // Space is the mouse button: held down, it drags.
  if(e.key===' '){e.preventDefault();startSound();if(!e.repeat&&!space){space=true;down()}return}
  if(postKey(e.key,e.repeat,e.shiftKey))e.preventDefault()
 }
 function keyUp(e){held.delete(e.key);if(e.key===' '&&space){space=false;up()}}
 function startSound(){
  if(!soundOn)return;
  try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume()}catch{}
 }
 function menuKey(e){
  const k={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Enter:'choose',' ':'choose',Escape:'cancel',m:'cancel',M:'cancel'}[e.key];
  if(!k)return;
  e.preventDefault();held.clear();if(!e.repeat)mac.menuKey(k)
 }
 if(soundBtn)soundBtn.onclick=()=>{soundOn=!soundOn;soundBtn.textContent=soundOn?'Speaker on':'Speaker off';soundBtn.setAttribute('aria-pressed',String(soundOn));if(!soundOn&&audio){audio.close();audio=null}else startSound()};
 q('.macRestart').onclick=()=>{startSound();boot();canvas.focus({preventScroll:true})};
 const blur=()=>{held.clear();if(space){space=false;up()}};
 document.addEventListener('keydown',key);document.addEventListener('keyup',keyUp);window.addEventListener('blur',blur);
 boot();
 return ()=>{cancelAnimationFrame(frame);audio?.close();document.removeEventListener('keydown',key);document.removeEventListener('keyup',keyUp);window.removeEventListener('blur',blur)}
}
export const NIBBLE_MAC=Object.keys(PROGRAMS);
