import {Apple} from './computer';

// A local pair of slot 2 serial cards. Each computer sees the other's
// transmitted characters. Even the dial command goes only into RAM.
export function connect(a:Apple,b:Apple){
  const ends=[a,b],mail:number[][]=[[],[]];
  ends.forEach((m,i)=>{
    let dialing=false;
    // STA $C0A1, then poll $C0A0 until ready and return to PR#2 or IN#2.
    m.ram.set([0x8d,0xa1,0xc0,0xad,0xa0,0xc0,0x10,0xfb,0x60],0xc200);
    m.serial=(port,value)=>{
      const output=m.word(54)===0xc200;
      if(port===0xa1&&value!==undefined&&output){
        const c=value&127;
        if(c===17)dialing=true;
        else if(dialing){
          if(c===13){dialing=false;for(const guest of ends)guest.ram[1658]=128}
        }else if(c===26){for(const guest of ends)guest.ram[1658]=0}
        else if(m.ram[1658]&128&&mail[1-i].length<256)mail[1-i].push(c)
      }
      if(port===0xa0){
        if(output)return 128;
        const c=mail[i].shift();
        if(c!==undefined)return c|128;
        if(m.key>127){const k=m.key;m.key&=127;m.strobes++;return k}
      }
      return 0
    }
  })
}
export function listening(m:Apple){
  const pc=m.cpu.getPC();
  return m.key<128&&(pc>=0xfd1b&&pc<=0xfd24||(pc===0xc203||pc===0xc206)&&m.line===305)
}
export class LocalLink {
  side=0;
  ready=false;
  private setup=['2O1\r','2A\r'];
  private answering=true;
  constructor(readonly ends:[Apple,Apple]){connect(...ends)}
  step(n:number){
    const [a,b]=this.ends;
    a.step(n);b.step(n);
    if(this.ready)return;
    // Supply hardware settings only. Wait for the answering machine before
    // dialing the dummy number. No ship selection or shot is made for a player.
    if(b.line===5030)this.answering=false;
    const i=this.answering?1:0,m=this.ends[i];
    if(!this.setup[i]){if(a.line===910)this.ready=true;return}
    if((this.setup[i].length!==[4,3][i]||m.line===4535)&&listening(m)){
      m.press(this.setup[i].charCodeAt(0));
      this.setup[i]=this.setup[i].slice(1)
    }
  }
  get pass(){
    const other=this.ends[1-this.side];
    return this.ready&&[910,305,1115,1635].includes(other.line)&&listening(other)&&
      ![910,305,1115,1635].includes(this.ends[this.side].line)
  }
}

// Tele-Psych's pair. Hayes's Micromodem II firmware is not ours to ship, so
// both slot 2 cards run this modern stand-in instead. It starts where the
// article's setup ends: the call is connected, the friend's card is back in
// BASIC, the guest's card is in half-duplex terminal mode. Characters go at
// 300 baud, ten bits each, and output also appears on the sender's screen.
export const charTime=Math.round(1020484/30);
const card=[
  0x48,0x8d,0xa1,0xc0,       // PHA; STA $C0A1  offer A to the card
  0x2c,0xa1,0xc0,            // BIT $C0A1       N: output, V: terminal
  0x30,0x0a,0x70,0x12,       // BMI out; BVS term
  0x68,0xad,0xa0,0xc0,0x10,0xfb,0x60,0xea, // input: wait for a key or the line
  0x2c,0xa0,0xc0,0x10,0xfb,  // out: wait while the character goes out
  0x68,0x4c,0xf0,0xfd,0xea,  // PLA; JMP COUT1
  0x68,0xa4,0x24,0xb1,0x28,0x48,0x29,0x3f,0x09,0x40,0x91,0x28, // term: flash the cursor
  0xad,0xa0,0xc0,0x10,0xfb,0xaa,0x68,0x91,0x28,0x8a,         // wait, restore the cell
  0x20,0xf0,0xfd,0x4c,0x1e,0xc2                               // show it, loop
];
type Mail={c:number,at:number};
export function partyLine(friend:Apple,guest:Apple){
  const ends=[friend,guest],boxes:Mail[][]=[[],[]];
  ends.forEach((m,i)=>{
    const other=ends[1-i],inbox=boxes[i],outbox=boxes[1-i],terminal=i===1;
    let output=false,under=0,clear=0;
    const send=(c:number)=>{clear=Math.max(m.cycles,clear)+charTime;if(outbox.length<4096)outbox.push({c,at:clear})};
    m.ram.set(card,0xc200);
    m.serial=(port,value)=>{
      if(port===0xa1){
        if(value===undefined)return (output?128:0)|(terminal&&!output?64:0);
        // DOS 3.3 puts the true hooks back in $36-$39 before calling a card.
        output=m.word(54)===0xc200;
        if(output)send(value&127);else under=value;
        return 0
      }
      if(output)return m.cycles>=clear?128:0;
      let c:number|undefined;
      if(inbox.length&&inbox[0].at<=other.cycles)c=inbox.shift()!.c;
      else if(m.key>127){c=m.key&127;m.key=c;m.strobes++;if(terminal)send(c)}
      if(c===undefined)return 0;
      // Like the Monitor's KEYIN, put back the character under the cursor.
      if(!terminal)m.ram[m.word(40)+m.ram[36]]=under;
      return c|128
    }
  })
}
