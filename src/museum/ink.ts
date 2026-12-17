// Colors are sampled from the same palette the interpreter renders.
import {palette} from '../interpreter/graphics.js';
const low=['Black','Crimson','Violet','Magenta','Green','Gray','Sky blue','Lavender','Olive','Orange','Gray','Pink','Bright green','Yellow','Aqua','White'];
const high=['Black','Green','Violet','White','Black','Orange','Blue','White'];
const indices=[0,12,3,15,0,9,6,15];
export function makePalette(host:HTMLElement,hires:boolean,select:(n:number)=>void){
 const buttons:HTMLButtonElement[]=[];
 host.setAttribute('role','group');
 host.setAttribute('aria-label',hires?'Drawing colors 0 through 7':'Brush colors 0 through 15');
 for(const [n,name] of (hires?high:low).entries()){
  const rgb=palette[hires?indices[n]:n];
  const b=document.createElement('button');
  b.type='button';b.dataset.color=String(n);
  b.title=n+' · '+name;b.setAttribute('aria-label',b.title);
  b.textContent=String(n);
  const [r,g,blue]=rgb.map(v=>v<=10?v/3294.6:Math.pow((v/255+.055)/1.055,2.4));
  b.style.color=r*.2126+g*.7152+blue*.0722>.179?'#000':'#fff';
  b.style.backgroundColor='rgb('+rgb.join(',')+')';
  b.onclick=()=>select(n);
  b.onkeydown=event=>{
   const dx=({ArrowLeft:-1,ArrowRight:1,ArrowDown:8,ArrowUp:-8} as Record<string,number>)[event.key];
   if(!dx)return;
   event.preventDefault();buttons[(n+dx+buttons.length)%buttons.length].focus({preventScroll:true})
  };
  buttons.push(b);host.append(b)
 }
 return {
  enabled(on:boolean){for(const b of buttons)b.disabled=!on},
  show(n:number){buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)))}
 }
}
export function inkCode(text:string,maximum:number){
 const s=text.trim();
 return /^\d+$/.test(s)&&Number(s)<=maximum?Number(s):undefined
}
