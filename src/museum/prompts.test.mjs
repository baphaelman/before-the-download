import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const js=await build({
 stdin:{contents:"export {promptGuide} from './src/museum/prompts';export {inkCode,makePalette} from './src/museum/ink'",loader:'ts',resolveDir:process.cwd()},
 bundle:true,write:false,platform:'node',format:'esm'
});
const {promptGuide,inkCode,makePalette}=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'));

test('Each color question identifies the correct palette and how to answer',()=>{
 assert.match(promptGuide('paint-brush',1520).text,/0–15.*Return.*crimson/);
 assert.match(promptGuide('triangle',80).text,/0–7.*Return.*violet/);
 for(const entry of ['R','RED','255 0 0','1,2,3','-1','16','','3.5'])assert.equal(inkCode(entry,15),undefined);
 assert.equal(inkCode(' 0 ',15),0);assert.equal(inkCode('15',15),15);
 assert.equal(inkCode('8',7),undefined);assert.equal(inkCode('6',7),6);
});
test('The control sends the swatch number, including black, without guessing an answer',()=>{
 const el=()=>({setAttribute(k,v){this[k]=v},style:{},dataset:{}});
 const old=global.document;
 try{
  global.document={createElement:el};
  for(const hi of [true,false]){
   const list=[],sent=[],host={...el(),append(n){list.push(n)}};
   const bar=makePalette(host,hi,i=>sent.push(i));
   assert.equal(list.length,hi?8:16);
   assert.equal(sent.length,0);
   list.forEach((b,i)=>{assert.equal(b.textContent,String(i));assert.match(b['aria-label'],new RegExp('^'+i+' · .+'));b.onclick()});
   assert.deepEqual(sent,list.map((_,i)=>i));
   bar.show(1);assert.equal(list[1]['aria-pressed'],'true');
   bar.enabled(false);assert(list.every(b=>b.disabled));
  }
 }finally{if(old)global.document=old;else delete global.document}
});
test('The meaning of a number follows the current question',()=>{
 assert.match(promptGuide('grand-prix',190).text,/gear/);
 assert.match(promptGuide('grand-prix',230).text,/40/);
 assert.match(promptGuide('grand-prix',270).text,/0 to 2/);
 assert.match(promptGuide('polar-coords',640).text,/speed/);
 assert.match(promptGuide('sunrise',240).text,/south/);
 assert.match(promptGuide('sunrise',300).text,/east/);
 assert.match(promptGuide('the-monster-in-the-marsh',2060).text,/No Return/);
 assert.match(promptGuide('addition',4025,'NUMBER OF ROWS').text,/2–9/);
 assert.match(promptGuide('addition',4025,'NUMBER OF ROWS\nNUMBER OF COLUMNS').text,/columns/);
 assert.equal(promptGuide('unlisted',1520),undefined);
});
