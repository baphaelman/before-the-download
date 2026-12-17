import {$,data,bytes,local,escape as e,show,set,readingStarted} from '../settings';
import {icon} from '../icons';
import {readDisk,readRecording,dataSound,byteAt} from './read.js';
import tapes from '../../catalog/tapes.json';

const tape=(id:string)=>tapes[id as keyof typeof tapes];
export const hasTape=(r:any)=>r?.medium==='cassette'&&Object.hasOwn(tapes,r.id);
export const tapeHost=()=>local?'Recording and photo stored locally':'Program from mirrors.apple2.org.za · Photo from brutaldeluxe.fr';

export function tapeHome(){
 return `<section class="tapeStory" aria-label="From the cassette collection">
 <div><div class="over">The Apple Tapes · 1979</div><h2>Software you could hear</h2>
 <p>A cassette player sent pulses through a cable to the Apple II. We read both copies on each of these tapes and found the same programs on a floppy disk.</p>
 <a href="#collection/tapes" class="link">Explore cassettes ${icon('right')}</a></div>
 ${Object.keys(tapes).map(id=>{
  const r=data.entries.find((v:any)=>v.id===id);
  return `<a class="tapeSample" href="#item/${id}" data-open="${id}"><img src="${data.outputs[id].uri}" alt="Sample output from ${e(r.title)}">
   <span>${e(r.title)} ${icon('right')}</span><small>${tapeHost()}</small></a>`
 }).join('')}</section>`
}

type Capture=Awaited<ReturnType<typeof readRecording>>;
function trace(canvas:HTMLCanvasElement,periods:number[],bits:string){
 const ctx=canvas.getContext('2d')!,total=periods.reduce((a,b)=>a+b,0);
 const W=canvas.width,H=canvas.height;
 ctx.fillStyle='#111e30';ctx.fillRect(0,0,W,H);
 let x=0;
 for(const [i,duration] of periods.entries()){
  const w=W*duration/total;
  ctx.fillStyle=i%2?'#182940':'#112137';ctx.fillRect(x,0,w,H);
  ctx.strokeStyle=bits[i]==='1'?'#ffd27c':'#8ce0bd';
  ctx.lineWidth=3;ctx.beginPath();
  for(let j=0;j<=80;j++){
   const y=55-31*Math.sin(j*Math.PI/40);
   if(!j)ctx.moveTo(x,y);else ctx.lineTo(x+w*j/80,y)
  }
  ctx.stroke();ctx.fillStyle=ctx.strokeStyle;
  ctx.font='600 31px monospace';ctx.textAlign='center';ctx.fillText(bits[i],x+w/2,131);
  x+=w
 }
 canvas.setAttribute('aria-label','Timing of the first eight recorded pulses. '+bits.split('').join(' ')+'. Short pulses store zero and long pulses store one.')
}

export function mountTape(r:any,direct:boolean,launch:(file:Uint8Array)=>Promise<void>){
 const side=$('printView'),work=$('work'),meta=tape(r.id);
 const personal=local?.tapes?.[r.id];
 const id=meta.number;
 let busy=false,disposed=false,started=false,photoStarted=false,voice='',request:AbortController|undefined;
 let original:Capture|undefined,program:Uint8Array|undefined;
 const clear=()=>{
  audio.ontimeupdate=audio.onseeked=null;
  audio.pause();audio.removeAttribute('src');audio.load();
  if(voice)URL.revokeObjectURL(voice);voice=''
 };
 side.className='tapePanel';side.setAttribute('aria-label','Cassette and recorded signal');
 side.innerHTML=`<div class="tapeLabel"><strong>Apple II Plus</strong><span>${id}</span></div>
 <div class="tapePicture"><img hidden id="tapePhoto" referrerpolicy="no-referrer" alt="${e(r.title)} cassette, Apple Computer, 1979"><span id="tapePlaceholder">Cassette · 1979</span></div>
 <div class="tapeLabel"><strong id="byteLabel">One byte on tape</strong><span id="pulseTime"></span></div>
 <canvas id="tapeScope" width="920" height="150" role="img"></canvas>
 <p class="note">One byte takes eight pulses. Short means 0 and long means 1. Pause or seek to see the pattern change.</p>
 <div id="tapeClips" hidden><button type="button" aria-pressed="true">Copy 1</button><button type="button" aria-pressed="false">Copy 2</button></div>
 <p id="audioLabel" role="status">${personal?'Reading the original recording…':'Load the program to hear the data.'}</p>
 <audio id="tapeAudio" aria-label="Program data tones" controls preload="metadata"></audio>
 <p class="note" id="tapeCredit">${personal?'Cassette photo and recording from':'Cassette photo from'} <a href="https://www.brutaldeluxe.fr/projects/cassettes/apple/" target="_blank" rel="noreferrer">Brutal Deluxe</a>.</p>`;
 work.innerHTML=`<section class="tapeStart"><div class="over">Cassette · 1979</div>
 <h2>${e(r.title)}</h2><p>${e(r.hint)}</p>
 <button class="cta" id="loadTape">Load &amp; run ${icon('right')}</button><p id="diskStatus" role="status">${tapeHost()}</p></section>`;
 const select=$('loadTape') as HTMLButtonElement;
 const audio=$('tapeAudio') as HTMLAudioElement,picture=$('tapePhoto') as HTMLImageElement;
 const canvas=$('tapeScope') as HTMLCanvasElement,clips=$('tapeClips');
 const diagram=({index,periods:pulses}:{index:number,periods:number[]})=>{
  const bits=pulses.map((n:number)=>n>16?'1':'0').join('');
  set('byteLabel','Byte '+(index+1)+' of '+(meta.bytes-2));
  trace(canvas,pulses,bits);
  set('pulseTime',(pulses.reduce((n:number,v:number)=>v+n,0)/22.05).toFixed(2)+' ms');
 };
 diagram({index:0,periods:meta.first});
 function photo(){
  if(photoStarted)return;
  photoStarted=true;
  set('tapePlaceholder','Loading cassette photo…');
  picture.onload=()=>{picture.hidden=false;show('tapePlaceholder',false)};
  picture.onerror=()=>{set('tapePlaceholder','Photo unavailable · '+id);photoStarted=false};
  picture.src=personal?.photo??meta.photo
 }
 function listen(index:number){
  if(!program)return;
  clear();const {blob,times}=dataSound(program,original,index);voice=URL.createObjectURL(blob);
  const follow=()=>diagram(byteAt(times,audio.currentTime));
  audio.src=voice;audio.load();follow();
  audio.ontimeupdate=audio.onseeked=()=>{
   if(audio.paused||!matchMedia('(prefers-reduced-motion: reduce)').matches)follow()
  };
  clips.hidden=!original;
  clips.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(index===i)));
  set('audioLabel',original?'Original recording · Program starts at '+(original.copies[index].start/22050).toFixed(2)+' s on tape.':
   'Re-created tape sound from the matching disk bytes.')
 }
 clips.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{listen(i);void audio.play().catch(()=>{})});
 async function run(raw?:Uint8Array){
  if(disposed||busy)return;
  busy=true;photo();select.disabled=true;
  const abort=request=new AbortController(),timeout=setTimeout(()=>abort.abort(),22000);
  try{
   if(!started){
    select.textContent='Loading…';
    set('diskStatus',raw?'Checking both recordings…':'Reading the matching disk file from mirrors.apple2.org.za…')
   }
   if(raw){original=await readRecording(raw,meta,r.programHashes[0]);program=original.file}
   else program=await readDisk(meta,r.programHashes[0],abort.signal);
   if(disposed)return;
   if(!started){await launch(program!);started=true}
   if(disposed)return;
   listen(0);
   if(raw&&!personal)set('tapeUploadStatus','Both tape recordings match the verified program.')
  }catch{
   if(disposed)return;
   if(!started){select.disabled=false;select.textContent='Retry';set('diskStatus',raw?'Could not verify both copies. Choose the original WAV or ZIP.':'The disk file could not be verified. Retry or open the tape recording below.')}
   if(raw&&!personal)set('tapeUploadStatus','Choose the original WAV or ZIP for this title. Your program stays on this device.')
  }finally{busy=false;clearTimeout(timeout)}
 }
 if(!personal){
  const input=$('tapeUpload') as HTMLInputElement;
  input.onchange=async()=>{
   const file=input.files?.[0];input.value='';
   if(!file||busy)return;
   if(file.size>8000000){set('tapeUploadStatus','Choose a tape file under 8 MB.');return}
   set('tapeUploadStatus','Reading the recording locally…');
   void run(new Uint8Array(await file.arrayBuffer()))
  }
 }
 select.onclick=ev=>{if(!started&&select.textContent!=='Retry')readingStarted(ev);void run(personal?bytes(personal.zip):undefined)};
 if(personal||direct)select.click();
 return ()=>{disposed=true;request?.abort();clear()}
}

export function tapeSources(r:any){
 const meta=tape(r.id);
 return `<p>The program was recorded twice on this side. Both copies matched a separate disk file. ${local?'Your player reads the audio recording.':'This player reads only those matching bytes from the disk.'}</p>
 <p class="note"><a href="${meta.recording}" rel="noreferrer" target="_blank">Download the original recording from Brutal Deluxe ${icon('external')}</a></p>
 ${local?'':`<label class="load">Hear the original instead · Open the WAV or ZIP<input type="file" id="tapeUpload" accept=".wav,.zip"></label>
 <p class="note" id="tapeUploadStatus" role="status">Both copies are checked in this browser. No upload.</p>`}`
}
