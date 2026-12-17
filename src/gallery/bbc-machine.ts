// A BBC Micro Model B, emulated by jsbeeb 3.4.0 (Matt Godbolt and contributors,
// GPL-3.0). Loaded only when a visitor presses Watch Bubbles. It has no ROMs of
// its own: the page hands it the BBC's operating system and BASIC, fetched from
// jsbeeb's site and checked byte for byte. No disc filing system is fitted,
// because the program goes straight into memory, as a teletext adapter put it.
// @ts-ignore jsbeeb ships plain JavaScript.
import {findModel} from 'jsbeeb/src/models.js';
// @ts-ignore
import {fake6502} from 'jsbeeb/src/fake6502.js';
// @ts-ignore
import {Video} from 'jsbeeb/src/video.js';
// @ts-ignore
import {installBasic} from 'jsbeeb/src/basic-loader.js';
// @ts-ignore
import {Typist} from 'jsbeeb/src/typist.js';

const model=findModel('B-DFS1.2');
const width=640,height=512,hz:number=model.cyclesPerSecond;
const base64=(bytes:Uint8Array)=>{
 let text='';
 for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(text)
};

async function boot(program:Uint8Array,[os,basic]:Uint8Array[],paint:(frame:Uint32Array)=>void){
 // Only the two ROMs the program needs, in the Model B's sockets: OS 1.20, then BASIC II.
 const machine=Object.create(model,{os:{value:['b64data:'+base64(os),'b64data:'+base64(basic)]}});
 const frame=new Uint32Array(width*height);
 let running=false;
 const video=new Video(false,1024*625,()=>{
  if(!running)return;
  const box=video.displayedArea();
  if(!box||box.teletext||box.width!==width||box.height!==height)return;
  // Copy the active picture at flyback, before the next field clears it.
  for(let row=0;row<height;row++){
   const at=(row+box.y)*1024+box.x;
   frame.set(video.fb32.subarray(at,at+width),row*width)
  }
  paint(frame)
 });
 const cpu=fake6502(machine,{video});
 await cpu.initialise();
 const prompt=cpu.breakpoints.add({kind:'execute',start:model.idleAddress,owner:'Bubbles',onHit(){}});
 for(let i=0;i<60&&cpu.execute(100000);++i){}
 cpu.breakpoints.remove(prompt);
 if(cpu.pc!==model.idleAddress)throw Error('The BBC Micro did not reach its BASIC prompt.');
 cpu.targetCycles=cpu.currentCycles;
 cpu.execute(10000);
 // PAGE=&1900, where a BBC Micro with discs and a teletext adapter kept BASIC programs.
 cpu.writemem(0x18,0x19);
 const text=String.fromCharCode(...program);
 installBasic(text,{readByte:(a:number)=>cpu.readmem(a),writeByte:(a:number,b:number)=>cpu.writemem(a,b)});
 for(let i=0;i<program.length;i++)if(cpu.readmem(0x1900+i)!==program[i])throw Error('Program bytes differ in emulated memory.');
 const typing=new Typist(cpu);
 const typed=typing.type(model.stringToKeys('RUN\n'),true);
 for(let i=0;typing.isTyping&&i<40;i++)cpu.execute(100000);
 if(typing.isTyping)throw Error('The BBC Micro did not accept RUN.');
 await typed;
 running=true;
 return {step:(cycles:number)=>{cpu.execute(cycles)}}
}

(window as any).bbcMicro={boot,hz,width,height};
