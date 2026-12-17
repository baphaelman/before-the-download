import {loadMac,MacApplication} from './mac.js';

const center=([t,l,b,r])=>[(l+r)/2,(t+b)/2];
const inRect=([x,y],[t,l,b,r],pad=0)=>x>=l-pad&&x<r+pad&&y>=t-pad&&y<b+pad;
const element=(tag,className,text)=>{
 const el=document.createElement(tag);
 if(className)el.className=className;
 if(text)el.textContent=text;
 return el
};
const button=(title,fn)=>{
 const el=element('button','',title);
 el.type='button';el.onclick=fn;
 return el
};
const letterStyle=face=>(face&1?'700 ':'500 ')+'12px Arial, sans-serif';
function tile(pattern){
 const c=element('canvas');c.width=c.height=8;
 const ctx=c.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,8,8);ctx.fillStyle='black';
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(pattern[y]&(128>>x))ctx.fillRect(x,y,1,1);
 return c
}

// QuickDraw calls made by the original. Text metrics and oval outlines
// are approximations. All patterns and geometry come from guest memory.
function screen(canvas){
 const ctx=canvas.getContext('2d',{alpha:false});
 const patterns=new Map();
 function ink(pat){
  const key=pat.join(',');
  if(!patterns.has(key))patterns.set(key,ctx.createPattern(tile(pat),'repeat'));
  return patterns.get(key)
 }
 function width(text,face){
  ctx.font=letterStyle(face);return Math.round(ctx.measureText(text).width)
 }
 function paint(ops){
  for(const op of ops){
   if(op.type==='text'){
    ctx.font=letterStyle(op.face);ctx.fillStyle='#000';ctx.fillText(op.text,op.x,op.y);
    if(op.face&4)ctx.fillRect(op.x,op.y+1,width(op.text,op.face),1);
    continue
   }
   const [t,l,b,r]=op.rect,w=r-l,h=b-t;
   if(w<=0||h<=0)continue;
   if(op.type==='erase'||op.type==='fill'){
    ctx.fillStyle=op.type==='erase'?'#fff':ink(op.pat);ctx.fillRect(l,t,w,h);
    continue
   }
   const offset=(op.size||0)*.5;
   ctx.beginPath();
   if(op.type==='round')ctx.roundRect(l+offset,t+offset,w-offset*2,h-offset*2,7);
   else if(op.type==='frame')ctx.rect(l+offset,t+offset,w-offset*2,h-offset*2);
   else ctx.ellipse(l+w*.5,t+h*.5,Math.max(0,w*.5-offset),Math.max(0,h*.5-offset),0,0,Math.PI*2);
   if(op.type==='oval'){ctx.fillStyle=ink(op.pat);ctx.fill()}
   else{ctx.lineWidth=op.size;ctx.strokeStyle=ink(op.pat);ctx.stroke()}
  }
  ops.length=0
 }
 return {paint,width}
}

export function playMasterGuess(host,bytes){
 let active=true,release;
 host.innerHTML='<div class="macGuess mgrBoot" role="status">Checking the preserved Macintosh file…</div>';
 loadMac(bytes).then(resources=>{
  if(active)release=mount(host,resources)
 }).catch(()=>{
  if(active)host.textContent='The Macintosh file could not be verified or opened.'
 });
 return {dispose(){
  active=false;release?.();host.replaceChildren()
 }}
}
function mount(host,resources){
 const root=element('section','macGuess');
 root.setAttribute('aria-label','MasterGuess, Macintosh application');
 root.innerHTML=`<div class="mgrDesk">
  <div class="mgrBar" aria-label="Application menus"></div>
  <div class="mgrWindow">
   <div class="mgrTitle"><strong></strong></div>
   <div class="mgrView">
    <canvas tabindex="0" role="application" aria-label="MasterGuess board. Use patterns 1 to 8, left and right to select a hole and Return to check." class="mgrCanvas"></canvas>
    <span class="mgrCursor" hidden></span><span class="mgrDrag" hidden></span>
    <div class="mgrPopup" hidden role="dialog" aria-label="Macintosh dialog"></div>
    <div class="mgrClosed" hidden></div>
   </div>
  </div>
 </div>
 <p class="mgrPrompt" role="status"></p>
 <div class="mgrKeys" role="group" aria-label="Peg patterns"></div>
 <div class="mgrActions"><button type="button" class="mgrNew secondary">New game</button>
  <div><button type="button" aria-label="Previous hole" class="mgrPrev secondary">←</button><button type="button" aria-label="Next hole" class="mgrNext secondary">→</button></div>
  <button type="button" class="mgrSend cta">OK</button>
 </div>
 <p class="note mgrInfo">Original Macintosh program in a simulated window. Drag a peg or tap a pattern. Use 1–8, the arrow keys and Return. The Game menu changes who guesses.</p>
 <details><summary>Read board as text</summary><pre></pre></details>`;
 host.replaceChildren(root);
 const q=s=>root.querySelector(s),canvas=q('.mgrCanvas'),display=screen(canvas);
 const cursor=q('.mgrCursor'),ghost=q('.mgrDrag'),popup=q('.mgrPopup'),bar=q('.mgrBar');
 const prompt=q('.mgrPrompt'),closed=q('.mgrClosed'),tray=q('.mgrKeys');
 const send=q('.mgrSend'),fresh=q('.mgrNew'),prev=q('.mgrPrev'),next=q('.mgrNext');
 let machine,index=0,menu=null,drag=null,timer,frame,failed=false,started=0,spent=0,lastText='';
 let lastDialog=null,turnSlot=0,modeChoice='';
 const buttons=[],triggers=[];
 const focus=()=>canvas.focus({preventScroll:true});
 const centerHole=()=>center(machine.info.slots[index]);
 const writable=()=>!machine.finished&&!machine.block&&machine.waiting&&!machine.info.solo&&!machine.info.over;
 const patterns=Array.from({length:8},(_,i)=>resources.get('PAT '+(201+i)));
 function sample(i){
  const c=element('canvas');c.width=c.height=24;
  const ctx=c.getContext('2d');ctx.fillStyle=ctx.createPattern(tile(patterns[i]),'repeat');
  ctx.fillRect(0,0,24,24);return c
 }
 function notify(message){
  if(prompt.textContent!==message)prompt.textContent=message
 }
 function clearMenu(){
  if(!menu)return;
  menu.trigger.setAttribute('aria-expanded','false');menu.panel.remove();menu=null
 }
 function dispatch(event){
  if(machine.finished||failed||machine.block)return;
  try{
   machine.run(event,55000);
   display.paint(machine.ops);
   if(!machine.waiting&&!machine.finished&&!machine.block){
    spent+=55000;
    if(spent>60000000)throw Error('Computer time limit');
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;dispatch()});
    notify('The Macintosh is thinking…');
    return
   }
   spent=0;refresh()
  }catch{
   failed=true;clearMenu();popup.hidden=true;
   notify('The program stopped on an unsupported operation. Restart to open a fresh copy.');
   fresh.textContent='Restart';fresh.disabled=false
  }
 }
 function choose(id,n){
  clearMenu();
  if(machine.finished||failed)return;
  if(id===4){
   index=0;
   modeChoice=n<=3?machine.menus.find(m=>m.id===id).items[n-1].title:''
  }
  focus();dispatch({what:1,menu:id*65536+n});
  if(id===2)dispatch({what:0})
 }
 function toggleMenu(m,trigger){
  const was=menu?.trigger===trigger;
  clearMenu();
  if(was||machine.block||machine.finished)return;
  const panel=element('div','mgrMenu');panel.setAttribute('role','group');
  panel.setAttribute('aria-label',trigger.textContent);
  for(const [i,item] of m.items.entries()){
   if(item.title==='-')continue;
   const pick=button(item.title,()=>choose(m.id,i+1));
   if(item.checked)pick.classList.add('checked');
   panel.append(pick)
  }
  bar.append(panel);menu={panel,trigger};trigger.setAttribute('aria-expanded','true');
  panel.style.left=Math.max(0,Math.min(trigger.offsetLeft,bar.clientWidth-panel.offsetWidth))+'px';
  panel.querySelector('button')?.focus({preventScroll:true})
 }
 function menus(){
  clearMenu();triggers.length=0;bar.replaceChildren();
  for(const m of machine.menus){
   const b=button(m.id===1?'About':m.caption,()=>toggleMenu(m,b));
   b.setAttribute('aria-expanded','false');b.disabled=!!m.disabled;
   triggers.push(b);bar.append(b)
  }
 }
 function answer(id){
  if(!machine.block)return;
  machine.answer(id);dispatch()
 }
 function modal(){
  const d=machine.dialog;
  if(d===lastDialog){
   if(d)for(const b of popup.querySelectorAll('button')){
    const item=d.items[Number(b.dataset.item)-1];
    b.textContent=item.title;b.disabled=item.disabled
   }
   return
  }
  lastDialog=d;popup.hidden=!d;
  if(!d){popup.replaceChildren();focus();return}
  const message=d.items.find(i=>i.kind===136);
  const desc=element('p','',message?.title||'');
  const controls=element('div','mgrReply');
  popup.classList.toggle('mgrScore',d.id===256);
  for(const item of d.items.filter(i=>i.kind===4)){
   const b=button(item.title,()=>answer(item.id));
   b.disabled=item.disabled;b.dataset.item=String(item.id);
   controls.append(b)
  }
  popup.replaceChildren(desc,controls);
  controls.querySelector('button:not(:disabled)')?.focus({preventScroll:true})
 }
 function refresh(){
  if(machine.finished){
   clearMenu();closed.hidden=false;popup.hidden=true;cursor.hidden=true;
   const launch=button('Open MasterGuess',boot);
   closed.replaceChildren(launch);fresh.textContent='Restart';
   for(const b of [...buttons,...triggers,send,prev,next])b.disabled=true;
   notify('The original program quit. Open it again to start fresh.');
   launch.focus({preventScroll:true});return
  }
  const info=machine.info;
  if(q('.mgrTitle strong').textContent!==machine.title)q('.mgrTitle strong').textContent=machine.title;
  if(turnSlot!==info.row){index=0;turnSlot=info.row}
  const active=writable();
  cursor.hidden=!active;send.disabled=prev.disabled=next.disabled=!active;fresh.disabled=!!machine.block;
  for(const b of buttons)b.disabled=!active;
  for(const [i,b]of triggers.entries())b.disabled=machine.block!==null||!!machine.menus[i]?.disabled;
  if(active){
   const [x,y]=centerHole();cursor.style.left=x/machine.size.width*100+'%';
   cursor.style.top=y/machine.size.height*100+'%'
  }
  const lines=info.turns.slice(0,12).flatMap((t,i)=>t.pegs.some(Boolean)?
   ['Row '+(i+1)+'   '+t.pegs.map(k=>k||'·').join(' ')+'   '+t.black+' black, '+t.white+' white']:[]);
  if(info.over||!info.human&&!info.solo)lines.unshift('Code   '+info.turns[12].pegs.map(k=>k||'·').join(' '));
  const board=lines.join('\n')||'No guesses yet.';
  if(active){
   const placed=info.turns[info.row-1].pegs;
   const label='MasterGuess. Hole '+(index+1)+' of 5. Row '+placed.map(n=>n||'blank').join(', ')+'. Press 1 to 8, arrows to choose a hole and Return to check.';
   if(canvas.getAttribute('aria-label')!==label)canvas.setAttribute('aria-label',label)
  }
  if(board!==lastText){q('pre').textContent=board;lastText=board}
  const previous=info.turns[info.row-2];
  const message=modeChoice?modeChoice+' is selected for the next round. Choose New game to start it now.':info.over?'Game over. Choose New game to play again.':
   info.solo?'The program is playing both sides. Choose Human guessing in Game, then New game, to take a turn.':
   !info.human&&info.row===13?'Choose a secret code with five patterns. Repeats are allowed. Press OK to let the Mac guess.':
   !info.human?'Score the Mac’s guess. Black means the right peg and place. White means the right peg in another place.':
   previous?'Row '+(info.row-1)+' scored '+previous.black+' black and '+previous.white+' white. Black means the right place. White means a match in another place.':
   'Guess the five hidden patterns. A pattern can repeat. Tap five choices below, then press OK.';
  notify(message);
  modal()
 }
 function gesture(a,b=a){
  clearMenu();modeChoice='';focus();dispatch({what:1,start:a,end:b})
 }
 function selectSlot(i){
  if(!writable())return;
  index=(i+5)%5;refresh();focus()
 }
 function place(start,target=index){
  if(!writable())return;
  const dest=machine.info.slots[target];
  gesture(start,center(dest));
  if(writable()){
   const row=machine.info.turns[machine.info.row-1].pegs;
   const k=Array.from({length:5},(_,i)=>(target+1+i)%5).find(n=>!row[n]);
   selectSlot(k??(target+1))
  }
 }
 function put(i){if(writable())place(center(machine.info.pegs[i]))}
 function submit(){if(writable())gesture(center(machine.info.submit))}
 function boot(){
  cancelAnimationFrame(frame);frame=0;failed=false;spent=0;index=0;turnSlot=0;modeChoice='';
  machine=new MacApplication(resources,crypto.getRandomValues(new Uint32Array(1))[0],display.width);
  started=performance.now();
  machine.run();
  canvas.width=machine.size.width;canvas.height=machine.size.height;
  display.paint(machine.ops);
  closed.hidden=true;fresh.textContent='New game';menus();refresh()
 }
 for(let i=0;i<8;i++){
  const b=button(null,()=>put(i));
  const name=['solid black','checkerboard','dark dots','light dots','descending stripes','ascending stripes','grid','vertical bars'][i];
  b.setAttribute('aria-label','Pattern '+(i+1)+', '+name);
  b.append(sample(i),element('span','',String(i+1)));tray.append(b);buttons.push(b)
 }
 send.onclick=submit;fresh.onclick=()=>{if(machine.finished||failed)boot();else choose(4,5)};
 prev.onclick=()=>selectSlot(index-1);next.onclick=()=>selectSlot(index+1);
 function localPoint(e){
  const rect=canvas.getBoundingClientRect();
  return [Math.round((e.clientX-rect.left)*canvas.width/rect.width),Math.round((e.clientY-rect.top)*canvas.height/rect.height)]
 }
 canvas.onpointerdown=e=>{
  if(!writable()||e.button!==0)return;
  clearMenu();focus();canvas.setPointerCapture(e.pointerId);
  const start=localPoint(e),peg=machine.info.pegs.findIndex(r=>inRect(start,r,3));
  drag={start,peg,id:e.pointerId};
  if(peg!==-1)ghost.replaceChildren(sample(peg))
 };
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||drag.peg<0)return;
  const [x,y]=localPoint(e);
  ghost.hidden=false;ghost.style.left=x/canvas.width*100+'%';ghost.style.top=y/canvas.height*100+'%'
 };
 canvas.onpointercancel=()=>{drag=null;ghost.hidden=true};
 canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const {start,peg}=drag,end=localPoint(e);drag=null;ghost.hidden=true;
  const info=machine.info;
  const slot=info.slots.findIndex(r=>inRect(end,r,2));
  if(peg>=0)place(center(info.pegs[peg]),slot<0?index:slot);
  else if(slot>=0&&Math.hypot(start[0]-end[0],start[1]-end[1])<5)selectSlot(slot);
  else gesture(start,end)
 };
 function key(e){
  if(e.metaKey||e.altKey||e.ctrlKey||e.isComposing||e.defaultPrevented||document.querySelector('dialog[open]'))return;
  if(menu){
   if(e.key==='Escape'){e.preventDefault();menu.trigger.focus({preventScroll:true});clearMenu()}
   if(e.key==='ArrowUp'||e.key==='ArrowDown'){
    e.preventDefault();
    const items=Array.from(menu.panel.querySelectorAll('button')),i=items.indexOf(document.activeElement);
    items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus({preventScroll:true})
   }
   return
  }
  if(machine.finished||failed||machine.block)return;
  if(e.target!==canvas&&e.target!==document.body&&e.target?.id!=='content')return;
  const digit=/^[1-8]$/.test(e.key)?Number(e.key):/^(Digit|Numpad)[1-8]$/.test(e.code)?Number(e.code.slice(-1)):0;
  if(digit)put(digit-1);
  else if(e.key==='Enter')submit();
  else if(e.key==='ArrowLeft'||e.key==='Backspace')selectSlot(index-1);
  else if(e.key==='ArrowRight')selectSlot(index+1);
  else return;
  e.preventDefault()
 }
 function outside(e){if(menu&&!bar.contains(e.target))clearMenu()}
 bar.onfocusout=e=>{if(menu&&!bar.contains(e.relatedTarget))clearMenu()};
 document.addEventListener('pointerdown',outside);
 document.addEventListener('keydown',key);
 boot();
 let due=0;
 timer=setInterval(()=>{
  if(document.hidden||failed||menu||machine.block||!machine.waiting||machine.finished||document.querySelector('dialog[open]'))return;
  const now=performance.now();
  if(now<due)return;
  machine.ticks=1+Math.floor((now-started)*.06);
  due=now+(machine.info.solo?700:130);
  dispatch({what:0})
 },65);
 return ()=>{
  clearInterval(timer);cancelAnimationFrame(frame);
  document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside)
 }
}
