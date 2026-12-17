// Switch by Scott Gillespie. Run the original DRVR resource in a small
// 68000 interpreter. Only this edition and the driver paths used below
// are supported. No executable host memory, external media, or native APIs.
const digest='b3111226c26937c48b8a695e9ad450289f644d99f97e59e44f9a1bb11edb8690';
const base=0x4000,stack=0xf000,storage=0x5000,windowPtr=0x6000;
const request=0x2000,device=0x2100,menuPtr=0x2200,finder=0x2e0;
const assert=(ok,why='Unexpected Switch instruction or address.')=>{if(!ok)throw Error(why)};
const signed=(value,size)=>value<<(32-size*8)>>(32-size*8);
const wordSize=code=>[1,2,4][(code>>6)&3];
const reg=i=>-1-i;

class Machine {
  memory=new DataView(new ArrayBuffer(65536));
  r=new Int32Array(16);
  pc=0;z=false;n=false;v=false;
  constructor(driver,trap){
    this.end=base+driver.length;
    new Uint8Array(this.memory.buffer,base,driver.length).set(driver);
    this.trap=trap
  }
  read(p,s){
    if(p<0){assert(p>=-16);return signed(this.r[-p-1],s)}
    assert(s===1||!(p&1));
    return s===1?this.memory.getInt8(p):s===2?this.memory.getInt16(p):this.memory.getInt32(p)
  }
  write(p,s,x){
    if(p<0){
      assert(p>=-16);
      const i=-p-1,keep=s===1?~255:s===2?~65535:0;
      this.r[i]=(this.r[i]&keep)|(x&~keep)
    }else{
      assert(s===1||!(p&1));
      if(s===1)this.memory.setInt8(p,x);
      else if(s===2)this.memory.setInt16(p,x);
      else this.memory.setInt32(p,x)
    }
  }
  push(x){this.write(this.r[15]-=4,4,x)}
  pop(s=4){const address=this.r[15];this.r[15]+=s;return this.read(address,s)}
  fetch(){
    const p=this.pc;
    assert(p>=base&&p+2<=this.end);
    this.pc+=2;return this.memory.getUint16(p)
  }
  // Addressing modes used by the compiled accessory. Negative tokens
  // identify registers internally and never correspond to RAM addresses.
  address(code,size){
    const mode=(code>>3)&7,k=code&7,a=8+k,ptr=this.r[a];
    const stride=a===15&&size===1?2:size;
    let p;
    if(mode<=1)return reg(mode*8+k);
    if(mode===2)p=ptr;
    else if(mode===3){p=ptr;this.r[a]+=stride}
    else if(mode===4)p=(this.r[a]-=stride);
    else if(mode===5)p=ptr+signed(this.fetch(),2);
    else if(mode===6){
      const extension=this.fetch();
      assert(!(extension&0x0700));
      const index=signed(this.r[extension>>12],extension&0x0800?4:2);
      p=ptr+index+signed(extension,1)
    }else if(k===2)p=this.pc+signed(this.fetch(),2);
    else if(k===4){
      p=this.pc+(size===1?1:0);this.pc+=size===4?4:2;assert(this.pc<=this.end)
    }else assert(false);
    assert(p>=0&&p+size<=65536);return p
  }
  flags(value,size){
    const n=signed(value,size);
    this.z=n===0;this.n=n<0;this.v=n!==value;
    return n
  }
  condition(c){
    switch(c){
      case 0:return true;
      case 6:return !this.z;
      case 7:return this.z;
      case 13:return this.n!==this.v;
      case 14:return !this.z&&this.n===this.v;
      default:throw Error('Unsupported condition.')
    }
  }
  step(){
    const op=this.fetch(),group=op>>12,d=(op>>9)&7,c=(op>>8)&15,s=wordSize(op);
    const read=(address,size)=>this.read(address,size);
    const source=size=>read(this.address(op,size),size);
    if(group===10){this.trap(op);return}
    if(group>=1&&group<=3){ // MOVE and MOVEA
      const size=[0,1,4,2][group],value=source(size),mode=(op>>6)&7;
      if(mode===1)this.r[8+d]=value;
      else this.write(this.address((mode<<3)+d,size),size,this.flags(value,size));
      return
    }
    if((op&0xf100)===0x7000){this.r[d]=this.flags(signed(op,1),4);return} // MOVEQ
    if(group===6){ // Branch displacements are relative to the extension word.
      const start=this.pc,delta=(op&255)?signed(op,1):signed(this.fetch(),2);
      if(c===1)this.push(this.pc);
      if(c===1||this.condition(c))this.pc=start+delta;
      return
    }
    if((op&0xfff8)===0x51c8){ // DBRA
      const start=this.pc,delta=signed(this.fetch(),2),i=reg(op&7);
      this.write(i,2,read(i,2)-1);
      if(read(i,2)!==-1)this.pc=start+delta;
      return
    }
    if(group===5){
      if(!s){this.write(this.address(op,1),1,this.condition(c)?255:0);return}
      const dst=this.address(op,s),value=read(dst,s)+(op&256?-1:1)*(d||8);
      this.write(dst,s,dst<=-9?value:this.flags(value,s));return
    }
    if((op&0xf0c0)===0xd0c0){this.r[d+8]+=source(op&256?4:2);return} // ADDA
    if((op&0xf100)===0xb000&&s){this.flags(read(reg(d),s)-source(s),s);return}
    if(group===0&&s){ // immediate arithmetic and comparisons
      const value=read(this.address(60,s),s),dst=this.address(op,s),left=read(dst,s);
      if(c===12){this.flags(left-value,s);return}
      assert(c===2||c===4||c===6);
      this.write(dst,s,this.flags(c===2?left&value:c===4?left-value:left+value,s));return
    }
    if((op&0xf1c0)===0x41c0){this.r[8+d]=this.address(op,4);return} // LEA
    if((op&0xffc0)===0x4840){this.push(this.address(op,4));return}
    if((op&0xff80)===0x4e80){
      const address=this.address(op,4);
      if(!(op&64))this.push(this.pc);
      this.pc=address;return
    }
    if(op===0x4e75){this.pc=this.pop();return}
    if(op===0x4e56){this.push(this.r[14]);this.r[14]=this.r[15];this.r[15]+=signed(this.fetch(),2);return}
    if(op===0x4e5e){this.r[15]=this.r[14];this.r[14]=this.pop();return}
    if(op===0x48e7||op===0x4cdf){
      const mask=this.fetch();
      for(let i=0;i<16;i++)if(mask&(1<<i)){
        if(op===0x48e7)this.push(this.r[15-i]);else this.r[i]=this.pop()
      }
      return
    }
    if(group===4&&s){
      const dst=this.address(op,s);
      if(c===10)this.flags(read(dst,s),s);
      else if(c===2||c===4)this.write(dst,s,this.flags(c===2?0:-read(dst,s),s));
      else assert(false);
      return
    }
    throw Error('Unsupported 68000 instruction.')
  }
  run(header){
    const entry=this.read(base+header,2);
    this.pc=base+entry;
    this.r[8]=request;this.r[9]=device;this.r[15]=stack;
    this.push(0);
    let instructions=0;
    while(this.pc){
      assert(++instructions<=20000&&this.r[15]>=0xc000&&this.r[15]<=stack);
      this.step()
    }
    assert(this.r[15]===stack&&(this.r[0]&65535)===0,'The accessory did not return normally.');
    return {entry,instructions}
  }
}

// Macintosh driver and Toolbox services used by Switch. The program scans
// virtual file metadata and builds the menu. Only the driver copies a chosen
// name into its own low-memory Finder slot.
const sample=[
  {name:'MasterGuess',type:'APPL'},
  {name:'Switch',type:'DFIL'},
  {name:'A Very Long Name',type:'APPL'}
];

export async function openSwitch(bytes,files=sample,initial='Finder'){
  assert(bytes instanceof Uint8Array&&bytes.length===2048,'Expected Switch in MacBinary format.');
  const copy=new Uint8Array(bytes);
  const hash=await crypto.subtle.digest('SHA-256',copy);
  assert(Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')===digest,
    'Switch does not match the archived file.');
  assert(Array.isArray(files)&&files.length<=32&&/^[ -~]{1,15}$/.test(initial)&&typeof initial==='string');
  const directory=files.map(({name,type})=>{
    assert(typeof name==='string'&&/^[ -~]{1,31}$/.test(name)&&typeof type==='string'&&/^[ -~]{4}$/.test(type));
    return {name,type}
  });
  const resource=new DataView(copy.buffer,128,1798);
  const map=resource.getUint32(4),types=map+resource.getUint16(map+24);
  assert(resource.getUint32(types+2)===0x44525652); // DRVR
  const reference=types+resource.getUint16(types+8);
  const refNum=~resource.getInt16(reference);
  const offset=resource.getUint32(0)+(resource.getUint32(reference+4)&0xffffff);
  const size=resource.getUint32(offset);
  const cpu=new Machine(new Uint8Array(copy.buffer,128+offset+4,size),trap);
  const get=(p,s=4)=>cpu.read(p,s),put=(p,x,s=4)=>cpu.write(p,s,x);
  const pop=(s=4)=>cpu.pop(s),w=()=>pop(2);
  function writeString(p,text){
    put(p,text.length,1);
    for(let i=0;i<text.length;i++)put(p+1+i,text.charCodeAt(i),1)
  }
  function string(p){
    return Array.from({length:get(p,1)&255},(_,i)=>String.fromCharCode(get(p+1+i,1)&255)).join('')
  }
  let closed=false,requested=false,title='',id=0,x=0,y=0;
  const lines=[],items=[],trace=[],calls=[],positions=[];
  function trap(op){
    calls.push(op.toString(16));
    switch(op){
      case 0xa11e: // NewPtr
        assert(cpu.r[0]>0&&cpu.r[0]<=4096);
        cpu.r[8]=storage;cpu.r[0]=0;break;
      case 0xa11f:assert(cpu.r[8]===storage);break;
      case 0xa913:{ // NewWindow
        pop();w();pop();w();w();
        const titlePtr=pop(),rect=pop();
        assert(string(titlePtr).endsWith('Switch')&&pop()===0);
        put(windowPtr+20,get(rect+4,2)-get(rect,2),2);
        put(windowPtr+22,get(rect+6,2)-get(rect+2,2),2);
        put(cpu.r[15],windowPtr);break
      }
      case 0xa914:case 0xa873:case 0xa91f:assert(pop()===windowPtr);break;
      case 0xa874:put(pop(),windowPtr);break;
      case 0xa89a:{const pt=pop();put(pt,y,2);put(pt+2,x,2);break}
      case 0xa893:y=w();x=w();break;
      case 0xa894:y+=w();x+=w();break;
      case 0xa884:{ // DrawString
        const message=string(pop());lines.push(message);positions.push({x,y});x+=6*message.length;break
      }
      case 0xa931:title=string(pop());id=w();put(cpu.r[15],menuPtr);break;
      case 0xa935:assert(w()===0&&pop()===menuPtr);break;
      case 0xa933:items.push(string(pop()));assert(pop()===menuPtr);break;
      case 0xa937:break;
      case 0xa936:assert(w()===id);break;
      case 0xa932:assert(pop()===menuPtr);break;
      case 0xa938:assert(w()===0);break;
      case 0xa946:{
        const p=pop(),item=w();assert(pop()===menuPtr&&items[item-1]!==undefined);
        writeString(p,items[item-1]);break
      }
      case 0xa00c:{ // PBGetFInfo, indexed on the simulated startup volume
        const p=cpu.r[8],index=get(p+28,2),file=directory[index-1];
        assert(get(p+22,2)===-1&&index>0);
        if(file){
          writeString(get(p+18),file.name);
          for(let i=0;i<4;i++)put(p+32+i,file.type.charCodeAt(i),1)
        }
        cpu.r[0]=file?0:-43;
        put(p+16,cpu.r[0],2);break
      }
      case 0xa9b7:assert(w()===refNum);requested=true;break;
      default:throw Error('Unknown Macintosh service.')
    }
  }
  function run(header){
    const start=calls.length;
    trace.push({...cpu.run(header),calls:calls.slice(start)})
  }
  writeString(finder,initial);put(0x210,-1,2);put(device+24,refNum,2);
  run(8); // open
  assert(title==='Switch'&&items.length>0&&lines.length===1);
  return {
    title,items:Object.freeze(items.slice()),
    get current(){return string(finder)},
    get closed(){return closed},
    get lines(){return lines.slice()},
    get trace(){return trace.slice()},
    get positions(){return positions.slice()},
    select(item){
      assert(!closed&&Number.isInteger(item)&&item>=1&&item<=items.length,'Choose an available menu item.');
      put(request+26,67,2);put(request+28,id,2);put(request+30,item,2);
      run(12); // driver's menu control entry
      if(requested){run(16);closed=true}
      assert(closed&&lines.length===2);
      return string(finder)
    }
  }
}
