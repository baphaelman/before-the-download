import {CPU6502} from '../../vendor/cpu6502/cpu6502';

// Tone routines run inside one of two fixed windows on page three.
// The processor can update only the few variables each routine uses.
// A read of $C030 toggles one speaker bit. No memory or firmware is shared.
export type Tone={edges:number[],seconds:number};
const clock=1020484;
export function speakerPort(profile:768|770|'paddles'=770){
 const song=profile===768,entry=profile==='paddles'?768:profile;
 const memory=new Uint8Array(797),cpu=new CPU6502({flavor:'6502'});
 const parameter=(n:number)=>song?[6,7,8,10].includes(n):n===6||n===7||n===768||n===769;
 const routine=(n:number)=>n>=entry&&n<=(song?796:profile==='paddles'?786:790);
 const opcodes=new Set(song?[0xa5,0x4a,0x85,0xa4,0xad,0x88,0xea,0xd0,0x38,0xe5,0xb0,0xc6]:[0xad,0x88,0xd0,0xce,0xc6,0xf0,0xca,0xae,0xa6,0x4c]);
 const cache=new Map<number,Tone>();
 let edges:number[]=[];
 cpu.addPageHandler({start:()=>0,end:()=>255,
  read:(p,o)=>{
   const a=p*256+o;
   if(a===0xc030)edges.push(cpu.getCycles()/clock);
   return parameter(a)||routine(a)?memory[a]:0
  },
  write:(p,o,v)=>{
   const a=p*256+o;
   if(!parameter(a))throw Error('Unsupported tone destination');
   memory[a]=v
  }
 });
 return {
  write(a:number,n:number){
   if(!song&&a>=791&&a<=793&&n===0)return true; // trailing padding
   if(!parameter(a)&&!routine(a))return false;
   if(n<0||n>255)throw Error('Invalid tone data');
   if(routine(a)&&memory[a]!==n)cache.clear();
   memory[a]=n;return true
  },
  play(address=entry):Tone {
   if(address!==entry)throw Error('Unexpected speaker entry');
   const key=memory[6]+256*memory[7]+65536*memory[768]+16777216*memory[769];
   const known=!song&&cache.get(key);
   if(known)return known;
   edges=[];
   // Registers observed at entry from Applesoft CALL. Starting X and Y at
   // zero changes the first few speaker edges of every keyboard note.
   cpu.setState({pc:entry,a:3,x:157,y:2,sp:255,s:32,cycles:0});
   for(let i=0;i<570000;i++){
    const pc=cpu.getPC();
    if(!routine(pc))break;
    if(memory[pc]===0x60&&edges.length){
     const pulse={edges,seconds:(cpu.getCycles()+6)/clock};
     if(!song&&cache.size<64)cache.set(key,pulse);
     return pulse
    }
    if(!opcodes.has(memory[pc]))break;
    cpu.step()
   }
   throw Error('Unsupported speaker routine')
  }
 }
}

// Sample actual toggle times rather than substituting fixed musical notes.
export function wave(tone:Tone,rate:number){
 const samples=new Float32Array(Math.ceil(tone.seconds*rate));
 let index=0,level=-1;
 for(let i=0;i<samples.length;i++){
  while(index<tone.edges.length&&tone.edges[index]*rate<=i){level=-level;index++}
  samples[i]=level*.055*Math.min(1,i/48,(samples.length-1-i)/48)
 }
 return samples
}
