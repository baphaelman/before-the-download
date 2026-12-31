// Phones and tablets get keys per program (src/gallery/phone-keys.json, read by
// src/museum/touch-keys.ts). Every program needs an entry: a new program fails here
// until it has one. Kinds:
//  keys        exactly the keys the program reads (arrows become a pad); typing:true adds a Keyboard button
//  type        typed answers: a Keyboard button opens the phone keyboard, plus keys a phone lacks
//  instrument  a wall of the keys the program plays, placed as on the Apple II keyboard
//  screen      the program is tapped on its own screen (Macintosh), no keys
//  none        nothing to press (drawings that run on their own, players with their own buttons)
// own:true means the player already shows its own keys or fields, so no panel is added.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const ids=readdirSync(new URL('../catalog/editions/',import.meta.url)).filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5));
const table=JSON.parse(readFileSync(new URL('../src/gallery/phone-keys.json',import.meta.url),'utf8'));
const named=new Set(['Return','Esc','Space','Tab','⌫','←','↑','↓','→']);
const rows='1234567890:-QWERTYUIOPASDFGHJKL;ZXCVBNM,./';

test('every program has phone keys: a kind and its keys',()=>{
 for(const id of ids){
  const e=table[id];
  assert.ok(e,id+': add an entry to src/gallery/phone-keys.json (see tests/phone-keys.test.mjs)');
  assert.ok(['keys','type','instrument','screen','none'].includes(e.kind),id+': kind '+e.kind);
  assert.ok(Array.isArray(e.keys),id+': keys');
  if(['keys','instrument'].includes(e.kind)||e.kind==='type'&&!e.own)assert.ok(e.keys.length>0,id+': a '+e.kind+' program lists the keys it reads');
  if(['screen','none'].includes(e.kind))assert.equal(e.keys.length,0,id+': no keys for '+e.kind);
 }
});
test('keys are real key names, listed once',()=>{
 for(const [id,e] of Object.entries(table)){
  assert.equal(new Set(e.keys).size,e.keys.length,id+': duplicate key');
  for(const k of e.keys)assert.ok(named.has(k)||/^Ctrl\+[A-Z]$/.test(k)||/^[!-~]$/.test(k)&&!/[a-z]/.test(k),id+': key '+k);
  for(const k of Object.keys(e.labels||{}))assert.ok(e.keys.includes(k),id+': label for unused key '+k);
  for(const f of Object.keys(e))assert.ok(['kind','keys','typing','own','labels'].includes(f),id+': field '+f);
  if('typing' in e)assert.ok(e.typing===true&&['keys','instrument'].includes(e.kind),id+': typing:true is for keys and instrument programs');
 }
});
test('an instrument places its keys where they sit on the Apple II keyboard',()=>{
 for(const [id,e] of Object.entries(table)){
  if(e.kind!=='instrument')continue;
  const placed=e.keys.filter(k=>rows.includes(k));
  assert.ok(placed.length>=8,id+': an instrument plays many keys');
  for(const k of e.keys)assert.ok(rows.includes(k)||named.has(k),id+': '+k+' is not on the Apple II keyboard rows')
 }
});
test('Bongo’s Bash, the page most phones land on, plays by tapping',()=>{
 const e=table['bongo-bash'];
 assert.equal(e.kind,'keys');
 for(const k of ['←','↑','↓','→','Space','Return','N','Q'])assert.ok(e.keys.includes(k),k);
});
test('Explorer has the full lowercase hex keypad without opening a phone keyboard',()=>{
 const e=table.explorer;
 assert.equal(e.kind,'keys');
 assert(!e.own&&!e.typing);
 assert.deepEqual(e.keys.map(k=>e.labels?.[k]??k),[...'0123456789abcdef','⌫','Return']);
});
