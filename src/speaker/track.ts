import {runBasic} from '../interpreter/index.js';
import {speakerPort,wave,type Tone} from './index';

export type Note = {start:number, tone:Tone, hz:number};
export const rate=44100;

// Each pair of speaker flips makes one cycle. The shaper can change pitch
// within a note, so the display reports the mean over the complete tone.
export function frequency(tone:Tone){
 const {edges}=tone;
 return Math.round((edges.length-1)/(2*(edges[edges.length-1]-edges[0])))
}

// The reference performance had 73 gaps and one 191-step rest. After
// accounting for time spent inside the speaker routine, the mean silent
// gap was 26.37 ms. The browser can render ahead of real time.
export function renderTrack(program:Uint8Array,ready:(notes:Note[],duration:number,blob:Blob)=>void,fail:(msg:string)=>void){
 const notes:Note[]=[];
 let end=0,rest=0;
 return runBasic(program,{
  delayScale:0,speaker:speakerPort(768),
  onDelay:(steps:number)=>{rest+=steps*.00177},
  onTone:(tone:Tone)=>{
   const start=end+rest+(notes.length ? .02637 : 0);
   rest=0;
   end=start+tone.seconds;
   if(end>90||notes.length>1500)throw Error('This performance exceeds the player limit');
   notes.push({start,tone,hz:frequency(tone)})
  },
  onScreen:(_:string,state:string)=>{
   if(state!=='done')return;
   if(!notes.length)throw Error('The program finished without playing a note');
   ready(notes,end,encode(notes,end))
  },
  onError:fail
 })
}

// The temporary PCM file lets the browser supply its own accessible playback
// controls and scrubber. Nothing is written to disk or requested from a host.
function encode(notes:Note[],duration:number){
 const size=2*Math.ceil(duration*rate);
 const raw=new ArrayBuffer(44+size),v=new DataView(raw);
 const name=(offset:number,text:string)=>Array.from(text,(c,i)=>v.setUint8(offset+i,c.charCodeAt(0)));
 const u32=(i:number,n:number)=>v.setUint32(i,n,true);
 const u16=(i:number,n:number)=>v.setUint16(i,n,true);
 name(0,'RIFF');u32(4,36+size);name(8,'WAVEfmt ');
 u32(16,16);u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);
 u16(32,2);u16(34,16);name(36,'data');u32(40,size);
 for(const {start,tone} of notes){
  const samples=wave(tone,rate);
  const offset=44+2*Math.floor(start*rate);
  for(let i=0;i<samples.length;i++)v.setInt16(offset+2*i,Math.round(32767*samples[i]),true)
 }
 return new Blob([raw],{type:'audio/wav'})
}
