// Builds the BBC Micro emulator bundle (jsbeeb 3.4.0, GPL-3.0, by Matt Godbolt
// and contributors) that runs Bubbles on our own page. It holds no ROMs: the
// visitor's browser fetches the BBC's two system ROMs on its own click.
//
// jsbeeb compiles its 6502 instructions from text at run time with
// new Function, which the site's script policy (script-src 'self') forbids.
// The same text is compiled here instead, at build time, into plain functions,
// so the published bundle needs no eval. It also skips the optional WebAssembly
// video drain, which the policy would refuse, and uses jsbeeb's own JavaScript one.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';

const root=dirname(createRequire(import.meta.url).resolve('jsbeeb/src/models.js'));
const version=JSON.parse(readFileSync(join(root,'..','package.json'),'utf8')).version;
if(version!=='3.4.0')throw Error('The BBC emulator is checked against jsbeeb 3.4.0, found '+version);

async function compiled(){
 const real=globalThis.Function,made=[];
 globalThis.Function=new Proxy(real,{
  construct(target,args){made.push(args);return Reflect.construct(target,args)},
  apply(target,self,args){made.push(args);return Reflect.apply(target,self,args)}
 });
 try{
  const {Cpu6502}=await import(pathToFileURL(join(root,'6502.opcodes.js')).href);
  const {disassembler}=Cpu6502({},{cycleAccurate:true});
  const table=made.splice(0).map(([body])=>{
   const m=/^return (function exec_[0-9a-f]{2}_\w+\(cpu\) \{[\s\S]*\n\});\n\/\/# sourceURL=6502\/exec_\w+\.js$/.exec(body);
   if(!m)throw Error('Unexpected jsbeeb instruction source');
   return m[1]
  });
  if(table.length!==256)throw Error('Expected 256 instructions, got '+table.length);
  const single=[...new Set(Object.values(disassembler.opcodes))].map(text=>{
   disassembler.compile(text);
   const [param,body]=made.pop();
   if(param!=='cpu'||made.length)throw Error('Unexpected jsbeeb opcode source');
   return JSON.stringify(text)+':function(cpu){\n'+body+'\n}'
  });
  return 'export const jumpTable={"6502:true":['+table.join(',\n')+']};\nexport const singleOps={"6502":{'+single.join(',\n')+'}};\n'
 }finally{globalThis.Function=real}
}

const swap=(text,from,to,file)=>{
 if(text.split(from).length!==2)throw Error('jsbeeb '+file+' changed; review the build-time compile');
 return text.replace(from,()=>to)
};
function precompile(source){
 return {name:'bbc-precompile',setup(b){
  b.onResolve({filter:/^bbc-precompiled$/},()=>({path:'bbc-precompiled',namespace:'bbc'}));
  b.onLoad({filter:/.*/,namespace:'bbc'},()=>({contents:source,loader:'js'}));
  b.onLoad({filter:/[\\/]jsbeeb[\\/]src[\\/]6502\.opcodes\.js$/},({path})=>{
   let text=readFileSync(path,'utf8');
   text=swap(text,'            funcs[opcodeNum] = new Function(\n                `return function ${name}(cpu) {\\n${source}\\n};\\n//# sourceURL=${cpuType}/${name}.js`,\n            )();',
    '            funcs[opcodeNum] = jumpTable[cpuType + ":" + cycleAccurate]?.[opcodeNum];\n            if (!funcs[opcodeNum]) throw new Error(`No compiled ${cpuType} instructions`);','6502.opcodes.js');
   text=swap(text,'(text) => new Function("cpu", [getInstruction(text, true)].flat().join("\\n")),',
    '(text) => singleOps[cpuType]?.[text] ?? (() => { throw new Error(`No compiled ${cpuType} ${text}`); })(),','6502.opcodes.js');
   return {contents:'import {jumpTable,singleOps} from "bbc-precompiled";\n'+text,loader:'js'}
  });
  b.onLoad({filter:/[\\/]jsbeeb[\\/]src[\\/]video-drain\.js$/},({path})=>({
   contents:swap(readFileSync(path,'utf8'),'const DrainModule = compileDrainModule();','const DrainModule = null;','video-drain.js'),loader:'js'
  }))
 }}
}

export async function emulator(entry){
 const built=await build({entryPoints:[entry],bundle:true,target:'es2022',platform:'browser',format:'iife',write:false,minify:true,
  legalComments:'none',plugins:[precompile(await compiled())],pure:['console.log','console.info','console.debug']});
 const code=built.outputFiles[0].text;
 if(/new Function|\beval\(|WebAssembly\.(?:Module|compile|instantiate)/.test(code))throw Error('The BBC bundle must not compile code at run time');
 return '/* Before the Download · BBC Micro emulator: jsbeeb '+version+' by Matt Godbolt and contributors, GPL-3.0, https://github.com/mattgodbolt/jsbeeb */\n'+code
}
