import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openSwitch} from './switch.js';

const archived=JSON.parse(readFileSync('archive/switch.json','utf8'));
const bytes=Uint8Array.from(Buffer.from(archived.data,'base64'));

test('The preserved Switch driver enumerates only applications and requests its own close',async()=>{
  const original=bytes.slice();
  const app=await openSwitch(bytes);
  assert.equal(app.title,'Switch');
  assert.deepEqual(app.items,['Finder','MasterGuess','A Very Long Name']);
  assert.equal(app.current,'Finder');
  assert.equal(app.closed,false);
  assert.throws(()=>app.select(0));
  assert.throws(()=>app.select(1.5));
  assert.throws(()=>app.select(4));
  assert.equal(app.select(2),'MasterGuess');
  assert.equal(app.current,'MasterGuess');
  assert.deepEqual(app.lines,['Finder','MasterGuess']);
  assert.deepEqual(app.positions,[{x:6,y:13},{x:6,y:24}]);
  assert.equal(app.closed,true);
  assert.throws(()=>app.select(1));
  assert.deepEqual(app.trace.map(r=>r.entry),[0x46,0x11c,0xe0]);
  assert.equal(app.trace[0].calls.filter(k=>k==='a00c').length,4);
  assert.equal(app.trace[1].calls.at(-1),'a9b7');
  assert.equal(app.trace[2].calls.at(-1),'a914');
  assert.deepEqual(bytes,original);
});

test('Switch itself decides which menu names fit in the 16-byte Pascal string',async()=>{
  const files=[
    {name:'Manual',type:'TEXT'},
    {name:'123456789012345',type:'APPL'},
    {name:'1234567890123456',type:'APPL'},
    {name:'Other',type:'DFIL'}
  ];
  const fits=await openSwitch(bytes,files);
  assert.deepEqual(fits.items,['Finder',files[1].name,files[2].name]);
  assert.equal(fits.select(2),files[1].name);
  const long=await openSwitch(bytes,files,fits.current);
  assert.equal(long.select(3),fits.current);
  assert.deepEqual(long.lines,[fits.current,fits.current]);
  assert.equal(long.closed,true);
  assert(long.trace[1].instructions<fits.trace[1].instructions);
  const restore=await openSwitch(bytes,[],long.current);
  assert.deepEqual(restore.items,['Finder']);
  assert.equal(restore.select(1),'Finder');
  assert.deepEqual(restore.lines,[files[1].name,'Finder']);
});

test('Switch accepts only the intact archive file and a bounded virtual volume',async()=>{
  const bad=bytes.slice();
  bad[450]^=1;
  await assert.rejects(openSwitch(bad),/archived/);
  await assert.rejects(openSwitch(bytes.slice(0,1798)),/MacBinary/);
  await assert.rejects(openSwitch(bytes,Array(33).fill({name:'T',type:'TEXT'})));
  await assert.rejects(openSwitch(bytes,[{name:'\0',type:'APPL'}]));
  await assert.rejects(openSwitch(bytes,[],'1234567890123456'));
  assert.equal((await openSwitch(bytes)).current,'Finder')
});
