import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const js=await build({entryPoints:['src/printer/dots.ts'],platform:'node',format:'esm',bundle:true,write:false});
const {posterDots}=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'));
test('Poster view turns the printed column into a row, preserving holes, spaces and outer marks',()=>{
 assert.deepEqual(posterDots(' * \n***\n*  \n\n'),{
  width:3,height:3,marks:[[0,1],[1,2],[1,1],[1,0],[2,2]]
 });
});
