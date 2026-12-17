// A scratch DOS 3.3 volume and a 16-sector Disk II. The sector encoder and
// drive timing are adapted from Apple2js by Will Scullin and contributors.
// See vendor/cpu6502/LICENSE (same MIT notice for both projects).
const dosOrder = [0,7,14,6,13,5,12,4,11,3,10,2,9,1,8,15];
const encode = [
  0x96,0x97,0x9a,0x9b,0x9d,0x9e,0x9f,0xa6,0xa7,0xab,0xac,0xad,0xae,0xaf,0xb2,0xb3,
  0xb4,0xb5,0xb6,0xb7,0xb9,0xba,0xbb,0xbc,0xbd,0xbe,0xbf,0xcb,0xcd,0xce,0xcf,0xd3,
  0xd6,0xd7,0xd9,0xda,0xdb,0xdc,0xdd,0xde,0xdf,0xe5,0xe6,0xe7,0xe9,0xea,0xeb,0xec,
  0xed,0xee,0xef,0xf2,0xf3,0xf4,0xf5,0xf6,0xf7,0xf9,0xfa,0xfb,0xfc,0xfd,0xfe,0xff
];
function sector(track, position, data) {
  const out = Array(position ? track ? 38 : 40 : 128).fill(255);
  out.push(0xd5,0xaa,0x96);
  for (const v of [254,track,position,254^track^position]) out.push((v>>1)|170,v|170);
  out.push(222,170,235,255,255,255,255,255,213,170,173);
  // 6-and-2. Group the low bits in reverse pairs, then write the high six.
  const n = new Uint8Array(344);
  for (let i=257; i>=0; i--) {
    const b=data[i&255], j=i%86;
    n[j]=n[j]<<2 | (b&1)<<1 | (b>>1&1);
    n[86+i]=b>>2;
  }
  let prev=0;
  for (let i=0; i<342; i++) {out.push(encode[prev^n[i]]);prev=n[i]}
  out.push(encode[prev],222,170,235,255);
  return out;
}
export function tracks(image) {
  if (image.length!==143360) throw Error('Expected a 35-track disk.');
  return Array.from({length:35},(_,track)=>Uint8Array.from(
    dosOrder.flatMap((logical,index)=>sector(track,index,image.subarray((track*16+logical)*256)))
  ));
}
function nameBytes(name) {
  if (!/^[A-Z][ -~]{0,29}$/.test(name) || name.includes(',')) throw Error('Invalid disk filename.');
  return Uint8Array.from(name.padEnd(30),c=>c.charCodeAt(0)|128);
}
// Build a separate disk for each exhibit, never mount a host directory. The
// startup name lives in DOS, outside the bytes recovered from the strips.
// DOS 3.3 runs the greeting file with the command whose index sits at
// $9E42 (file offset 3394 in the first three tracks): 6 RUN, $14 EXEC,
// $20 CATALOG. Owners changed it with POKE 40514 before INIT. A text
// listing is typed in by EXEC. A binary would have to return through
// $3D0 to be a safe greeting, so such a disk lists its files instead and
// leaves BRUN to the visitor, as the printed instructions say.
const greeting=3394,commands={2:0x06,0:0x14,4:0x20};
export function volume(boot, files, start) {
  const first=files.find(f=>f.name===start);
  if (boot.length!==12288 || files.length>35 || !first || !(first.type in commands))
    throw Error('Incomplete startup set.');
  const disk=new Uint8Array(143360);
  disk.set(boot);
  if (first.type!==2) {
    if (boot[greeting-1]!==0xa9 || boot[greeting]!==0x06) throw Error('Unexpected DOS image.');
    disk[greeting]=commands[first.type];
  }
  const hello=nameBytes('HELLO');
  const launch=boot.findIndex((b,i)=>b===hello[0]&&hello.every((v,j)=>boot[i+j]===v));
  if (launch<0) throw Error('Missing startup name.');
  disk.set(nameBytes(start),launch);
  const at=(t,s)=>disk.subarray((t*16+s)*256,(t*16+s+1)*256);
  const vtoc=at(17,0);
  vtoc.set([4,17,15,3]);vtoc[6]=254;vtoc[39]=122;
  vtoc.set([35,16,0,1],52);
  for (let s=15;s>1;s--) at(17,s).set([17,s-1],1);
  for (let t=3;t<35;t++) if(t!==17) vtoc.set([255,255],56+t*4);
  let next=0;
  function allocate(pair,i) {
    const t=18+(next>>4),s=15-next%16;
    if (t>=35) throw Error('Archive set too large.');
    vtoc[56+t*4+(s<8?1:0)]&=~(1<<(s%8));
    vtoc.set([t,1],48);pair.set([t,s],i);next++;
    return at(t,s);
  }
  const used=new Set();
  for (const [i,{name,type,data}] of files.entries()) {
    if (used.has(name)||![0,2,4].includes(type)||!data.length||data.length>122*256)
      throw Error('Unexpected disk file.');
    used.add(name);
    const entry=at(17,15-Math.floor(i/7)).subarray(11+35*(i%7));
    const links=allocate(entry,0);
    entry[2]=type;entry.set(nameBytes(name),3);entry[33]=1+Math.ceil(data.length/256);
    for (let j=0;j<data.length;j+=256) allocate(links,12+j/128).set(data.subarray(j,j+256));
  }
  return disk;
}
export class Drive {
  phase=0; halfTrack=0; head=0; skip=false; motor=false; stop=0; second=false;
  latch=0; bus=0; writing=false; writes=0; reads=0;
  constructor(media){this.media=media}
  access(reg, value, cycles) {
    if(this.stop&&cycles>=this.stop){this.motor=false;this.stop=0}
    if (reg<8 && (reg&1) && this.motor) {
      const phase=reg>>1, diff=phase-this.phase;
      this.halfTrack=Math.min(69,Math.max(0,this.halfTrack+(diff===3?-1:diff===-3?1:diff)));
      this.phase=phase;
    }
    // DOS checks that the spindle is still moving between sectors.
    if (reg===8&&!this.stop) this.stop=cycles+1020484;
    if (reg===9) {this.motor=true;this.stop=0}
    if (reg===10||reg===11) this.second=reg===11;
    if (reg===12) {
      if (this.motor&&!this.second&&(this.skip||this.writing)) {
        const t=this.media[this.halfTrack>>1];
        this.head%=t.length;
        if (this.writing) { t[this.head]=this.bus; this.writes++ }
        else { this.latch=t[this.head]; this.reads++ }
        this.head++;
      } else this.latch=0;
      this.skip=!this.skip;
    }
    if (reg===13&&value===undefined&&!this.writing) this.latch=this.second?255:this.latch>>1;
    if (reg===14||reg===15) this.writing=reg===15;
    if (value!==undefined) this.bus=value;
    return (reg&1)?0:this.latch;
  }
}

// Give disk-recovery utilities a reversible exercise on their own scratch
// disk. Mark a new text file deleted using the DOS directory convention.
// The historical files and source images are never modified.
export function practiceDisk(boot,files,start){
  const data=Uint8Array.from('PAPER PROGRAMS\r',x=>x.charCodeAt(0)|128);
  const disk=volume(boot,[...files,{name:'PAPER',type:0,data}],start);
  const offset=(t,s)=>(16*t+s)*256;
  const entry=offset(17,15)+11+35*files.length;
  const t=disk[entry],s=disk[entry+1],list=offset(t,s);
  for(const [track,sector] of [[t,s],[disk[list+12],disk[list+13]]]){
    disk[offset(17,0)+56+4*track+Number(sector<8)]|=1<<(sector%8);
  }
  disk[entry+32]=t;
  disk[entry]=255;
  return tracks(disk)
}
