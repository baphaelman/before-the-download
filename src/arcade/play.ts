import { $,set,show,sha } from '../settings';
import { makeComputer,scene } from './game';
import { readPage } from './read';
import layout from './layout.json';
import {mountSource} from '../print/view';
import {icon} from '../icons';

const field=$('field') as HTMLCanvasElement,ctx=field.getContext('2d')!;
let cart:Uint8Array|undefined,board:ReturnType<typeof makeComputer>|undefined;
let waiting=false,running=false,time=0,target=120,turn=0,frame=0,accumulator=0,previous=0;
let request=0;
async function recover(){
 const page=$('stripPNG') as HTMLImageElement;
 await page.decode();
 const bytes=readPage(page);
 if(await sha(bytes)!==layout.hash)throw Error('The dots did not match the published program.');
 return bytes
}
function describe(){
 const r=board!.ram;
 set('stars','Stars '+r[4]+' / 8');set('life','Misses '+r[5]+' / 3')
}
function display(){
 scene(ctx,board!.ram,time);describe()
}
function banner(message:string,button:string){
 $('gameBanner').replaceChildren();show('gameBanner',true);
 const l=document.createElement('h3');l.textContent=message;
 const b=document.createElement('button');b.className='cta';b.id='begin';b.textContent=button;
 b.onclick=()=>{if(!board||board.ram[0]!==1)reset();resume()};
 $('gameBanner').append(l,b);set('pauseGame','Resume');
 ($('pauseGame') as HTMLButtonElement).disabled=true;
}
function reset(){
 board=makeComputer(cart!,1+Math.floor(Math.random()*255));time=0;turn=0;target=120;display()
}
export async function showGame(){
 const id=++request;stop();set('result','Reading the barcode…');
 $('gameHeader').innerHTML=`<div class="trail"><a class="link" href="#extras">${icon('left')} Modern examples</a><span class="mono">New example · 6502</span></div>
 <header class="exhibitHead"><div><h1>Star Catch</h1><div class="factsLine"><span>Paper Programs</span><span>Written in 2026</span><span>160 bytes</span></div></div><p>Catch eight stars before you miss three. Use the arrow keys or drag the ship.</p></header>`;
 mountSource($('gamePaper'),{id:'star-catch',title:'Star Catch'});
 $('gamePaper').classList.remove('scanning');
 void $('gamePaper').offsetWidth;
 $('gamePaper').classList.add('scanning');
 show('gameBanner',false);set('pauseGame','Pause');
 ($('pauseGame') as HTMLButtonElement).disabled=true;
 try{
  cart=cart||await recover();
  if(id!==request||$('game').hidden)return;
  reset();waiting=true;set('result','Move left or right to start.');
 }catch{
  set('result','The strip could not be verified. Please reload the page.');
  show('gameBanner',false)
 }
}
function tick(now:number){
 if(!running||!board)return;
 accumulator+=Math.min(85,Math.max(0,now-previous));previous=now;
 const stepMs=($('relax') as HTMLInputElement).checked?2000/30:1000/30;
 while(accumulator>=stepMs){
  accumulator-=stepMs;time++;
  if(turn)target=Math.min(226,Math.max(14,board.ram[1]+turn*6));
  board.step(target);
  if(board.ram[0]>1){
   const won=board.ram[0]===2;
   display();stop();banner(won?'Eight stars caught!':'Flight over','Play again');
   set('result',won?'You caught all eight stars.':'You caught '+board.ram[4]+' of 8 stars. Try half speed for more time.');
   $('begin').focus({preventScroll:true});return
  }
 }
 display();frame=requestAnimationFrame(tick)
}
function resume(){
 if(!board||running)return;
 show('gameBanner',false);set('pauseGame','Pause');
 ($('pauseGame') as HTMLButtonElement).disabled=false;
 waiting=false;set('result','Eight catches win. Press P to pause.');running=true;previous=performance.now();accumulator=0;field.focus({preventScroll:true});
 frame=requestAnimationFrame(tick)
}
function stop(){
 waiting=false;running=false;turn=0;cancelAnimationFrame(frame)
}
function pause(){
 if(running){stop();banner('Paused','Resume game');$('begin').focus({preventScroll:true})}
}
export function leaveGame(){
 request++;stop();board=undefined
}
$('pauseGame').onclick=pause;
function key(e:KeyboardEvent){
 if((e.target as Element)?.closest?.('input,select,textarea,.plate')||$('game').hidden||($('zoom') as HTMLDialogElement).open||!board||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;
 if(waiting&&(e.key==='Enter'||e.key===' ')&&e.target===field){resume();e.preventDefault();return}
 if(!waiting&&(e.key==='Escape'||e.code==='KeyP')){
   if(running)pause();else if(board.ram[0]===1)resume();return;
 }
 const dir=e.key==='ArrowLeft'||e.code==='KeyA'?-1:e.key==='ArrowRight'||e.code==='KeyD'?1:0;
 if(dir&&waiting)resume();
 if(!dir||!running)return;
 turn=dir;target=board.ram[1]+dir*7;e.preventDefault()
}
window.addEventListener('keydown',key);
window.addEventListener('keyup',e=>{if(['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code))turn=0});
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
function steer(e:PointerEvent){
 if(!running)return;
 const box=field.getBoundingClientRect();turn=0;target=(e.clientX-box.left)*240/box.width
}
field.onpointerdown=e=>{if(waiting)resume();field.setPointerCapture(e.pointerId);steer(e)};
field.onpointermove=e=>{if(e.buttons||e.pointerType==='mouse')steer(e)};
for(const side of [-1,1]){
 const b=$(side<0?'left':'right');
 b.onpointerdown=e=>{if(waiting)resume();if(running){e.preventDefault();b.setPointerCapture(e.pointerId);turn=side;target=board!.ram[1]+side*16}};
 b.onpointerup=b.onlostpointercapture=b.onpointercancel=()=>{turn=0};
 b.onclick=e=>{if(waiting)resume();if(!e.detail&&board&&running)target=board.ram[1]+side*18}
}

$('zoom').addEventListener('paper-inspect',()=>{if(running)pause()});
