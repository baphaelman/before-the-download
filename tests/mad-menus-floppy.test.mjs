import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

// The floppy image offered beside Mad Menus for Infinite Mac holds the printed program and nothing else.
test('Mad Menus floppy holds only the printed program',()=>{
 const disk=readFileSync('archive/mad-menus.dsk');
 assert.equal(createHash('sha256').update(disk).digest('hex'),'2ca31dca43e42b9b9bb354c863fcfb298177a0e5f3f3c6b3972d421c806bf95f');
 // Infinite Mac treats a .dsk of 380–420 KB as a 400K floppy.
 assert.equal(disk.length,409600);
 // No boot blocks: it cannot start a Mac, so it carries no Apple system code.
 assert(disk.subarray(0,1024).every(b=>b===0));
 // HFS master directory block: signature BD, volume name "Mad Menus", one file, no folders.
 const mdb=disk.subarray(1024,1536);
 assert.equal(mdb.readUInt16BE(0),0x4244);
 assert.equal(mdb.subarray(37,37+mdb[36]).toString('latin1'),'Mad Menus');
 assert.equal(mdb.readUInt16BE(12),1);
 assert.equal(mdb.readUInt32BE(84),1);
 assert.equal(mdb.readUInt32BE(88),0);
 // Its one file is the resource fork read from the strip, as archived in mad-menus.json.
 const macbin=Buffer.from(JSON.parse(readFileSync('archive/mad-menus.json','utf8')).data,'base64');
 const fork=macbin.subarray(128,128+macbin.readUInt32BE(87));
 assert.equal(fork.length,3190);
 assert(disk.includes(fork));
});
