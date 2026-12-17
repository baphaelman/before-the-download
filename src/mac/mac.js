import {MacCPU} from './cpu.js';

// Macintosh resource fork reader for the archived MacBinary file. CODE 0
// supplies the start offset. The labels, patterns and all dialog items
// come from the same file as the guest instructions.
export async function loadMac(bytes){
  const sha=await crypto.subtle.digest('SHA-256',bytes);
  const fingerprint=Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('');
  if(fingerprint!=='218fe0bc26ef28e4c5d1c6492387604a753a479bf6d8f9c08b04c5936d94c578')throw Error('Different Macintosh edition.');
  const file=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const offset=(file.getUint32(83)+255)&~127;
  const fork=bytes.slice(offset,offset+file.getUint32(87));
  const view=new DataView(fork.buffer,fork.byteOffset,fork.byteLength);
  const data=view.getUint32(0),map=view.getUint32(4),types=map+view.getUint16(map+24);
  const resources=new Map();
  for(let i=0;i<=view.getUint16(types);i++){
    const at=types+2+8*i,type=String.fromCharCode(...fork.slice(at,at+4));
    for(let j=0;j<=view.getUint16(at+4);j++){
      const ref=types+view.getUint16(at+6)+12*j;
      const where=data+(view.getUint32(ref+4)&0xffffff);
      const size=view.getUint32(where);
      resources.set(type+view.getInt16(ref),fork.slice(where+4,where+4+size))
    }
  }
  return resources
}
const u16=(array,at)=>array[at]*256+array[at+1];
const pstr=(array,at)=>String.fromCharCode(...array.slice(at+1,at+1+array[at]));
const nativeRect=(b,p)=>[0,2,4,6].map(i=>u16(b,p+i));
const port=0x3000,dialogPort=0x3200;
const local=(v)=>v<<16>>16;
const black=Array(8).fill(255);
const grad=[170,85,170,85,170,85,170,85];
function menu(bytes){
  const caption=pstr(bytes,14),items=[];
  for(let p=15+caption.length;bytes[p];){
    const title=pstr(bytes,p);p+=title.length+1;
    items.push({title,shortcut:bytes[p+1],checked:false});p+=4
  }
  return {id:u16(bytes,0),caption,items}
}

export class MacApplication extends MacCPU {
  title='';
  menus=[];
  dialog=null;
  savedDialog=null;
  ops=[];
  ticks=1;
  block=null;
  finished=false;
  beeps=0;
  pen=black;
  penSize=1;
  face=0;
  point=[0,0];
  mouse=[0,0];
  release=[0,0];
  window=0;
  drawing=0;
  pending=[];
  param=[];
  selection=0;
  handles=new Map();
  waiting=false;
  called=new Set();
  constructor(resources,seed=1,width=null){
    super(resources.get('CODE1'),u16(resources.get('CODE0'),16)+4);
    this.resources=resources;
    this.width=width||((s)=>s.length*6);
    this.seed=Math.max(1,seed>>>0)%2147483647||1;
    let next=0x4000;
    for(const [label,bytes] of resources){
      if(label.startsWith('CODE'))continue;
      this.handles.set(label,next);
      this.write(next,4,next+4);this.ram.set(bytes,next+4);
      next+=4+((bytes.length+1)&~1)
    }
    this.write(0x2ae,4,0x2000);this.write(0x2008,2,0)
  }
  rect(p){return [0,2,4,6].map(i=>this.view.getInt16(p+i))}
  setRect(p,r){r.forEach((v,i)=>this.write(p+2*i,2,v))}
  // Declarative, immediate-mode drawing from QuickDraw calls. Flush after
  // each bounded slice to avoid keeping an indefinite list of commands.
  emit(type,attributes){
    if(this.drawing!==port)return;
    if(this.ops.length>5000)throw Error('Drawing buffer full.');
    this.ops.push({type,...attributes})
  }
  get info(){
    const a=this.getReg(13),row=this.view.getInt16(a-0x50);
    const pegs=Array.from({length:8},(_,i)=>this.rect(a-0x490+8*(i+1)));
    const slots=Array.from({length:5},(_,i)=>this.rect(a-0x448+72*row+10+8*i));
    const turns=Array.from({length:13},(_,i)=>{
      const p=a-0x448+72*(i+1);
      return {pegs:[0,2,4,6,8].map(j=>this.read(p+j,2)),white:this.read(p+50,2),black:this.read(p+52,2)}
    });
    return {row,pegs,slots,turns,submit:this.rect(a-0x498),human:!!this.ram[a-0x51],solo:!!this.ram[a-0x5bd],over:!!this.ram[a-0x52]}
  }
  makeDialog(id){
    const content=this.resources.get('DITL'+id),items=[];
    let p=2;
    for(let n=0;n<=u16(content,0);n++){
      const rect=nativeRect(content,p+4),kind=content[p+12],raw=pstr(content,p+13);
      items.push({id:n+1,rect,kind,title:raw.replace(/\^([0-3])/g,(_,j)=>this.param[j]||''),disabled:!!(kind&128)});
      p+=14+((raw.length+1)&~1)
    }
    this.dialog={id,items}
  }
  answer(id){
    const item=this.dialog?.items[id-1];
    if(!this.block||!item||item.disabled)return;
    const {alert,address}=this.block;
    this.write(address,2,id);
    if(alert){this.dialog=this.savedDialog;this.savedDialog=null}
    this.block=null
  }
  // Pascal conventions. Inputs are removed in reverse order, outputs
  // are written into the result space reserved by the caller.
  trap(op){
    this.called.add(op);
    const l=()=>this.pop(4),w=()=>this.pop(2),result=(v,n=4)=>this.write(this.stack,n,v);
    const word=v=>result(v,2),bool=v=>result(v?1:0,1);
    const str=p=>pstr(this.ram,p);
    const setStr=(p,s)=>{this.write(p,1,s.length);this.ram.set(Uint8Array.from(s,c=>c.charCodeAt(0)),p+1)};
    const pattern=p=>Array.from(this.ram.slice(p,p+8));
    switch(op){
      case 0xa86e:{
        const p=l();this.currentPort=p;
        this.setRect(p-116,[0,0,342,512]);
        this.ram.set(black,p-40);this.ram.set(grad,p-24);return
      }
      case 0xa97b:l();return;
      case 0xa8fe:case 0xa032:case 0xa912:case 0xa930:case 0xa9cc:
      case 0xa9e6:case 0xa036:case 0xa937:case 0xa9b4:case 0xa856:return;
      case 0xa04a:this.setReg(0,0);return;
      case 0xa02e:{
        const n=this.getReg(0),src=this.getReg(8),dst=this.getReg(9);
        if(src+n>262144||dst+n>262144)throw Error('Invalid block move.');
        this.ram.copyWithin(dst,src,src+n);this.setReg(0,0);return
      }
      case 0xa9ee:w();setStr(this.getReg(8),String(this.getReg(0)|0));return;
      case 0xa9a0:{
        const id=w(),n=l();
        result(this.handles.get(String.fromCharCode(n>>>24,(n>>16)&255,(n>>8)&255,n&255)+id)||0);return
      }
      case 0xa9b8:result(this.handles.get('PAT '+w())||0);return;
      case 0xa9b9:w();result(0x2000);return;
      case 0xa866:{
        const s=str(l()),p=l();
        for(let i=0;i<s.length;i+=2)this.ram[p+i/2]=parseInt(s.slice(i,i+2),16);
        return
      }
      case 0xa861:this.seed=this.seed*16807%2147483647;word(this.seed);return;
      case 0xa86a:word(l()>>>16);return;
      case 0xa86b:word(l());return;
      case 0xa858:result(l()&l());return;
      case 0xa975:result(this.ticks);return;
      case 0xa9c8:w();this.beeps++;return;
      case 0xa851:case 0xa923:case 0xa922:l();return;
      case 0xa874:this.write(l(),4,this.drawing);return;
      case 0xa873:this.drawing=l();this.write(this.currentPort,4,this.drawing);return;
      case 0xa9bd:{
        l();l();const wind=this.resources.get('WIND'+w());
        const [y,x,b,r]=nativeRect(wind,0);
        this.size={width:r-x,height:b-y};
        this.setRect(port+16,[0,0,b-y,r-x]);
        this.title=pstr(wind,18);this.window=port;this.drawing=port;
        this.pending.push({what:8,message:port,modifiers:1});
        result(port);return
      }
      case 0xa924:result(this.window);return;
      case 0xa91f:this.window=l();return;
      case 0xa914:l();this.window=0;return;
      case 0xa91a:this.title=str(l());l();return;
      case 0xa927:l();if(!this.pending.some(e=>e.what===6))this.pending.push({what:6,message:port});return;
      case 0xa88b:this.setRect(l(),[10,3,11,2]);return;
      case 0xa88c:word(this.width(str(l()),this.face));return;
      case 0xa888:this.face=w();return;
      case 0xa893:{const y=local(w()),x=local(w());this.point=[x,y];return}
      case 0xa884:{
        const text=str(l()),[x,y]=this.point;
        this.emit('text',{x,y,face:this.face,text});this.point[0]+=this.width(text,this.face);return
      }
      case 0xa89b:w();this.penSize=Math.min(8,w());return;
      case 0xa89d:this.pen=pattern(l());return;
      case 0xa89e:this.pen=black;this.penSize=1;return;
      case 0xa8a9:{
        const y=local(w()),x=local(w()),p=l(),[t,left,b,right]=this.rect(p);
        this.setRect(p,[t+y,left+x,b-y,right-x]);return
      }
      case 0xa8ad:{
        const [t,left,b,right]=this.rect(l()),pt=l(),x=local(pt),y=pt>>16;
        bool(x>=left&&x<right&&y>=t&&y<b);return
      }
      case 0xa8a3:this.emit('erase',{rect:this.rect(l())});return;
      case 0xa8a5:case 0xa8bb:{
        const pat=pattern(l()),rect=this.rect(l());
        this.emit(op===0xa8a5?'fill':'oval',{rect,pat});return
      }
      case 0xa8b0:case 0xa8b7:case 0xa8a1:{
        if(op===0xa8b0){w();w()}
        this.emit(op===0xa8b7?'ring':op===0xa8b0?'round':'frame',{rect:this.rect(l()),pat:this.pen,size:this.penSize});return
      }
      case 0xa9bf:result(this.handles.get('MENU'+w())||0);return;
      case 0xa935:{
        w();const addr=l(),id=this.read(this.read(addr,4),2);
        this.menus.push({...menu(this.resources.get('MENU'+id)),addr});return
      }
      case 0xa94d:l();l();return;
      case 0xa945:{
        const checked=!!this.pop(1),id=w(),handle=l();
        this.menus.find(m=>m.addr===handle).items[id-1].checked=checked;return
      }
      case 0xa93a:case 0xa939:{const item=w(),addr=l();if(!item)this.menus.find(m=>m.addr===addr).disabled=op===0xa93a;return}
      case 0xa938:w();return;
      case 0xa934:this.menus=[];return;
      case 0xa93d:l();result(this.selection);return;
      case 0xa93e:w();result(this.selection);return;
      case 0xa9c2:w();bool(false);return;
      case 0xa92c:this.write(l(),4,port);l();word(this.selection?1:3);return;
      case 0xa972:{const p=l();this.write(p,2,this.mouse[1]);this.write(p+2,2,this.mouse[0]);return}
      case 0xa973:case 0xa977:this.mouse=this.release;bool(false);return;
      case 0xa970:{
        if(!this.pending.length){
          this.pc-=2;this.waiting=true;return
        }
        const p=l();w();const e=this.pending.shift();
        this.mouse=e.start||[0,0];this.release=e.end||this.mouse;
        this.selection=e.menu||0;
        this.write(p,2,e.what);this.write(p+2,4,e.message||0);this.write(p+6,4,this.ticks);
        this.write(p+10,2,this.mouse[1]);this.write(p+12,2,this.mouse[0]);this.write(p+14,2,e.modifiers||0);
        bool(e.what!==0);return
      }
      case 0xa98b:this.param=[str(l()),str(l()),str(l()),str(l())].reverse();return;
      case 0xa97c:l();l();this.makeDialog(w());result(dialogPort);return;
      case 0xa98d:{
        const bounds=l(),handle=l(),type=l(),id=w();l();
        const item=this.dialog.items[id-1];this.setRect(bounds,item.rect);
        this.write(handle,4,id);this.write(type,2,item.kind);return
      }
      case 0xa95d:{const value=w();this.dialog.items[l()-1].disabled=!!value;return}
      case 0xa95f:{const t=str(l());this.dialog.items[l()-1].title=t;return}
      case 0xa991:{const address=l();l();this.block={alert:false,address};return}
      case 0xa985:l();this.savedDialog=this.dialog;this.makeDialog(w());this.block={alert:true,address:this.stack};return;
      case 0xa983:l();this.dialog=null;this.drawing=port;return;
      default:throw Error('Unimplemented Toolbox call '+op.toString(16))
    }
  }
  run(event=null,limit=250000){
    if(this.finished)return;
    if(event&&!this.block&&this.pending.length<32)this.pending.push(event);
    if(event)this.waiting=false;
    for(let i=0;i<limit&&!this.block&&!this.waiting;i++){
      if(this.pc===0){this.finished=true;return}
      this.step()
    }
  }
}
