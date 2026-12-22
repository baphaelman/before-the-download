import type {Apple} from './computer';
import {escape} from '../settings';
import {touchScreen} from '../museum/touch-keys';

const arrows=['←','↑','↓','→'];
const codes:Record<string,number>={Return:13,Esc:27,Space:32,'⌫':8,Tab:9,'Ctrl+Q':17,'Ctrl+R':18};
const names:Record<string,string>={'←':'Left','↑':'Up','↓':'Down','→':'Right','⌫':'Backspace'};
const extra:Record<string,string[]>={
  'bongo-bash':[...arrows,'Ctrl+Q'],'mouse-busters':[...arrows,'Ctrl+R'],
  'marble-mania':arrows,'comet-quiz':arrows,tornado:arrows,
  'm-battleship':[...arrows,'K','Y','N'], 'one-liners':['←','→'],'cauzin-demo':['←','→'],
  'organ-apple':['Z','X','C','V','B','N','M','Q','W','E','R','T','Y','U'],
  'tower-puzzle':['1','2','3'],'stack-attack':['1','2','3','4'],
  'ladybug':[...arrows,'−'],lunatic:arrows,'ecto-blaster':arrows,
  'apple-badminton':['A','D','F','J','L','K']
};
const paddle=new Set(['ladybug','lunatic','ecto-blaster','apple-badminton']);
function directions(id:string){
  if(id==='m-battleship')return [74,73,44,76];
  if(['marble-mania','tornado','comet-quiz'].includes(id))return [74,73,77,75];
  if(['bongo-bash','mouse-busters'].includes(id))return [8,65,90,21];
  return [8,11,10,21]
}
export function pads(id:string){
  const choices=extra[id];
  if(!choices)return '';
  const label=id==='apple-badminton'?['A ←','D →','F · Hit','J ←','L →','K · Hit']:choices;
  return '<div class="guestPad" role="group" aria-label="Program keys">'+choices.map((k,i)=>
    '<button class="secondary" type="button" data-key="'+k+'" aria-label="'+(names[k]||label[i])+'">'+escape(label[i])+'</button>'
  ).join('')+'</div>'
}

// Only the active screen receives guest keys. A native, transparent text
// field keeps OS keyboards, paste and composition available on touchscreens.
export function bindKeys(root:HTMLElement,id:string,machine:()=>Apple,send:(text:string)=>void,unlock:()=>void){
  const entry=root.querySelector<HTMLInputElement>('#line')!;
  // On a touch screen focusing the field would open the phone keyboard: only
  // the Keyboard button does that there (src/museum/touch-keys.ts).
  const touch=touchScreen();
  // The Tomorrow's World program asks for a name. An Apple II Plus has no accents:
  // é becomes E instead of disappearing.
  const plain=(s:string)=>id==='tomorrows-world'?s.normalize('NFD').replace(/[\u0300-\u036f]/g,''):s;
  const focus=()=>{if(!touch)entry.focus({preventScroll:true})};
  const held=new Map<string,{port:number,before:number,expires:number,stop:number}>();
  const pad=paddle.has(id),match=id==='apple-badminton';
  function active(k:string,m:Apple){
    if(!pad)return false;
    if(match)return (!m.text||m.line===7590||m.line===7600)&&['A','D','F','J','L','K'].includes(k);
    if(id==='ecto-blaster'&&k==='Space')return true;
    return arrows.includes(k)&&!m.text
  }
  function apply(){
    if(!pad)return;
    const m=machine();
    const axis=(minus:string,plus:string)=>held.has(minus)?0:held.has(plus)?255:128;
    if(match){
      m.axes[0]=axis('A','D');m.axes[1]=axis('J','L');
      m.buttons[0]=held.has('F');m.buttons[1]=held.has('K')
    }else{
      m.axes[0]=axis('←','→');
      m.axes[1]=id==='lunatic'?axis('↓','↑'):axis('↑','↓');
      if(id==='ecto-blaster')m.buttons[0]=held.has('Space')
    }
  }
  const channel=(k:string)=>match?({A:0,D:0,F:2,J:1,L:1,K:3} as Record<string,number>)[k]:k==='Space'?2:k==='←'||k==='→'?0:1;
  const clear=()=>{held.clear();apply()};
  const release=(k:string)=>{
    const press=held.get(k);if(!press)return;
    const later=()=>{
      if(held.get(k)!==press)return;
      // Never release a paddle in the middle of the Apple timing loop.
      const m=machine(),now=performance.now();
      if(now<press.stop&&(now<press.expires||m.samples[press.port]===press.before||press.port<2&&m.cycles-m.triggered<3000)){
        window.setTimeout(later,24);return
      }
      held.delete(k);apply()
    };
    later()
  };
  function key(k:string,repeat=false){
    unlock();
    const m=machine();
    if(active(k,m)){
      if(!repeat){
        const now=performance.now(),port=channel(k);
        held.set(k,{port,before:m.samples[port],expires:now+110,stop:now+1400});apply()
      }
      return
    }
    if(repeat)return;
    const dir=arrows.indexOf(k);
    const code=dir!==-1?directions(id)[dir]:codes[k]??(k==='−'?45:k.length===1?k.charCodeAt(0):/^Ctrl\+[A-Z]$/.test(k)?k.charCodeAt(5)-64:-1);
    if(code>0&&code<128)send(String.fromCharCode(code))
  }
  for(const b of root.querySelectorAll<HTMLButtonElement>('button[data-key]')){
    const k=b.dataset.key!;
    let down=false;
    b.onpointerdown=e=>{
      down=false;
      if(!active(k,machine())||e.button!==0)return;
      b.setPointerCapture(e.pointerId);down=true;key(k);e.preventDefault()
    };
    b.onpointerup=()=>{if(down)release(k)};
    b.onlostpointercapture=()=>{if(down&&held.has(k))release(k)};
    b.onclick=e=>{
      if(!down||e.detail===0){key(k);release(k)}
      down=false;focus()
    };
    b.onpointercancel=()=>{down=false;release(k)}
  }
  const alias:Record<string,string>={ArrowLeft:'←',ArrowRight:'→',ArrowDown:'↓',ArrowUp:'↑',Enter:'Return',Escape:'Esc',Backspace:'⌫',' ':'Space'};
  function handle(e:KeyboardEvent){
    if(e.defaultPrevented||e.metaKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
    if(e.target!==entry&&e.target!==document.body&&(e.target as HTMLElement)?.id!=='content')return;
    const k=alias[e.key]??plain(e.key).toUpperCase();
    if(e.ctrlKey&&!['Q','R'].includes(k))return;
    if(!alias[e.key]&&k.length!==1)return;
    e.preventDefault();key(e.ctrlKey?'Ctrl+'+k:k,e.repeat)
  }
  function up(e:KeyboardEvent){release(alias[e.key]??e.key.toUpperCase())}
  const input=()=>{if(entry.value){unlock();send(plain(entry.value));entry.value=''}};
  entry.oncompositionend=input;
  entry.oninput=e=>{if(!(e as InputEvent).isComposing)input()};
  entry.onbeforeinput=e=>{
    const type=(e as InputEvent).inputType;
    if(type==='deleteContentBackward'||type==='insertLineBreak'){e.preventDefault();key(type==='insertLineBreak'?'Return':'⌫')}
  };
  entry.onpaste=e=>{e.preventDefault();unlock();send(plain(e.clipboardData?.getData('text/plain')??''))};
  entry.onblur=clear;
  window.addEventListener('keydown',handle);window.addEventListener('keyup',up);window.addEventListener('blur',clear);
  return {focus,clear,dispose(){
    window.removeEventListener('keydown',handle);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear)
  }}
}
