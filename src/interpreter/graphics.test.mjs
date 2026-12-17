import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {runBasic} from './index.js';
import {Graphics} from './graphics.js';

// All examples below are new, small probes. Numbers represent Applesoft
// tokens. Strings represent the ordinary characters between tokens.
const GR=0x88, TEXT=0x89, CALL=0x8c, PLOT=0x8d, HLIN=0x8e, VLIN=0x8f;
const FOR=0x81, NEXT=0x82, STEP=0xc7;
const HGR2=0x90, HGR=0x91, HCOLOR=0x92, HPLOT=0x93, DRAW=0x94, XDRAW=0x95;
const HOME=0x97, ROT=0x98, SCALE=0x99, COLOR=0xa0, ONERR=0xa5, GOTO=0xab;
const IF=0xad, DEF=0xb8, POKE=0xb9, PRINT=0xba, TO=0xc1, FN=0xc2;
const THEN=0xc4, AT=0xc5, PLUS=0xc8, MINUS=0xc9, EQ=0xd0, LT=0xd1, SCRN=0xd7, PEEK=0xe2;
function program(...lines) {
  const b=[0,0];
  for (const [number,...parts] of lines) {
    const body=parts.flatMap(p=>typeof p==='string' ? [...p].map(c=>c.charCodeAt(0)) : p);
    const next=2049+b.length+3+body.length;
    b.push(next&255,next>>8,number&255,number>>8,...body,0);
  }
  b.push(0,0);
  b[0]=(b.length-2)&255;b[1]=(b.length-2)>>8;
  return Uint8Array.from(b);
}
function collect(bytes,keys='') {
  return new Promise((resolve,reject)=>{
    let task;
    const frames=[];
    const timeout=setTimeout(()=>{task?.stop();reject(new Error('Unexpected running state'));},4000);
    task=runBasic(bytes,{
      delayScale:0,
      onGraphics(frame){frames.push(frame);},
      onScreen(text,mode){
        if (mode==='running') return;
        clearTimeout(timeout);task.stop();resolve({frames,text,mode});
      },
      onError(error){clearTimeout(timeout);reject(new Error(error));}
    });
    if (keys) task.send(keys);
  });
}
function pixel(frame,x,y) {
  const start=(y*frame.width+x)*4;
  return [...frame.rgba.slice(start,start+4)];
}
const orange=[255,106,60,255], white=[255,255,255,255], black=[0,0,0,255];

test('Mixed graphics reserve four rows for text and preserve color indices',async()=>{
  const {frames,text}=await collect(program(
    [10,GR,':',HOME,':',COLOR,'9'],
    [20,HLIN,'7,2',AT,'4:',VLIN,'12,8',AT,'6:',PLOT,'39,39'],
    [30,PRINT,SCRN,'2,4);',SCRN,'6,10);',SCRN,'39,39)']
  ));
  const f=frames.at(-1);
  assert.deepEqual([f.width,f.height,f.mixed],[40,48,true]);
  assert.equal(f.rgba.length,40*48*4);
  for (const [x,y] of [[7,4],[2,4],[6,8],[6,12],[39,39]]) assert.deepEqual(pixel(f,x,y),orange);
  for (const [x,y] of [[1,4],[6,13],[39,38]]) assert.deepEqual(pixel(f,x,y),black);
  const rows=text.split('\n');
  assert.equal(rows.length,24);
  assert.equal(rows[20].trim(),'999');
});

test('Full low resolution includes the last pixel and accepts signed soft switches',async()=>{
  const {frames}=await collect(program([10,GR,':',POKE,MINUS,'16302,0:',COLOR,'15:',PLOT,'39,47']));
  assert.equal(frames[0].mixed,false);
  assert.deepEqual(pixel(frames[0],39,47),white);
});

test('High-resolution lines include corner pixels, continue to the next point and use the second page',async()=>{
  const {frames}=await collect(program(
    [10,HGR,':',HGR2,':',HCOLOR,'3:',HPLOT,'0,0',TO,'6,4'],
    [20,HPLOT,TO,'8,4',TO,'10,4:',HPLOT,'279,191']
  ));
  const f=frames[0];
  assert.deepEqual([f.width,f.height,f.mixed],[280,192,false]);
  for (const [x,y] of [[0,0],[1,0],[1,1],[3,1],[3,2],[4,2],[4,3],[6,3],[6,4],[10,4]]) {
    assert.deepEqual(pixel(f,x,y),white);
  }
  assert.deepEqual(pixel(f,2,0),black);
  assert.notDeepEqual(pixel(f,279,191),black);
});

test('High-resolution phase is shared by seven pixels and page flips preserve the back buffer',async()=>{
  const g=new Graphics();
  g.select('HGR');g.setColor(1,true);g.hplot(0,0,false);g.hplot(20,0,true);
  assert.deepEqual([...g.pages[0].slice(0,3)],[42,85,42]);
  const a=g.frame();
  assert.deepEqual(pixel(a,1,0),[20,245,60,255]);
  g.setColor(5,true);g.hplot(5,0,false);
  assert.deepEqual(pixel(g.frame(),1,0),orange);
  assert.deepEqual(pixel(a,1,0),[20,245,60,255]);
  const {frames}=await collect(program(
    [10,HGR,':',HGR2,':',POKE,'230,32:',HCOLOR,'7:',HPLOT,'100,20',TO,'110,20'],
    [20,POKE,'49236,0']
  ));
  assert.deepEqual(pixel(frames[0],104,20),white);
});

test('Unchanged pictures are coalesced while a change to the text overlay is delivered',()=>{
  const g=new Graphics();
  g.select('GR');assert.equal(g.frame().mixed,true);
  g.select('GR');assert.equal(g.frame(),undefined);
  g.control(0xc052,0);assert.equal(g.frame().mixed,false);
  g.select('TEXT');assert.equal(g.frame(),null);
});

test('A synthetic two-stroke vector can be scaled, rotated and erased',async()=>{
  const header=[10,POKE,'232,0:',POKE,'233,3'];
  const shape=[20,...[1,0,4,0,53,0].flatMap((n,i)=>[POKE,(768+i)+','+n,':'])];
  const commands=[30,HGR2,':',HCOLOR,'3:',ROT,'16:',SCALE,'6:',DRAW,'1',AT,'50,60'];
  const {frames}=await collect(program(header,shape,commands));
  assert.deepEqual(pixel(frames[0],48,66),white);
  assert.notDeepEqual(pixel(frames[0],50,60),black);
  assert.deepEqual(pixel(frames[0],44,66),black);
  const cleared=await collect(program(header,shape,commands,[40,XDRAW,'1',AT,'50,60']));
  assert.deepEqual(pixel(cleared.frames[0],48,66),black);
  assert.deepEqual(pixel(cleared.frames[0],50,60),black);
});

test('Function arguments shadow scalars only for the duration of the call',async()=>{
  const {text}=await collect(program(
    [10,'T',EQ,'8:',DEF,FN,'A(T)',EQ,'T',PLUS,'5E',MINUS,'03'],
    [20,DEF,FN,'B(T)',EQ,FN,'A(T)',PLUS,'T'],
    [30,PRINT,FN,'B(2);" ";T']
  ));
  assert.equal(text.trim(),'4.005 8');
});

test('Fractional loops stop at the same point as a 32-significant-bit Applesoft counter',async()=>{
  for (const [limit,stride,iterations] of [['.3','.1',4],['1','.1',10],['3','.6',5]]) {
    const {text}=await collect(program(
      [10,FOR,'A',EQ,'0',TO,limit,STEP,stride],
      [20,'B',EQ,'B',PLUS,'1:',NEXT,'A'],
      [30,PRINT,'B']
    ));
    assert.equal(Number(text),iterations);
  }
});

test('Malformed graphics, unknown memory access and runaway functions fail closed',async()=>{
  for (const body of [
    [GR,':',PLOT,'40,0'],[HGR,':',HPLOT,'0,0',TO,'1E9,1'],
    [HGR,':',HCOLOR,'8'],[POKE,'230,31'],[POKE,'768,1'],
    [POKE,'114738,0'],[PRINT,PEEK,'(1)'],[CALL,'1'],
    [ONERR,GOTO,'10:',CALL,'1'],[HGR2,':',DRAW,'1',AT,'0,0'],
    [DEF,FN,'R(X)',EQ,FN,'R(X):',PRINT,FN,'R(1)']
  ]) await assert.rejects(collect(program([10,...body])),/BASIC line 10/);
});

test('An idle keyboard poll sleeps until a key arrives and TEXT removes the picture',async()=>{
  const bytes=program(
    [10,ONERR,GOTO,'50:',GR,':',COLOR,'9:',PLOT,'2,3'],
    [20,IF,PEEK,'(49152)',LT,'128',THEN,'20'],
    [30,POKE,'49168,0:',COLOR,'15:',PLOT,'2,3:',GOTO,'20'],
    [50,TEXT,':',HOME]
  );
  const frames=[],errors=[];
  const task=runBasic(bytes,{onGraphics:f=>frames.push(f),onScreen(){},onError:e=>errors.push(e)});
  try {
    await wait(40);assert.equal(frames.length,1);
    assert.deepEqual(pixel(frames[0],2,3),orange);
    task.send(' ');await wait(40);
    assert.equal(frames.length,2);
    assert.deepEqual(pixel(frames[1],2,3),white);
    task.send('\x03');await wait(40);
    assert.equal(frames.at(-1),null);assert.deepEqual(errors,[]);
  } finally {task.dispose();}
});

test('Escape is visible to an active animation at its next keyboard check',async()=>{
  const bytes=program(
    [10,GR,':',COLOR,'3:',PLOT,'17,22'],
    [20,IF,PEEK,'(49152)',EQ,'155',THEN,'40'],
    [30,GOTO,'20'],
    [40,POKE,'49168,0:',TEXT,':',HOME,':',PRINT,'"BACK"']
  );
  const frames=[];
  const text=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{task.stop();reject(new Error('Escape was ignored'));},2000);
    const task=runBasic(bytes,{
      onGraphics(frame){frames.push(frame);if (frame) task.send('\x1b');},
      onScreen(text,mode){if (mode==='done') {clearTimeout(timeout);resolve(text);}},
      onError(message){clearTimeout(timeout);reject(new Error(message));}
    });
  });
  assert.equal(text.trim(),'BACK');
  assert.equal(frames.length,2);
  assert.equal(frames.at(-1),null);
});

test('Pause, resume, speed and disposal control a repeating drawing loop',async()=>{
  const bytes=program(
    [10,GR],
    [20,COLOR,'15:',PLOT,'2,3:',COLOR,'0:',PLOT,'2,3:',GOTO,'20']
  );
  const errors=[];
  let frames=0;
  const task=runBasic(bytes,{onGraphics(){frames++;},onScreen(){},onError:e=>errors.push(e)});
  try {
    task.pause();await wait(35);assert.equal(frames,0);
    task.setSpeed(4);task.resume();await wait(65);assert.ok(frames>0);
    task.pause();const first=frames;await wait(35);assert.equal(frames,first);
    task.setSpeed(0.5);task.resume();await wait(65);assert.ok(frames>first);
    task.stop();const final=frames;task.resume();await wait(35);assert.equal(frames,final);
    assert.deepEqual(errors,[]);
  } finally {task.dispose();}
});

test('A keyboard poll can reject one key and let GET consume the next key just once',async()=>{
 const GET=0xbe;
 const bytes=program(
  [10,POKE,'49168,0'],
  [20,'A',EQ,PEEK,'(49152)'],
  [30,IF,'A',LT,'193',THEN,'20'],
  [40,GET,'B$: ',PRINT,'B$']
 );
 const text=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{task.stop();reject(Error('Poll timed out'));},1500);
  const task=runBasic(bytes,{pollKeys:true,delayScale:0,onScreen(text,mode){
   if(mode==='done'){clearTimeout(timer);resolve(text)}
  },onError(e){clearTimeout(timer);reject(Error(e))}});
  task.send('1C');
 });
 assert.equal(text.trim(),'C');
});

test('Clearing a smaller window keeps the rest of the display and its inverse cells',async()=>{
 const inverse=0x9e,normal=0x9d;
 const bytes=program(
  [10,HOME,':',inverse,':',PRINT,'"LEFT OLD";:',normal],
  [20,POKE,'33,12:',POKE,'32,5:',HOME,':',PRINT,'"NEW"']
 );
 const result=await new Promise((resolve,reject)=>{
  runBasic(bytes,{delayScale:0,onScreen(text,mode,mask){if(mode==='done')resolve({text,mask})},onError:reject});
 });
 assert.equal(result.text.slice(0,8),'LEFT NEW');
 assert.equal(result.mask.slice(0,8),'11111000');
 assert.equal(result.mask.length,result.text.length);
});

test('Consecutive matching prompts still report the waiting instruction to the host',async()=>{
 const GET=0xbe;
 const seen=[];
 const t=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{task.stop();reject(Error('Prompt timeout'))},2000);
  const task=runBasic(program([10,GET,'A$'],[20,GET,'B$'],[30,PRINT,'A$;B$']),{
   onScreen(text,mode,mask,line){
    if(mode==='key'){
     seen.push(line);task.send(line===10?'H':'I')
    }else if(mode==='done'){clearTimeout(timer);resolve(text.trim())}
   },onError:m=>{clearTimeout(timer);reject(Error(m))}
  })
 });
 assert.deepEqual(seen,[10,20]);assert.equal(t,'HI')
});
