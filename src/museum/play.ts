import {noteGraph} from './notes';
import {pascalPlayer} from '../pascal/player';
import {mountRecord} from '../records/exhibit';
import {mountTape} from '../tape/exhibit';
import {$,data,local,set,show,sha,bytes} from '../settings';
import {isLesson,recoverLesson} from '../lessons/index';
import {startPoster} from '../printer/poster';
import {startMusic} from '../speaker/player';
import {playMasterGuess} from '../mac/player.js';
import {playMadMenus} from '../mac/madmenus.js';
import {playStuntCopter} from '../mac/stuntcopter.js';
import {playNibbleMac,NIBBLE_MAC} from '../mac/nibble.js';
import {runSwitch} from '../mac/accessory';
import {playDirectory} from '../machine/directory-player';
import {playMachine} from '../machine/player';
import {diskFiles,needsSet,rebased} from '../magazine/index';
import {refs} from '../print/sources';
import type {DiskFile} from '../machine/computer';
import {startTerminal} from './terminal';
import {detokenize} from '../interpreter/index.js';
import {pennantExample} from '../interpreter/example.js';
import {available,recover} from '../sampler/index';
import {inspectConversion} from '../red2blue/index.js';
let basic:any,clearConcert:(()=>void)|undefined;
let eject:(()=>void)|undefined;
let frame:HTMLIFrameElement|undefined,playing='',frameReady=false;
const originalDisks=new Map<string,DiskFile[]>();
const opened=new Map<string,Uint8Array>();
const lessons=new Map<string,Map<string,Uint8Array>>();
const target=$('play');
function framePost(){
 if(!frameReady)return;
 frame!.contentWindow!.postMessage(playing?{type:'paper-open',title:playing}:{type:'paper-sleep'},'*')
}
window.addEventListener('message',e=>{
 if(!frame||e.source!==frame.contentWindow)return;
 if(e.data?.type==='paper-ready'){frameReady=true;framePost()}
 if(e.data?.type==='paper-size'&&Number.isFinite(e.data.height))frame.style.height=Math.min(2400,Math.max(240,e.data.height+6))+'px'
});
export function dispose(){
 eject?.();eject=undefined;
 basic?.dispose();basic=null;clearConcert?.();clearConcert=undefined;
 $('panel').replaceChildren();
 if(frame){playing='';framePost();frame.hidden=true}
}
export function playMac(host:HTMLElement,r:any){
 // Mad Menus and StuntCopter run from their files in archive/, checked by SHA-256.
 if(r.id==='mad-menus'||r.id==='stuntcopter'){
  const file=data.files[r.id],play=r.id==='mad-menus'?playMadMenus:playStuntCopter;
  const program=play(host,file?bytes(file.data):null);
  eject=()=>program.dispose();
  return
 }
 // Four programs from the Nibble Mac May/June 1986 insert, printed editions.
 if(NIBBLE_MAC.includes(r.id)){
  const program=playNibbleMac(r.id,host,bytes(data.files[r.id].data));
  eject=()=>program.dispose();
  return
 }
 const original=bytes(data.files[r.id].data);
 if(r.id==='masterguess'){
  const program=playMasterGuess(host,original);
  eject=()=>program.dispose();
  return
 }
 void runSwitch(host,original).catch(()=>{
  host.textContent='The original accessory could not open. Its preserved file and source notes are below.'
 })
}
export function playRecord(r:any,direct:boolean){
 eject=mountRecord(r,direct)
}
export function playTape(r:any,direct:boolean){
 eject=mountTape(r,direct,async file=>{
  await readBasic(r,new Blob([file]));
  if($('record').hidden||document.body.dataset.program!==r.id)return;
  show('work',false);runTitle(r,false,true)
 })
}
// A sandboxed frame cannot steal focus. Pass only the active player's
// printable keys until the user moves keyboard focus into the machine.
window.addEventListener('keydown',e=>{
 if(!playing||($('zoom') as HTMLDialogElement).open||!frameReady||!frame||e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.isComposing)return;
 if(e.target!==document.body&&e.target!==$('content'))return;
 const key=({Enter:'\r',Backspace:'\b',ArrowLeft:'\b',ArrowRight:'\x15',Escape:'\x1b'} as Record<string,string>)[e.key]||e.key;
 if(key.length===1&&key.charCodeAt(0)<128){e.preventDefault();frame.contentWindow?.postMessage({type:'paper-key',key},'*')}
})
function privateScreen(r:any){
 const title=r.title;
 if(!frame){
  frame=document.createElement('iframe');frame.className='player-frame';
  frame.sandbox.add('allow-scripts','allow-downloads');frame.srcdoc=local.player;target.append(frame);
 }
 playing=title;frame.hidden=false;frame.title='Apple II · '+title;framePost()
}
export function savedTitle(id:string){return opened.has(id)}
export async function readBasic(r:any,file:Blob){
 if(isLesson(r.id)){
  const {image,programs}=await recoverLesson(file,r.id,r.programHashes);
  const main=Array.from(programs.entries()).find(([key])=>!key.endsWith('.INTRO'));
  if(!main)throw Error('Missing lesson.');
  lessons.set(r.id,programs);opened.set(r.id,main[1]);
  return image
 }
 const fromScan=available(r.id)&&file.size>50000;
 if(!fromScan&&file.size>50000)throw Error('Choose the exact edition.');
 const {bytes:raw,image}=fromScan?await recover(file,r.id):{bytes:new Uint8Array(await file.arrayBuffer()),image:null};
 if(!r.programHashes.includes(await sha(raw)))throw Error('No match.');
 // Catalog Plus is a binary and Mortgage Prepayment Plan a text listing.
 if(r.id!=='catalog-plus'&&r.id!=='prepayment-plan')detokenize(rebased(raw));
 if(r.engine==='apple2'||r.id==='telephone-suite'){
  const disk=diskFiles(file);
  if(!disk&&needsSet(r.id,refs(r)[0]?.key))throw Error('This program needs its companion files.');
  const name=r.id==='disk-doctor'?'DISK DOCTOR':r.id==='prepayment-plan'?'PREPAYMENT PLAN.T':r.id.toUpperCase().replace(/-/g,'.');
  originalDisks.set(r.id,disk??[{name,type:r.id==='catalog-plus'?4:r.id==='prepayment-plan'?0:2,data:raw}])
 }
 opened.set(r.id,raw);
 return image
}
export function runTitle(r:any,pennants=false,focus=false){
 const player=$('panel');
 show('play',true);show('work',false);player.replaceChildren();
 if(!pennants&&local?.views?.[r.id]){privateScreen(r);return}
 const input=pennants?pennantExample():opened.get(r.id);
 if(!input)return;
 basic?.dispose();
 if(r.id==='telephone-suite')basic=playDirectory(r,originalDisks.get(r.id)!,focus);
 else if(r.engine==='apple2')basic=playMachine(r,originalDisks.get(r.id)!,focus);
 else if(r.id==='poster-printer')basic=startPoster(r,input,focus);
 else if(r.player==='music')basic=startMusic(r,input,focus);
 else basic=startTerminal(r,input,lessons.get(r.id),focus);
}
export function pcDemo(){
 const form=$('convertForm') as HTMLFormElement;
 form.onsubmit=e=>{
  e.preventDefault();
  const message=($('appleText') as HTMLTextAreaElement).value.replace(/\r?\n/g,'\r');
  if(/[^\x20-\x7e\r]/.test(message)||message.length>4096){set('pcResult','Use plain English letters, punctuation and numbers.');set('convertedRaw','');return}
  const source=Uint8Array.from(message,c=>c.charCodeAt(0)|128);
  const {output,steps}=inspectConversion(source);
  set('pcResult',String.fromCharCode(...output.slice(0,-1)));
  const n=message.split('\r').length-1;
  set('convertedRaw',source.length+' input bytes → '+output.length+' output bytes. '+n+' line feed'+(n===1?'':'s')+' and one end marker added. '+steps+' instructions.');
  show('conversion',true);
 }
}
// The independent modern recording is confined to the examples page.
export function playPascal(host:HTMLElement,r:any,onPhoto:(photo:File)=>Promise<unknown>,request:()=>void){
 const session=pascalPlayer(host,r,onPhoto,request);
 clearConcert=session.dispose;
 return session
}
export function concert(host:HTMLElement){
 host.innerHTML=`<div class="synth">
  <canvas id="notes" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="30" aria-valuenow="0" width="960" height="280" aria-label="Note positions. Use the arrow keys to seek."></canvas>
  <audio id="concert" controls preload="metadata" aria-label="From the score · 30 seconds"></audio>
  <p id="trackDetail" aria-live="polite"></p>
  <a class="link" href="${data.track.url}" target="_blank" rel="noreferrer">See the score</a>
 </div>`;
 const audio=$('concert') as HTMLAudioElement;
 audio.src='data:audio/mpeg;base64,'+data.audio;
 set('trackDetail',data.track.description);
 const stop=noteGraph(audio,$('notes') as HTMLCanvasElement,data.track.notes);
 clearConcert=()=>{
  stop();audio.pause();audio.removeAttribute('src');audio.load();host.replaceChildren()
 }
}
