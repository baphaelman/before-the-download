// The Tomorrow's World program on the Story 07 page is the broadcast's own 505 bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {detokenize} from '../src/interpreter/index.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const record=JSON.parse(read('../src/gallery/tomorrows-world.json')),program=Buffer.from(record.data,'base64');

test('the broadcast program is unchanged and lists as BASIC',()=>{
 assert.equal(program.length,505);
 assert.equal(createHash('sha256').update(program).digest('hex'),'b4fe40bbd43f7a812529f1cb2e91ed16a02b2d2bed9a63ae7e52705fa5b6f1a4');
 assert.equal(record.sha256,'b4fe40bbd43f7a812529f1cb2e91ed16a02b2d2bed9a63ae7e52705fa5b6f1a4');
 const listing=detokenize(Uint8Array.from([program.length&255,program.length>>8,...program]));
 assert.equal(listing.split('\n').length,22);
 assert.match(listing,/HELLO, WHAT'S YOUR NAME\?/);assert.match(listing,/BBC1, DECEMBER 3RD\./)
});
test('the page explains the download and how to use it before the button',()=>{
 const html=read('../src/gallery/stories.html'),part=html.slice(html.indexOf('id="creditsTitle"'));
 assert.ok(part.indexOf('25 KB')>0&&part.indexOf('class="howTo"')<part.indexOf('id="creditsPlayer"'))
});
