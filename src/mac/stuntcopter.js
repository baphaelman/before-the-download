import {Macintosh,SCREEN} from './toolbox.js';
import './windows.js';
import './managers.js';
import './sound.js';
import {RATE} from './sound.js';
import {browserFont,fromMac} from './screen.js';
import {verifiedFork} from './files.js';
// StuntCopter 1.2 by Duane Blehm (1986). The game's own 68000 code runs
// in the small Macintosh environment: it draws every picture, reads the
// pointer, plays its four-tone sounds and keeps score. This page supplies
// the screen, the pointer, the keyboard, the menu bar and the speaker.
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const TOP=20,ROWS=SCREEN.height-TOP;
export function playStuntCopter(host,bytes){
 let alive=true,stop=()=>{};
 host.replaceChildren(el('p','macStatus','Checking the preserved edition…'));
 const start=data=>verifiedFork('stuntcopter',data).then(fork=>{if(alive)stop=mount(host,fork)}).catch(e=>{if(alive)host.replaceChildren(el('p','macStatus',e.message))});
 if(bytes)start(bytes);
 else{
  const box=el('div','macOwnFile');
  box.innerHTML='<p>This page does not include the program file yet. If you have StuntCopter 1.2 (its 28,607-byte resource fork, MacBinary or raw), open it here. Nothing leaves your computer.</p><label class="load">Open a file on this device<input type="file" accept=".bin,.rsrc,application/octet-stream"></label>';
  box.querySelector('input').onchange=async e=>{const f=e.target.files[0];if(f)start(new Uint8Array(await f.arrayBuffer()))};
  host.replaceChildren(box)
 }
 return {dispose(){alive=false;stop();host.replaceChildren()}}
}
function mount(host,fork){
 const root=el('section','macRun macGame');
 root.setAttribute('aria-label','StuntCopter, original Macintosh program');
 root.innerHTML=`<div class="macFrame"><div class="macBar" role="menubar" aria-label="StuntCopter menus"></div>
  <div class="macView"><canvas class="macScreen" tabindex="0" aria-label="StuntCopter screen. Arrow keys move the pointer, Space clicks, Backspace pauses."></canvas><span class="macPointer" hidden></span></div></div>
 <p class="macStatus" role="status" aria-live="polite"></p>
 <div class="macButtons macOnScreen"><span class="macLabel" id="stuntTargets">Buttons on the Mac screen</span><span class="macTargets" role="group" aria-labelledby="stuntTargets"></span></div>
 <div class="macButtons">
  <button type="button" class="secondary macSound" aria-pressed="true">Speaker on</button>
  <button type="button" class="secondary macRestart">Restart</button>
 </div>
 <p class="note macInfo">Keys: the arrow keys move the pointer (hold Shift to move faster), Space clicks, and Backspace pauses, as the game’s own help says. A mouse or finger on the screen works as the Macintosh mouse. The buttons above click the game’s own on-screen buttons for you.</p>
 <p class="note">The original 68000 code of StuntCopter 1.2 runs in a small simulated Macintosh with no Apple ROM or System file. The game paces itself on the Mac’s 60 ticks a second; a 1986 Mac may have drawn some moments more slowly. Window frames, buttons, the pointer and letter shapes are approximations, since the System file and Chicago font are not included. Sound comes from the game’s own waveforms, played through a simulated Sound Driver.</p>`;
 host.replaceChildren(root);
 const q=s=>root.querySelector(s),canvas=q('canvas'),bar=q('.macBar'),status=q('.macStatus'),pointer=q('.macPointer');
 const targets=q('.macTargets'),soundBtn=q('.macSound');
 canvas.width=SCREEN.width;canvas.height=ROWS;
 const ctx=canvas.getContext('2d',{alpha:false}),image=ctx.createImageData(SCREEN.width,ROWS),px=new Uint32Array(image.data.buffer);
 const font=browserFont();
 let mac,frame=0,began=0,offset=0,hiddenAt=0,menu=null,audio=null,soundOn=true,next=0,held=new Set(),lastTargets=null;
 const say=s=>{if(status.textContent!==s)status.textContent=s};
 function paint(){
  const ram=mac.ram;let i=0;
  for(let y=TOP;y<SCREEN.height;y++){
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
  if(mac.menuChanged){mac.menuChanged=false;menus()}
  refresh();
  if(mac.finished){say('StuntCopter has quit. On a 1986 Macintosh you would be back at the Finder. Choose Restart to play again.');return}
  frame=requestAnimationFrame(tick)
 }
 function refresh(){
  const [h,v]=mac.mouse;
  const show=mac.cursorLevel>=0;
  pointer.hidden=!show;
  if(show){pointer.style.left=h/SCREEN.width*100+'%';pointer.style.top=(v-TOP)/ROWS*100+'%'}
  // Buttons the program shows on screen right now.
  const front=mac.frontWindow(),list=[];
  if(front){
   const info=mac.winInfo(front);
   for(const ch of mac.controls(front)){
    const c=mac.control(ch);
    if(mac.ram[c+16]&&mac.ram[c+17]!==255){const [t,l,b,r]=mac.qd.rect(c+8);list.push([fromMac(mac.str(c+40)),(l+r)/2+info.content[1],(t+b)/2+info.content[0]])}
   }
  }
  const key=list.map(x=>x.join(',')).join('|');
  if(key!==lastTargets){
   lastTargets=key;
   targets.replaceChildren(...(list.length?[]:[el('span','macNone','None right now')]),...list.map(([title,x,y])=>{const b=el('button','secondary',title);b.type='button';b.onclick=()=>{startSound();click([x,y]);canvas.focus({preventScroll:true})};return b}))
  }
  const modal=!!mac.modal;
  if(!modal&&!list.length)say(mac.cursorLevel<0?'Fly over the hay wagon and click (or press Space) to make the stuntman jump. Backspace pauses.':'StuntCopter is running.');
  else if(modal)say('A StuntCopter dialog is open. Press Return or choose one of its buttons.');
  else say('Choose a button on the StuntCopter screen, or use the menus above it.')
 }
 function click(at=mac.mouse){
  mac.mouse=at;
  mac.post({what:1,where:at,modifiers:0});mac.post({what:2,where:at,modifiers:0x80})
 }
 // Pointer from the mouse or a finger on the screen.
 const local=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(511,Math.round((e.clientX-r.left)*SCREEN.width/r.width))),Math.max(TOP,Math.min(341,TOP+Math.round((e.clientY-r.top)*ROWS/r.height)))]};
 canvas.onpointermove=e=>{mac.mouse=local(e)};
 canvas.onpointerdown=e=>{if(e.button)return;closeMenu();canvas.focus({preventScroll:true});mac.mouse=local(e);mac.button=true;mac.post({what:1,where:mac.mouse,modifiers:0});canvas.setPointerCapture(e.pointerId);startSound()};
 canvas.onpointerup=e=>{if(!mac.button)return;mac.mouse=local(e);mac.button=false;mac.post({what:2,where:mac.mouse,modifiers:0x80})};
 canvas.onpointercancel=()=>{mac.button=false};
 function movePointer(){
  if(!held.size)return;
  const step=held.has('Shift')?9:4;
  let [h,v]=mac.mouse;
  if(held.has('ArrowLeft'))h-=step;if(held.has('ArrowRight'))h+=step;
  if(held.has('ArrowUp'))v-=step;if(held.has('ArrowDown'))v+=step;
  mac.mouse=[Math.max(0,Math.min(511,h)),Math.max(TOP,Math.min(341,v))]
 }
 const keyCodes={Backspace:[8,0x33],Enter:[13,0x24],Tab:[9,0x30],Escape:[27,0x35]};
 function key(e){
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
  if(menu){menuKey(e);return}
  if(e.target!==canvas&&e.target!==document.body&&e.target?.id!=='content')return;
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
 // The program's menus, rebuilt whenever it changes them.
 function closeMenu(){if(!menu)return;menu.trigger.setAttribute('aria-expanded','false');menu.panel.remove();menu=null}
 function menus(){
  closeMenu();bar.replaceChildren();
  for(const h of mac.menuBar){
   const m=mac.menuInfo(h),title=m.title==='\x14'?'About':fromMac(m.title);
   const b=el('button','',title);b.type='button';b.setAttribute('aria-haspopup','true');b.setAttribute('aria-expanded','false');
   b.disabled=!m.enabled;b.onclick=()=>{startSound();openMenu(h,b)};bar.append(b)
  }
 }
 function openMenu(h,trigger){
  const was=menu?.trigger===trigger;closeMenu();if(was)return;
  const m=mac.menuInfo(h),panel=el('div','macMenu');panel.setAttribute('role','menu');
  for(const [i,item] of m.items.entries()){
   if(item.title==='-'){panel.append(el('hr'));continue}
   const b=el('button','',fromMac(item.title).trim());b.type='button';b.setAttribute('role','menuitem');
   if(item.mark)b.classList.add('checked');
   if(item.key)b.append(el('kbd','','⌘'+String.fromCharCode(item.key)));
   b.disabled=!item.enabled;
   b.onclick=()=>{closeMenu();mac.chooseMenu(m.id,i+1);canvas.focus({preventScroll:true})};
   panel.append(b)
  }
  bar.append(panel);panel.style.left=Math.max(0,Math.min(trigger.offsetLeft,bar.clientWidth-panel.offsetWidth))+'px';
  menu={panel,trigger};trigger.setAttribute('aria-expanded','true');
  panel.querySelector('button:not(:disabled)')?.focus({preventScroll:true})
 }
 function menuKey(e){
  if(e.key==='Escape'){e.preventDefault();const t=menu.trigger;closeMenu();t.focus({preventScroll:true});return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();const items=[...menu.panel.querySelectorAll('button:not(:disabled)')],i=items.indexOf(document.activeElement);
   items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus({preventScroll:true})
  }
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();const tops=[...bar.querySelectorAll(':scope>button:not(:disabled)')],i=tops.indexOf(menu.trigger);
   tops[(i+(e.key==='ArrowRight'?1:-1)+tops.length)%tops.length]?.click()
  }
 }
 const outside=e=>{if(menu&&!bar.contains(e.target))closeMenu()};
 soundBtn.onclick=()=>{soundOn=!soundOn;soundBtn.textContent=soundOn?'Speaker on':'Speaker off';soundBtn.setAttribute('aria-pressed',String(soundOn));if(!soundOn&&audio){audio.close();audio=null;next=0}else startSound()};
 q('.macRestart').onclick=()=>{closeMenu();startSound();boot();canvas.focus({preventScroll:true})};
 document.addEventListener('keydown',key);document.addEventListener('keyup',keyUp);document.addEventListener('pointerdown',outside);
 window.addEventListener('blur',()=>held.clear());
 boot();
 return ()=>{cancelAnimationFrame(frame);audio?.close();document.removeEventListener('keydown',key);document.removeEventListener('keyup',keyUp);document.removeEventListener('pointerdown',outside)}
}
