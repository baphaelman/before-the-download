import {runBasic,detokenize} from '../interpreter/index.js';
import {$,set,show,download,escape as esc} from '../settings';
import {speakerPort} from '../speaker/index';
import {soundSwitch} from '../speaker/browser';
import {icon} from '../icons';
import {promptGuide} from './prompts';
import {inkCode,makePalette} from './ink';
import {loveMessage} from '../printer/grid.js';
import {touchPanel,touchScreen,wireTouch} from './touch-keys';

type Picture={width:number,height:number,rgba:Uint8ClampedArray,mixed:boolean};
const autoDraw=new Set(['albers','kaleidoscope','black-mask','slinky','rotating-fan','big-zeez','compuglory','moire']);

export function startTerminal(r:any,main:Uint8Array,files?:Map<string,Uint8Array>,focus=false){
 const player=$('panel'),art=r.player==='graphics',printer=r.player==='printer';
 const intro=files&&Array.from(files.keys()).find(k=>k.endsWith('.INTRO'));
 const auto=autoDraw.has(r.id);
 const pyramid=r.id==='pyramid',colors=r.id==='r-for-red';
 const brian=r.id==='brians-theme',demo=r.id==='color-demosoft';
 const hasSound=demo||['r-for-red','hour-glass','bubble-sort'].includes(r.id);
 let penX=20,penY=20,pressed=-1,sketch=false;
 const paddles=demo?{
  axis:(n:number)=>6*(n?penY:penX)+2,
  pending:()=>pressed!==-1,
  button:(n:number)=>{if(pressed!==n)return false;pressed=-1;return true}
 }:undefined;
 const pollClock=r.id==='typing-trainer'?{line:220,ms:26.55}:r.id==='speed-drills'?{line:1110,ms:30.55}:null;
 const returnKey=!!files||r.id==='speed-drills'||brian||demo;
 const brush=r.id==='paint-brush',triangle=r.id==='triangle';
 const stopKey=r.id==='moire'||brian?'\x1b':r.id==='i-ching'?'\x03':'';
 const reset=`<button id="runAgain" type="button" class="secondary" title="Restart program">${icon('reset')} Restart</button>`;
 const field=auto||pyramid?'':'<input class="screenKeys" id="line" form="keyboard" aria-label="Type on the Apple II screen" type="text" maxlength="200" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="characters" enterkeyhint="enter">';
 const inputAction=r.id==='love'?'<button type="button" class="secondary" id="pageText">Use page text</button>':'<label for="line" class="typeHere">Type on screen</label>';
 // A touch screen gets this program's keys (src/gallery/phone-keys.json) in place
 // of the typing row; the form keeps only Restart and Use page text there.
 const phone=auto||pyramid?'':touchPanel(r.id),touch=touchScreen();
 const keyForm=`<form id="keyboard"${phone?' class="touchHide"':''}>${inputAction}
 <button class="cta" id="submitLine" type="submit">Return</button><span id="directKey" hidden>One key</span><span id="choicesYN" hidden><button type="button" class="secondary">Y</button><button type="button" class="secondary">N</button></span>${reset}</form>`;
 player.innerHTML=`<div class="monitorText" role="group" aria-label="Program screen" tabindex="${field?-1:0}"><div class="appleDisplay">
 <canvas id="picture" aria-label="${esc(r.description)}" role="img" hidden></canvas>
 <pre id="console" aria-live="polite"></pre>${field}
 ${printer?'<pre hidden id="paperOutput" tabindex="0" aria-label="Printer output"></pre>':''}</div></div>
 ${printer?`<div class="printerTools"><div class="tabs" role="group" aria-label="Display"><button id="monitor" aria-pressed="true">Screen</button><button id="paper" aria-pressed="false" disabled>Paper</button></div>
 <button id="paperZoom" class="quiet" disabled>Enlarge</button><button id="savePaper" class="quiet" disabled>Save printout ${icon('down')}</button></div>`:''}
 <p id="keyMode" class="controlsHelp instantGuide" role="status"></p>
 ${phone}
 ${brush||triangle?'<div id="inkNumbers" class="'+(brush?'lores':'hires')+'"></div>':''}
 ${auto||pyramid?'':keyForm}
 ${colors?'<div id="colorKeys" role="group" aria-label="Color sequence controls"></div>':''}
 ${demo?'<div id="padKeys" role="group" aria-label="Apple II paddle buttons"><button class="secondary">Clear (X)</button><button class="secondary">Change color (C)</button></div>':''}
 ${art?`<div class="drawActions">
 <button class="${auto||pyramid?'cta':'secondary'}" id="freeze">Pause</button>
 <label><span>Speed</span><select aria-label="Drawing speed" id="pace">${[.25,.5,1,2,4,8,16].map(v=>`<option value="${v}" ${v===1?'selected':''}>${v}×</option>`).join('')}</select></label>
 ${hasSound?'<button id="toneSwitch" class="secondary">Sound off</button>':''}
 ${stopKey?`<button id="endArt" class="secondary">${stopKey==='\x1b'?'Esc':'Ctrl+C'}</button>`:''}
 ${auto||pyramid?reset:''}</div>`:''}
 <div class="afterScreen">${intro?'<button id="switchPart" class="secondary">Original introduction</button>':''}<button class="quiet" id="listing">Save readable listing ${icon('down')}</button></div>`;
 const screen=$('console'),picture=$('picture') as HTMLCanvasElement;
 const sound=hasSound?soundSwitch($('toneSwitch') as HTMLButtonElement):undefined;
 const group=player.querySelector<HTMLElement>('.monitorText')!;
 const entry=$('line') as HTMLInputElement;
 const submit=$('submitLine') as HTMLButtonElement;
 const pause=$('freeze') as HTMLButtonElement,speed=$('pace') as HTMLSelectElement;
 const selector=$('switchPart') as HTMLButtonElement;
 const paper=$('paper') as HTMLButtonElement,save=$('savePaper') as HTMLButtonElement;
 const zoom=$('paperZoom') as HTMLButtonElement;
 const sheet=$('paperOutput');
 const useExample=$('pageText') as HTMLButtonElement|null;
 if(useExample)sheet.classList.add('lovePrint');
 let state='running',last='',mask='',paused=false,paperText='',printed=false,inIntro=false;
 let session:ReturnType<typeof runBasic>,ended=false,question=0;
 const inks:ReturnType<typeof makePalette>|null=(brush||triangle)?makePalette($('inkNumbers'),triangle,n=>{
  if(!colorQuestion()&&!(brush&&question===550))return;
  entry.value='';entry.removeAttribute('aria-invalid');screen.setAttribute('aria-live','polite');inks?.show(n);
  if(brush&&question===550)session.editLine('P',true);
  if(!session.editLine(String(n),true))send(n+'\r');
  takeFocus()
 }):null;
 function colorQuestion(){return brush&&question===1520||triangle&&question===80}
 const guide=()=>!inIntro&&question?promptGuide(r.id,question,last):undefined;
 if(entry){
  entry.setAttribute('aria-describedby','keyMode');
  for(const b of $('choicesYN').querySelectorAll('button'))b.onclick=()=>{send(b.textContent!);takeFocus()}
 }
 const takeFocus=()=>{if(matchMedia('(pointer:fine)').matches)(entry||group).focus({preventScroll:true})};
 function pressPaddle(n:number){
  if(!sketch||paused||ended)return;
  pressed=n;session.paddlePress();group.focus({preventScroll:true})
 }
 if(demo){
  $('padKeys').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>pressPaddle(i));
  const move=(ev:PointerEvent)=>{
   const box=picture.parentElement!.getBoundingClientRect();
   penX=Math.max(0,Math.min(39,Math.floor(40*(ev.clientX-box.left)/box.width)));
   penY=Math.max(0,Math.min(39,Math.floor(48*(ev.clientY-box.top)/box.height)))
  };
  group.onpointerdown=ev=>{
   if(!sketch||paused)return;
   ev.preventDefault();group.setPointerCapture(ev.pointerId);move(ev);
   if(question===900)pressPaddle(0);
   group.focus({preventScroll:true})
  };
  group.onpointermove=ev=>{if(group.hasPointerCapture(ev.pointerId))move(ev)}
 }
 function setPaper(value:boolean){
  printed=value;zoom.disabled=!value;
  show('paperOutput',value);show('console',!value);
  $('monitor').setAttribute('aria-pressed',String(!value));paper.setAttribute('aria-pressed',String(value));
  controls()
 }
 function controls(){
  if(ended)return;
  const ready=!paused&&['line','key'].includes(state);
  const cue=guide();
  inks?.enabled(ready&&(colorQuestion()||brush&&question===550));
  if(!auto&&!pyramid){
   entry.readOnly=!ready||printed;submit.disabled=!ready||printed;
   if(demo){
    if(question===900)sketch=true;
    if(state==='line'||state==='done')sketch=false;
    group.classList.toggle('sketching',sketch);
    if(sketch)entry.readOnly=true;
    if(state==='running'&&!paused)submit.disabled=false;
    for(const b of $('padKeys').querySelectorAll('button'))b.disabled=!sketch||paused;
   }
   entry.hidden=printed||state==='done';
   const label=player.querySelector<HTMLElement>('.typeHere');
   if(label)label.textContent=printed?'Viewing paper':state==='done'?'Finished':paused?'Paused':!ready?'Working…':'Type on screen';
   if(label&&demo&&!paused&&(sketch||state==='running'||question===450))label.textContent='Back to menu';
   if(useExample)useExample.disabled=entry.readOnly||question!==60||!!entry.value;
   const oneKey=state==='key'&&!!cue?.keys;
   show('choicesYN',oneKey&&cue?.keys==='YN');
   show('directKey',oneKey&&cue?.keys!=='YN');
   show('submitLine',!oneKey);
   for(const b of $('choicesYN').querySelectorAll('button'))b.disabled=!ready||printed;
   entry.setAttribute('aria-label',cue?.example?'Apple II keyboard. '+cue.example:'Type on the Apple II screen');
   entry.inputMode=colorQuestion()||oneKey&&/^\d+$/.test(cue?.keys??'')?'numeric':'text';
   set('submitLine',state==='key'&&!returnKey?'Space':'Return')
  }
  if(art){
   pause.disabled=state==='done';speed.disabled=state==='done';
   set('freeze',pyramid&&state==='line'?'Start spinning':paused?'Resume':'Pause');
   if(stopKey)($('endArt') as HTMLButtonElement).disabled=state==='done'
  }
  if(colors){
   const panel=$('colorKeys');
   if(ready){
    const options=last.includes('SKILL LEVEL')?['1','2','3','4','5']:last.includes('HIT ANY KEY')?['Continue']:['Blue','Green','Yellow','Red'];
    panel.replaceChildren();
    for(const label of options){
     const key=document.createElement('button');
     key.className='secondary';key.type='button';key.textContent=label;
     if(options.length===4)key.dataset.color=label;
     key.onclick=()=>{send(label[0]);takeFocus()};panel.append(key)
    }
   }
   panel.querySelectorAll('button').forEach(b=>b.disabled=!ready)
  }
  const first=r.hint||'Enter a word with up to 12 letters and press Return.';
  const line=pyramid?'Press Return or choose Start spinning. Pause to hold any angle.':files?'Type your response and press Return.':first;
  const key=inIntro?'Press Space to turn the page, or go straight to the lesson.':
    files?'Press the key shown in the lesson. Return also works at “any key”.':
    r.id==='pennants'?'Press any key to print another word.':
    r.id==='i-ching'||r.id==='r-for-red'||r.id==='robot-minefield'?first:'Press one key. Follow the prompt on the screen.';
  const done=files?'Your results stay on screen. Choose Restart to try again.':'Program finished. Choose Restart for another run.';
  const text=paused?'Paused. Choose Resume to continue.':printed?
   (r.id==='love'?'Look at the empty spaces. They spell LOVE. You can enlarge or save the printout.':'Paper preview. You can scroll or save the printout. Nothing goes to a real printer.'):
   (ready&&cue?cue.text:({key,line,running:pyramid&&!picture.hidden?'Change the speed, or pause to inspect a single angle.':art?first:'Working…',done} as Record<string,string>)[state]);
  const hint=demo&&!paused&&sketch?'Drag on the screen or use the arrow keys. C changes color. X clears. Return goes back to the menu.':
   demo&&state==='running'&&!paused?'Press Return to stop this demonstration and go back to the menu.':
   printer&&paperText&&!printed&&state==='done'?'Printout ready. Choose Paper to see it.':text;
  if($('keyMode').textContent!==hint)set('keyMode',hint)
 }
 function renderText(){
  const mixed=screen.classList.contains('lastFour');
  const text=mixed?last.slice(-163):last,flags=mixed?mask.slice(-163):mask;
  if(!flags.includes('1')){screen.textContent=text;return}
  const out=document.createDocumentFragment();
  let start=0;
  for(const match of flags.matchAll(/1+/g)){
   const first=match.index!,end=first+match[0].length;
   out.append(text.slice(start,first));
   const ink=document.createElement('span');ink.className='reverseInk';
   ink.textContent=text.slice(first,end);out.append(ink);
   start=end
  }
  out.append(text.slice(start));screen.replaceChildren(out)
 }
 function onGraphics(frame:Picture|null){
  picture.hidden=!frame;
  const changed=screen.classList.contains('lastFour')!==!!frame?.mixed;
  screen.classList.toggle('lastFour',!!frame?.mixed);
  if(changed)renderText();
  screen.hidden=!!frame&&!frame.mixed;
  if(!frame)return;
  if(picture.width!==frame.width||picture.height!==frame.height){
    picture.width=frame.width;picture.height=frame.height
  }
  const ctx=picture.getContext('2d')!;
  const pixels=ctx.createImageData(frame.width,frame.height);
  pixels.data.set(frame.rgba);ctx.putImageData(pixels,0,0);
  if(freezeFirst){freezeFirst=false;togglePause()}
 }
 function fail(message:string){
  state='done';controls();set('keyMode',message+'. Choose Restart to try again.')
 }
 function send(keys:string){
  if(printed)setPaper(false);
  if(paused)togglePause();
  session.send(keys)
 }
 function togglePause(){
  if(state==='done')return;
  paused=!paused;
  if(paused){session.pause();sound?.stop()}else session.resume();
  controls()
 }
 let freezeFirst=false;
 function start(part?:string){
  session?.dispose();sound?.stop();
  const program=part?files?.get(part):main;
  if(!program){fail('This printing is missing its companion');return}
  inIntro=!!part&&part===intro;
  last=mask=paperText='';paused=false;state='running';question=0;
  pressed=-1;sketch=false;penX=penY=20;
  inks?.show(-1);entry?.removeAttribute('aria-invalid');
  freezeFirst=art&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(entry)entry.value='';
  screen.textContent='';onGraphics(null);
  if(printer){
   sheet.textContent='';sheet.classList.remove('enlarged');zoom.textContent='Enlarge';
   paper.disabled=save.disabled=true;setPaper(false)
  }
  if(selector)selector.textContent=inIntro?'Go to lesson':'Original introduction';
  controls();
  session=runBasic(program,{
   printer,pollKeys:!!files||r.id==='fastermind'||!!pollClock,pollClock,delayScale:files ? .25 : 1,
   speaker:hasSound?speakerPort(demo?'paddles':770):undefined,onTone:sound?.play,paddles,brian,
   onRun:files?(name:string)=>{
    if(!files.has(name)){fail('Unexpected companion program');return}
    // The original Algebra program clears its score immediately. Hold the
    // result until the visitor chooses the introduction or restarts.
    if(r.id==='algebra'&&name===intro)return;
    start(name)
   }:undefined,
   onScreen:(text:string,mode:string,inverse:string,lineNumber?:number)=>{
    const editing=mode==='line'&&state==='line'&&lineNumber===question;
    question=lineNumber??0;
    if(last!==text||mask!==inverse){last=text;mask=inverse;renderText()}
    if(editing)return; // Keep input focus and announcements stable through each character.
    state=mode;
    if(printer&&state==='done'&&paperText)setPaper(true);
    controls()
   },
   onGraphics,
   onPrint:(text:string)=>{
    paperText=text;paper.disabled=save.disabled=false;
    // Fit a short single printout in its entirety. A long run remains
    // scrollable. Saving preserves the original spaces and blank lines.
    const lines=text.replace(/^\n+/,'').trimEnd().split('\n');
    const cols=lines.reduce((n,line)=>Math.max(n,line.trimEnd().length),40);
    const size=Math.min(2.6,146/cols,lines.length<=54?63/lines.length:2.2);
    sheet.style.setProperty('--print-size',size+'cqw');
    sheet.style.setProperty('--print-gap',Math.max(0,Math.min(.36,88/cols/size-.6))+'em');
    const page=document.createElement('span');
    page.textContent=lines.map(line=>line.trimEnd()).join('\n');
    sheet.replaceChildren(page);
    if(state==='done')setPaper(true);else controls()
   },
   onError:fail
  });
  if(art)session.setSpeed(Number(speed.value));
  $('listing').onclick=()=>download((inIntro?r.title+' introduction':r.title)+'.txt',new TextEncoder().encode(detokenize(program)),'text/plain')
 }
 if(art){
  pause.onclick=()=>{
   if(pyramid&&state==='line'){send('\r');group.focus({preventScroll:true})}
   else togglePause()
  };
  if(pyramid)pause.classList.add('spinButton');
  speed.onchange=()=>session.setSpeed(Number(speed.value));
  if(stopKey)$('endArt').onclick=()=>send(stopKey)
 }
 if(printer){
  $('monitor').onclick=()=>setPaper(false);
  paper.onclick=()=>{setPaper(true);$('paperOutput').focus({preventScroll:true})};
  zoom.onclick=()=>{
   const enlarged=sheet.classList.toggle('enlarged');
   zoom.textContent=enlarged?'Fit page':'Enlarge';
   sheet.scrollTop=sheet.scrollLeft=0;
   sheet.focus({preventScroll:true})
  };
  save.onclick=()=>download(r.title+' printout.txt',new TextEncoder().encode(paperText),'text/plain')
 }
 if(selector)selector.onclick=()=>{start(inIntro?undefined:intro);takeFocus()};
 if(!auto&&!pyramid){
  function echo(){
   if(printed||paused||entry.readOnly)return;
   if(entry.hasAttribute('aria-invalid')){entry.removeAttribute('aria-invalid');controls()}
   if(state==='key'){
    const keys=r.id==='addition'&&question===4025?entry.value:entry.value[0];
    entry.value='';if(keys)send(keys)
   }else if(state==='line'){
    const value=entry.value.toUpperCase().replace(/[^\x20-\x7e]/g,'');
    if(entry.value!==value)entry.value=value;
    if(useExample)useExample.disabled=!!value;
    screen.setAttribute('aria-live',value?'off':'polite');
    session.editLine(value)
   }
  }
  if(useExample)useExample.onclick=()=>{
   if(entry.readOnly||question!==60||entry.value)return;
   entry.value=loveMessage;echo();
   if(!touch)entry.focus({preventScroll:true})
  };
  entry.onclick=()=>entry.setSelectionRange(entry.value.length,entry.value.length);
  entry.oninput=ev=>{if(!(ev as InputEvent).isComposing)echo()};
  entry.oncompositionend=echo;
  entry.onpaste=ev=>{
   if(!ev.clipboardData||entry.readOnly)return;
   ev.preventDefault();
   const first=ev.clipboardData.getData('text/plain').split(/[\r\n]/,1)[0];
   entry.setRangeText(first.slice(0,200),entry.selectionStart??0,entry.selectionEnd??0,'end');
   entry.value=entry.value.slice(0,200);echo()
  };
  $('keyboard').onsubmit=evt=>{
   evt.preventDefault();
   if(demo&&state==='running'&&!paused){send('\r');takeFocus();return}
   if(!['line','key'].includes(state)||printed||paused)return;
   function retry(message:string){
    set('keyMode',message);entry.setAttribute('aria-invalid','true');
    if(!touch||document.activeElement===entry){entry.focus({preventScroll:true});entry.select()}
   }
   if(state==='key'&&guide()?.keys)return;
   if(colorQuestion()){
    const number=inkCode(entry.value,triangle?7:15);
    if(number===undefined)return retry(triangle?'Use one number from 0 to 7. Try 2 for violet or 6 for blue.':'Use one number from 0 to 15. Try 1 for crimson or choose a color above.');
    inks?.show(number)
   }
   if(state==='line'){
    const value=entry.value.trim();
    if(r.id==='love'&&question===60&&(!value||value.includes(',')||value.length>60))return retry('Enter a message of 1–60 characters, without commas. Then press Return.');
    if(r.id==='electric-abacus'&&[710,2000].includes(question)&&/^\d{10,}$/.test(value))return retry('Use no more than nine digits. Shorten the number and press Return.');
    if(r.id==='sheep-station'&&question===480&&Number(value)===666)return retry('That value traps the original in a loop. Enter a different number of kilograms.');
   }
   entry.removeAttribute('aria-invalid');
   const value=entry.value;entry.value='';screen.setAttribute('aria-live','polite');
   if(state==='key')send(returnKey?'\r':' ');
   else session.editLine(value,true);
   if(!touch)entry.focus({preventScroll:true})
  }
 }
 function keys(evt:KeyboardEvent){
  if(evt.defaultPrevented||evt.metaKey||evt.altKey||evt.isComposing||document.querySelector('dialog[open]'))return;
  const tool=evt.target instanceof Element&&evt.target.closest('.drawActions,.printerTools');
  if(tool&&['Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Tab'].includes(evt.key))return;
  if(!tool&&evt.target!==entry&&evt.target!==group&&evt.target!==document.body&&evt.target!==$('content'))return;
  if(printed||paused)return;
  if(evt.key==='Escape'&&stopKey==='\x1b'||evt.ctrlKey&&evt.key.toLowerCase()==='c'&&stopKey==='\x03'){
   evt.preventDefault();send(stopKey);return
  }
  if(evt.ctrlKey)return;
  if(demo&&state==='running'&&evt.key==='Enter'){evt.preventDefault();send('\r');return}
  if(sketch){
   const shift=({ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]} as Record<string,number[]>)[evt.key];
   if(shift){
    evt.preventDefault();penX=Math.max(0,Math.min(39,penX+shift[0]));penY=Math.max(0,Math.min(39,penY+shift[1]));
    if(question===900)pressPaddle(0);
    return
   }
   if(/^[cx]$/i.test(evt.key)){evt.preventDefault();pressPaddle(evt.key.toLowerCase()==='x'?0:1);return}
  }
  if(pyramid){
   if(state==='line'&&evt.key==='Enter'){evt.preventDefault();send('\r')}
   return
  }
  if(state==='key'&&guide()?.keys&&evt.key==='Enter'){evt.preventDefault();return}
  if(state==='key'&&(evt.key.length===1||['Enter','Backspace'].includes(evt.key))){
   evt.preventDefault();send(evt.key==='Enter'?'\r':evt.key==='Backspace'?'\b':evt.key)
  }else if(state==='line'&&evt.target!==entry){
   if(evt.key==='Enter'){evt.preventDefault();($('keyboard') as HTMLFormElement).requestSubmit()}
   else if(evt.key.length===1||evt.key==='Backspace'){
    evt.preventDefault();entry.focus({preventScroll:true});
    entry.value=evt.key==='Backspace'?entry.value.slice(0,-1):(entry.value+evt.key).slice(0,200);
    entry.dispatchEvent(new Event('input'))
   }
  }
 }
 group.onclick=()=>{if(!printed&&!sketch&&entry&&!entry.hidden&&!quiet)entry.focus({preventScroll:true})};
 // Phone keys behave like the same keys on a keyboard, without opening the phone keyboard.
 function press(k:string){
  if(printed||paused||!entry)return;
  const ch=k==='Return'?'\r':k==='Esc'?'\x1b':k==='⌫'?'\b':k==='Space'?' ':/^Ctrl\+[A-Z]$/.test(k)?String.fromCharCode(k.charCodeAt(5)-64):k;
  if(stopKey&&ch===stopKey){send(stopKey);return}
  if(demo&&state==='running'&&ch==='\r'){send('\r');return}
  const shift=({'←':[-1,0],'↑':[0,-1],'↓':[0,1],'→':[1,0]} as Record<string,number[]>)[k];
  if(sketch){
   if(shift){penX=Math.max(0,Math.min(39,penX+shift[0]));penY=Math.max(0,Math.min(39,penY+shift[1]));if(question===900)pressPaddle(0)}
   else if(/^[CX]$/.test(ch))pressPaddle(ch==='X'?0:1);
   return
  }
  if(shift)return;
  if(state==='key'){if(!(guide()?.keys&&ch==='\r'))send(ch);return}
  if(state!=='line'||entry.readOnly)return;
  if(ch==='\r'){($('keyboard') as HTMLFormElement).requestSubmit();return}
  entry.value=ch==='\b'?entry.value.slice(0,-1):(entry.value+ch).slice(0,200);
  entry.dispatchEvent(new Event('input'))
 }
 const {quiet}=phone?wireTouch(player,r.id,()=>entry,press):{quiet:false};
 window.addEventListener('keydown',keys);
 $('runAgain').onclick=()=>{start();takeFocus()};
 start();
 if(focus)takeFocus();
 return {dispose(){ended=true;session?.dispose();sound?.dispose();window.removeEventListener('keydown',keys)}}
}
