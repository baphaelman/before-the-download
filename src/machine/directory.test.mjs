import test from 'node:test';
import assert from 'node:assert/strict';
import {Directory,DirectoryDisk} from './directory.js';
import {createMachine} from '../interpreter/index.js';

// Synthetic Applesoft statements. No historical program or system bytes.
function line(text){
  const body=Array.from(text,c=>c.charCodeAt(0));
  const n=7+body.length,next=2049+5+body.length;
  return Uint8Array.from([n&255,n>>8,next&255,next>>8,10,0,...body,0,0,0]);
}
const command=text=>'\xba"\x04'+text+'"';
const files=(main,tel='\x80')=>Object.entries({
  'VAR.CONST':'S$\xd0"OK":'+command('STORE/TELE/PHONE.VAR'),
  CREATOR:command('-/TELE/START1'),
  START1:main,
  'SYS.PARAMETERS':'\x80',
  PHONE:'\x80',TEL:tel
}).map(([name,source])=>({name,type:2,data:line(source)}));

test('The text card respects 80 columns, extended field entry and disk records',()=>{
  const store=new DirectoryDisk();
  const guest=new Directory(files([
    command('RESTORE/TELE/PHONE.VAR'),'\xbaS$', '\xaf\x84A$',
    command('OPEN/TELE/PHONE.INDEX/X,L50'),command('WRITEX,R3'),'\xbaA$',
    command('READX,R3'),'\x84B$',command('CLOSE'),command('PR#1'),'\xbaB$',command('PR#0'),
    '\xa224','\x9680','\xaf\xbeC$'
  ].join(':')),store);
  assert(guest.screen.startsWith('OK'));
  assert.equal(guest.mode,'line');
  guest.send('PAPER, INK\r');
  assert.equal(guest.paper,'PAPER, INK\n');
  assert.equal(guest.mode,'key');
  assert.equal(guest.screen.at(-1),'█');
  assert(guest.screen.split('\n').every(s=>s.length===80));
  assert.deepEqual(store.files.get('PHONE.INDEX/X').get(3),['PAPER, INK']);
  assert.equal(new DirectoryDisk().files.size,0);
  guest.send('A');
  assert(guest.finished);
});

test('Slot two captures modem text locally and distinguishes Down from Return',()=>{
  const tel=[command('PR#2'),'\xba"AT TEST"',command('PR#0'),'\xbeA$','\xba\xe6(A$)'].join(':');
  const guest=new Directory(files(command('-TEL'),tel));
  assert.equal(guest.modem,'AT TEST');
  guest.send('\n');
  assert.equal(guest.paper,'');
  assert(guest.screen.startsWith('10'));
  assert(guest.finished);
});

test('The directory rejects missing pieces, unexpected paths and unbounded record numbers',()=>{
  assert.throws(()=>new Directory(files('\x80').slice(1)),/six printed/);
  assert.throws(()=>new Directory(files(command('OPEN/OTHER/TEST'))),/Unexpected/);
  assert.throws(()=>new Directory(files(command('OPENX,L50')+':'+command('WRITEX,R301'))),/record limit/);
  assert.throws(()=>createMachine(line('\xaf\x84A$'),{}).step(),/extension/);
});
