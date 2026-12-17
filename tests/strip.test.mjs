import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import pngjs from 'pngjs';

const compiled=await build({stdin:{contents:`export {decode} from './src/arcade/read.ts';export {makeComputer} from './src/arcade/game.ts'`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',target:'es2020'});
const {decode,makeComputer}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
const im=pngjs.PNG.sync.read(readFileSync('assets/star-catch.png'));
const at=(x,y)=>im.data[4*(y*im.width+x)],raw=decode(at);
const cfg=JSON.parse(readFileSync('src/arcade/layout.json'));
test('Read the actual cover image from its pixels and verify all 160 bytes',()=>{
 assert.equal(raw.length,160);
 assert.equal(createHash('sha256').update(raw).digest('hex'),cfg.hash);
});
test('Reject blank paper and a damaged data pair',()=>{
 assert.throws(()=>decode(()=>255),/contrast/);
 const x=cfg.margin+7.5*cfg.step;
 assert.throws(()=>decode((i,j)=>j===cfg.start+cfg.row/2&&(i===x||i===x+cfg.step)?255-at(i,j):at(i,j)),/row check/);
});
test('Game starts in bounds and can be won or lost',()=>{
 for(const catchStars of [true,false]){
  const {ram,step}=makeComputer(raw,137);
  assert.equal(ram[0],1);
  for(let i=0;i<1100&&ram[0]===1;i++){
   const x=ram[1];step(catchStars?ram[2]:(ram[2]>120?14:226));
   assert.ok(ram[1]>=14&&ram[1]<=226);
   assert.ok(Math.abs(ram[1]-x)<=5);
  }
  assert.equal(ram[0],catchStars?2:3);
  assert.equal(ram[catchStars?4:5],catchStars?8:3);
 }
});
test('Every allowed start seed leads to a reachable finish',()=>{
 for(let seed=1;seed<256;seed++){
   const {step,ram}=makeComputer(raw,seed);
   for(let n=0;n<1100&&ram[0]===1;n++)step(ram[2]);
   assert.equal(ram[0],2,'seed '+seed);
 }
});
