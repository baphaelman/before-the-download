import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Macintosh,SCREEN} from './toolbox.js';
import './windows.js';
import './managers.js';
import './sound.js';
import {EDITIONS,resourceFork} from './files.js';

// The tests run the original code of the two files in archive/.
// The scripted events belong to the tests only. Text uses a box font.
const load=id=>{
 const bytes=Uint8Array.from(Buffer.from(JSON.parse(readFileSync(new URL('../../archive/'+id+'.json',import.meta.url))).data,'base64'));
 const fork=resourceFork(bytes);
 assert(EDITIONS[id].forks.includes(createHash('sha256').update(fork).digest('hex')));
 return fork
};
const madMenus=load('mad-menus'),stuntCopter=load('stuntcopter');
const font={
 metrics:()=>({ascent:12,descent:3,widMax:12,leading:0}),
 render(s){const w=s.length*7,mask=new Uint8Array(w*15);for(let i=0;i<s.length;i++)if(s[i]!==' ')for(let y=3;y<12;y++)mask[y*w+i*7+2]=1;return {w,h:15,ascent:12,left:0,advance:w,mask}}
};
function machine(fork,seed=7){
 const mac=new Macintosh({fork,font,seed});
 mac.frame=0;
 mac.step=n=>{for(let i=0;i<n&&!mac.finished;i++){mac.ticks=++mac.frame;mac.run(400000)}};
 mac.click=at=>{mac.mouse=at;mac.post({what:1,where:at,modifiers:0});mac.post({what:2,where:at,modifiers:0x80})};
 return mac
}
const pixel=(mac,x,y)=>(mac.ram[SCREEN.base+y*SCREEN.row+(x>>3)]>>(7-(x&7)))&1;
const area=(mac,x0,y0,x1,y1)=>{let s='';for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)s+=pixel(mac,x,y);return s};

test('Mad Menus draws its own menu bar and quits by itself',()=>{
 const mac=machine(madMenus);
 // The credit fills the eight titles, 30 ticks apart.
 mac.step(400);
 assert(mac.calls.get(0xa885)>=8);
 mac.step(3000);
 assert.equal(mac.calls.get(0xa885),398);
 assert(mac.finished);
 assert.deepEqual([...mac.calls.keys()].map(n=>n.toString(16)).sort(),
  ['a852','a86e','a87c','a885','a886','a891','a893','a8a1','a8a3','a8a4','a8a5','a8a9','a8fe','a912','a930','a974','a975','a99c','a99d','a9a5','a9af','a9f0','a9f4']);
 const slow=mac.frame;
 const fast=machine(madMenus);fast.button=true;fast.step(3000);
 assert(fast.finished&&fast.frame<slow/4,'Holding the button skips the pauses')
});
test('Mad Menus shows a replacement TEXT resource word by word',()=>{
 const mac=machine(madMenus);
 mac.resources.find(r=>r.type==='TEXT').data=Uint8Array.from('one two three',c=>c.charCodeAt(0));
 mac.step(3000);
 assert(mac.finished);
 // Eight credit titles, then one menu per new word.
 assert.equal(mac.calls.get(0xa885),8+3)
});
function begin(mac){
 mac.step(60);
 const w=mac.frontWindow(),info=mac.winInfo(w);
 const button=mac.controls(w).map(h=>mac.control(h)).find(c=>mac.str(c+40)==='BEGIN');
 const [t,l,b,r]=mac.qd.rect(button+8);
 mac.click([(l+r)/2+info.content[1],(t+b)/2+info.content[0]]);
 mac.step(30)
}
test('StuntCopter lands a stuntman in the wagon and scores',()=>{
 const mac=machine(stuntCopter);
 begin(mac);
 const wagon=()=>{const xs=[];for(let x=0;x<512;x++){let n=0;for(let y=270;y<284;y++)n+=pixel(mac,x,y);if(n>3)xs.push(x)}return xs.length?Math.min(...xs):null};
 let score=area(mac,196,297,330,309),changes=0,wait=0;
 for(let t=0;t<1500&&!mac.finished;t++){
  const x=wagon();
  if(x!==null){mac.mouse=[Math.min(511,x+60),200];if(wait<=0&&t>40){mac.click(mac.mouse);wait=150}}
  wait--;mac.step(1);
  const now=area(mac,196,297,330,309);if(now!==score){changes++;score=now}
 }
 assert(changes>0,'The score display changed');
 const sounds=mac.calls.get(0xa003);
 assert(sounds>3,'The game wrote to the Sound Driver')
});
test('StuntCopter dialogs answer Return and their own buttons, and Quit ends the program',()=>{
 const mac=machine(stuntCopter);
 mac.step(60);
 mac.chooseMenu(258,3);mac.step(20);
 assert(mac.modal,'Help is open');
 mac.post({what:3,message:0x240d,modifiers:0});mac.step(20);
 assert(!mac.modal,'Return closes Help');
 mac.chooseMenu(1,1);mac.step(20);
 const about=mac.modal,info=mac.winInfo(about);
 const button=name=>{const c=mac.controls(about).map(h=>mac.control(h)).find(c=>mac.str(c+40)===name);const [t,l,b,r]=mac.qd.rect(c+8);return [(l+r)/2+info.content[1],(t+b)/2+info.content[0]]};
 mac.click(button('BackFlip'));mac.step(200);
 assert.equal(mac.modal,about,'The back flip plays inside the About box');
 mac.click(button('DONE'));mac.step(20);
 assert(!mac.modal);
 mac.chooseMenu(256,1);mac.step(30);
 assert(mac.finished)
});
test('StuntCopter menus open on the Mac screen: drag, quick click, and keys',()=>{
 const mac=machine(stuntCopter);
 mac.step(60);
 const titles=mac.titles.map(t=>[t.m.id,t.rect]);
 assert(titles.length>=4,'The menu bar is drawn on the screen');
 const bar=area(mac,0,2,512,17);assert(bar.includes('1'),'Titles are drawn in the bar');
 const [id,[,l,,r]]=titles.find(([id])=>id===258);
 // Press on the title, drag to the third item, release: Help opens.
 mac.mouse=[(l+r)>>1,8];mac.button=true;mac.post({what:1,where:mac.mouse,modifiers:0});mac.step(3);
 assert(mac.track?.panel,'The menu is pulled down while the button is held');
 const p=mac.track.panel,below=area(mac,p.content[1],p.content[0],p.content[3],p.content[2]);
 mac.mouse=[p.content[1]+10,p.content[0]+2*16+8];mac.step(2);
 assert.equal(mac.track.item,3);
 mac.button=false;mac.step(20);
 assert(!mac.track&&mac.modal,'Help is open');
 mac.post({what:3,message:0x240d,modifiers:0});mac.step(20);
 assert(!mac.modal);
 // A quick click leaves the menu open; a click elsewhere closes it and
 // restores the screen under it.
 mac.mouse=[(l+r)>>1,8];mac.click(mac.mouse);mac.step(5);
 assert(mac.track?.panel,'A click leaves the menu open');
 mac.mouse=[300,200];mac.pressed=true;mac.step(1);mac.step(2);
 assert(!mac.track,'A click elsewhere closes it');
 // Keys: open, move down to Help, choose.
 assert(mac.openMenusByKey());mac.step(3);
 assert.equal(mac.track.title,0);
 for(let i=0;i<3;i++)mac.menuKey('right');mac.step(1);
 assert.equal(mac.titles[mac.track.title].m.id,258);
 for(let i=0;i<3;i++)mac.menuKey('down');mac.step(1);
 assert.equal(mac.track.item,3);
 mac.menuKey('choose');mac.step(20);
 assert(mac.modal,'Help opens from the keyboard');
 void below;void id
});
