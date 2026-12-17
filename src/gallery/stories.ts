import {computer} from '../../vendor/basicode/reader.js';
import stitches from './stitches.json';
import {listening,television,select,verify} from './finds-player';
const el=<T extends HTMLElement=HTMLElement>(s:string)=>document.getElementById(s) as T;
const group=(sel:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(sel));

// The archive uses CRLF. The CD's programs use CR. Only normalize the
// line endings, then compare every byte against the decoded recording.
const sourceURL='https://raw.githubusercontent.com/robhagemans/basicode/master/Best_of_Basicode_5/';
const programs=[
 ['05L_Hoofdrekenen.bc2','cd571624070f912b41d39c4bb9e0c073687bf2f0fb323c6f121916b590bc5343'],
 ['05R_Bingo75.bc2','0aed4030aeda4a3b1931f18d537e58727077fea237a570da0fabf1d9a722a2e8']
];
const checked=new Map<number,string>();
async function fromDisc(channel:number){
 const cached=checked.get(channel);
 if(cached)return cached;
 const [name,hash]=programs[channel];
 const result=await fetch(sourceURL+name,{referrerPolicy:'no-referrer',credentials:'omit',signal:AbortSignal.timeout(20000)});
 if(!result.ok)throw Error('Unavailable');
 const bytes=new Uint8Array(await result.arrayBuffer());
 if(bytes.length>17000)throw Error('File changed');
 const text=String.fromCharCode(...bytes).replaceAll('\r\n','\r');
 await verify(Uint8Array.from(text,c=>c.charCodeAt(0)),hash);
 const source=text.replaceAll('\r','\n');checked.set(channel,source);return source
}

function knit(){
 const buttons=group('[data-stitch]'),caption=el('stitchCaption');
 const text:Record<string,string>={
  '14':'Beside 14, count the holes in groups of 7, 2 and 5. Follow the dark stitches the other way across the leaves.',
  '20':'Look beside 20. A single hole picks out the stem, one stitch wide.',
  '30':'Two groups of holes beside 30 make the red petals. The gap between them stays cream.',
  star:'Find the star on the left. When it reached the slot, the needles were reading seven rows below it. That’s where the red starts.',
  all:caption.textContent!
 };
 for(const b of buttons)b.onclick=()=>{
  const key=b.dataset.stitch!,row=stitches.find((r:any)=>key==='star'?r.row===31:String(r.printed)===key);
  select(buttons,b);caption.textContent=text[key];
  for(const [selector,grid,w,h,dx,dy] of [['.studyCard','card',998,1652,0,0],['.studyWool','swatch',208,320,176,32]] as const){
   const overlay=document.querySelector<HTMLElement>(selector+' i')!;
   overlay.replaceChildren();overlay.classList.toggle('starCue',key==='star'&&grid==='card');
   if(!row)continue;
   for(const x of row.holes){
    const [cx,cy]=row[grid][x-1],mark=document.createElement('i');
    mark.style.left=100*(cx-dx)/w+'%';mark.style.top=100*(cy-dy)/h+'%';
    overlay.append(mark)
   }
  }
 }
}
function desk(before:()=>void){
 const dialog=el<HTMLDialogElement>('radioDialog'),canvas=el<HTMLCanvasElement>('radioCanvas'),input=el<HTMLInputElement>('radioKeyboard');
 const hint=el('radioHint'),keys=el('radioKeys'),printer=el<HTMLDialogElement>('radioPrintout'),paper=el<HTMLButtonElement>('radioPaper');
 let app:any,channel=0,timer=0,last='';
 const send=(text:string)=>{
  input.focus({preventScroll:true});
  for(const c of text)app?.pressKey(c.charCodeAt(0))
 };
 const gameHelp=(s:string):[string,string[]]=>{
  if(/V *?= *?VERVOLG/.test(s))return ['V means continue. Press V for the next prompt.',['V']];
  if(s.includes('SPATIE = GETAL'))return ['Space draws a number. S stops the draw and gives you a choice to continue or return to the menu.',['Space','S']];
  if(s.includes('D = DOORGAAN'))return ['M returns to the menu. D continues the draw.',['M','D']];
  if(s.includes('M = MENU'))return ['M takes you back to the menu. Choose Printer to see anything you printed.',['M']];
  if(s.includes('STAAT PRINTER'))return ['Is the printer on? J means yes. The Printer button here shows the paper. N means no.',['J','N']];
  if(/NAAM KAARTJE +[0-9]/.test(s))return ['Type a nickname up to 12 characters and press Return.',['Return']];
  if(s.includes('J/N'))return ['Give each card a different name? Press J for yes or N for no.',['J','N']];
  if(s.includes('BEELDSCHERM'))return ['Choose B to see the cards on screen or P to print them.',['B','P']];
  if(s.includes('KAARTJES OP SCHERM'))return ['K makes cards. B starts the bingo draw. U gives instructions in Dutch. E ends the program.',['K','B','U','E']];
  if(s.includes('DRUK SPATIE'))return ['Press Space to continue.',['Space']];
  if(s.includes('DRUK TOETS'))return ['Press any key to continue.',['Space']];
  return ['The program is in Dutch. Use the keyboard or the letter keys here.',['Space','M']]
 };
 const mathHelp=(s:string):[string,string[]]=>{
  if(s.includes('HOE HEET JIJ'))return ['“What’s your name?” Type a nickname, then press Return. Leave it blank to be called vriend, or friend.',['Return']];
  if(s.includes('WAT VOOR SOMMEN'))return ['Choose a number. 1 adds, 2 subtracts, 3 practises times tables, 4 divides and 5 explains in Dutch.',['1','2','3','4','5']];
  if(s.includes('HOE MOEILIJK'))return ['How difficult? Choose 1 for numbers up to 20 or 2 for numbers up to 100.',['1','2']];
  if(s.includes('NOG MEER'))return ['Another round? J means yes, N means no.',['J','N']];
  if(s.includes('DRUK EEN TOETS'))return ['Press any key to continue.',['Space']];
  return ['Type your answer and press Return. Three digits go straight in. Press H for help with the sum.',['H','Backspace','Return']]
 };
 function refresh(){
  const s=app.display.content.join('\n');
  if(s===last&&app.running)return;
  el('radioText').textContent=s;last=s;
  const [tip,choices]=app.running?(channel?gameHelp:mathHelp)(s.toUpperCase()):['This run has ended. Choose Restart to play again.',[] as string[]];
  if(hint.textContent===tip)return;
  hint.textContent=tip;
  keys.replaceChildren();
  for(const c of choices as string[]){
   const b=document.createElement('button');b.textContent=c;b.type='button';
   b.onclick=()=>send(c==='Return'?'\r':c==='Space'?' ':c==='Backspace'?'\b':c);keys.append(b)
  }
 }
 let program='',opening=0;
 function restart(){
  app.listen();app.clearOutput();last='';app.load(program);
  input.value='';input.focus({preventScroll:true});refresh()
 }
 const panel=dialog.querySelector<HTMLElement>('.radioContents')!,loading=el('radioLoading');
 for(const b of group('[data-code]'))b.onclick=async()=>{
  before();channel=+b.dataset.code!;
  const token=++opening;
  el('radioTitle').textContent=channel?'Bingo 75':'Hoofdrekenen';
  el('radioChannel').textContent=channel?'Right channel · Bingo':'Left channel · Mental arithmetic';
  paper.hidden=!channel;
  panel.hidden=true;loading.hidden=false;loading.textContent='Reading the program from Rob Hagemans’s archive on GitHub…';
  dialog.showModal();
  try{
   const source=await fromDisc(channel);
   if(!dialog.open||opening!==token)return;
   program=source;
   app??=computer(canvas);
   app.on_print=(s:string)=>{printer.querySelector('pre')!.textContent=s;paper.disabled=!s.length};
   panel.hidden=false;loading.hidden=true;
   restart();timer=window.setInterval(refresh,85)
  }catch(err){
   if(!dialog.open||opening!==token)return;
   panel.hidden=true;loading.hidden=false;
   loading.textContent=err instanceof Error&&err.message.includes('changed')?'This file differs from the CD. We stopped before running it.':'The program couldn’t open. Close this window and try again. You can still hear the recording.';
  }
 };
 paper.onclick=()=>printer.showModal();
 el('saveCards').onclick=()=>{
  const lines=(printer.querySelector('pre')!.textContent||'').split('\n');
  const sheet=document.createElement('canvas');
  const ctx=sheet.getContext('2d')!;
  const font='28px monospace';ctx.font=font;
  sheet.width=Math.ceil(Math.max(40,...lines.map(v=>v.length))*ctx.measureText('0').width)+96;
  sheet.height=lines.length*36+92;
  ctx.fillStyle='#fffdf6';ctx.fillRect(0,0,sheet.width,sheet.height);
  ctx.font=font;ctx.fillStyle='#211e19';lines.forEach((line,i)=>ctx.fillText(line,48,68+i*36));
  const link=document.createElement('a');link.href=sheet.toDataURL();link.download='bingo-75-printout.png';link.click()
 };
 printer.querySelector('button')!.onclick=()=>printer.close();
 el('radioRestart').onclick=restart;
 el('radioClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{++opening;clearInterval(timer);app?.end();app?.quiet()});
 input.addEventListener('keydown',e=>{
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Enter'||e.key==='Backspace'){
   e.preventDefault();send(e.key==='Enter'?'\r':channel===0&&app.program.current_line===10520?'\b':'\x7f')
  }
 });
 input.addEventListener('beforeinput',e=>{
  if(e.inputType==='deleteContentBackward'){e.preventDefault();send(channel===0&&app.program.current_line===10520?'\b':'\x7f')}
 });
 input.oninput=e=>{
  if((e as InputEvent).isComposing)return;
  send(input.value.replace(/[^ -~]/g,'').slice(0,40));input.value=''
 };
}

export function stories(){
 const tv=television(),stop=listening();
 knit();desk(()=>{stop();tv.pause()});
 el('tvRun').addEventListener('click',stop);
 for(const b of group('[data-head]'))b.addEventListener('click',tv.pause);
 function leave(){stop();tv.close()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();tv.pause()}});
 window.addEventListener('pagehide',leave);
 let showing=false;
 return {
  route(inside:boolean){
   if(showing)leave();
   if(inside)tv.open()
   showing=inside
  }
 }
}
