import {Printer} from './printer';
import {CPU6502} from '../../vendor/cpu6502/cpu6502';
import {Drive,volume,tracks} from './drive.js';
import {palette,renderHigh} from '../interpreter/graphics.js';

export type Parts = {system:Uint8Array,controller:Uint8Array,boot:Uint8Array};
export type DiskFile = {name:string,type:number,data:Uint8Array};
export const hz=1020484;
export const row=(y:number,page=1)=>page*1024+(y&7)*128+(y>>3)*40;
// Fold lowercase output into capitals so later programs remain legible.
const code=(v:number)=>v>=0xe0?v&31:v&63;
const char=(v:number)=>String.fromCharCode(code(v)<32?code(v)+64:code(v));
export function makeDisk(parts:Parts,files:DiskFile[],name:string){
  return tracks(volume(parts.boot,files,name));
}

// A 48 KiB virtual Apple II Plus. Every instruction, including machine code
// loaded from a strip, accesses only the arrays and switches on this machine.
export class Apple {
  cpu=new CPU6502({flavor:'6502'});
  ram=new Uint8Array(65536);
  drive:Drive;
  text=true; mixed=false; hires=false; page=1;
  key=0; polls=0; strobes=0; tone=0; taps=0;
  printer=new Printer();
  get paper(){return this.printer.text}
  serial?:(port:number,value?:number)=>number;
  axes=[128,128,128,128]; buttons=[false,false,false]; triggered=0;
  speaker?:(cycles:number)=>void;
  keyboard?:()=>number|undefined;
  // Read counts let a short tap survive until the program samples its controls.
  samples=[0,0,0,0,0];
  private raster=new Uint8Array(192*40);
  constructor(parts:Parts,media:Uint8Array[]){
    if(parts.system.length!==12288||parts.controller.length!==256)throw Error('Missing firmware.');
    this.drive=new Drive(media);
    this.ram.set(parts.system,0xd000);
    this.ram.set(parts.controller,0xc600);
    // Slot 1. Store A in the virtual output port and return to the caller.
    this.ram.set([0x8d,0x90,0xc0,0x60],0xc100);
    this.cpu.addPageHandler({
      start:()=>0,end:()=>255,
      read:(p:number,o:number)=>p===192?this.io(o):this.ram[p*256+o],
      write:(p:number,o:number,v:number)=>{
        if(p<192)this.ram[p*256+o]=v;
        else if(p===192)this.io(o,v)
      }
    });
    this.cpu.reset()
  }
  private io(o:number,v?:number){
    if(o<16){
      this.polls++;
      if(this.key<128&&this.keyboard){
        const next=this.keyboard();
        if(next!==undefined)this.press(next)
      }
      return this.key
    }
    if(o<32){this.key&=127;this.strobes++;return 0}
    if(o>=48&&o<64){this.tone++;this.speaker?.(this.cycles);return 0}
    if(o>=0xe0&&o<=0xef)return this.drive.access(o&15,v,this.cycles);
    if(o>=0x61&&o<=0x63){this.samples[2+o-0x61]++;return this.buttons[o-0x61]?128:0}
    if(o>=0x64&&o<=0x67){
      if(o<0x66)this.samples[o-0x64]++;
      return this.cycles-this.triggered<12+11*this.axes[o-0x64]?128:0
    }
    if(o>=0x70&&o<0x80){this.triggered=this.cycles;this.taps++;return 0}
    if(o===0x90&&v!==undefined){this.printer.write(v,this.ram);return 0}
    if((o===0xa0||o===0xa1)&&this.serial)return this.serial(o,v);
    switch(o){
      case 0x50:this.text=false;break;
      case 0x51:this.text=true;break;
      case 0x52:this.mixed=false;break;
      case 0x53:this.mixed=true;break;
      case 0x54:this.page=1;break;
      case 0x55:this.page=2;break;
      case 0x56:this.hires=false;break;
      case 0x57:this.hires=true;break;
    }
    return 0
  }
  word(at:number){return this.ram[at]+256*this.ram[at+1]}
  get line(){return this.word(117)}
  get cycles(){return this.cpu.getCycles()}
  step(cycles:number){this.cpu.stepCycles(cycles)}
  press(code:number){this.key=(code&127)|128}
  lines(){
    return Array.from({length:24},(_,r)=>{
      const p=row(r,this.page);return Array.from(this.ram.subarray(p,p+40),char).join('').trimEnd()
    })
  }
  display(){
    return this.lines().slice(this.text?0:this.mixed?20:24).join('\n').trimEnd();
  }
  draw(data:Uint8ClampedArray,font:Uint8Array){
    const flash=Math.floor(this.cycles/(hz*.266))%2;
    if(this.hires&&!this.text){
      for(let y=0;y<192;y++){
        const p=this.page*8192+(y&7)*1024+row(y>>3,0);
        this.raster.set(this.ram.subarray(p,p+40),y*40)
      }
      renderHigh(this.raster,data)
    }
    for(let r=0;r<24;r++){
      const text=this.text||this.mixed&&r>=20;
      if(!text&&this.hires)continue;
      const base=row(r,this.page);
      for(let c=0;c<40;c++){
        const val=this.ram[base+c],invert=val<64||val<128&&!flash;
        for(let y=0;y<8;y++){
          const bits=font[code(val)*8+y],lo=y<4?val&15:val>>4;
          let p=((8*r+y)*280+7*c)*4;
          for(let x=0;x<7;x++){
            const color=palette[text?(!!(bits&(64>>x))!==invert?15:0):lo];
            data[p++]=color[0];data[p++]=color[1];data[p++]=color[2];data[p++]=255
          }
        }
      }
    }
  }
}
