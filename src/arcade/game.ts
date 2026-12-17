import {CPU6502} from '../../vendor/cpu6502/cpu6502';
import layout from './layout.json';

// Input, palette and rendering are the cabinet. Movement, scoring, the next
// falling star and the end conditions all come from the printed 6502 program.
export function makeComputer(code:Uint8Array,seed=137) {
  const cpu=new CPU6502({flavor:'6502'}), ram=new Uint8Array(65536);
  ram.set(code,layout.entry);ram[6]=seed||137;ram[8]=120;
  cpu.addPageHandler({start:()=>0,end:()=>255,
    read:(p,o)=>ram[256*p+o],write:(p,o,v)=>{if(p===0&&o<=8)ram[o]=v}});
  function step(target:number){
    ram[8]=Math.min(226,Math.max(14,Math.round(target)));
    cpu.setState({pc:layout.entry,a:0,x:0,y:0,sp:255,s:32,cycles:cpu.getCycles()});
    for(let k=0;k<320;k++){
      const pc=cpu.getPC();
      if(pc<layout.entry||pc>=layout.entry+code.length)throw Error('Cartridge stopped outside the play area.');
      if(ram[pc]===0)return;
      cpu.step();
    }
    throw Error('The cartridge took too long to respond.')
  }
  step(120);
  return {ram,step}
}
const colors=['','#f9f1cf','#1758d7','#71cef9','#ff613d','#f8b73a','#151831','#697fc7'];
function sprite(c:CanvasRenderingContext2D,rows:string[],x:number,y:number,scale=1){
  rows.forEach((row,r)=>[...row].forEach((s,i)=>{
    if(+s){c.fillStyle=colors[+s];c.fillRect(Math.round(x+(i-row.length/2)*scale),Math.round(y+r*scale),scale,scale)}
  }));
}
const ship=['000000040000000','000000141000000','000000141000000','000001131100000','000001323100000','000011333110000','004111121111400','041111111111140','441122222221144','402211464112204','000004555400000','000000454000000'];
const star=['000050000','000151000','000151000','011151110','555515555','001151100','000151000','000050000','000050000'];
export function scene(c:CanvasRenderingContext2D,ram:Uint8Array,t:number){
  c.fillStyle='#121632';c.fillRect(0,0,240,160);
  for(let i=1;i<=70;i++){
    c.fillStyle=colors[i%5===1?1:i%2?7:2];
    const x=(i*317)%239,y=(i*i*41+Math.floor(t/6)*(i%3+1))%160;
    if(i%13===0){c.fillRect(x-1,y,3,1);c.fillRect(x,y-1,1,3)}
    else c.fillRect(x,y,1,1)
  }
  for(let y=-15;y<=15;y++){
    let dx=Math.floor(Math.sqrt(225-y*y));
    c.fillStyle=['#484992','#3b4581','#343974','#3d447e'][Math.floor((y+16)/4)%4];
    c.fillRect(41-dx,38+y,dx*2,1)
  }
  c.strokeStyle='#7278b1';c.lineWidth=2;c.beginPath();c.ellipse(41,38,25,4,-.37,-.35,Math.PI+.4);c.stroke();
  sprite(c,star,ram[2],ram[3]-4,1.4);
  sprite(c,ship,ram[1],130,2);
  if(t%4<2){c.fillStyle='#ff693c';c.fillRect(ram[1]-1,154,2,3)}
}
