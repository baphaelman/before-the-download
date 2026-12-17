import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MacApplication,loadMac} from './mac.js';

// Exercise the unmodified archival file, with a fixed QuickDraw seed for
// repeatable comparisons. These scripted events belong to the tests only.
const archive=JSON.parse(readFileSync(new URL('../../archive/masterguess.json',import.meta.url)));
const source=Uint8Array.from(Buffer.from(archive.data,'base64'));
const resources=await loadMac(source);
const center=([t,l,b,r])=>[(l+r)/2,(t+b)/2];
function resume(app,event){
  app.run(event);
  for(let limit=80;!app.waiting&&!app.block&&!app.finished;limit--){
    assert(limit>0,'The application should return to its event loop.');
    app.run()
  }
  return app.ops.splice(0)
}
function open(){
  const app=new MacApplication(resources,100);
  const drawn=resume(app);
  assert(drawn.some(op=>op.type==='text'&&op.text==='Scoreboard'));
  assert.equal(drawn.filter(op=>op.type==='fill'&&op.rect[1]>=250).length,8);
  assert.equal(app.title,'Human guessing');
  return app
}
const menu=(app,number,item)=>resume(app,{what:1,menu:number*65536+item});
const idle=app=>resume(app,{what:0});
const reply=(app,id)=>{app.answer(id);resume(app)};
function enter(app){
  const {slots,pegs,submit}=app.info;
  for(const [i,slot] of slots.entries()){
    resume(app,{what:1,start:center(pegs[i]),end:center(slot)})
  }
  resume(app,{what:1,start:center(submit)})
}

test('The Macintosh reader requires this exact MacBinary file',async()=>{
  assert.equal(resources.get('CODE1').length,11776);
  assert.equal(resources.get('WIND8').length,30);
  const changed=source.slice();changed[500]^=1;
  await assert.rejects(loadMac(changed),/Different Macintosh edition/);
  const app=open();app.pc=0x200;
  assert.throws(()=>app.step(),/segment/)
});
test('The archived application rejects an empty row and grades five actual peg drags',()=>{
  const app=open();
  resume(app,{what:1,start:center(app.info.submit)});
  assert.match(app.dialog.items[1].title,/all 5 holes/);
  reply(app,1);enter(app);
  assert.equal(app.info.row,2);
  assert.deepEqual(app.info.turns[0],{pegs:[1,2,3,4,5],white:0,black:2});
  menu(app,1,1);
  assert.match(app.dialog.items[1].title,/Bob Arning, 1985/);
  reply(app,1);menu(app,2,1);idle(app);assert(app.finished)
});
test('The computer can challenge feedback, resume the dialog and take another turn',()=>{
  const app=open();
  menu(app,4,1);menu(app,4,5);
  assert.equal(app.title,'Computer guessing');
  enter(app);idle(app);
  assert.match(app.dialog.items[1].title,/first move/);
  assert.equal(app.dialog.items[6].disabled,true);
  reply(app,1);
  assert.match(app.dialog.items[1].title,/mistake/);
  reply(app,1);reply(app,3);
  assert.equal(app.dialog.items[6].disabled,false);
  reply(app,3);reply(app,1);idle(app);
  assert.match(app.dialog.items[1].title,/second move/);
  assert.equal(app.info.row,2)
});
test('Solo mode reaches its own win, then restarts on the guest clock',()=>{
  const app=open();menu(app,4,6);
  assert.equal(app.title,'Solo demonstration');
  for(let i=0;i<12&&!app.info.over;i++){app.ticks+=60;idle(app)}
  assert.equal(app.title,'Game over');
  const {turns,row}=app.info;
  assert.equal(turns[row-1].black,5);
  assert.deepEqual(turns[row-1].pegs,turns[12].pegs);
  app.ticks+=300;idle(app);assert.equal(app.title,'Solo demonstration')
});
