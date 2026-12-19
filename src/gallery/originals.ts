import {symbol} from './marks.mjs';
import {verify} from './finds-player';

// The first 50 seconds of the Thompson Twins flexi disc (C&VG, October 1984),
// as World of Spectrum shared it in 2004. On the first press the visitor's
// browser fetches that unchanged ZIP from the Internet Archive's June 2017
// copy of World of Spectrum, checks it byte for byte and plays the MP3 inside.
// Nothing is stored, and nothing else on the page contacts an archive.
export const twinsRecording='https://archive.org/download/World_of_Spectrum_June_2017_Mirror/World%20of%20Spectrum%20June%202017%20Mirror.zip/World%20of%20Spectrum%20June%202017%20Mirror%2Fsinclair%2Fmusic%2Fbonustracks%2FThompsonTwinsAdventureThe_Introduction.mp3.zip';
const zip={size:761080,sha256:'36e2f9a05f21590f23d797e2b253351ec274e91b80e68b437084dab9358fe8fc'};
const mp3={name:'thompson twins intro flexy disc.mp3',size:806961,sha256:'c2e3b5f0667026445e12620efbc3e17004ee38ef32ba08b96cc21741ada7e45f'};
// The music runs to 19 s, the three Twins talk until about 44 s, and at 48.2 s
// a steady 795 Hz tone starts: a Spectrum's lead-in (807 Hz at full speed), the
// beginning of the program. The file ends 2.2 s into it.
const voices=19,program=48.2;

async function unpack(bytes:Uint8Array){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),word=(i:number)=>view.getUint16(i,true),long=(i:number)=>view.getUint32(i,true);
 const end=bytes.byteLength-22;
 if(long(end)!==0x06054b50||word(end+10)!==1)throw Error('Unexpected ZIP');
 const entry=long(end+16);
 if(long(entry)!==0x02014b50)throw Error('Unexpected ZIP');
 const name=new TextDecoder().decode(bytes.subarray(entry+46,entry+46+word(entry+28)));
 const local=long(entry+42),method=word(entry+10),packed=long(entry+20),size=long(entry+24);
 if(name!==mp3.name||size!==mp3.size||method!==8||long(local)!==0x04034b50)throw Error('Unexpected ZIP');
 const at=local+30+word(local+26)+word(local+28);
 const stream=new Blob([bytes.slice(at,at+packed)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 const out=new Uint8Array(await new Response(stream).arrayBuffer());
 await verify(out,mp3.sha256);
 return out
}

async function fetchRecording(){
 const response=await fetch(twinsRecording,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('HTTP '+response.status);
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes.byteLength!==zip.size)throw Error('The archive copy has changed.');
 await verify(bytes,zip.sha256);
 return unpack(bytes)
}

export function originals(){
 const play=document.getElementById('twinsPlay') as HTMLButtonElement|null;
 if(!play)return;
 const graph=document.getElementById('twinsGraph') as HTMLCanvasElement,needle=document.getElementById('twinsNeedle')!;
 const caption=document.getElementById('twinsCaption')!,resting=caption.textContent!;
 const ctx=graph.getContext('2d')!;
 let ac:AudioContext|undefined,sound:Promise<AudioBuffer>|undefined,node:AudioBufferSourceNode|undefined;
 let token=0,frame=0,phase=-1;
 const groove=()=>{ctx.clearRect(0,0,graph.width,graph.height);ctx.fillStyle='#a79d85';ctx.fillRect(0,graph.height/2-.5,graph.width,1)};
 const draw=(buffer:AudioBuffer)=>{
  const bars=160,step=Math.floor(buffer.length/bars),channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c));
  const peaks=Array.from({length:bars},(_,j)=>{
   let top=0;
   for(let i=j*step;i<(j+1)*step;i+=7)for(const data of channels)top=Math.max(top,Math.abs(data[i]));
   return top
  });
  const loudest=Math.max(...peaks)||1;
  ctx.clearRect(0,0,graph.width,graph.height);
  for(const [j,p] of peaks.entries()){
   const h=Math.max(.8,(graph.height/2-2)*p/loudest);
   ctx.fillStyle=(j+.5)*buffer.duration/bars<program?'#393128':'#b53820';
   ctx.fillRect(j*5,graph.height/2-h,3,2*h)
  }
 };
 const label=(on:boolean)=>{
  play.setAttribute('aria-pressed',String(on));
  play.innerHTML=symbol(on?'pause':'play')+'<span>'+(on?'Stop':'Hear the disc')+'</span>'
 };
 const stop=()=>{
  ++token;cancelAnimationFrame(frame);phase=-1;
  if(node){node.onended=null;try{node.stop()}catch{}node.disconnect();node=undefined}
  needle.hidden=true;label(false)
 };
 const words=['A stretch of “Doctor! Doctor!” from the Thompson Twins.','Alannah, Joe and Tom introduce themselves, the game and its prizes.','The program begins: the steady tone a Spectrum listens for. The public recording stops here.'];
 play.onclick=async()=>{
  if(play.getAttribute('aria-pressed')==='true'){stop();caption.textContent=resting;return}
  stop();const now=token;label(true);
  caption.textContent='Opening the recording at the Internet Archive…';
  try{
   ac??=new AudioContext();
   const resume=ac.resume();
   sound??=fetchRecording().then(raw=>ac!.decodeAudioData(raw.buffer.slice(0) as ArrayBuffer)).then(buffer=>{
    if(Math.abs(buffer.duration-50.4)>.6)throw Error('Unexpected length');
    draw(buffer);return buffer
   });
   const [buffer]=await Promise.all([sound,resume]);
   if(now!==token)return;
   const source=ac.createBufferSource();node=source;source.buffer=buffer;source.connect(ac.destination);
   source.onended=()=>{if(now===token){stop();caption.textContent=resting}};
   const start=ac.currentTime;source.start(start);needle.hidden=false;
   const tick=()=>{
    const t=ac!.currentTime-start,p=t<voices?0:t<program?1:2;
    needle.style.left=Math.min(100,100*t/buffer.duration)+'%';
    if(p!==phase){phase=p;caption.textContent=words[p]}
    frame=requestAnimationFrame(tick)
   };
   tick()
  }catch{
   sound=undefined;
   if(now!==token)return;
   stop();groove();caption.textContent='The recording couldn’t be opened from the Internet Archive. Try again in a moment.'
  }
 };
 window.addEventListener('gallery-leave',()=>{if(play.getAttribute('aria-pressed')==='true'){stop();caption.textContent=resting}});
 groove();label(false)
}
