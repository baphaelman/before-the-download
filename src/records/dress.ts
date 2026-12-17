import {Apple} from '../machine/computer';
import {font} from '../machine/display';

export type DressPattern = {name:string,data:Uint8Array};
export type DressConfig = {system:Uint8Array,program:Uint8Array,intro?:Uint8Array,startWithIntro?:boolean,patterns:DressPattern[],selected?:number};
type Mode='boot'|'title'|'credits'|'menu'|'source'|'turn'|'loading'|'printing'|'printed'|'directions'|'return'|'working'|'stopped';
const check=(ok:unknown,why:string)=>{if(!ok)throw Error(why)};
const word=(b:Uint8Array)=>b[0]+256*b[1];
const endPrompt='HIT ANY KEY TO CONTINUE\n';

// The archive audio is read separately. Turn the recovered bytes back into
// nominal Apple pulse timings for the original LOAD routine and its checksum.
// These virtual edges are not a recording and are never played as one.
function cassette(parts:Uint8Array[]){
 const edges:number[]=[];
 let elapsed=0;
 const half=(cycles:number)=>edges.push(elapsed+=cycles);
 const byte=(value:number)=>{
   for(let mask=128;mask>0;mask>>=1){
    const width=value&mask?512:256;
    half(width);half(width)
   }
 };
 for(const part of parts){
   for(let i=0;i<8200;i++)half(650);
   half(194);half(256);
   let sum=255;
   for(const v of part){byte(v);sum^=v}
   byte(sum)
 }
 let start=-1,i=0;
 return (cycles:number)=>{
   if(start<0)start=cycles;
   while(edges[i]<=cycles-start)i++;
   return i&1?128:0
 }
}

export class DressMachine {
 m!:Apple;
 state:Mode='boot';
 selected:number;
 loaded=-1;
 printed=-1;
 paper='';
 notice='';
 input='';
 rows=0;
 cycleLimit=0;
 private start=0;
 private sequence='';
 private tape:(t:number)=>number=()=>0;
 private queuedPattern=-1;
 private checkProgram=false;
 private checkPattern=false;
 private capturing=false;
 private intro=true;
 private diagram=false;
 private get choices(){return this.config.patterns}
 constructor(readonly config:DressConfig){
  check(config.system?.length===12288,'Missing Apple II system.');
  check(config.program?.length>1000&&config.program.length<7600,'Missing dress program.');
  check(Array.isArray(config.patterns)&&config.patterns.length>=1&&config.patterns.length<=8,'No printable pieces.');
  for(const p of config.patterns){
   check(p.data.length>=4&&p.data.length<=4096&&word(p.data)===4096+p.data.length-1,'Incorrect pattern address range.')
  }
  check(!config.intro||config.intro.length===8483,'Incomplete opening program.');
  this.selected=config.selected??0;this.select(this.selected);
  this.reset()
 }
 reset(withTitle=!!this.config.intro&&this.config.startWithIntro!==false){
  const {system}=this.config;
  this.diagram=!!this.config.intro&&withTitle;
  const program=this.diagram?this.config.intro!:this.config.program;
  const m=this.m=new Apple({system,controller:new Uint8Array(256),boot:new Uint8Array(12288)},[]);
  // Virtual printer echoes to the Apple monitor as well as to the long roll.
  m.ram.set([0x8d,0x90,0xc0,0x4c,0xf0,0xfd],0xc100);
  m.printer.write=(v:number)=>{
   if(!this.capturing)return;
   const c=v&127;
   if(c===13){this.paper+='\n';this.rows++}
   else if(c>=32&&c<=126)this.paper+=String.fromCharCode(c);
   if(this.paper.length>65536)throw Error('The printer exceeded its page limit.')
  };
  this.tape=cassette([Uint8Array.of(program.length&255,program.length>>8),program]);
  const io=(m as any).io.bind(m);
  (m as any).io=(port:number,v?:number)=>port===0x60?this.tape(m.cycles):io(port,v);
  this.state='boot';this.notice='';this.input='';this.paper='';this.rows=0;
  this.start=0;this.loaded=this.printed=this.queuedPattern=-1;
  this.checkProgram=true;this.checkPattern=false;this.capturing=false;this.intro=true;
  this.sequence='HIMEM: 16384\rLOAD\r'+(this.diagram?'':'PR#1\r')+'RUN\r';
  this.cycleLimit=70000000;
  m.keyboard=()=>{
   if(!this.intro||!this.sequence||m.cpu.getPC()!==0xfd24)return;
   const code=this.sequence.charCodeAt(0);this.sequence=this.sequence.slice(1);
   if(!this.sequence)this.intro=false;
   return code
  }
 }
 screen(){return this.m.display()}
 get sheet(){return this.paper.endsWith(endPrompt)?this.paper.slice(0,-endPrompt.length):this.paper}
 get waiting(){return !this.intro&&!this.sequence&&!['loading','boot','printing','working','stopped'].includes(this.state)}
 get busy(){return !this.waiting&&this.state!=='stopped'}
 select(index:number){
  check(Number.isInteger(index)&&!!this.choices[index],'Unknown pattern.');
  this.selected=index
 }
 print(index=this.selected){
  this.select(index);
  // A quick control is just a clean startup and the original keystrokes.
  this.reset(false);this.queuedPattern=index
 }
 send(text:string){
  if(this.state==='stopped')return;
  this.sequence+=text.replace(/\r\n?|\n/g,'\r').toUpperCase().replace(/[^\x20-\x7e\r\b]/g,'').slice(0,72);
  this.sequence=this.sequence.slice(0,128)
 }
 private consume(){
  const m=this.m,prev=this.state;
  const c=this.sequence[0];this.sequence=this.sequence.slice(1);
  if(prev==='title'||prev==='credits'){
    if(prev==='title')this.advanceTitle(9000000);
    if(this.state!=='credits')throw Error('Opening program failed to finish.');
    const program=this.config.program;
    this.tape=cassette([Uint8Array.of(program.length&255,program.length>>8),program]);
    this.diagram=false;this.intro=true;this.input='';this.sequence='LOAD\rPR#1\rRUN\r';
    this.state='boot';this.start=m.cycles;this.cycleLimit=m.cycles+50000000;
    return
  }
  this.notice='';
  const entry=prev==='source'||prev==='menu';
  if(entry&&c!=='\r'&&c!=='\b'&&!/^[123]$/.test(c)){this.notice='Use a menu number and Return.';return}
  if(entry&&this.input&&c!=='\r'&&c!=='\b'){this.notice='Press Return, or use Backspace first.';return}
  if(c==='\b'&&!this.input)return;
  if(c==='\r'&&entry){
   if(prev==='source'&&this.input!=='2'){this.notice='The record uses cassette input. Enter 2 for tape.';return}
   if(prev==='menu'&&!this.input){this.notice='Enter 1, 2 or 3 first.';return}
   if(prev==='menu'&&this.input==='2'){
    if(this.loaded<0){this.notice='Load a pattern first. Backspace edits the number, or choose a print button.';return}
    this.paper='';this.rows=0;this.printed=-1;this.capturing=true;
   }
  }
  if(prev==='turn'){
    const bytes=this.choices[this.selected].data;
    this.tape=cassette([bytes.subarray(0,2),bytes.subarray(2)]);
    this.loaded=this.selected;this.checkPattern=true
  }
  this.input=c==='\r'||prev==='printed'||prev==='turn'?'':c==='\b'?this.input.slice(0,-1):this.input+c;
  this.state=this.capturing?'printing':this.checkPattern?'loading':'working';
  this.start=m.cycles;this.cycleLimit=m.cycles+(this.capturing?420000000:this.checkPattern?50000000:16000000);
  m.press(c.charCodeAt(0))
 }
 // Keep the original title program running for its own FOR loop. The
 // Return control can accelerate that delay, without skipping the routine.
 advanceTitle(cycles:number){
   if(this.state!=='title')return;
   const m=this.m;
   m.step(Math.max(1,Math.min(9000000,Math.round(cycles))));
   if(m.text){
    m.step(160000);
    if(!this.screen().includes('LOAD DRESS PATTERN PROCESSOR')){
     this.state='stopped';this.notice='The opening did not reach the second program.'
    }else this.state='credits'
   }
 }
 private observe(){
   const m=this.m;
   if(this.intro||m.key>127||m.cycles-this.start<1000)return;
   if(this.diagram&&!m.text&&m.hires){
    const bytes=this.config.intro!,base=m.word(0xca);
    check(base===0x1edd&&bytes.every((c,j)=>m.ram[base+j]===c),'Opening program failed to load.');
    this.state='title';return
   }
   if(this.capturing){
    if(this.paper.endsWith(endPrompt)){
     m.step(30000);this.capturing=false;this.printed=this.loaded;this.state='printed';
    }
    return
   }
   const pc=m.cpu.getPC();
   if(pc<0xfd1b||pc>0xfd24){
     if(m.cycles-this.start>25000&&this.screen().includes('TURN TAPE ON AND HIT RETURN')){
      if(this.checkPattern||this.state==='loading')return;
      m.step(25000);this.state='turn'
     }
     return
   }
   const screen=this.screen().trimEnd();
   if(screen.includes('*** ')||/\bERR\b/.test(screen))throw Error('The Apple reported an error. Restart and try another piece.');
   if(screen.includes('YOUR SELECTION')){
    if(this.checkProgram){
     const b=this.config.program,at=m.word(0xca);
     check(m.word(0x4c)===16384&&at===16384-b.length&&b.every((c,j)=>m.ram[at+j]===c),'Program did not pass the cassette load.');
     this.checkProgram=false
    }
    if(this.checkPattern){
     const b=this.choices[this.loaded].data;
     check(b.every((c,j)=>m.ram[4096+j]===c),'Pattern did not pass the cassette load.');
     this.checkPattern=false
    }
    this.state=screen.includes('DISK')&&screen.includes('TAPE')?'source':'menu';
    if(this.queuedPattern>=0){
      this.selected=this.queuedPattern;
      this.queuedPattern=-1;
      this.sequence='1\r2\r\r2\r'
    }
   }else if(screen.includes('HIT RETURN'))this.state='return';
   else if(screen.includes('CONTINUE'))this.state='directions';
   else if(screen.includes('DISK')&&screen.includes('TAPE'))this.state='source';
   else if(screen.endsWith('>'))throw Error('The Apple returned to BASIC. Restart to try again.')
 }
 // No free-running background CPU. Return on a real prompt or after the
 // caller's cycle budget, so leaving a page interrupts even a long print.
 run(cycles=200000){
  const m=this.m,end=m.cycles+Math.min(4000000,Math.max(1,cycles));
  try{
   while(m.cycles<end&&this.busy){
    if(!this.intro&&this.sequence&&!['working','loading','printing','boot'].includes(this.state))this.consume();
    if(!this.busy)break;
    const batch=this.intro||this.capturing||this.checkPattern?80000:3000;
    m.step(Math.min(batch,end-m.cycles));
    this.observe();
    if(m.cycles>this.cycleLimit)throw Error('The Apple did not reach the next prompt. Try Restart.')
   }
  }catch(e){this.state='stopped';this.notice=(e as Error).message;this.capturing=false}
  return this.state
 }
}


function guidance(d:DressMachine){
 if(d.notice)return d.notice;
 const name=d.config.patterns[d.selected].name;
 switch(d.state){
  case 'title':return 'The first track draws the pattern pieces. Return loads the pattern program. You can also choose Load & print.';
  case 'credits':return 'The Apple is asking for the second track. Press Return to load it or use Load & print below.';
  case 'boot':return 'The Apple II is loading the program through its cassette input.';
  case 'menu':return d.loaded<0?'Type 1 to load a piece, or 3 for instructions. Press Return. Load & print sends the original menu keys.':'Type 2 and Return to print '+d.config.patterns[d.loaded].name+'. Enter 1 for another piece or 3 for instructions.';
  case 'source':return 'Type 2 and press Return. The recording uses the Apple’s tape input.';
  case 'turn':return 'Press Return to play '+name+' into the Apple. You can also choose another piece.';
  case 'loading':return 'The original cassette reader is loading '+d.config.patterns[d.loaded].name+'.';
  case 'printing':return 'The Apple is printing '+d.config.patterns[d.loaded].name+'. The pattern may take several seconds.';
  case 'printed':return 'The printer is finished. Enlarge the sheet to inspect the marks, or press Return for the original menu.';
  case 'directions':return 'Type Y and press Return for the next instruction page.';
  case 'return':return 'Press Return for the main menu.';
  default:return 'The Apple is working.'
 }
}
export function mountDress(host:HTMLElement,config:DressConfig){
 const d=new DressMachine(config);
 const root=document.createElement('section');root.className='drs';root.setAttribute('aria-label','Apple II dress pattern and printer');
 root.innerHTML=`<div class="drsTabs"><div role="group" aria-label="Display"><button type="button" class="drsMonitor" aria-pressed="true">Apple II</button><button type="button" class="drsShow" aria-pressed="false">Printout</button></div><div>${config.intro?'<button type="button" class="drsTitle">Title</button>':''}<button type="button" class="drsReset">Restart</button></div></div>
 <div class="drsStage">
  <div class="drsTube"><canvas width="280" height="192" role="img" aria-label="Dress pattern program screen" class="drsScreen"></canvas><input type="text" class="drsKeys" aria-label="Type on the Apple II" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="characters" enterkeyhint="enter"></div>
  <div class="drsRoll" hidden tabindex="0" aria-label="Virtual 132-column paper"><canvas class="drsPaper" width="1320" height="160" role="img" aria-label="Printer sheet"></canvas><span class="drsEmpty">Select a pattern to print.</span></div>
 </div>
 <div class="drsBar"><span class="drsProgress"></span><button type="button" class="drsZoom" disabled>Enlarge</button><button type="button" class="drsSave" disabled>Save text</button></div>
 <p class="drsTip" role="status"></p>
 <div class="drsKeyRow" role="group" aria-label="Apple II keys"></div>
 <div class="drsChoose"><label>Pattern<select aria-label="Piece for cassette input"></select></label><button type="button" class="drsQuick">Load &amp; print</button></div>
 <details><summary>Read as text</summary><pre></pre></details>`;
 host.replaceChildren(root);
 const el=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const monitor=el<HTMLButtonElement>('.drsMonitor'),printed=el<HTMLButtonElement>('.drsShow');
 const terminal=el('.drsTube'),roll=el('.drsRoll');
 const canvas=el<HTMLCanvasElement>('.drsScreen'),ctx=canvas.getContext('2d')!,pixels=ctx.createImageData(280,192);
 const sheet=el<HTMLCanvasElement>('.drsPaper'),pctx=sheet.getContext('2d')!;
 const zoom=el<HTMLButtonElement>('.drsZoom'),save=el<HTMLButtonElement>('.drsSave');
 const tip=el('.drsTip'),stamp=el('.drsProgress'),input=el<HTMLInputElement>('.drsKeys');
 const keyboard=el('.drsKeyRow'),choice=el<HTMLSelectElement>('select'),text=el('pre');
 let lastTitleTime=0;
 let disposed=false,showRoll=false,closeup=false,frame=0,lastBytes=-1,manual=false;
 for(const [i,piece] of config.patterns.entries())choice.add(new Option(piece.name,String(i)));
 choice.value=String(d.selected);
 function focus(){if(!showRoll&&matchMedia('(pointer:fine)').matches)input.focus({preventScroll:true})}
 function show(visible:boolean,keep=false){
  showRoll=visible;roll.hidden=!visible;terminal.hidden=visible;
  monitor.setAttribute('aria-pressed',String(!visible));printed.setAttribute('aria-pressed',String(visible));
  if(!keep){manual=true;if(visible)roll.focus({preventScroll:true});else focus()}
  render()
 }
 function renderSheet(){
  const body=d.sheet;
  sheet.hidden=!body;el('.drsEmpty').hidden=!!body;
  if(!body||body.length===lastBytes)return;
  lastBytes=body.length;
  const rows=body.replace(/\n$/,'').split('\n');
  const h=rows.length*16+22;
  if(h>12000)return;
  sheet.height=h;
  pctx.fillStyle='#fffdf4';pctx.fillRect(0,0,sheet.width,h);
  // The printer emits narrow columns of punctuation. Thicken the tiny
  // marks when fitting a whole sheet, with exact text accessible below.
  pctx.fillStyle=pctx.strokeStyle='#171818';pctx.font='700 16.6px monospace';pctx.textAlign='left';
  const dense=!closeup&&rows.length>66;
  pctx.lineWidth=4.8;pctx.lineJoin='round';
  for(const [r,line] of rows.entries()){
   if(dense)pctx.strokeText(line,4,18+r*16,1312);
   pctx.fillText(line,4,18+r*16,1312)
  }
  sheet.setAttribute('aria-label',config.patterns[d.loaded]?.name+' · '+rows.length+' lines from a 132-column printer.')
 }
 function render(){
  d.m.draw(pixels.data,font);ctx.putImageData(pixels,0,0);
  if(showRoll&&(!d.busy||d.rows<5||d.paper.length-lastBytes>1100))renderSheet();
  const message=guidance(d);if(tip.textContent!==message)tip.textContent=message;
  stamp.textContent=d.state==='printing'?d.rows+' lines':showRoll&&!closeup&&d.rows>66?'Bolder ink · Fit':showRoll?'132 columns':'16K · Integer BASIC';
  const transcript=showRoll?d.sheet||'No printout yet.':d.state==='title'?'Original graphics showing the dress pieces.':d.screen();
  if(text.textContent!==transcript)text.textContent=transcript;
  const complete=d.printed>=0;
  zoom.disabled=save.disabled=!complete;
  input.readOnly=!d.waiting;
  keyboard.querySelectorAll('button').forEach(b=>b.disabled=!d.waiting||(['title','credits'].includes(d.state)&&b.textContent!=='Return'));
 }
 function doWork(){
  if(frame||disposed)return;
  const tick=()=>{
   frame=0;if(disposed)return;
   if(d.state==='title'&&!d.busy){
    const now=performance.now();
    if(lastTitleTime)d.advanceTitle(Math.min(100,now-lastTitleTime)*1020.484);
    lastTitleTime=now
   }else lastTitleTime=0;
   const until=performance.now()+12;
   do{d.run(300000)}while(d.busy&&performance.now()<until);
   if(d.state==='printing'&&!manual&&!showRoll)show(true,true);
   else if(d.state==='printed'&&!manual&&!showRoll)show(true,true);
   else if(d.state==='stopped'&&showRoll)show(false,true);
   else render();
   if(d.busy||d.state==='title')frame=requestAnimationFrame(tick)
  };
  tick()
 }
 function type(value:string){
  if(disposed||!d.waiting||!value)return;
  manual=false;
  if(showRoll)show(false,true);
  d.send(value);doWork();
 }
 function fit(enlarged:boolean){
  closeup=enlarged;roll.classList.toggle('drsLarge',closeup);
  zoom.textContent=closeup?'Fit sheet':'Enlarge';
  roll.scrollTop=roll.scrollLeft=0;lastBytes=-1;if(showRoll)renderSheet()
 }
 function reset(withTitle=false){
  d.reset(withTitle);manual=false;lastBytes=-1;fit(false);show(false,true);doWork()
 }
 function select(i:number){d.select(i);choice.value=String(i);render()}
 function print(i=d.selected){select(i);d.print();manual=false;lastBytes=-1;fit(false);show(false,true);doWork()}
 el('.drsQuick').onclick=()=>print();
 choice.onchange=()=>select(Number(choice.value));
 monitor.onclick=()=>show(false);printed.onclick=()=>show(true);
 el('.drsReset').onclick=()=>reset();
 if(config.intro)el('.drsTitle').onclick=()=>reset(true);
 zoom.onclick=()=>{show(true);fit(!closeup)};
 save.onclick=()=>{
  if(d.printed<0)return;
  const blob=new Blob([d.sheet],{type:'text/plain'}),href=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=href;a.download='pattern-'+(d.printed+1)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(href),4000)
 };
 for(const [name,key] of [['1','1'],['2','2'],['3','3'],['Y','Y'],['Delete','\b'],['Return','\r']]){
  const button=document.createElement('button');button.type='button';button.textContent=name;
  button.onclick=()=>{type(key);focus()};keyboard.append(button)
 }
 const handler=(e:KeyboardEvent)=>{
  if(e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.isComposing||e.repeat||document.querySelector('dialog[open]'))return;
  if(e.target!==input&&e.target!==document.body&&(e.target as HTMLElement)?.id!=='content'&&e.target!==roll)return;
  const k=e.key==='Enter'?'\r':e.key==='Backspace'?'\b':e.key.length===1?e.key.toUpperCase():'';
  if(k){e.preventDefault();type(k)}
 };
 document.addEventListener('keydown',handler);
 input.oninput=()=>{const value=input.value;input.value='';type(value.slice(0,8))};
 input.onbeforeinput=e=>{
  const kind=(e as InputEvent).inputType;
  if(kind==='deleteContentBackward'||kind==='insertLineBreak'){e.preventDefault();type(kind==='insertLineBreak'?'\r':'\b')}
 };
 doWork();
 return {machine:d,select,print,reset,send:type,showPrint:()=>show(true),dispose(){disposed=true;cancelAnimationFrame(frame);document.removeEventListener('keydown',handler);root.remove()}}
}
