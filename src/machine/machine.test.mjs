import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {Drive,volume,tracks,practiceDisk} from './drive.js';
const dir=fileURLToPath(new URL('.',import.meta.url));
const bundle=await build({
 stdin:{contents:"export * from './archive';export * from './computer';export * from './link';export * from './display';export * from './printer';",
   loader:'ts',resolveDir:dir},bundle:true,write:false,format:'esm',platform:'node'
});
const {readSystem,Apple,row,connect,partyLine,charTime,font,Printer}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

// Synthetic disk, monitor and programs only.
const parts=()=>({system:new Uint8Array(12288),controller:new Uint8Array(256),boot:new Uint8Array(12288)});
const high=s=>Uint8Array.from(s,c=>c.charCodeAt(0)|128);
const boot=parts().boot;
boot.set(high('HELLO'.padEnd(30)),33);
const files=[{name:'TEST',type:2,data:Uint8Array.of(3,0,1,2,3)},
 {name:'DATA',type:4,data:Uint8Array.of(0,32,3,0,1,2,3)}];
const volumeAt=(t,s)=>(16*t+s)*256;
const disk=volume(boot,files,'TEST');

test('Boot name, directory, allocation map and files agree without editing input bytes',()=>{
 assert.equal(disk.length,143360);
 assert.deepEqual(boot.slice(33,38),high('HELLO'));
 assert.deepEqual(disk.slice(33,38),high('TEST '));
 const directory=volumeAt(17,15);
 for(const [i,f] of files.entries()){
  const entry=directory+11+35*i,links=volumeAt(disk[entry],disk[entry+1]);
  assert.equal(disk[entry+2],f.type);
  assert.deepEqual(disk.slice(entry+3,entry+33),high(f.name.padEnd(30)));
  assert.equal(disk[entry+33],2);
  const body=volumeAt(disk[links+12],disk[links+13]);
  assert.deepEqual(disk.slice(body,body+f.data.length),f.data)
 }
 assert.equal(disk[volumeAt(17,0)+56+18*4],15);
 assert.throws(()=>volume(boot,files,'OTHER'));
 assert.throws(()=>volume(boot,[...files,files[1]],'TEST'));
 assert.throws(()=>volume(boot,[...files,{...files[0],name:'REL,1'}],'TEST'));
 assert.throws(()=>volume(boot,[...files,{...files[1],type:8,name:'BAD'}],'TEST'));
 assert.throws(()=>tracks(disk.subarray(1)))
});

test('A virtual disk accepts writes only on its own active drive',()=>{
 const first=tracks(disk),other=tracks(disk),drive=new Drive(first);
 assert.equal(first.length,35);
 assert.deepEqual(first[0].slice(128,131),Uint8Array.of(0xd5,0xaa,0x96));
 drive.access(9,undefined,1);drive.access(15,undefined,2);
 drive.access(13,0x9b,3);drive.access(12,undefined,4);
 assert.equal(first[0][0],0x9b);assert.equal(other[0][0],0xff);
 assert.equal(disk[0],0);assert.equal(drive.writes,1);
 drive.access(11,undefined,5);drive.access(12,undefined,6);
 assert.equal(drive.writes,1);
 drive.access(10,undefined,7);drive.access(8,undefined,8);drive.access(12,undefined,2000000);
 assert.equal(drive.writes,1);
 const practice=practiceDisk(boot,files,'TEST');
 assert.notDeepEqual(practice[17],other[17]);assert.deepEqual(practice[0],other[0])
});

test('Guest memory, switches, keyboard, printer and both video pages stay isolated',()=>{
 const cpu=new Apple(parts(),tracks(disk));
 cpu.cpu.write(0xd000,0xb4);assert.equal(cpu.cpu.read(0xd000),0);
 cpu.cpu.write(0x2700,0xb4);assert.equal(cpu.cpu.read(0x2700),0xb4);
 cpu.press(65);assert.equal(cpu.cpu.read(0xc000),193);
 cpu.cpu.read(0xc010);assert.equal(cpu.cpu.read(0xc000),65);
 cpu.keyboard=()=>66;assert.equal(cpu.cpu.read(0xc000),194);
 cpu.buttons[0]=true;assert.equal(cpu.cpu.read(0xc061),128);
 assert.equal(cpu.cpu.read(0xc062),0);
 cpu.cpu.read(0xc070);assert.equal(cpu.cpu.read(0xc064),128);
 cpu.cpu.write(0xc090,193);cpu.cpu.write(0xc090,141);assert.equal(cpu.paper,'A\n');
 cpu.ram.set(high('A'),row(23)+39);
 assert.equal(cpu.lines()[23].at(-1),'A');
 cpu.cpu.read(0xc055);cpu.ram.set(high('B'),row(23,2)+39);
 assert.equal(cpu.lines()[23].at(-1),'B');
 const image=new Uint8ClampedArray(280*192*4);cpu.draw(image,font);
 assert.equal(image.at(-1),255);
 cpu.cpu.read(0xc050);cpu.cpu.read(0xc057);cpu.ram[0x4000]=3;
 cpu.draw(image,font);assert.equal(image[0],255);
 cpu.cpu.read(0xc054);cpu.draw(image,font);assert.equal(image[0],0)
});

test('Printer control sequences stay out of paper and respect the selected width',()=>{
 const ram=new Uint8Array(256),printer=new Printer();
 for(const c of high('AB'))printer.write(c,ram);
 assert.equal(ram[36],2);
 for(const c of high('\r\t80NTRACK\x1b!x 17\x1b@\r'))printer.write(c,ram);
 assert.equal(printer.text,'AB\nTRACK 17\n');
 assert.equal(ram[36],0)
});

test('A serial pair handles carrier, both directions and hangup without a host modem',()=>{
 const [a,b]=[0,1].map(()=>new Apple(parts(),tracks(disk)));
 connect(a,b);
 function out(m,v){m.ram[55]=0xc2;m.cpu.write(0xc0a1,v)}
 function receive(m){m.ram[55]=0;m.key=0;return m.cpu.read(0xc0a0)}
 out(a,65);assert.equal(receive(b),0);
 out(a,17);out(a,49);out(a,13);
 assert.equal(b.ram[1658],128);
 out(b,65);assert.equal(receive(a),193);
 out(a,66);assert.equal(receive(b),194);
 out(a,26);assert.equal(b.ram[1658],0);
 out(a,67);assert.equal(receive(b),0)
});

test('Only the named mirror and exact DOS range are requested. Corrupt or missing files fail closed',async t=>{
 const requests=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  requests.push({url,opts});
  const disk=!!opts.headers.Range;
  return new Response(new Uint8Array(url.endsWith('.bin')?256:12288),{status:disk?206:200})
 });
 const controller=new AbortController();
 await assert.rejects(readSystem(controller.signal),/fingerprint/);
 assert.equal(requests.length,3);
 for(const {url,opts} of requests){
  assert.equal(new URL(url).origin,'https://mirrors.apple2.org.za');
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
  assert.equal(opts.redirect,'error');assert(opts.signal instanceof AbortSignal);
  assert.equal(opts.headers.Range,url.endsWith('.dsk')?'bytes=0-12287':undefined)
 }
 await assert.rejects(readSystem(controller.signal,parts()),/fingerprint/);
 await assert.rejects(readSystem(controller.signal,{}),/Incomplete/);
 assert.equal(requests.length,3)
})

test('Concurrent player loads share mirror requests until the last caller leaves',async t=>{
 const signals=[];
 t.mock.method(globalThis,'fetch',async(url,{signal})=>{
  signals.push(signal);
  return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
 });
 const a=new AbortController(),b=new AbortController();
 const first=readSystem(a.signal),second=readSystem(b.signal);
 assert.equal(signals.length,3);
 a.abort();await assert.rejects(first,{name:'AbortError'});
 assert(signals.every(s=>!s.aborted));
 b.abort();await assert.rejects(second,{name:'AbortError'});
 assert(signals.every(s=>s.aborted));
 await assert.rejects(readSystem(b.signal),{name:'AbortError'});
 assert.equal(signals.length,3)
});

test('A disk can greet with EXEC or CATALOG, as DOS 3.3 owners set it up',()=>{
 const dos=parts().boot;dos.set(high('HELLO'.padEnd(30)),33);dos.set([0xa9,0x06],3393);
 const text={name:'LIST.T',type:0,data:high('10 PRINT 1\r')};
 assert.equal(volume(dos,files,'TEST')[3394],0x06);
 assert.equal(volume(dos,files,'DATA')[3394],0x20);
 assert.equal(volume(dos,[...files,text],'LIST.T')[3394],0x14);
 assert.equal(dos[3394],0x06);
 assert.throws(()=>volume(boot,files,'DATA'))
});

test('Tele-Psych pair: 300 baud out, shown on both screens, the guest card stays in terminal mode',()=>{
 // Synthetic ROM: COUT1 at $FDF0 stores A at $0200+n and counts in $06.
 const p=parts();p.system.set([0xa6,0x06,0x9d,0x00,0x02,0xe6,0x06,0x60],0xfdf0-0xd000);
 const friend=new Apple(p,[]),guest=new Apple(p,[]);
 partyLine(friend,guest);
 for(const m of [friend,guest]){m.ram[0x28]=0;m.ram[0x29]=4;m.ram[0x24]=0}
 // Friend: PR#2, then send H and I. Guest: IN#2 from the prompt.
 friend.ram.set([0xa9,0xc8,0x20,0x00,0xc2,0xa9,0xc9,0x20,0x00,0xc2,0x4c,0x0a,0x03],0x300);
 friend.ram[0x36]=0;friend.ram[0x37]=0xc2;friend.ram[0x38]=0x1b;friend.ram[0x39]=0xfd;
 guest.ram.set([0xa9,0xa0,0x20,0x00,0xc2,0x4c,0x05,0x03],0x300);
 guest.ram[0x36]=0xf0;guest.ram[0x37]=0xfd;guest.ram[0x38]=0;guest.ram[0x39]=0xc2;
 friend.cpu.setPC(0x300);guest.cpu.setPC(0x300);
 const run=n=>{for(let i=0;i<n;i+=1000){friend.step(1000);guest.step(1000)}};
 run(charTime-2000);
 assert.equal(guest.ram[6],0,'nothing arrives before one character time');
 run(4000);
 assert.deepEqual([...guest.ram.slice(0x200,0x200+guest.ram[6])],[0xc8]);
 run(charTime*2);
 assert.deepEqual([...guest.ram.slice(0x200,0x200+guest.ram[6])],[0xc8,0xc9]);
 assert.deepEqual([...friend.ram.slice(0x200,0x202)],[0xc8,0xc9],'the sender sees its own output');
 assert(guest.cpu.getPC()>=0xc21e&&guest.cpu.getPC()<0xc240||guest.cpu.getPC()>=0xfdf0,'terminal loop');
 // The guest types: echoed at once on its own screen, delivered at 300 baud.
 guest.press(0xd9);run(3000);
 assert.equal(guest.ram[0x200+guest.ram[6]-1],0xd9);
 assert(guest.key<128)
});
