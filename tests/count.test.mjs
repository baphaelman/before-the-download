import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const bundle=await build({entryPoints:[new URL('../src/gallery/count.ts',import.meta.url).pathname],bundle:true,write:false,format:'iife',globalName:'visit'});
function visitor({host='beforethedownload.org',referrer='',webdriver=false}={}){
 const sent=[];
 const page={title:'A page',referrer};
 const run=new Function('location','document','navigator','fetch',bundle.outputFiles[0].text+';return visit.countPage');
 const count=run({hostname:host,host},page,{webdriver},(url,options)=>{sent.push({url:new URL(url),options});return Promise.resolve()});
 return {count,sent}
}

test('A visit sends the page, its title and the linking site, and nothing else',()=>{
 const {count,sent}=visitor({referrer:'https://hackaday.com/2026/12/a-post/?reader=42'});
 count('item/bongo-bash');count('stories');
 assert.deepEqual([...sent[0].url.searchParams],[['p','/programs/bongo-bash/'],['t','A page'],['r','https://hackaday.com']]);
 assert.deepEqual([...sent[1].url.searchParams.keys()],['p','t']);
 for(const {url,options} of sent){
  assert.equal(url.origin+url.pathname,'https://beforethedownload.goatcounter.com/count');
  assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer')
 }
});

test('Saved shelves, searches and typed addresses are never sent',()=>{
 const {count,sent}=visitor();
 count('library/saved');count('library/search');count('library/my private words');count('someone@example.com');
 assert.deepEqual(sent.map(s=>s.url.searchParams.get('p')),['/library/']);
});

test('Previews and automated browsers are not counted',()=>{
 for(const who of [{host:'localhost'},{webdriver:true}]){const {count,sent}=visitor(who);count('home');assert.equal(sent.length,0)}
});

test('The page says so, and the policy allows only the counting address',()=>{
 const rooms=read('src/gallery/rooms.html'),policy=read('tools/build.mjs');
 assert(rooms.includes('GoatCounter')&&rooms.includes('data-slug="visit"'));
 assert(!/no analytics/i.test(rooms+read('src/museum/help.ts')));
 assert(read('src/gallery/frame.html').includes('href="#sources/visit"'));
 assert.deepEqual(policy.match(/https:\/\/[^ ;"]*goatcounter[^ ;"]*/g),['https://beforethedownload.goatcounter.com/count']);
});
