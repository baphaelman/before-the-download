// Minimal virtual PR#3 text adapter. No IIe ROM or 80-column card image.
// Intended for programs using the BASIC text API and $057B cursor column.
type Port = {start:()=>number,end:()=>number,read:(page:number,off:number)=>number,write:(page:number,off:number,value:number)=>void};
type Guest = {ram:Uint8Array,cpu:{getSync:()=>boolean,addPageHandler:(p:Port)=>void}};
export class Columns {
  active=false;
  screen = new Uint8Array(80*24).fill(32);
  private pos=0;
  private r:Uint8Array;
  constructor({ram,cpu}:Guest) {
    this.r=ram;
    // A slot 3 write port and a small entry point for Apple's PR# command.
    ram.set([0x8d,0x80,0xc3,0x60],0xc300);
    cpu.addPageHandler({start:()=>195,end:()=>195,read:(p,o)=>ram[0xc300+o],
      write:(p,o,v)=>{if(o===128)this.write(v&127)}});
    // The monitor handles HOME and clear-to-end directly, bypassing COUT.
    cpu.addPageHandler({start:()=>252,end:()=>252,write:()=>{},
      read:(p,o)=>{
        if(this.active&&cpu.getSync()){
          if(o===0x58){this.screen.fill(32);this.pos=ram[1403]=0}
          if(o===0x9c){const y=ram[37]*80;this.screen.fill(32,y+this.column,y+80)}
        }
        return ram[0xfc00+o]
      }});
  }
  get column(){
    return this.r[1403]!==this.pos ? this.r[1403]%80 : (this.r[36]%80 || this.pos)
  }
  get row(){return Math.min(23,this.r[37])}
  private write(c:number){
    this.active=true;
    const r=this.r;
    let x=this.column,y=this.row;
    const next=()=>{
      x=0;
      if(y===23){this.screen.copyWithin(0,80);this.screen.fill(32,23*80)}
      else y++;
    };
    if(c===13)next();
    else if(c===8)x=Math.max(0,x-1);
    else if(c>=32){
      if(x>=80)next();
      this.screen[y*80+x++]=c;
    }
    this.pos=r[1403]=x;
    r[36]=0;r[37]=y;
  }
  lines(){
    return Array.from({length:24},(_,row)=>String.fromCharCode(...this.screen.slice(row*80,row*80+80)).replaceAll('\x7f','█').trimEnd());
  }
  // Same 7×8 capital-letter font as the Plus. The original text bytes
  // (including lowercase letters) remain available through lines().
  draw(data:Uint8ClampedArray,font:Uint8Array,cursor=false){
    const caret=cursor ? 80*this.row+Math.min(this.column,79) : -1;
    for(let i=0;i<this.screen.length;i++){
      const v=this.screen[i];
      const cell=v>=97&&v<=122 ? v-32 : v;
      const top=(i/80|0)*8,left=(i%80)*7;
      for(let y=0;y<8;y++){
        const bits=cell===127 ? 127 : cell===124 ? 8 :
          cell===126 ? (y===3 ? 25 : y===4 ? 38 : 0) : font[8*(cell&63)+y];
        let offset=4*((top+y)*560+left);
        for(let x=0;x<7;x++){
          const color=(!!(bits&(64>>x))!==(i===caret))?255:0;
          data[offset++]=color;data[offset++]=color;data[offset++]=color;data[offset++]=255;
        }
      }
    }
  }
}
