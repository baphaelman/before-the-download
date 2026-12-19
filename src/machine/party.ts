import {escape as esc,download} from '../settings';
import {icon} from '../icons';
import {detokenize} from '../interpreter/index.js';
import {rebased} from '../magazine/index';
import {Apple,hz,makeDisk,type Parts,type DiskFile} from './computer';
import {font} from './display';
import {partyLine} from './link';
import {touchPanel,touchScreen,wireTouch} from '../museum/touch-keys';

// Tele-Psych needs two Apples: the friend's runs the printed program, the
// guest's only shows a terminal. Both run here, joined by the slot 2 stand-in
// in link.ts. The visitor types straight onto either screen. Tab switches.
const sides=[
 {key:'guest',name:'The guest’s Apple',role:'Terminal · our stand-in for the Micromodem II firmware'},
 {key:'friend',name:'The friend’s Apple',role:'Tele-Psych, as printed'}
] as const;
const codes:Record<string,number>={Enter:13,Backspace:8,ArrowLeft:8,ArrowRight:21,Escape:27};

// The friend's program lines that tell us what the visitor is looking at.
function hint(side:number,line:number,greeted:boolean){
 if(!greeted)return 'The friend’s Apple is sending Tele-Psych’s opening message to the guest’s screen at 300 baud, about 30 characters a second.';
 const replying=line>=110&&line<=170||line>=520&&line<=610;
 if(side===0)return replying?'The guest waits. While the friend types, dots trickle onto this screen after I’M THINKING.':
  'You are the guest. Ask the computer anything, end with * and press Return. Tab or a tap switches to the friend’s Apple.';
 if(replying)return 'Type the answer. Now and then a dot goes to the guest. Type * to send the whole reply at once.';
 return 'You are the friend. At AGAIN?, Y starts a typed reply, .1 to .7 sends a stock reply, NAME sets the guest’s name. Ctrl+X clears the line.'
}

// Tele-Psych is all typing. On a touch screen a tap on either screen, or the
// Keyboard button, opens the phone keyboard; the key buttons never do.
export function mountParty(root:HTMLElement,r:any,files:DiskFile[],parts:Parts,focus:boolean){
 const phone=touchPanel(r.id),touch=touchScreen();
 root.innerHTML=`<section class="machine party" aria-label="Two Apple II computers">
 <div class="partyScreens">${sides.map((s,i)=>`<figure class="partySide" data-side="${i}">
  <figcaption><strong>${s.name}</strong><span>${s.role}</span></figcaption>
  <div class="monitorText"><div class="appleDisplay">
   <canvas width="280" height="192" role="img" aria-label="${s.name}" aria-describedby="partyText${i}"></canvas>
   <input class="screenKeys" aria-label="Type on ${s.name.replace('The ','the ')}" aria-describedby="keyMode" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="enter">
   <div class="startDrive" role="status">Starting two Apple IIs…</div>
  </div></div></figure>`).join('')}</div>
 <div class="machineStatus"><span class="driveStatus" role="status"></span><span class="partyTab">Tab switches screens</span></div>
 <p id="keyMode" class="controlsHelp" role="status"></p>
 ${phone||`<div class="guestKeys"><span class="typeHere">Type on either screen</span>
 ${[['Return','Return'],['⌫','Backspace'],['Ctrl+X','Clear line']].map(([k,l])=>`<button type="button" class="secondary" data-key="${k}" aria-label="${l}">${k}</button>`).join('')}</div>`}
 <div class="drawActions"><button class="secondary" id="freeze">Pause</button>
 <button class="secondary" id="runAgain">${icon('reset')} Restart</button></div>
 <p class="note">The two computers talk through virtual modem cards in slot 2, at the original 300 baud. Both run here, without placing a call. Hayes’s own modem firmware isn’t ours to share, so a stand-in of ours does its job: it starts with the call already connected and the guest’s Apple in terminal mode, where the article’s setup leaves them.</p>
 <details class="transcript"><summary>Read screens as text</summary>${sides.map((s,i)=>`<p>${s.name}</p><pre id="partyText${i}"></pre>`).join('')}</details>
 <div class="afterScreen"><button class="quiet" id="listing">Save readable listing ${icon('down')}</button></div>
 </section>`;
 const q=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const figures=[...root.querySelectorAll<HTMLElement>('.partySide')];
 const canvases=figures.map(f=>f.querySelector('canvas')!),inputs=figures.map(f=>f.querySelector('input')!);
 const curtains=figures.map(f=>f.querySelector<HTMLElement>('.startDrive')!);
 const images=canvases.map(c=>c.getContext('2d')!.createImageData(280,192));
 const texts=[0,1].map(i=>q('#partyText'+i)),status=q('.driveStatus'),help=q('#keyMode'),freeze=q<HTMLButtonElement>('#freeze');
 let ends:[Apple,Apple],queues:number[][]=[[],[]],next=[0,0],active=0,raf=0,last=0;
 let paused=false,starting=true,typed=false,greeted=false,gone=false,shown=['',''],tip='';
 const program=files.find(f=>f.name==='TELE.PSYCH'&&f.type===2);
 if(!program)throw Error('No matching startup file.');
 function start(){
  // The friend's disk boots DOS 3.3 and runs TELE.PSYCH. The guest's Apple
  // has no disk card, so it starts in Applesoft and waits for IN#2.
  const friend=new Apple(parts,makeDisk(parts,files,'TELE.PSYCH'));
  const guest=new Apple(parts,[]);guest.ram.fill(0,0xc600,0xc700);
  partyLine(friend,guest);
  ends=[guest,friend];queues=[[],[]];next=[0,0];starting=true;typed=false;greeted=false;paused=false;last=0;shown=['',''];
  freeze.textContent='Pause';for(const c of curtains)c.hidden=false;
  if(focus&&matchMedia('(pointer:fine)').matches)select(active)
 }
 function select(i:number,type=true){
  active=i;
  figures.forEach((f,j)=>f.classList.toggle('active',j===i));
  if(type)inputs[i].focus({preventScroll:true})
 }
 // On a touch screen, move the typing to the other screen only if the phone keyboard is already open.
 const keep=()=>!touch||inputs.includes(document.activeElement as HTMLInputElement)
 function send(i:number,text:string){
  if(starting||gone)return;
  if(paused)pause();
  for(const ch of text.slice(0,512).replace(/\r\n|\n/g,'\r').toUpperCase()){
   const n=ch.charCodeAt(0);
   if(n>0&&n<128&&queues[i].length<512)queues[i].push(n)
  }
 }
 function key(i:number,k:string){
  const n=k==='Return'?13:k==='⌫'?8:k==='Ctrl+X'?24:-1;
  if(n>0)send(i,String.fromCharCode(n))
 }
 inputs.forEach((input,i)=>{
  input.onfocus=()=>{if(active!==i)select(i);else figures[i].classList.add('active')};
  input.onkeydown=e=>{
   if(e.isComposing||e.metaKey||e.altKey)return;
   if(e.key==='Tab'&&!e.shiftKey&&!e.ctrlKey){e.preventDefault();select(1-i);return}
   if(e.ctrlKey){if(e.key.toLowerCase()==='x'){e.preventDefault();key(i,'Ctrl+X')}return}
   const n=codes[e.key]??(e.key.length===1?e.key.charCodeAt(0):-1);
   if(n<0)return;
   e.preventDefault();send(i,String.fromCharCode(n))
  };
  const typedText=()=>{if(input.value){send(i,input.value);input.value=''}};
  input.oncompositionend=typedText;
  input.oninput=e=>{if(!(e as InputEvent).isComposing)typedText()};
  input.onbeforeinput=e=>{
   const type=(e as InputEvent).inputType;
   if(type==='deleteContentBackward'||type==='insertLineBreak'){e.preventDefault();key(i,type==='insertLineBreak'?'Return':'⌫')}
  };
  input.onpaste=e=>{e.preventDefault();send(i,e.clipboardData?.getData('text/plain')??'')}
 });
 for(const b of root.querySelectorAll<HTMLButtonElement>('button[data-key]'))
  b.onclick=()=>{
   const k=b.dataset.key!;
   if(k==='Tab'){select(1-active,keep());return}
   key(active,k);if(keep())inputs[active].focus({preventScroll:true})
  };
 wireTouch(root.querySelector('.machine')!,r.id,()=>inputs[active]);
 function pause(){
  paused=!paused;freeze.textContent=paused?'Resume':'Pause';last=0
 }
 freeze.onclick=()=>{pause();if(keep())inputs[active].focus({preventScroll:true})};
 q<HTMLButtonElement>('#runAgain').onclick=()=>{start();select(active,keep())};
 q<HTMLButtonElement>('#listing').onclick=()=>download('tele-psych.txt',
  new TextEncoder().encode(files.filter(f=>f.type===2).map(f=>f.name+'\n'+detokenize(rebased(f.data))).join('\n\n')+'\n'),'text/plain');
 // A key goes on the latch once the previous one has been read.
 function run(cycles:number){
  const [guest,friend]=ends,end=friend.cycles+cycles;
  while(friend.cycles<end){
   ends.forEach((m,i)=>{
    if(queues[i].length&&m.key<128&&m.cycles>=next[i]){m.press(queues[i].shift()!);next[i]=m.cycles+14000}
   });
   guest.step(4000);friend.step(4000)
  }
 }
 function boot(){
  // Fast-forward the disk boot and the setup the article leaves to the guest:
  // IN#2 at the Applesoft prompt. Show the screens as the program starts.
  const until=performance.now()+13,[guest,friend]=ends;
  do{
   run(12000);
   const pc=guest.cpu.getPC();
   if(!typed&&pc>=0xfd1b&&pc<=0xfd24){typed=true;queues[0].push(...[...'IN#2\r'].map(c=>c.charCodeAt(0)))}
   if(typed&&pc>=0xc21e&&pc<=0xc239&&friend.line>=50||friend.cycles>hz*40){
    starting=false;for(const c of curtains)c.hidden=true;draw();return
   }
  }while(performance.now()<until)
 }
 function draw(){
  ends.forEach((m,i)=>{
   m.draw(images[i].data,font);canvases[i].getContext('2d')!.putImageData(images[i],0,0);
   const text=m.display();
   if(text!==shown[i]){texts[i].textContent=text;shown[i]=text}
  });
  // The opening message has gone once the program first asks AGAIN?
  greeted||=!starting&&ends[1].line>=290&&ends[1].line<=340;
  const words=hint(active,ends[1].line,greeted&&!starting);
  if(words!==tip){help.textContent=words;tip=words}
 }
 function loop(now:number){
  if(gone)return;
  raf=requestAnimationFrame(loop);
  const stopped=document.hidden||!!document.querySelector('dialog[open]')||paused;
  const dt=last?Math.min(now-last,70):16;
  last=stopped?0:now;
  const label=paused?'Paused':starting?'Reading disk':'Typing on '+(active?'the friend’s':'the guest’s')+' Apple';
  if(status.textContent!==label)status.textContent=label;
  if(stopped)return;
  if(starting){boot();return}
  run(Math.round(dt*hz/1000));draw()
 }
 figures[0].classList.add('active');
 start();
 raf=requestAnimationFrame(loop);
 return {dispose(){gone=true;cancelAnimationFrame(raf)}}
}
