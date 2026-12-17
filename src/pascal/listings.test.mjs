import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {openListings} from './listings.js';
import {perform,recording} from './sound.js';

const digest=b=>createHash('sha256').update(b).digest('hex');

// New test material only. The historical text and its music never enter
// the repository or the public build.
function example(repeat=3){
 const listings=`Listing 1: example
 procedure single;
 var b: Handle; i: Integer;
 begin
  b:=NewHandle(32);
  with b^ do begin
   mode:=swMode;
   for i:=0 to ${repeat-1} do begin
    triplets[i].duration:=2;
    triplets[i].count:=850+i;
    triplets[i].amplitude:=12;
   end;
  end;
  StartSound(b,32,Pointer(-1));
 end;
 procedure chord;
 const n=2;
 var i: Integer; t: array[1..n] of FTSynthRec; w: Wave;
 procedure setup;
 var j: Integer;
 begin
  for j:=0 to 255 do w[j]:=j;
  for j:=1 to n do begin
   t[j].mode:=ftmode;
   t[j].sndRec:=FTSndRecPtr(NewPtr(50));
   t[j].sndRec^.duration:=5;
   ${[1,2,3,4].map(k=>`t[j].sndRec^.sound${k}Rate:=0;
   t[j].sndRec^.sound${k}Phase:=0;
   t[j].sndRec^.sound${k}Wave:=@w[0];`).join('\n')}
  end;
  t[1].sndRec^.sound1Rate:=$40000;
  t[2].sndRec^.sound2Rate:=t[n-1].sndRec^.sound1Rate;
 end;
 begin
  setup;
  for i:=1 to n do StartSound(Pointer(@t[i]),50,Pointer(-1));
 end;
 procedure title(y: Integer; s: Str255);
 begin
  MoveTo((246-(StringWidth(s) div 2)),y);
  DrawString(s);
 end;
 Listing 2: setup
  MenuTopic:=NewMenu(FileMenu,'Tones');
  AppendMenu(MenuTopic,'A');
  AppendMenu(MenuTopic,'B');
  AppendMenu(MenuTopic,'-)');
  AppendMenu(MenuTopic,'End');
 Listing 3: dispatch
 FileMenu: begin
  case Item_No of
   1: single;
   2: chord;
   3: ;
   4: Finished:=True;
  end;
 end;
 Listing 4: entry
 begin
  SetUpThings;
  SetRect(myWindow,0,0,492,300);
  title(10,'Test');
  MainEventLoop;
  CloseThings;
 end.`.replace(/^ +Listing/gm,'Listing').replaceAll('\n','\r');
 const file=Buffer.alloc(11648);
 file.write('TEXT',65);file.writeUInt32BE(11054,83);file.fill(32,128,128+11054);file.write(listings,128);
 return file
}
test('The menu and the sounds depend on the supplied Pascal statements',async()=>{
 for(const n of [3,6]){
  const b=example(n),launch=await openListings(b,digest(b)),program=launch();
  assert.deepEqual(program.title,[{text:'Test',x:230,y:10}]);
  assert.equal(program.file,'Tones');
  assert.deepEqual(program.menu,['A','B','-)','End']);
  const tune=program.select(1).sounds;
  assert.equal(tune.length,n);assert.equal(tune.at(-1).count,849+n);
  const wave=perform(tune);
  assert.equal(wave.seconds,2*n/60);assert(wave.pcm.some(x=>x>0));
  const chord=program.select(2).sounds;
  assert.deepEqual(chord.map(frame=>frame.waves.map(w=>w.rate)),[[262144,0,0,0],[0,262144,0,0]]);
  const rendered=perform(chord);
  assert(rendered.pcm.some(n=>n<0));
  assert.equal(recording(rendered).size,44+735*10*2);
  assert.equal(program.select(3).sounds.length,0);
  assert(program.select(4).quit);assert.throws(()=>program.select(1));
  assert.equal(launch().select(1).sounds.length,n)
 }
});
test('Reject changed, truncated, invalid or excessive guest input',async()=>{
 const b=example(),hash=digest(b);
 await assert.rejects(openListings(b.subarray(1),hash));
 b[202]^=1;await assert.rejects(openListings(b,hash));
 b[65]=0;await assert.rejects(openListings(b,digest(b)));
 const runaway=example(50000),app=(await openListings(runaway,digest(runaway)))();
 assert.throws(()=>app.select(1),/operation limit/);
 assert.throws(()=>perform([{ticks:10000}]))
});
