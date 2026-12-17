// Z80 subset reached by John MacDougall's letter writer at $0700, Table III.
// No strings go to a host command. Only the monitor's documented console,
// paper tape and daisy wheel calls are replaced (Interface Age, Sep 1978 p.93).
const end=0x700+669;
const encode=text=>Array.from(text,c=>c.charCodeAt(0));
export class LetterMachine {
 constructor(program){
  if(program.length!==669)throw Error('Incomplete program.');
  this.ram=new Uint8Array(65536);this.ram.set(program,0x700);
  this.pc=0x700;this.a=this.b=this.c=this.hl=this.steps=0;
  this.stack=[];this.input=[];this.stream=[];this.console='';this.paper='';this.waiting=false;
 }
 load({address,body,ps='',greeting=''}){
  const all=[address,body,ps,greeting];
  if(all.some(t=>/[^\x20-\x7e\n]/.test(t)))throw Error('Use plain letters, numbers and punctuation. The printer accepts ASCII only.');
  const names=address.trim().split(/\n\s*\n/);
  if(names.length>12||names.some(x=>x.length>340||/[~]/.test(x)||x.split('\n')[0].trim().length>72))throw Error('Use up to 12 short addresses. Leave out the tilde character.');
  this.stream=encode('\x7f'.repeat(8)+names.map(x=>x.trim().replaceAll('\n','\r\n')+'\r\n~\r\n').join('')+'\x1a'.repeat(8)+'\x7f'.repeat(8));
  const cr=text=>text.replaceAll('\n','\r\n');
  if(cr(body).length>=0x5fe||cr(ps).length>=0xfe||greeting.length>72)throw Error('Your message exceeds the available memory. Shorten it and try again.');
  this.ram[0]=this.ram[256]=255;
  this.ram.set([...encode(cr(body)),255],257);
  this.ram.set([...encode(cr(ps)),255],1);
  this.greeting=greeting;
  return this.run()
 }
 issue(key){
  if(!/^[aAbBeElLmMoOpPsStT]$/.test(key))throw Error('Choose one of the original commands.');
  this.input=[key.charCodeAt(0)];
  if(key.toUpperCase()==='O'){
   if(!this.greeting)throw Error('Give the printer your own greeting first.');
   this.input.push(...encode(this.greeting),13)
  }
  this.run();return this.paper
 }
 push(w){if(this.stack.length>=32)throw Error('Full guest stack.');this.stack.push(w)}
 pop(){if(!this.stack.length)throw Error('Empty guest stack.');return this.stack.pop()}
 fetch(){if(this.pc<1792||this.pc>=end)throw Error('Unknown guest instruction address.');return this.ram[this.pc++]}
 word(){return this.fetch()+256*this.fetch()}
 jump(when){let offset=(this.fetch()<<24)>>24;if(when)this.pc+=offset}
 write(at,x){if(at<0x8cb||at>=0x9fd)throw Error('Invalid buffer write.');this.ram[at]=x}
 run(){
  this.waiting=false;
  for(let left=250000;left>0;left--){
   if(this.pc===0xf613){
    if(!this.input.length){this.waiting=true;return}
    this.a=this.input.shift();this.pc=this.pop();continue
   }
   if(this.pc===0xf67b){
    if(!this.stream.length)throw Error('The paper tape has ended. Rewind it to read the addresses again.');
    this.a=this.stream.shift();this.pc=this.pop();continue
   }
   if(this.pc===0xf478||this.pc===0xf47f){
    const out=this.pc===0xf478?'console':'paper';
    if(this[out].length>=36000)throw Error('This roll is full. Start a new sheet.');
    if(this.c===10||this.c===13||this.c>=32&&this.c<127)this[out]+=String.fromCharCode(this.c);
    this.pc=this.pop();continue
   }
   if(this.pc===0xf000){this.waiting=true;return}
   const op=this.fetch();this.steps++;
   switch(op){
    case 0xcd:{const addr=this.word();this.push(this.pc);this.pc=addr;break}
    case 0xc9:this.pc=this.pop();break;
    case 0xc8:if(this.z)this.pc=this.pop();break;
    case 0xca:{const addr=this.word();if(this.z)this.pc=addr;break}
    case 0xfe:{const v=this.fetch();this.z=v===this.a;this.carry=this.a<v;break}
    case 0xf6:this.a|=this.fetch();this.z=!this.a;this.carry=false;break;
    case 0x37:this.carry=true;break;
    case 0x20:this.jump(!this.z);break;
    case 0x28:this.jump(this.z);break;
    case 0x38:this.jump(this.carry);break;
    case 0x18:this.jump(true);break;
    case 0x10:this.b=(this.b-1)&255;this.jump(this.b!==0);break;
    case 0x06:this.b=this.fetch();break;
    case 0x0e:this.c=this.fetch();break;
    case 0x3e:this.a=this.fetch();break;
    case 0x21:this.hl=this.word();break;
    case 0x23:this.hl=(this.hl+1)&65535;break;
    case 0x2b:this.hl=(this.hl-1)&65535;break;
    case 0x04:this.b=(this.b+1)&255;this.z=!this.b;break;
    case 0x05:this.b=(this.b-1)&255;this.z=!this.b;break;
    case 0x47:this.b=this.a;break;
    case 0x4e:this.c=this.ram[this.hl];break;
    case 0x4f:this.c=this.a;break;
    case 0x77:this.write(this.hl,this.a);break;
    case 0x78:this.a=this.b;break;
    case 0x7e:this.a=this.ram[this.hl];break;
    case 0xc5:this.push((this.b<<8)+this.c);break;
    case 0xc1:{const v=this.pop();this.b=v>>>8;this.c=v&255;break}
    case 0x22:{const n=this.word();this.write(n,this.hl&255);this.write(n+1,this.hl>>>8);break}
    case 0x2a:{const n=this.word();this.hl=this.ram[n]+256*this.ram[n+1];break}
    case 0x32:this.write(this.word(),this.a);break;
    case 0x3a:this.a=this.ram[this.word()];break;
    default:throw Error('Unsupported instruction at '+(this.pc-1).toString(16))
   }
  }
  throw Error('The program did not finish this command.')
 }
}
