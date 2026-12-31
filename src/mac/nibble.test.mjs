import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Macintosh,SCREEN} from './toolbox.js';
import './windows.js';
import './managers.js';
import './scrollbar.js';
import './textedit.js';
import {deskHost,timeString,dateString,bostonClock} from './desk.js';
import {EDITIONS,resourceFork} from './files.js';

// The four Nibble Mac (May/June 1986) programs in archive/, run from their
// printed editions. The scripted input belongs to the tests. Text uses a
// box font, so the tests look at calls, strings and pixels, not shapes.
const load=id=>{
 const bytes=Uint8Array.from(Buffer.from(JSON.parse(readFileSync(new URL('../../archive/'+id+'.json',import.meta.url))).data,'base64'));
 const fork=resourceFork(bytes);
 assert(EDITIONS[id].forks.includes(createHash('sha256').update(fork).digest('hex')),id);
 return fork
};
const font={
 metrics:()=>({ascent:12,descent:3,widMax:12,leading:0}),
 render(s){const w=s.length*7,mask=new Uint8Array(w*15);for(let i=0;i<s.length;i++)if(s[i]!==' ')for(let y=3;y<12;y++)mask[y*w+i*7+2]=1;return {w,h:15,ascent:12,left:0,advance:w,mask}}
};
function machine(options){
 const mac=new Macintosh({font,seed:7,...options});
 mac.closeBoxes=true;mac.frame=0;
 mac.step=n=>{for(let i=0;i<n&&!mac.finished;i++){mac.ticks=++mac.frame;mac.run(400000);mac.dragStep()}};
 mac.click=at=>{mac.mouse=at;mac.post({what:1,where:at,modifiers:0});mac.post({what:2,where:at,modifiers:0x80})};
 mac.type=s=>{for(const c of s)mac.post({what:3,message:c.charCodeAt(0),modifiers:0})};
 return mac
}
const accessory=(id,clock)=>{const mac=machine({fork:null,host:true,system:[load(id)]});if(clock!=null)mac.clock=clock;mac.startHost(deskHost(mac));return mac};
// Strings the program draws with DrawString.
function strings(mac){
 const list=[],draw=mac.handlers.get(0xa884);
 mac.handlers=new Map(mac.handlers);
 mac.handlers.set(0xa884,function(){list.push(this.str(this.r32(this.cpu.a[7])&0xffffff));draw.call(this)});
 return list
}
const pixel=(mac,x,y)=>(mac.ram[SCREEN.base+y*SCREEN.row+(x>>3)]>>(7-(x&7)))&1;
const ink=(mac,[t,l,b,r])=>{let n=0;for(let y=t;y<b;y++)for(let x=l;x<r;x++)n+=pixel(mac,x,y);return n};

test('International Utilities time and date strings in the US format',()=>{
 const at=(y,mo,d,h,mi,s)=>(Date.UTC(y,mo-1,d,h,mi,s)-Date.UTC(1904,0,1))/1000;
 assert.equal(timeString(at(1986,5,1,0,5,9),false),'12:05 AM');
 assert.equal(timeString(at(1986,5,1,13,7,9),true),'1:07:09 PM');
 assert.equal(dateString(at(1986,5,1,0,0,0),0),'5/1/86');
 assert.equal(dateString(at(1986,5,1,0,0,0),2),'Thursday, May 1, 1986');
 // Boston local time as a Mac clock: 18 Dec 2026, 12:00 UTC is 7:00 AM EST.
 assert.equal(timeString(bostonClock(Date.UTC(2026,11,18,12,0,0)),false),'7:00 AM');
 assert.equal(timeString(bostonClock(Date.UTC(2026,6,18,12,0,0)),false),'8:00 AM')
});
test('Solitaire deals, turns cards from the deck, shows About and quits',()=>{
 const mac=machine({fork:load('solitaire')});
 const shown=strings(mac);
 mac.step(60);
 // Seven piles across the top, each with a card face.
 for(let i=0;i<7;i++)assert(ink(mac,[45,8+i*56,100,50+i*56])>200,'pile '+(i+1));
 const waste=()=>mac.ram.slice(SCREEN.base+258*SCREEN.row,SCREEN.base+340*SCREEN.row);
 const before=waste();
 mac.click([425,215]);mac.step(20);
 assert(waste().filter((b,i)=>b!==before[i]).length>100,'the deck turns a card face up');
 mac.chooseMenu(1,1);mac.step(20);
 assert(shown.includes('Solitaire Version 1.0 (3 May 1984)')&&shown.includes('By Ron Aldrich'));
 mac.click([250,100]);mac.step(20);
 mac.chooseMenu(256,3);mac.step(20);
 assert(mac.finished,'Quit')
});
test('World Clock shows five cities from the Boston clock, closes and opens again',()=>{
 // 18 Dec 2026, 21:30 in Boston.
 const clock=bostonClock(Date.UTC(2026,11,19,2,30,0));
 const mac=accessory('world-clock',clock);
 const shown=strings(mac);
 mac.step(60);
 const w=mac.frontWindow();
 assert(w&&mac.s16(w+108)<0,'its window belongs to the accessory');
 assert.match(mac.windowTitle(w),/^Tokyo +Cupertino +Boston +London +Paris/);
 const line=shown.at(-1).replace(/ +/g,' ').trim();
 // Its own offsets from Boston: Tokyo +13, Cupertino −3, London +5, Paris +6.
 assert.equal(line,'10:30 AM 6:30 PM 9:30 PM 2:30 AM 3:30 AM');
 // The close box closes it; the Apple menu lists it and opens it again.
 const [t,l]=mac.winInfo(w).struct;
 mac.click([l+13,t+9]);mac.step(20);
 assert.equal(mac.open.length,0);
 assert.deepEqual(mac.menuInfo(mac.menuBar[0]).items.map(i=>i.title),['World Time ']);
 mac.chooseMenu(1,1);mac.step(30);
 assert.equal(mac.open.length,1);
 // It asks for time every 30 seconds (1800 ticks) and redraws.
 const n=shown.length;mac.step(1850);
 assert(shown.length>n)
});
test('Push shoves the screen to the right at an estimated 1986 pace',()=>{
 const mac=accessory('push');
 mac.step(3);
 const gray=ink(mac,[25,0,330,100]);
 mac.step(240);
 assert.equal(ink(mac,[25,0,330,100]),305*100,'the left of the screen is black after four seconds');
 assert(gray<305*100*0.6);
 assert(mac.calls.get(0xa8ef)>=30&&mac.calls.get(0xa8ec)>=30,'ScrollRect and CopyBits draw the pushing');
 // Paced, not instant: about 50 pixels a second while the screen is wide.
 const runs=mac.calls.get(0xa8ef)/3;
 assert(runs>20&&runs<120,'accRun calls in four and a half seconds: '+runs)
});
test('Explorer takes a hex address, beeps at other keys, switches to text and scrolls',()=>{
 const mac=accessory('explorer');
 const shown=strings(mac);
 mac.step(150);
 assert(shown.includes('Jim Goodnow II')&&shown.includes('using Aztec C'),'its opening credit');
 assert(shown.some(s=>s.startsWith('000000: ')));
 mac.type('fa71\b00\r');mac.step(20);
 const dump=shown.filter(s=>s.startsWith('0fa700: '));
 assert(dump.length,'starts at the screen');
 assert.equal(dump.at(-1),'0fa700: '+[...mac.ram.subarray(SCREEN.base,SCREEN.base+8)].map(b=>b.toString(16).padStart(2,'0')).join(' '));
 mac.beeps=0;mac.type('x');mac.step(5);
 assert.equal(mac.beeps,1,'a key that is not hex beeps');
 assert.deepEqual(mac.menuInfo(mac.menuBar[1]).items.map(i=>i.title),['Auto-Refresh','Hand-Refresh','-','Hexadecimal','Ascii']);
 mac.chooseMenu(-777,5);mac.step(20);
 assert(shown.at(-1).length===17&&shown.at(-1).startsWith(' '),'Ascii lines: sixteen characters, dots for the unprintable');
 // The scroll bar's down arrow moves the start by one line per call.
 const w=mac.frontWindow(),info=mac.winInfo(w),before=shown.length;
 mac.click([info.content[3]-8,info.content[2]-8]);mac.step(20);
 assert(shown.slice(before).some(s=>s.startsWith('0fa710:')),'scrolled one line');
 // The close box closes it and its menu goes.
 mac.click([info.struct[1]+13,info.struct[0]+9]);mac.step(20);
 assert.equal(mac.open.length,0);assert.equal(mac.menuBar.length,1)
});
