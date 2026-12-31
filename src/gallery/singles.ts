import {computer} from '../../vendor/basicode/reader.js';

type Load=(key:'race'|'digital',signal:AbortSignal)=>Promise<string>;
const steering:Record<string,string>={ArrowLeft:'J',ArrowUp:'I',ArrowRight:'K',ArrowDown:'M'};

// These are captures of actual runs, not imitations of either computer.
function compare(group:HTMLElement){
 const keys=Array.from(group.querySelectorAll('button'));
 const images=Array.from(group.querySelectorAll('img'));
 const thames=group.dataset.views==='thames';
 let current=0;
 function choose(i:number){
  current=(i+images.length)%images.length;
  images.forEach((img,j)=>{img.hidden=j!==current;keys[j].setAttribute('aria-pressed',String(j===current))})
 }
 keys.forEach((key,i)=>{
  key.onclick=()=>choose(i);
  key.onkeydown=event=>{
   const step=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'||(thames&&event.key===' ')?1:0;
   if(!step||event.metaKey||event.ctrlKey||event.altKey)return;
   event.preventDefault();
   if(!event.repeat){choose(current+step);keys[current].focus({preventScroll:true})}
  }
 });
 if(thames){
  const article=group.closest('article')!;
  article.addEventListener('keydown',event=>{
   if(event.target!==article||event.key!==' ')return;
   event.preventDefault();if(!event.repeat)choose(current+1)
  })
 }
}

export function singles(load:Load,before:()=>void){
 for(const group of document.querySelectorAll<HTMLElement>('[data-views]'))compare(group);
 let active:(()=>void)|undefined;
 function stop(){active?.();active=undefined}
 for(const panel of document.querySelectorAll<HTMLElement>('[data-basicode]')){
  const race=panel.dataset.basicode==='race';
  const button=panel.querySelector('button')!,initial=button.textContent!;
  const status=panel.querySelector<HTMLElement>('[role=status]')!,credit=status.textContent!;
  const screen=panel.querySelector('canvas')!,preview=panel.querySelector('img')!;
  const buttons=Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-send]'));
  const text=panel.querySelector('pre');
  let app:ReturnType<typeof computer>,job:AbortController|undefined,update=0;
  const enable=(yes:boolean)=>buttons.forEach(b=>b.disabled=!yes);
  function reset(){
   job?.abort();job=undefined;
   clearInterval(update);
   app?.end();app?.quiet();enable(false);
   screen.hidden=true;preview.hidden=false;
   status.textContent=credit;button.textContent=initial;button.disabled=false;
   if(text)text.textContent=''
  }
  function press(key:string){
   if(!app?.running)return;
   screen.focus({preventScroll:true});app.pressKey(key.charCodeAt(0))
  }
  enable(false);
  buttons.forEach(b=>b.onclick=()=>press(b.dataset.send!));
  // Catch the original keys before the interpreter so it sees a single,
  // upper-case letter, even when Caps Lock is off.
  screen.addEventListener('keydown',e=>{
   if(!race||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
   const key=steering[e.key]||e.key.toUpperCase();
   if(!/^[YNIJMKS ]$/.test(key))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!e.repeat)press(key)
  },true);
  button.onclick=async()=>{
   const stopping=!race&&!!app?.running;
   stop();if(stopping)return;
   before();active=reset;
   const request=job=new AbortController();
   button.disabled=true;button.textContent='Reading…';
   status.textContent=race?'Checking the cassette text against the radio recording…':'Checking the text against the record’s right channel…';
   try{
    const source=await load(race?'race':'digital',request.signal);
    if(request.signal.aborted)return;
    app??=computer(screen);
    // The original busy loop has no clock. Yield after the game draws
    // each move (1880 branches back to 1490), without slowing setup,
    // changing a single instruction or altering other BASICODE programs.
    if(race)app.on_program_load=(program:any)=>{program.line_numbers[1880].delay=160};
    app.listen();app.load(source);
    screen.hidden=false;preview.hidden=true;
    button.textContent=race?'Restart':'Stop';enable(true);
    status.textContent=race?'7,411 bytes checked against the broadcast.':'1,396 bytes checked against the record.';
    if(race){
     screen.focus({preventScroll:true});
     update=window.setInterval(()=>{
      const output=app.display.content.join('\n');
      if(text&&text.textContent!==output)text.textContent=output;
      if(!app.running){clearInterval(update);enable(false);status.textContent='Race over. Restart to play again.'}
     },80)
    }
   }catch(error){
    if(request.signal.aborted)return;
    stop();
    status.textContent=error instanceof Error&&error.message.includes('changed')?'Archive copy changed. Playback blocked.':'Archive unavailable. Try again later.';
    button.textContent='Try again'
   }finally{if(!request.signal.aborted)button.disabled=false}
  }
 }
 window.addEventListener('gallery-leave',stop);
 window.addEventListener('pagehide',stop);
 return stop
}
