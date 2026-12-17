import {createMachine} from '../interpreter/index.js';

// I/O for the 1987 Telephone suite only. All six files run as recovered.
// A scratch volume stores fields in memory. There is no host file, clock,
// modem, socket, or call interface. Slot 2 is a line of plain text.
export class DirectoryDisk {
  files=new Map();
  variables=new Map();
  initialized=false;
}

function ensure(ok,message='Unexpected directory command.'){
  if(!ok)throw Error(message);
}

const programs=['START1','PHONE','TEL','SYS.PARAMETERS','CREATOR','VAR.CONST'];

export class Directory {
  current='';
  next='';
  paper='';
  modem='';
  finished=false;
  constructor(files,disk=new DirectoryDisk()){
    this.source=new Map(files.filter(f=>f.type===2).map(f=>[f.name,f.data]));
    ensure(programs.every(k=>this.source.has(k))&&this.source.size===6,'All six printed files are needed.');
    this.disk=disk;
    this.start(disk.initialized?'START1':'VAR.CONST');
    this.run();
  }
  start(name){
    ensure(this.source.has(name),'The accessory requested by this program is unavailable.');
    this.current=name;this.next='';
    this.cpu=createMachine(this.source.get(name),{
      textCard:(screen,vars,data)=>this.card(screen,vars,data),
      // The dialer asks for Open Apple on every letter command. Map these
      // commands to plain letters. The arrows still use Apple key codes.
      paddles:{button:()=>name==='TEL',pending:()=>true}
    });
  }
  card(screen,vars,data){
    const disk=this.disk;
    // Bootstrap the missing settings file from the program's own defaults.
    if(this.current==='SYS.PARAMETERS'&&!disk.files.has('SYS.PAR')){
      ensure(data.length===6);
      disk.files.set('SYS.PAR',new Map([[0,data.slice()]]));
    }
    let route=0,command=null,target=null,field=0,buffer='',direction='';
    let mouse=false,inverse=false;
    const normal=(s)=>s.trim().toUpperCase().replace(/^\/TELE\//,'');
    function fileName(s){
      const name=normal(s);
      return /^[A-Z]$/.test(name)?'PHONE.INDEX/'+name:name;
    }
    const execute=raw=>{
      const op=raw.trim().toUpperCase();
      target=null;field=0;buffer='';direction='';
      if(!op||op.startsWith('CLOSE'))return;
      if(op==='CREATE/TELE/PHONE.INDEX,TDIR'||op==='PREFIX/TELE/PHONE.INDEX'||op==='PREFIX/TELE/')return;
      if(op==='STORE/TELE/PHONE.VAR'){disk.variables=new Map(vars);return}
      if(op==='RESTORE/TELE/PHONE.VAR'){
        for(const [key,value] of disk.variables)vars.set(key,value);
        return
      }
      if(op==='BYE'){this.next='BYE';return}
      if(op[0]==='-'){
        const name=normal(op.slice(1));
        ensure(name!=='AE.BT','The optional clock accessory is missing. Leave the system clock set to N.');
        ensure(this.source.has(name),'Use /TELE/ for the volume name.');
        this.next=name;return
      }
      if(/^PR#[012]$/.test(op)){route=Number(op[3]);return}
      const parts=/^(OPEN|READ|WRITE)([^,]+?)(?:,[LR](\d+))?$/.exec(op);
      ensure(parts);
      const name=fileName(parts[2]),record=Number(parts[3]||0);
      ensure(/^(SYS\.PAR|TEL\.BILL|PHONE\.INDEX\/[A-Z])$/.test(name));
      ensure(record<=300,'This directory has reached its record limit.');
      if(parts[1]==='OPEN'){
        if(!disk.files.has(name))disk.files.set(name,new Map());
        return
      }
      const file=disk.files.get(name);
      ensure(file);
      direction=parts[1];
      if(direction==='WRITE')file.set(record,[]);
      target=file.get(record);
      ensure(target,'No such record in this directory.');
    };
    const newline=()=>{
      if(command!==null){
        const raw=command;command=null;
        execute(raw);return
      }
      if(direction==='WRITE'){
        ensure(target.length<6,'Too many fields in this record.');
        target.push(buffer)
      }else if(route===1){
        if(buffer&&!buffer.startsWith('\x1b')&&buffer!=='\t\x16'&&buffer!=='\f'){
          ensure(this.paper.length+buffer.length<65536,'Print preview full.');
          const [label,...fields]=buffer.split('\t');
          this.paper+=(fields.length?label.padEnd(30)+fields.join(' '):label)+'\n'
        }
      }else if(route===2){if(buffer.startsWith('AT'))this.modem=buffer}
      else screen.newline();
      buffer=''
    };
    // The printed suite uses MouseText through the 80-column card. Map its
    // menu ornaments to readable ASCII equivalents in this display.
    const symbols={'@':'*',A:'*',H:'>',U:'<',I:'-',J:'v',K:'^','[':'^',M:'>'};
    const write=text=>{
      for(const c of text){
        if(c==='\r'||c==='\n'){newline();continue}
        if(c==='\x04'){command='';continue}
        if(command!==null){ensure(command.length<80);command+=c;continue}
        if(direction==='WRITE'||route){
          ensure(buffer.length<256,'Field is too long.');
          buffer+=c;continue
        }
        if(c==='\x1b')mouse=true;
        else if(c==='\x18')mouse=false;
        else if(c==='\x0f'||c==='\x0e'){inverse=c==='\x0f';screen.inverse(inverse)}
        else if(c==='\x1d')screen.clearLine();
        else screen.write(mouse&&inverse?symbols[c]??c:c)
      }
    };
    return {
      ...screen,write,newline,
      returning:()=>!!this.next,
      reading:()=>direction==='READ',
      readField(){ensure(target&&field<target.length,'End of record.');return target[field++]},
      flush(){}
    }
  }
  run(){
    let count=0;
    while(!this.finished){
      ensure(++count<50000,'The program stopped while waiting for input.');
      const mode=this.cpu.mode();
      if(mode==='running'){this.cpu.step();continue}
      if(mode!=='done')break;
      if(this.current==='VAR.CONST')this.start('CREATOR');
      else if(this.next&&this.next!=='BYE'){
        if(this.next==='START1')this.disk.initialized=true;
        this.start(this.next)
      }else this.finished=true
    }
  }
  send(text){
    if(this.finished)return;
    const singleArrow=text==='\x0a'&&this.current==='TEL'&&this.mode==='key';
    const normalized=singleArrow?text:text.slice(0,200).replace(/\r\n?|\n/g,'\r');
    for(const c of normalized.toUpperCase()){
      if(this.finished)break;
      if(this.cpu.mode()==='line'){
        if(!/[ -~\r\b]/.test(c))continue;
      }else if(!/[ -~\r\b\x01\x09\x0a\x0b\x10\x15\x1b]/.test(c))continue;
      this.cpu.send(c);this.run()
    }
  }
  get screen(){return this.cpu.screen().text}
  get mode(){return this.finished?'done':this.cpu.mode()}
  get line(){return this.cpu.line()}
}
