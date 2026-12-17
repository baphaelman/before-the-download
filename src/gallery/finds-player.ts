import waveform from './finds-peaks.json';
import media from './finds-media.json';
import {symbol} from './marks.mjs';
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const group=(selector:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
export function select(items:HTMLElement[],active?:HTMLElement){
 for(const b of items)b.setAttribute('aria-pressed',String(b===active))
}
type Asset=keyof typeof media;
declare global { interface Window { galleryExcerpts?:Record<string,string> } }
export const excerpt=(name:Asset)=>window.galleryExcerpts?.[name]||'/art/finds/'+name;
export async function verify(bytes:Uint8Array,digest:string){
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==digest)throw Error('The archive copy has changed.');
}
async function read(name:Asset){
 const src=excerpt(name);
 const bytes=src.startsWith('data:')?Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0)):
  new Uint8Array(await (await fetch(src,{signal:AbortSignal.timeout(18000)})).arrayBuffer());
 await verify(bytes,media[name]);return bytes
}

// Each entry is a run of pixels that actually changed during one completed
// display field. Replaying them preserves the original timing without a ROM.
async function screenRecording(canvas:HTMLCanvasElement){
 const raw=await read('bubbles.gz');
 const unpack=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
 const bytes=new DataView(await new Response(unpack).arrayBuffer());
 const frames=bytes.getUint16(0,true),rate=bytes.getUint8(2),count=bytes.getUint8(3);
 const colors=Array.from({length:count},(_,i)=>bytes.getUint32(4+i*4,true));
 const context=canvas.getContext('2d',{alpha:false})!;
 const image=context.createImageData(640,512),pixels=new Uint32Array(image.data.buffer);
 const start=4+4*count;
 let offset=start,field=-1;
 function draw(target:number){
  if(target===field)return;
  if(target<field){field=-1;offset=start}
  let changed=false;
  while(field<target){
   field++;
   for(;;){
    const low=bytes.getUint16(offset,true),high=bytes.getUint8(offset+2);offset+=3;
    if(high===255&&low===65535)break;
    const index=low+((high&7)<<16),end=index+bytes.getUint16(offset,true);offset+=2;
    pixels.fill(colors[high>>3],index,end);changed=true
   }
  }
  if(changed)context.putImageData(image,0,0)
 }
 return {frames,rate,draw}
}

// The BBC's own system software: OS 1.20 and BASIC II, fetched from jsbeeb's
// site only when a visitor presses Watch Bubbles, and checked byte for byte.
const systemROMs=[
 ['https://bbc.xania.org/roms/os.rom','2d9fea69017864f6962704481829f95fee08446c8c3a13826d5d4e44000ac9de'],
 ['https://bbc.xania.org/roms/BASIC.ROM','45bd55dc0f6f0f8f1fe9e2481de7def206565eec8f600ba3068b849ca4132079']
];
type Machine={step:(cycles:number)=>void};
type BBC={boot:(program:Uint8Array,roms:Uint8Array[],paint:(frame:Uint32Array)=>void)=>Promise<Machine>,hz:number};
declare global { interface Window { bbcMicro?:BBC } }
class Unreachable extends Error {}
let emulator:Promise<BBC>|undefined,system:Promise<Uint8Array[]>|undefined;
function loadEmulator(src:string){
 return emulator??=new Promise<BBC>((resolve,reject)=>{
  if(window.bbcMicro)return resolve(window.bbcMicro);
  const tag=document.createElement('script');tag.src=src;
  tag.onload=()=>window.bbcMicro?resolve(window.bbcMicro):reject(Error('No emulator'));
  tag.onerror=()=>{tag.remove();reject(Error('No emulator'))};
  document.head.append(tag)
 }).catch(e=>{emulator=undefined;throw e})
}
function fetchSystem(){
 return system??=Promise.all(systemROMs.map(async([url,digest])=>{
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('HTTP '+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer());
  await verify(bytes,digest);return bytes
 })).catch(e=>{system=undefined;throw new Unreachable(String(e))})
}

// Watch Bubbles first shows page 710 arriving in its four parts, as a teletext
// adapter collected them, while the BBC Micro starts. Then the 1985 program
// runs live in the same screen. If the BBC's system software can't be fetched,
// the screen recording plays instead and says so.
export function television(){
 const image=el<HTMLImageElement>('broadcast'),canvas=el<HTMLCanvasElement>('broadcastSlot'),run=el('tvRun'),line=el('rowRun');
 const status=el('tvStatus'),parts=group('[data-part]'),keys=group('[data-tt]'),hold=el('tvHold'),controls=el('runningTV');
 const original=run.innerHTML,liveLabel=canvas.getAttribute('aria-label')!,still=matchMedia('(prefers-reduced-motion: reduce)');
 const context=canvas.getContext('2d',{alpha:false})!;
 const picture=context.createImageData(640,512),pixels=new Uint32Array(picture.data.buffer);
 let id=0,serial=0,request=0,timer=0,last=0,frame=0,origin=0,hz=2e6;
 let mode:'page'|'reading'|'live'|'film'='page',playing=false,wanted=false,received=false,dirty=false;
 let machine:Machine|undefined;
 let film:Awaited<ReturnType<typeof screenRecording>>|undefined;
 let load:ReturnType<typeof screenRecording>|undefined;
 const paint=(f:Uint32Array)=>{pixels.set(f);dirty=true};
 const label=()=>{
  hold.textContent=mode==='reading'&&!received?'Skip':playing||(mode==='reading'&&wanted)?'Pause':mode==='film'&&film&&frame===film.frames-1?'Replay':'Resume'
 };
 const view=()=>{
  const watching=mode!=='page',screen=mode==='live'||mode==='film';
  image.hidden=screen;canvas.hidden=!screen;line.hidden=watching||id!==0;
  el('parts').hidden=watching||id<2;controls.hidden=!watching;el('tvExpand').hidden=watching;
  canvas.setAttribute('aria-label',mode==='film'?'Screen recording. '+liveLabel:liveLabel);
  select([...keys,run],watching?run:keys[Math.min(2,id)]);select(parts,watching?undefined:parts[id-2]);label()
 };
 const halt=()=>{playing=false;cancelAnimationFrame(request);request=0;last=0;clearTimeout(timer)};
 const present=(index:number)=>{
  if(!film)return;
  frame=Math.max(0,Math.min(film.frames-1,index));film.draw(frame)
 };
 const tick=(now:number)=>{
  request=0;
  if(!playing)return;
  if(mode==='live'&&machine){
   const seconds=last?Math.min(.1,(now-last)/1000):0;last=now;
   try{if(seconds)machine.step(Math.round(seconds*hz))}
   catch{recording(serial,'the emulator stopped');return}
   if(dirty){context.putImageData(picture,0,0);dirty=false}
  }else if(mode==='film'&&film){
   present(Math.floor((now-origin)*film.rate/1000));
   if(frame===film.frames-1){playing=false;label();return}
  }else return;
  request=requestAnimationFrame(tick)
 };
 const play=()=>{
  wanted=true;
  if(mode==='film'&&film){
   if(frame===film.frames-1)present(0);
   origin=performance.now()-frame*1000/film.rate
  }else if(mode!=='live'||!machine){label();return}
  cancelAnimationFrame(request);playing=true;last=0;request=requestAnimationFrame(tick);label()
 };
 const pause=()=>{wanted=false;playing=false;cancelAnimationFrame(request);request=0;label()};
 function page(n:number){
  ++serial;halt();machine=undefined;mode='page';id=n;
  image.src=excerpt(('ceefax-'+n+'.png') as Asset);
  image.alt=n===0?'Ceefax 701. Below the calendar is Bubbles, Just for fun, on 710.':n===1?'Page 702. The BBC instructions say to download page 710 to get your Christmas cheer.':'Page 710, part '+(n-1)+' of 4. Encoded data for Bubbles.';
  run.innerHTML=original;status.textContent=['701 · Program index','702 · Instructions'][n]||'710 · '+(n-1)+' of 4';
  view()
 }
 // Each part stays on screen about as long as it takes to read its header.
 function receive(token:number,part:number){
  if(token!==serial)return;
  image.src=excerpt(('ceefax-'+(part+2)+'.png') as Asset);
  image.alt='Page 710, part '+(part+1)+' of 4, arriving. Encoded data for Bubbles.';
  status.textContent='710 · Receiving part '+(part+1)+' of 4';
  timer=window.setTimeout(()=>part<3?receive(token,part+1):arrived(token),700)
 }
 function arrived(token:number){
  if(token!==serial)return;
  clearTimeout(timer);received=true;
  if(machine)live(token);else{status.textContent='710 · Starting the BBC Micro…';label()}
 }
 function live(token:number){
  if(token!==serial||!received||!machine)return;
  mode='live';status.textContent='Live · running on an emulated BBC Micro';view();
  context.putImageData(picture,0,0);dirty=false;
  if(wanted)play()
 }
 async function recording(token:number,reason:string){
  if(token!==serial)return;
  halt();machine=undefined;
  try{
   const clip=await (load??=screenRecording(canvas));
   if(token!==serial)return;
   film=clip;mode='film';status.textContent='Recording · '+reason;view();
   present(0);if(wanted)play()
  }catch{
   load=undefined;if(token!==serial)return;
   page(id);status.textContent='Bubbles couldn’t start. Try again.'
  }
 }
 async function start(token:number){
  try{
   const [bbc,program,roms]=await Promise.all([loadEmulator(run.dataset.machine!),read('bubbles.bbc'),fetchSystem()]);
   if(token!==serial)return;
   hz=bbc.hz;
   const next=await bbc.boot(program,roms,paint);
   if(token!==serial)return;
   // Run the first fifth of a second so the screen opens on a whole picture.
   next.step(hz/5);machine=next;
   live(token)
  }catch(e){
   recording(token,e instanceof Unreachable?'the BBC system software didn’t load':'the emulator couldn’t start')
  }
 }
 for(const b of keys)b.onclick=()=>page(Number(b.dataset.tt));
 for(const b of parts)b.onclick=()=>page(Number(b.dataset.part));
 run.onclick=()=>{
  const token=++serial,again=mode==='live';halt();
  wanted=true;run.textContent='Restart';
  if(mode==='film'){present(0);view();play();return}
  received=again||still.matches;machine=undefined;
  if(!again){mode='reading';view()}
  if(!received)receive(token,0);
  else if(!again)status.textContent='710 · Starting the BBC Micro…';
  start(token)
 };
 line.onclick=()=>{run.click();run.focus({preventScroll:true})};
 hold.onclick=()=>{
  if(mode==='reading'&&!received)arrived(serial);
  else if(mode==='reading')wanted?pause():(wanted=true,label());
  else playing?pause():play()
 };
 new IntersectionObserver(([e])=>{if(!e.isIntersecting&&playing)pause()}).observe(image.parentElement!);
 return {pause,open:()=>page(0),close:()=>{if(mode==='page'){++serial;halt()}else page(id)}}
}

// A single lossless stereo master keeps the two voices in the same instant.
// Soloing copies one channel to both ears, with no new download or remix.
export function listening(){
 const buttons=group('[data-head]'),caption=el('earCaption'),cursor=el('needleTime');
 const graph=el<HTMLCanvasElement>('channelGraph'),ctx=graph.getContext('2d')!;
 const labels=buttons.map(b=>b.textContent!.trim());
 const tips=['Left · “Mental arithmetic is an educational program for primary school.”','Right · “Bingo 75 simulates the American game of bingo.”',caption.textContent!];
 let ac:AudioContext|undefined,clips:Promise<AudioBuffer[]>|undefined,node:AudioBufferSourceNode|undefined;
 let token=0,active=-1,request=0;
 const stop=()=>{
  ++token;cancelAnimationFrame(request);
  if(node){node.onended=null;node.stop();node.disconnect();node=undefined}
  active=-1;cursor.hidden=true;select(buttons);
  buttons.forEach((b,j)=>{b.innerHTML=symbol('play')+labels[j];b.setAttribute('aria-label','Play '+labels[j])})
 };
 const prepare=async(context:AudioContext)=>{
  const raw=await read('track05.flac');
  const both=await context.decodeAudioData(raw.buffer);
  if(both.numberOfChannels!==2||Math.abs(both.duration-7)>.002)throw Error('Incomplete transfer');
  const channels=[0,1].map(i=>{
   const single=context.createBuffer(1,both.length,both.sampleRate);
   single.copyToChannel(both.getChannelData(i),0);return single
  });
  return [...channels,both]
 };
 const plot=(index:number)=>{
  ctx.clearRect(0,0,graph.width,graph.height);
  for(let c=0;c<2;c++){
   const peaks=waveform[c];
   for(const [j,p] of peaks.entries()){
    const h=Math.max(.7,15*p);
    ctx.fillStyle=index!==2&&index!==c?'#bbaf98':j>132?'#b53820':'#393128';
    ctx.fillRect(j*5,18+c*36-h,3,2*h)
   }
  }
 };
 for(const [j,b] of buttons.entries())b.onclick=async()=>{
  const i=Number(b.dataset.head),same=active===i;stop();if(same)return;
  const now=token;active=i;plot(i);select(buttons,b);
  b.innerHTML=symbol('pause')+'Stop';b.setAttribute('aria-label','Stop '+labels[j]);caption.textContent='Opening track 05…';
  try{
   ac??=new AudioContext({sampleRate:44100});
   const [list]=await Promise.all([clips??=prepare(ac),ac.resume()]);
   if(now!==token)return;
   const source=ac.createBufferSource();node=source;source.buffer=list[i];source.connect(ac.destination);
   source.onended=()=>{if(now===token)stop()};
   const start=ac.currentTime;source.start(start);caption.textContent=tips[i];cursor.hidden=false;
   const tick=()=>{cursor.style.left=Math.min(100,100*(ac!.currentTime-start)/list[i].duration)+'%';request=requestAnimationFrame(tick)};
   tick()
  }catch{
   if(now!==token)return;
   clips=undefined;stop();caption.textContent='Track 05 couldn’t play. Try a channel again.'
  }
 };
 stop();plot(2);
 return stop
}
