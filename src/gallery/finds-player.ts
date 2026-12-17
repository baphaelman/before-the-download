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

export function television(){
 const image=el<HTMLImageElement>('broadcast'),canvas=el<HTMLCanvasElement>('broadcastSlot'),run=el('tvRun'),line=el('rowRun');
 const status=el('tvStatus'),parts=group('[data-part]'),keys=group('[data-tt]'),hold=el('tvHold'),seek=el<HTMLInputElement>('tvSeek');
 const time=el('tvTime'),original=run.innerHTML;
 let id=0,request=0,playing=false,serial=0,origin=0,frame=0;
 let film:Awaited<ReturnType<typeof screenRecording>>|undefined;
 let load:ReturnType<typeof screenRecording>|undefined;
 const present=(index:number)=>{
  if(!film)return;
  frame=Math.max(0,Math.min(film.frames-1,index));
  film.draw(frame);seek.value=String(frame);
  time.textContent='0:'+String(Math.floor(frame/film.rate)).padStart(2,'0')+' / 0:43';
  seek.setAttribute('aria-valuetext',(frame/film.rate).toFixed(2)+' seconds')
 };
 const pause=()=>{
  playing=false;cancelAnimationFrame(request);
  hold.textContent=film&&frame===film.frames-1?'Replay':'Resume'
 };
 const tick=(now:number)=>{
  if(!playing||!film)return;
  present(Math.floor((now-origin)*film.rate/1000));
  if(frame===film.frames-1)pause();else request=requestAnimationFrame(tick)
 };
 const play=()=>{
  if(!film)return;
  if(frame===film.frames-1)present(0);
  cancelAnimationFrame(request);
  playing=true;hold.textContent='Pause';origin=performance.now()-frame*1000/film.rate;
  request=requestAnimationFrame(tick)
 };
 const show=(watching:boolean)=>{
  image.hidden=watching;canvas.hidden=!watching;line.hidden=watching||id!==0;
  el('parts').hidden=watching||id<2;el('runningTV').hidden=!watching;
  el('tvExpand').hidden=watching;
  status.hidden=watching;
  select([...keys,run],watching?run:keys[Math.min(2,id)]);select(parts,parts[id-2])
 };
 function page(n:number){
  ++serial;pause();id=n;
  image.src=excerpt(('ceefax-'+n+'.png') as Asset);
  image.alt=n===0?'Ceefax 701. Below the calendar is Bubbles, Just for fun, on 710.':n===1?'Page 702. The BBC instructions say to download page 710 to get your Christmas cheer.':'Page 710, part '+(n-1)+' of 4. Encoded data for Bubbles.';
  run.innerHTML=original;status.textContent=['701 · Program index','702 · Instructions'][n]||'710 · '+(n-1)+' of 4';
  show(false)
 }
 for(const b of keys)b.onclick=()=>page(Number(b.dataset.tt));
 for(const b of parts)b.onclick=()=>page(Number(b.dataset.part));
 run.onclick=async()=>{
  const token=++serial;pause();run.textContent='Loading…';
  try{
   const clip=await (load??=screenRecording(canvas));
   if(token!==serial)return;
   film=clip;seek.max=String(film.frames-1);show(true);run.textContent='Restart';
   present(0);play()
  }catch{
   load=undefined;if(token!==serial)return;
   page(id);status.textContent='Replay unavailable. Try again.'
  }
 };
 line.onclick=()=>{run.click();run.focus({preventScroll:true})};
 hold.onclick=()=>playing?pause():play();
 seek.oninput=()=>{present(+seek.value);pause()};
 new IntersectionObserver(([e])=>{if(!e.isIntersecting&&playing)pause()}).observe(canvas);
 return {pause,open:()=>page(0),close:()=>{serial++;pause()}}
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
