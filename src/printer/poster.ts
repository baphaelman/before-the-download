import {$,show,set,download} from '../settings';
import {icon} from '../icons';
import {detokenize,runBasic} from '../interpreter/index.js';

import {posterDots} from './dots';

function renderPoster(canvas:HTMLCanvasElement,text:string){
 const {width,height,marks}=posterDots(text);
 const unit=Math.min(90,3200/(width+3),1900/(height+3));
 canvas.width=Math.ceil((width+3)*unit);canvas.height=Math.ceil((height+3)*unit);
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#fffbed';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#142144';
 for(const [x,y] of marks){
  const px=(x+1.5)*unit,py=(y+1.5)*unit;
  ctx.beginPath();ctx.arc(px+unit/2,py+unit/2,.472*unit,0,Math.PI*2);ctx.fill()
 }
}
type Option=[string,string];
const digits=(n:number):Option[]=>Array.from({length:n},(_,i)=>[String(i+1),String(i+1)]);
// Identify the actual waiting instruction. A typed message can itself
// contain menu text.
const steps:Record<number,string>={
 1110:'slot',1150:'height',1170:'width',1190:'ink',1250:'message',
 1290:'check',1370:'print',1810:'again'
};
const prompts:Record<string,[string,Option[]]>={
 slot:['Pick any slot. The Apple II will print to a virtual roll of paper here.',digits(7)],
 height:['Choose how tall the letters should be. 1 is the smallest.',digits(8)],
 width:['Choose the letter width. Try the same number for square dots.',digits(8)],
 ink:['Print dark letters or reverse the pattern.',[['Normal','N'],['Inverse','I']]],
 message:['Type on the Apple II screen and press Return. Backspace uses the program’s Edit option.',[]],
 check:['Check the message on the Apple II screen.',[['Looks good','Y'],['Edit message','N']]],
 print:['The virtual printer is ready. The original program will draw every letter.',[['Print poster',' ']]],
 again:['Your poster is ready. The dots come from the Apple II’s sideways printout.',[['Make another','Y'],['Finish','N']]],
 done:['Your poster stays here until you restart or leave. Save a copy to keep it.',[['Start again','restart']]],
 running:['The Apple II is working…',[]]
};
export function startPoster(r:any,input:Uint8Array,focus:boolean){
 const root=$('panel');
 root.innerHTML=`<div id="posterPrinter">
 <div class="monitorText" role="group" aria-label="Poster Printer" tabindex="0"><div class="appleDisplay">
 <pre id="console" aria-live="polite"></pre>
 <input hidden type="text" class="screenKeys" id="posterText" form="posterForm" aria-label="Type the poster message on screen" aria-describedby="keyMode" autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="characters" enterkeyhint="enter" maxlength="200">
 <div id="posterBoard" hidden><canvas id="posterArt" role="img"></canvas></div>
 <pre id="paperOutput" class="enlarged" aria-label="Original sideways printout" tabindex="0" hidden></pre>
 </div></div>
 <div id="posterPad" role="group" aria-label="Program controls"></div>
 <p id="keyMode" role="status"></p>
 <div class="printerTools"><div class="tabs" role="group" aria-label="Poster views">
 <button id="monitor" aria-pressed="true">Screen</button><button id="upright" aria-pressed="false" disabled>Poster</button><button id="paper" aria-pressed="false" disabled>Paper</button>
 </div><button type="button" id="savePoster" class="cta" disabled>Save PNG ${icon('down')}</button></div>
 <div class="afterScreen"><button id="runAgain" class="quiet">${icon('reset')} Restart</button><button id="savePaper" class="quiet" disabled>Save printout</button><button id="listing" class="quiet">Save readable listing ${icon('down')}</button></div></div>`;
 const group=root.querySelector<HTMLElement>('.monitorText')!;
 const pad=$('posterPad'),canvas=$('posterArt') as HTMLCanvasElement;
 let active='',message='',paper='',startAt=0,footage='',shown='monitor',closed=false,canFocus=focus;
 let task:ReturnType<typeof runBasic>;
 const fine=matchMedia('(pointer:fine)').matches;
 const field=$('posterText') as HTMLInputElement;
 let echoing=false,returnRequested=false;
 // This printing takes one character at a time with GET and prints it
 // itself. Corrections use its own Return, N (edit), then the revised line.
 function relay(){
  if(echoing||active!=='message')return;
  const value=field.value;
  if(value!==message){
   const change=value.startsWith(message)?value.slice(message.length):'\rN'+value;
   echoing=true;message=value;send(change)
  }else if(returnRequested){
   returnRequested=false;send('\r')
  }
 }
 function inputChanged(){
  if(active!=='message')return;
  const value=field.value.toUpperCase().replace(/[^ -\x5e]/g,'').slice(0,200);
  if(value!==field.value)field.value=value;
  if($('keyMode').textContent!==prompts.message[0])set('keyMode',prompts.message[0]);
  relay()
 }
 field.onclick=()=>field.setSelectionRange(field.value.length,field.value.length);
 field.oninput=ev=>{if(!(ev as InputEvent).isComposing)inputChanged()};
 field.oncompositionend=inputChanged;
 field.onpaste=ev=>{
  if(!ev.clipboardData)return;
  ev.preventDefault();
  const text=ev.clipboardData.getData('text/plain').split(/[\r\n]/,1)[0];
  field.setRangeText(text.slice(0,200),field.selectionStart??0,field.selectionEnd??0,'end');inputChanged()
 };
 function view(id:string){
  shown=id;
  for(const button of ['monitor','paper','upright'])$(button).setAttribute('aria-pressed',String(button===id));
  show('console',id==='monitor');show('posterBoard',id==='upright');show('paperOutput',id==='paper');
  if(id==='paper')$('paperOutput').focus({preventScroll:true})
 }
 function usable(value:boolean){
  for(const id of ['paper','upright','savePaper','savePoster'])($(id) as HTMLButtonElement).disabled=!value
 }
 function send(key:string){
  if(key==='restart'){restart();return}
  if(!active||active==='running')return;
  if(active==='again'&&key.toUpperCase()==='Y'){
   startAt=paper.length;footage='';message='';usable(false);view('monitor')
  }
  if(active==='print')startAt=paper.length;
  if(active==='check'&&key==='N')view('monitor');
  canFocus=true;
  task.send(key)
 }
 function controls(next:string){
  if(next===active)return;
  active=next;
  field.hidden=next!=='message';
  $('console').setAttribute('aria-live',field.hidden?'polite':'off');
  const [hint,opts]=prompts[next];
  set('keyMode',hint);
  pad.replaceChildren();
  pad.classList.toggle('numeric',opts.length>2);
  if(next==='message'){
   const form=document.createElement('form');form.id='posterForm';
   form.innerHTML='<label class="typeHere" for="posterText">Type on screen</label><button type="submit" class="cta">Return</button>';
   pad.append(form);
   message=field.value='';echoing=returnRequested=false;
   form.onsubmit=event=>{
    event.preventDefault();
    if(!field.value.trim()){set('keyMode','Enter a message before pressing Return.');if(fine)field.focus({preventScroll:true});return}
    returnRequested=true;relay()
   };
   if(fine)field.focus({preventScroll:true});
   return
  }
  for(const [label,key] of opts){
   const b=document.createElement('button');b.type='button';
   b.className=opts.length>2||pad.childElementCount?'secondary':'cta';
   b.textContent=label;b.onclick=()=>send(key);
   pad.append(b)
  }
  if(canFocus&&fine)group.focus({preventScroll:true})
 }
 function restart(){
  task?.dispose();
  echoing=returnRequested=false;active=message=paper=footage='';startAt=0;usable(false);
  view('monitor');controls('running');
  task=runBasic(input,{printer:true,delayScale:.16,
   onScreen(text:string,mode:string,_mask:string,line?:number){
    if(closed||mode==='running'&&echoing)return;
    set('console',text);
    if(mode==='running')return;
    const next=mode==='done'?'done':steps[line??0];
    if(next==='message'&&active==='message'){echoing=false;relay()}
    else if(next)controls(next)
   },
   onPrint(text:string){
    if(closed)return;
    paper=text;footage=text.slice(startAt);
    if(!footage.trim())return;
    canvas.setAttribute('aria-label','Printed poster reading '+message);
    renderPoster(canvas,footage);set('paperOutput',footage);
    usable(true);view('upright')
   },
   onError(msg:string){set('keyMode',msg+'. Restart to try a shorter message.')}
  })
 }
 function keys(ev:KeyboardEvent){
  if(ev.defaultPrevented||ev.metaKey||ev.altKey||ev.ctrlKey||ev.isComposing||document.querySelector('dialog[open]'))return;
  if(ev.target!==document.body&&ev.target!==$('content')&&!group.contains(ev.target as Node)&&!pad.contains(ev.target as Node))return;
  if(active==='message'&&ev.target!==field&&!(ev.target instanceof HTMLButtonElement)){
   if(ev.key==='Enter'){ev.preventDefault();($('posterForm') as HTMLFormElement).requestSubmit()}
   else if(ev.key.length===1||ev.key==='Backspace'){
    ev.preventDefault();field.focus({preventScroll:true});
    field.value=ev.key==='Backspace'?field.value.slice(0,-1):field.value+ev.key;
    inputChanged()
   }
   return
  }
  if(active==='message'||active==='running'||active==='done'||shown==='paper')return;
  if(ev.target instanceof HTMLButtonElement&&['Enter',' '].includes(ev.key))return;
  const key=ev.key.toUpperCase();
  if(active==='print'&&(key.length===1||key==='ENTER')){ev.preventDefault();send(' ')}
  else if(prompts[active]?.[1].some(([,k])=>k===key)){ev.preventDefault();send(key)}
 }
 window.addEventListener('keydown',keys);
 for(const id of ['monitor','paper','upright'])$(id).onclick=()=>view(id);
 $('savePoster').onclick=()=>{
  const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='Paper Programs - poster.png';a.click()
 };
 $('savePaper').onclick=()=>download('Poster Printer.txt',new TextEncoder().encode(footage),'text/plain');
 $('listing').onclick=()=>download(r.title+' listing.txt',new TextEncoder().encode(detokenize(input)),'text/plain');
 $('runAgain').onclick=restart;
 restart();
 return {dispose(){closed=true;task.dispose();window.removeEventListener('keydown',keys)}}
}
