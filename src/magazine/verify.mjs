// Optional local check. Read one known PDF range at a time without saving any
// extracted images, packets or programs. This script is outside the web bundle.
import {readFileSync,openSync,readSync,closeSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {renderMagazine} from '../print/decode.mjs';

const json=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));

async function verify(path) {
  if(!path)throw Error('Pass the path to your original Magazine Strips PDF.');
  const locations=json('../../catalog/locations.json');
  const geometry=json('geometry.json');
  const sets=json('sets.json');
  const keys=new Set([...Object.keys(geometry),...Object.keys(sets).filter(k=>k.startsWith('magazine-'))]);
  const bundle=await build({
    entryPoints:[fileURLToPath(new URL('index.ts',import.meta.url))],
    platform:'browser',format:'esm',target:'es2020',bundle:true,write:false
  });
  const {recoverMagazine,linkedPages}=await import(
    'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64')
  );
  const fd=openSync(path,'r');
  try{
    for(const key of keys){
      const sheet=geometry[key];
      const titles=[...(sheet?.titles??[]),...(sets[key]??[]).flatMap(s=>s.titles)];
      const render=async name=>{
        const ref=locations.pages[name],range=Buffer.alloc(ref.length);
        if(readSync(fd,range,0,ref.length,ref.offset)!==ref.length)throw Error('Incomplete PDF range.');
        return renderMagazine(range,ref)
      };
      const page=await render(key);
      // A set that continues on the next anthology page needs that render too.
      const linked={};
      for(const name of linkedPages(key))linked[name]=await render(name);
      const catalog=titles.map(id=>json('../../catalog/editions/'+id+'.json'));
      const files=await recoverMagazine(key,page,catalog,linked);
      if(titles.some(id=>!files[id]))throw Error('Incomplete recovery on '+key);
      if(key==='magazine-28'){
        // The first packet includes a 16-byte header and a 62-byte directory.
        const split=sheet.strips[0].bytes-78-files['robot-minefield'].length;
        const race=files['grand-prix'];
        if(split!==1214||race.length-split!==598||
           String.fromCharCode(...race.slice(split-3,split+1))!=='OVER'){
          throw Error('The marked letter positions disagree with the recovered race.')
        }
      }
      for(const entry of catalog)console.log(key,entry.title,files[entry.id].length,'bytes verified');
    }
  }finally{closeSync(fd)}
}

verify(process.argv[2]).catch(error=>{console.error(error.message);process.exitCode=1});
