import {$,download} from '../settings';
import {icon} from '../icons';
import {detokenize,runBasic} from '../interpreter/index.js';
import {speakerPort,wave,type Tone} from './index';
import {renderTrack,frequency,type Note} from './track';

const style=`<style>
#panel .tune{min-width:0}
.tune #roll{display:block;width:100%;height:auto;aspect-ratio:3.1;min-height:132px;border-radius:7px;margin:18px 0 0;background:#101e32;touch-action:pan-y}
.tune #roll:focus-visible{outline:3px solid var(--blue);outline-offset:4px}
.tune #song{height:54px}
#panel .tune h2{font-size:clamp(23px,2.3vw,31px);margin:0}
#panel .tune .soundReadout{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:26px;color:var(--blue);font:500 13px/1.5 var(--mono);margin:10px 0}
#panel .tune .soundReadout output{white-space:nowrap}
.tune .musicKeys{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:clamp(3px,.45vw,7px);margin:14px 0 0}
.tune .musicKeys button{position:relative;display:grid;place-items:center;font:500 18px var(--mono);height:clamp(43px,4.1vw,58px);border-radius:5px;background:#fffef8;border:1px solid #b9b8a9;box-shadow:inset 0 -4px 0 #e3e1d6;padding:0 0 3px;transition:none}
.tune .musicKeys button:before{content:"";position:absolute;left:20%;right:20%;top:4px;height:3px;border-radius:2px;background:#de5226}
.tune .musicKeys button:nth-child(n+9):before{background:var(--blue)}
.tune .musicKeys button:nth-child(n+17):before{background:#087c64}
.tune .musicKeys button.sounding{background:var(--ink);color:#fffef8;border-color:var(--ink);box-shadow:none}
.tune .musicKeys button.sounding:before{background:var(--sun)}
.tune .musicKeys button:active{transform:none}
.tune .musicKeys button:focus-visible{z-index:1;outline-offset:1px}
#panel .tune .secondary{padding:8px 12px;font-size:14px}
#panel .tune .instrumentName h2{flex:1}
#panel .tune .instrumentName button{flex:none}
#panel .songFoot{margin-top:14px}
#panel .soundNote{font-size:14px;margin:10px 0;color:#414a60}
@media(max-width:440px){#panel .tune .soundReadout{font-size:12px}.tune .musicKeys button{font-size:16px}}
</style>`;

export function startMusic(r:any,main:Uint8Array,focus:boolean){
 const player=$('panel');
 player.innerHTML=style+'<section id="soundPlayer" class="tune"></section>'+
  '<div class="afterScreen songFoot"><button class="quiet" id="listing">Save readable listing '+icon('down')+'</button></div>';
 $('listing').onclick=()=>download(r.title+'.txt',new TextEncoder().encode(detokenize(main)),'text/plain');
 const host=$('soundPlayer');
 const select=focus&&matchMedia('(pointer:fine)').matches;
 return r.id==='music-composer'?composer(host,main,select):song(host,main,select)
}

function song(host:HTMLElement,program:Uint8Array,focus:boolean){
 host.classList.add('synth');
 host.innerHTML=`<div class="instrumentName"><h2>Home on the Range</h2></div>
 <p>Each bar is a note played by the program on the page. Higher bars mean higher notes. Select a spot to jump there.</p>
 <canvas id="roll" role="slider" tabindex="0" aria-label="Melody position. Use the arrow keys to seek." aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" width="1400" height="450"></canvas>
 <div class="soundReadout"><span id="noteNumber">Reading notes…</span><span id="pitch"></span></div>
 <audio id="song" controls preload="auto" aria-label="Home on the Range"></audio>
 <p class="soundNote" role="status" id="musicStatus">The original program tells the Apple II speaker when to click. Your browser turns those clicks into sound. Pauses between notes are approximate.</p>`;
 const audio=$('song') as HTMLAudioElement,roll=$('roll') as HTMLCanvasElement;
 let url='',frame=0;
 const fail=(msg:string)=>{$('musicStatus').textContent=msg};
 function ready(notes:Note[],duration:number,blob:Blob){
  const noteNumber=$('noteNumber'),pitch=$('pitch');
  url=URL.createObjectURL(blob);audio.src=url;
  const w=roll.width,h=roll.height;
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const image=canvas.getContext('2d')!,ctx=roll.getContext('2d')!;
  image.fillStyle='#101e32';image.fillRect(0,0,w,h);
  const values=notes.map(n=>Math.log2(n.hz));
  const lo=Math.min(...values),range=Math.max(.001,Math.max(...values)-lo);
  image.fillStyle='#21374b';
  for(let i=0;i<8;i++)image.fillRect(0,43+i*52,w,2);
  for(let t=1;t<duration;t++)image.fillRect(t/duration*w,0,2,h);
  const bars=notes.map(({start,tone},i)=>{
   const x=start/duration*w,y=h-56-(values[i]-lo)/range*(h-92);
   const width=Math.max(4,tone.seconds/duration*w-2);
   image.fillStyle='#8cdebf';image.fillRect(x,y,width,21);
   return {x,y,width}
  });
  roll.setAttribute('aria-valuemax',String(Math.ceil(duration)));
  let previous=-1;
  function paint(){
   const t=audio.currentTime;
   let index=0;
   while(index+1<notes.length&&notes[index+1].start<=t)index++;
   const n=notes[index],bar=bars[index];
   ctx.drawImage(canvas,0,0);
   const x=Math.min(w-4,t/duration*w);
   ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(0,0,x,h);
   ctx.fillStyle='#ffc13d';ctx.fillRect(bar.x,bar.y,bar.width,21);
   ctx.fillStyle='#fffad7';ctx.fillRect(x,0,4,h);
   if(index!==previous){
    noteNumber.textContent='Note '+(index+1)+' of '+notes.length;
    pitch.textContent=n.hz+' Hz';
    previous=index;
   }
   const time=t.toFixed(1);
   roll.setAttribute('aria-valuenow',time);
   roll.setAttribute('aria-valuetext',time+' seconds, '+noteNumber.textContent)
  }
  const tick=()=>{paint();if(!audio.paused&&!audio.ended)frame=requestAnimationFrame(tick)};
  audio.onplaying=()=>{cancelAnimationFrame(frame);tick()};
  audio.onpause=audio.onended=audio.onseeked=audio.onloadedmetadata=paint;
  audio.onerror=()=>fail('This browser could not play the speaker recording.');
  const seek=(time:number)=>{audio.currentTime=Math.min(duration,Math.max(0,time));paint()};
  roll.onclick=ev=>{
   const box=roll.getBoundingClientRect();
   seek((ev.clientX-box.left)/box.width*duration)
  };
  roll.onkeydown=ev=>{
   const move=({ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,Home:-duration,End:duration} as Record<string,number>)[ev.key];
   if(move){ev.preventDefault();seek(audio.currentTime+move)}
  };
  paint()
 }
 if(focus)audio.focus({preventScroll:true});
 const task=renderTrack(program,ready,fail);
 return {dispose(){
  task.dispose();cancelAnimationFrame(frame);
  audio.onplaying=audio.onpause=audio.onended=audio.onseeked=audio.onloadedmetadata=audio.onerror=null;
  audio.pause();audio.removeAttribute('src');audio.load();
  if(url)URL.revokeObjectURL(url)
 }}
}

function composer(host:HTMLElement,program:Uint8Array,focus:boolean){
 // These are the input keys. The guest decides their pitch and duration.
 const keys='QWERTYUIASDFGHJKZXCVBNM,';
 host.innerHTML=`<div class="instrumentName"><h2>Play the keyboard</h2>
 <button class="secondary" id="runAgain">${icon('reset')} Restart</button></div>
 <p class="soundNote">Tap a key or type its letter. Try the same position in all three rows to hear the octaves.</p>
 <div class="musicKeys" role="group" aria-label="Music keyboard. Use arrow keys to move and Enter to play."></div>
 <div class="soundReadout"><span id="keyName">Choose a key</span><output id="pitch" aria-label="Last pitch"></output></div>
 <div class="monitorText" role="group" aria-label="Original Apple II screen"><div class="appleDisplay"><pre id="console"></pre></div></div>
 <p class="soundNote" id="musicStatus" role="status">The numbers are the program’s pitch settings. Smaller numbers play higher notes. Use Restart for a fresh screen.</p>`;
 const pad=host.querySelector<HTMLElement>('.musicKeys')!;
 const label=$('keyName'),pitch=$('pitch'),screen=$('console'),status=$('musicStatus');
 const pending:number[]=[],buttons:HTMLButtonElement[]=[];
 let ctx:AudioContext|undefined,source:AudioBufferSourceNode|undefined;
 let task:ReturnType<typeof runBasic>,active=-1,disposed=false;
 function quiet(){
  if(source){source.onended=null;source.stop();source=undefined}
  if(active>=0)buttons[active].classList.remove('sounding');
  active=-1
 }
 function fail(){
  if(!disposed)status.textContent='Audio unavailable. You can still see the pitches on the Apple II screen.'
 }
 function play(index:number){
  if(disposed||pending.length>=24)return;
  try{
   ctx??=new AudioContext();
   if(ctx.state!=='running')void ctx.resume().catch(fail)
  }catch{fail()}
  pending.push(index);task.send(keys[index])
 }
 function strike(tone:Tone){
  quiet();active=pending.shift()??-1;
  if(active<0)return;
  buttons[active].classList.add('sounding');
  label.textContent='Key '+keys[active]+' · '+['High','Middle','Low'][Math.floor(active/8)]+' row';
  pitch.textContent=frequency(tone)+' Hz';
  if(!ctx)return;
  try{
   const samples=wave(tone,ctx.sampleRate),buf=ctx.createBuffer(1,samples.length,ctx.sampleRate);
   buf.getChannelData(0).set(samples);
   source=ctx.createBufferSource();source.buffer=buf;source.connect(ctx.destination);
   const current=source;
   source.onended=()=>{if(source===current){buttons[active].classList.remove('sounding');source=undefined;active=-1}};
   source.start()
  }catch{fail()}
 }
 function reset(){
  task?.dispose();quiet();pending.length=0;
  label.textContent='Choose a key';pitch.textContent='';screen.textContent='';
  task=runBasic(program,{
   // A new key cuts off the previous sound on the one-bit speaker.
   speaker:speakerPort(),delayScale:0,onTone:strike,
   onScreen:(text:string)=>{screen.textContent=text},
   onError:(text:string)=>{status.textContent=text}
  })
 }
 for(const [index,key] of Array.from(keys).entries()){
  const b=document.createElement('button');
  b.type='button';b.textContent=key;b.tabIndex=index===0?0:-1;
  b.setAttribute('aria-label',(key===','?'Comma':key)+', '+['high','middle','low'][Math.floor(index/8)]+' row');
  b.onclick=()=>play(index);
  b.onfocus=()=>buttons.forEach(v=>v.tabIndex=v===b?0:-1);
  b.onkeydown=event=>{
   const offset=({ArrowRight:1,ArrowLeft:-1,ArrowDown:8,ArrowUp:-8} as Record<string,number>)[event.key];
   if(!offset)return;
   event.preventDefault();buttons[(index+offset+keys.length)%keys.length].focus({preventScroll:true})
  };
  buttons.push(b);pad.append(b)
 }
 function type(ev:KeyboardEvent){
  if(ev.defaultPrevented||ev.ctrlKey||ev.metaKey||ev.altKey||ev.isComposing||ev.key.length!==1)return;
  if(document.querySelector('dialog[open]')||(ev.target instanceof Element&&ev.target.closest('input,textarea,select,[contenteditable]')))return;
  const index=keys.indexOf(ev.key.toUpperCase());
  if(index>=0){ev.preventDefault();if(!ev.repeat)play(index)}
 }
 window.addEventListener('keydown',type);
 $('runAgain').onclick=reset;reset();
 if(focus)buttons[0].focus({preventScroll:true});
 return {dispose(){
  disposed=true;task.dispose();window.removeEventListener('keydown',type);quiet();
  if(ctx)void ctx.close()
 }}
}
