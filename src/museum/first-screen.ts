// A secondary, read-only preview for a gallery group. No input, guest
// state, sound or progress is shared with the interactive exhibit.
import {runBasic} from '../interpreter/index.js';
import {speakerPort} from '../speaker/index';
import {renderTrack} from '../speaker/track';
import {isLesson} from '../lessons/index';
import {sha} from '../settings';
import {drawGrid,loveMessage} from '../printer/grid.js';

type Frame={width:number,height:number,rgba:Uint8ClampedArray,mixed:boolean};
export type Output={uri:string,kind:'screen'|'notes'|'paper'};

function monitor(text:string,mask:string,frame?:Frame):Output|undefined{
 const c=document.createElement('canvas');
 c.width=560;c.height=384;
 const ctx=c.getContext('2d')!;
 ctx.fillStyle='#000';ctx.fillRect(0,0,c.width,c.height);
 const white='#f8fff1',black='#000';
 if(frame){
  const pixels=document.createElement('canvas');
  pixels.width=frame.width;pixels.height=frame.height;
  pixels.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(frame.rgba),frame.width,frame.height),0,0);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(pixels,0,0,c.width,c.height)
 }
 const start=frame?frame.mixed?20:24:0;
 if(start<24){
  ctx.fillStyle=black;ctx.fillRect(0,start*16,c.width,c.height-start*16);
  ctx.font='500 16px "Plex Mono", monospace';
  ctx.textAlign='center';
  const rows=text.split('\n');
  for(let y=start;y<24;y++)for(let x=0;x<40;x++){
   const mark=rows[y]?.[x]??' ',reverse=mask[y*41+x]==='1';
   if(reverse){ctx.fillStyle=white;ctx.fillRect(x*14,y*16,14,16)}
   if(mark!==' '){ctx.fillStyle=reverse?black:white;ctx.fillText(mark,x*14+7,y*16+13,14)}
  }
 }
 if(!text.trim()&&!frame)return;
 return {kind:'screen',uri:c.toDataURL('image/png')}
}

export async function firstScreen(r:any,bytes:Uint8Array,signal:AbortSignal):Promise<Output|undefined>{
 if(!r.programHashes.includes(await sha(bytes))||signal.aborted)return;
 return new Promise(resolve=>{
  let task:{dispose():void}|undefined,frame:Frame|undefined;
  let done=false,graphicFrames=0;
  const timeout=setTimeout(()=>stop(),1800);
  const cancel=()=>stop();
  function stop(image?:Output){
   if(done)return;
   done=true;clearTimeout(timeout);signal.removeEventListener('abort',cancel);
   task?.dispose();resolve(image)
  }
  signal.addEventListener('abort',cancel,{once:true});
  if(r.id==='home-on-range'){
   task=renderTrack(bytes,(notes,duration)=>{
    if(done)return;
    const c=document.createElement('canvas');c.width=560;c.height=384;
    const g=c.getContext('2d')!;
    g.fillStyle='#101e32';g.fillRect(0,0,560,384);g.fillStyle='#8cdebf';
    const p=notes.map(n=>Math.log2(n.hz)),min=Math.min(...p),span=Math.max(1,Math.max(...p)-min);
    notes.forEach((n,i)=>g.fillRect(12+n.start*536/duration,338-(p[i]-min)*292/span,Math.max(2,n.tone.seconds*536/duration-1),6));
    stop({kind:'notes',uri:c.toDataURL('image/png')})
   },()=>stop())
  }else if(r.id==='love'){
   // Re-run the printed example on page 60. The preview has
   // its own keyboard queue. An interactive run always starts blank.
   let paper='';
   const printer=runBasic(bytes,{
    printer:true,delayScale:0,
    onPrint:(text:string)=>{paper=text},
    onScreen:(_:string,mode:string)=>{
     if(mode!=='done')return;
     // The interpreter flushes the printer after reporting the last frame.
     queueMicrotask(()=>{
      if(done)return;
      const lines=paper.trim().split('\n');
      if(lines.length!==36||lines.some(line=>line.length!==60)||lines[0]!==loveMessage)return stop();
      const c=document.createElement('canvas');
      c.width=c.height=1144;
      drawGrid(c.getContext('2d')!,lines);
      stop({kind:'paper',uri:c.toDataURL('image/png')})
     })
    },onError:()=>stop()
   });
   task=printer;
   printer.send(loveMessage+'\r ')
  }else{
   task=runBasic(bytes,{
    delayScale:0,pollKeys:isLesson(r.id)||r.id==='fastermind',printer:r.player==='printer',
    speaker:['r-for-red','music-composer','bubble-sort','hour-glass'].includes(r.id)?speakerPort():undefined,
    onGraphics:(picture:Frame|null)=>{
     frame=picture??undefined;
     if(frame&&++graphicFrames>=9)stop(monitor('','',frame))
    },
    onScreen:(text:string,mode:string,flags:string)=>{
     if(mode!=='running')stop(monitor(text,flags,frame))
    },
    onError:()=>stop()
   })
  }
  if(done)task?.dispose()
 })
}
