import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readIntegerBasic,readDressArchive} from './dress-source.js';
import {readFloppyFiles} from './zip.js';
import {readTable,pageSize,pageURL} from './table.js';
import {programKey,recoverLetters} from './audio.js';
import {LetterMachine} from './machine.js';
import {diskURL} from '../tape/read.js';

test('The September issue has two distinct players and no embedded programs',()=>{
 const entry=side=>JSON.parse(readFileSync('catalog/editions/floppy-'+side+'.json'));
 assert.equal(entry('letters').programHashes[0],programKey);
 assert.equal(entry('dress').engine,'dress');
 for(const side of ['letters','dress']){
  assert.equal(entry(side).permission,'catalog');
  assert.equal(entry(side).medium,'flexi');
 }
 assert.equal(new URL(pageURL).origin,'https://iiif.archive.org');
 assert.match(pageURL,/_0099\.jp2\/full\/max/);
});
test('Unrecognised pages, archives and sound files fail closed',async()=>{
 await assert.rejects(readFloppyFiles(new Blob([]),2));
 await assert.rejects(readDressArchive(new Blob([new Uint8Array(11089332)])));
 await assert.rejects(readTable(new Blob([new Uint8Array(pageSize)])));
 await assert.rejects(recoverLetters([new Uint8Array(2),new Uint8Array(2)]));
 assert.throws(()=>new LetterMachine(new Uint8Array(668)));
});
test('Apple requests are fixed, credential free, and reject either a full disk or a wrong fingerprint',async t=>{
 const calls=[];
 const mock=t.mock.method(globalThis,'fetch',async (url,opts)=>{
  assert.equal(url,diskURL);assert.equal(opts.credentials,'omit');
  assert.equal(opts.redirect,'error');assert.equal(opts.referrerPolicy,'no-referrer');
  const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(opts.headers.Range);
  calls.push([+a,+b]);
  return new Response(new Uint8Array(+b-Number(a)+1),{status:206})
 });
 await assert.rejects(readIntegerBasic(),/verification failed/);
 assert.deepEqual(calls,[[65028,65279],[61440,65023],[24576,27903],[28672,32767],[35840,36863],[35584,35587]]);
 assert.equal(calls.reduce((acc,[a,b])=>acc+b-a+1,0),12288);
 mock.mock.mockImplementation(async()=>new Response(new Uint8Array(143360)));
 await assert.rejects(readIntegerBasic(),/unavailable/);
 mock.mock.resetCalls();
 await assert.rejects(readIntegerBasic(AbortSignal.abort()));
 assert.equal(mock.mock.callCount(),0)
});
