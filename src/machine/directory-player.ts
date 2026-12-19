import {Directory,DirectoryDisk} from './directory.js';
import {detokenize} from '../interpreter/index.js';
import type {DiskFile} from './computer';
import {download} from '../settings';
import {icon} from '../icons';
import {touchPanel,touchScreen,wireTouch} from '../museum/touch-keys';

// The suite expects a ProDOS volume and an 80-column text card. Its
// scratch records last only until this document reloads.
const disk=new DirectoryDisk();
const controls:Record<string,string>={'Ctrl I':'\t','Ctrl A':'\x01','Ctrl P':'\x10','←':'\b','→':'\x15','↑':'\x0b','↓':'\x0a',
  'Return':'\r','Esc':'\x1b','⌫':'\b'};
const labels:Record<string,string>={'←':'Left','→':'Right','↑':'Up','↓':'Down','⌫':'Backspace'};
const keyboard:Record<string,string>={ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Enter:'Return',Escape:'Esc',Backspace:'⌫'};
const buttons=(list:string[])=>list.map(k=>`<button type="button" class="secondary" data-key="${k}" aria-label="${labels[k]??k}">${k}</button>`).join('');
function guide(d:Directory){
  if(d.finished)return 'The suite has quit. Restart keeps the directory until you reload this page.';
  switch(d.current){
    case 'SYS.PARAMETERS':return 'Press Esc to accept the settings. Keep the disk as /TELE/ and the optional clock set to N.';
    case 'START1':return 'Tap 2 to open the directory or 1 to see the dialer. All modem output stays on screen.';
    case 'TEL':return d.line===90?'Press a key to see the dialer. This virtual modem cannot make a call.':
      'Left and right pick a letter. R reads its entries. Up and down select one. D displays the modem command. Q exits.';
    case 'PHONE':switch(d.line){
      case 80:return 'Choose an index from A to Z. For example, tap P to file a name under P.';
      case 230:return 'Tap 1 to add a fictional contact or 2 for a list. Tap 7 for the main menu. The ? key explains search modes.';
      case 420:return 'Enter a fictional name, such as Lee Park. Press Return.';
      case 430:case 2380:return 'Use a fictional seven-digit number such as 5550123. Press Return. Nothing is dialed.';
      case 440:case 930:case 1290:return 'Y confirms. N goes back. Esc cancels.';
      case 550:return 'Return adds another contact. Esc goes back. Tap 2 at the menu to see the list.';
      case 710:case 770:return 'Ctrl P prints the list. Choose Paper to see it. Esc returns to the menu.';
      case 850:case 990:case 1210:case 1340:return 'Ctrl I lets you choose a record by number. Esc returns to the menu.';
      case 910:case 1270:return 'Type the record number shown on the left and press Return.';
      case 2360:return 'N edits the name. T edits the telephone number. Esc cancels.';
    }
  }
  return d.mode==='line'?'Type your answer and press Return.':'Press one key to continue.'
}
export function playDirectory(r:any,files:DiskFile[],focus:boolean){
 const root=document.getElementById('panel')!;
 let guest=new Directory(files,disk),paper=false,error='';
 // A touch screen gets the Keyboard button and the suite's control keys instead.
 const phone=touchPanel(r.id),touch=touchScreen();
 root.innerHTML=`<section class="machine directory" aria-label="Apple II telephone directory">
 <div class="monitorText"><div class="appleDisplay">
  <pre id="console" style="font-size:2.01cqw;letter-spacing:0;text-align:left;padding-left:1.2cqw" aria-label="80-column display"></pre>
  <input id="line" class="screenKeys" aria-label="Type on the Apple II screen" aria-describedby="keyMode" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="enter">
  <pre id="paperOutput" tabindex="0" aria-label="Printout" hidden></pre>
 </div></div>
 <div class="machineStatus"><span class="driveStatus" role="status"></span><span id="modem" class="note" role="status"></span></div>
 <p id="keyMode" class="controlsHelp" role="status"></p>
 <div class="printerTools"><div class="tabs" role="group" aria-label="Display">
 <button id="monitor" aria-pressed="true">Screen</button><button id="paper" aria-pressed="false" disabled>Paper</button></div>
 <button id="paperZoom" class="quiet" disabled>Enlarge</button><button id="savePaper" class="quiet" disabled>Save printout ${icon('down')}</button></div>
 ${phone||`<div class="guestPad" role="group" aria-label="Program keys">${buttons(['←','↑','↓','→','Ctrl I','Ctrl A','Ctrl P'])}</div>`}
 <div class="guestKeys">${phone?'':`<label for="line" class="typeHere">Type on screen</label>
 ${buttons(['Return','Esc','⌫'])}`}<button class="secondary" id="runAgain">${icon('reset')} Restart</button></div>
 <p class="note diskNote">Use fictional contacts. Restart keeps the directory. Reloading clears it. Open Apple shortcuts use plain letters here. No calls are placed.</p>
 <details class="transcript"><summary>Read screen as text</summary><pre id="appleTextOut"></pre></details>
 <div class="afterScreen"><button class="quiet" id="listing">Save readable listing ${icon('down')}</button></div>
 </section>`;
 const get=(id:string)=>root.querySelector<HTMLElement>('#'+id)!;
 const button=(id:string)=>get(id) as HTMLButtonElement;
 const input=get('line') as HTMLInputElement,screen=get('console'),sheet=get('paperOutput');
 const refocus=()=>{if(!touch||document.activeElement===input)input.focus({preventScroll:true})};
 function paint(){
  const {text,inverse}=guest.cpu.screen();
  const nodes:Node[]=[];
  for(let i=0,end;i<text.length;i=end){
    end=i+1;
    while(end<text.length&&inverse[i]===inverse[end])end++;
    if(inverse[i]==='1'){
      const span=document.createElement('span');span.className='reverseInk';span.textContent=text.slice(i,end);nodes.push(span)
    }else nodes.push(document.createTextNode(text.slice(i,end)))
  }
  screen.replaceChildren(...nodes);
  get('appleTextOut').textContent=text.split('\n').map(line=>line.trimEnd()).join('\n').trimEnd();
  sheet.textContent=guest.paper;
  for(const name of ['paper','paperZoom','savePaper'])button(name).disabled=!guest.paper;
  get('keyMode').textContent=paper?'Choose Screen to return to the program.':error||guide(guest);
  const status=root.querySelector<HTMLElement>('.driveStatus')!;
  status.textContent=guest.finished?'Finished':guest.paper?'Printout ready':guest.current+' · 80 columns';
  const modem=get('modem');
  modem.title=guest.current==='TEL'?guest.modem:'';
  modem.textContent=guest.current==='TEL'&&guest.modem?'Virtual modem · '+guest.modem:'';
  input.readOnly=!!error||guest.finished||paper
 }
 function send(text:string){
  if(input.readOnly)return;
  try{guest.send(text)}catch(e){error=(e as Error).message+' Choose Restart to continue.'}
  paint()
 }
 function paperView(visible:boolean){
  paper=visible;
  button('monitor').setAttribute('aria-pressed',String(!visible));
  button('paper').setAttribute('aria-pressed',String(visible));
  sheet.hidden=!visible;input.hidden=screen.hidden=visible;
  paint();
  if(visible)sheet.focus({preventScroll:true});else refocus()
 }
 button('monitor').onclick=()=>paperView(false);button('paper').onclick=()=>paperView(true);
 button('paperZoom').onclick=()=>{
  paperView(true);button('paperZoom').textContent=sheet.classList.toggle('enlarged')?'Reduce':'Enlarge'
 };
 button('savePaper').onclick=()=>download(r.id+'-print.txt',new TextEncoder().encode(guest.paper),'text/plain');
 button('listing').onclick=()=>{
  const text=files.map(f=>f.name+'\n'+detokenize(f.data)).join('\n\n');
  download(r.id+'.txt',new TextEncoder().encode(text+'\n'),'text/plain')
 };
 button('runAgain').onclick=()=>{
  guest=new Directory(files,disk);error='';
  sheet.classList.remove('enlarged');button('paperZoom').textContent='Enlarge';
  paperView(false)
 };
 for(const b of root.querySelectorAll<HTMLButtonElement>('button[data-key]')){
  b.onclick=()=>{send(controls[b.dataset.key!]);refocus()}
 }
 wireTouch(root.querySelector('.machine')!,r.id,()=>input,k=>send(controls[k.replace('+',' ')]??(k==='Space'?' ':k)));
 function key(e:KeyboardEvent){
  if(e.defaultPrevented||e.metaKey||e.altKey||e.isComposing||document.querySelector('dialog[open]')||input.readOnly)return;
  if(e.target!==input&&e.target!==document.body&&(e.target as HTMLElement)?.id!=='content')return;
  const value=e.ctrlKey?controls['Ctrl '+e.key.toUpperCase()]:controls[keyboard[e.key]]??(e.key.length===1?e.key:'');
  if(!value||e.repeat&&guest.mode==='key')return;
  e.preventDefault();send(value)
 }
 function echo(){const value=input.value;input.value='';if(value)send(guest.mode==='line'?value:value.slice(0,1))}
 input.oninput=e=>{if(!(e as InputEvent).isComposing)echo()};
 input.oncompositionend=echo;
 input.onbeforeinput=e=>{
  const kind=(e as InputEvent).inputType;
  if(kind==='deleteContentBackward'||kind==='insertLineBreak'){e.preventDefault();send(kind==='insertLineBreak'?'\r':'\b')}
 };
 input.onpaste=e=>{
  e.preventDefault();
  const value=e.clipboardData?.getData('text/plain').split(/[\r\n]/,1)[0]??'';
  send(guest.mode==='line'?value:value.slice(0,1))
 };
 window.addEventListener('keydown',key);
 paint();
 if(focus&&matchMedia('(pointer:fine)').matches)refocus();
 return {dispose(){window.removeEventListener('keydown',key)}}
}
