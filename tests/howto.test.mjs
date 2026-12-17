// Every program page explains, beside the player, how to use the program.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {howToHTML,stepHTML} from '../src/gallery/howto.mjs';

const ids=readdirSync(new URL('../catalog/editions/',import.meta.url)).filter(n=>n.endsWith('.json')).map(n=>n.slice(0,-5)).sort();
const raw=readFileSync(new URL('../src/gallery/howto.json',import.meta.url),'utf8');
const howto=JSON.parse(raw);

test('every program has a How to use it list, and nothing else does',()=>{
 assert.deepEqual(Object.keys(howto).sort(),ids);
});
test('steps are short plain sentences with balanced key caps',()=>{
 for(const [id,steps] of Object.entries(howto)){
  assert.ok(Array.isArray(steps)&&steps.length>=2&&steps.length<=7,id+': 2 to 7 steps');
  for(const s of steps){
   assert.equal(typeof s,'string',id);
   assert.ok(s.trim()===s&&s.length>10&&s.length<420,id+': '+s.slice(0,40));
   assert.equal((s.match(/\[\[/g)||[]).length,(s.match(/\]\]/g)||[]).length,id+': '+s);
   assert.ok(!/\n/.test(s),id+': one line per step');
   // AZERTY keyboards: the site never asks for [ ] or / as a key
   for(const [,k] of s.matchAll(/\[\[(.+?)\]\]/g))assert.ok(!['[',']','/'].includes(k),id+': key '+k);
  }
 }
});
test('the editor’s layout: two-space JSON with a final newline',()=>{
 assert.equal(JSON.stringify(howto,null,2)+'\n',raw);
});
test('key caps become <kbd>, everything else is escaped',()=>{
 assert.equal(stepHTML('Press [[Return]] & <go>'),'Press <kbd>Return</kbd> &amp; &lt;go&gt;');
 assert.match(howToHTML(['One [[*]]','Two']),/^<section class="howTo"[^>]*><h2 id="howToTitle">How to use it<\/h2><ol><li>One <kbd>\*<\/kbd><\/li><li>Two<\/li><\/ol><\/section>$/);
 assert.equal(howToHTML(undefined),'');
});
