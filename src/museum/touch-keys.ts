// Phone and tablet keys under a program's screen, from src/gallery/phone-keys.json.
// Only on touch screens: a desktop keeps its own keyboard and the original rows.
//  keys        exactly the keys the program reads, arrows as a pad
//  type        one button opens the phone keyboard, plus keys a phone lacks
//  instrument  the keys the program plays, where they sit on the Apple II keyboard
// A key button never focuses a text field, so the phone keyboard opens only
// from the Keyboard button (and, for typed programs, a tap on the screen).
import table from '../gallery/phone-keys.json';
import {escape} from '../settings';

type Entry={kind:'keys'|'type'|'instrument'|'screen'|'none',keys:string[],typing?:boolean,own?:boolean,labels?:Record<string,string>};
const data=table as Record<string,Entry>;
export const touchScreen=()=>matchMedia('(pointer:coarse)').matches;
export const phoneKeys=(id:string):Entry|undefined=>data[id];

const arrows=['←','↑','↓','→'];
const spoken:Record<string,string>={'←':'Left','↑':'Up','↓':'Down','→':'Right','⌫':'Backspace',Esc:'Escape',',':'Comma','.':'Period','/':'Slash',';':'Semicolon','-':'Minus','*':'Asterisk'};
// Apple II Plus rows, offset in key widths from the number row.
const rows:[string,number][]=[['1234567890:-',0],['QWERTYUIOP',.5],['ASDFGHJKL;',.75],['ZXCVBNM,./',1.25]];
function place(k:string){
 for(const [i,[row,offset]] of rows.entries()){const at=row.indexOf(k);if(at!==-1)return {row:i,at:(offset+at)*4}}
}
const button=(k:string,label:string)=>`<button type="button" class="secondary" data-key="${escape(k)}" aria-label="${escape(spoken[k]??label)}">${escape(label)}</button>`;

// The panel for this program, or '' (desktop, a program without keys, or one whose player brings its own).
export function touchPanel(id:string){
 const e=data[id];
 if(!e||e.own||!touchScreen()||!['keys','type','instrument'].includes(e.kind))return '';
 const label=(k:string)=>e.labels?.[k]??k;
 const typeKey=`<button type="button" class="typeKey ${e.kind==='type'?'cta':'secondary'}" aria-label="Open the phone keyboard"><span>Keyboard</span></button>`;
 const typing=e.kind==='type'||e.typing;
 let body='';
 if(e.kind==='instrument'){
  const placed=e.keys.map(k=>({k,p:place(k)}));
  const keyed=placed.filter(x=>x.p) as {k:string,p:{row:number,at:number}}[];
  const left=Math.min(...keyed.map(x=>x.p.at)),right=Math.max(...keyed.map(x=>x.p.at))+4;
  const used=[...new Set(keyed.map(x=>x.p.row))].sort();
  body=`<div class="keyWall" style="--cols:${right-left}">`+used.map((r,n)=>keyed.filter(x=>x.p.row===r).map(x=>
   button(x.k,label(x.k)).replace('<button ',`<button style="grid-area:${n+1}/${x.p.at-left+1}/auto/span 4" `)).join('')).join('')+'</div>'+
   `<div class="keyGrid">${placed.filter(x=>!x.p).map(x=>button(x.k,label(x.k))).join('')}${typing?typeKey:''}</div>`
 }else{
  const pad=arrows.every(a=>e.keys.includes(a));
  // Four or more digits get a row of their own, like a number row.
  const digits=e.keys.filter(k=>/^\d$/.test(k)),row=digits.length>=4?digits:[];
  const rest=e.keys.filter(k=>(!pad||!arrows.includes(k))&&!row.includes(k));
  body=(pad?`<div class="arrowPad">${arrows.map(a=>button(a,a)).join('')}</div>`:'')+
   `<div class="keyGrid">${e.kind==='type'?typeKey:''}${rest.map(k=>button(k,label(k))).join('')}${e.kind!=='type'&&typing?typeKey:''}</div>`+
   (row.length?`<div class="digitRow" style="--cols:${row.length>7?Math.ceil(row.length/2):row.length}">${row.map(k=>button(k,k)).join('')}</div>`:'')
 }
 return `<div class="touchKeys" data-kind="${e.kind}" role="group" aria-label="Program keys">${body}</div>`
}

// Binds the panel. press receives a key name; leave it out when the player
// already binds every button[data-key] in its section (the Apple II does).
// field is the text field the Keyboard button opens.
export function wireTouch(root:HTMLElement,id:string,field:()=>HTMLInputElement|null|undefined,press?:(k:string)=>void){
 const panel=root.querySelector<HTMLElement>('.touchKeys');
 if(!panel)return {quiet:false};
 const e=data[id],quiet=e.kind!=='type';
 // A tap on a key must not move focus: an open phone keyboard stays open, a closed one stays closed.
 panel.addEventListener('mousedown',ev=>ev.preventDefault());
 if(press)for(const b of panel.querySelectorAll<HTMLButtonElement>('button[data-key]'))b.onclick=()=>press(b.dataset.key!);
 const open=panel.querySelector<HTMLButtonElement>('.typeKey');
 const show=()=>{
  if(!open)return;
  const up=document.activeElement===field()&&!!field();
  open.querySelector('span')!.textContent=up?'Hide keyboard':'Keyboard';
  open.setAttribute('aria-label',up?'Hide the phone keyboard':'Open the phone keyboard')
 };
 if(open){
  open.onclick=()=>{
   const f=field();
   if(!f||f.hidden)return;
   if(document.activeElement===f){f.blur();return}
   if(f.inputMode==='none')f.inputMode='text';
   f.focus({preventScroll:true});
   f.scrollIntoView({block:'nearest'})
  };
  root.addEventListener('focusin',show);root.addEventListener('focusout',()=>setTimeout(show))
 }
 // In key and instrument programs a tap on the screen does not open the phone keyboard,
 // and the field asks for none unless the Keyboard button opened it.
 const f=field();
 if(quiet&&f){
  f.closest('.monitorText')?.classList.add('touchQuiet');
  f.inputMode='none';f.addEventListener('blur',()=>{f.inputMode='none'})
 }
 return {quiet}
}
