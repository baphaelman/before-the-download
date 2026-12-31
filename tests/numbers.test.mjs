// The stories quote counts of the collection. They were counted by hand, so when the catalog grows these tests fail
// until someone classifies the new printings, measures the new programs and corrects the text.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const entries=readdirSync(new URL('catalog/editions/',root)).map(n=>JSON.parse(read('catalog/editions/'+n)));
const stories=read('src/gallery/stories.html'),paths=read('assets/brand/paths.json');
const paper=entries.filter(r=>!r.medium&&r.engine!=='paperbyte'),other=JSON.parse(read('src/gallery/room-programs.json'));
const quoted=(text,pattern)=>{const m=text.match(pattern);assert(m,'Missing text: '+pattern);return m.slice(1).map(n=>+n.replace(',',''))};

// Cauzin's own booklets, sold or packed with its reader
const booklets=new Set(['Apple Sampler Library','The BASIC Apple IIc','Nibble Disk Doctor']);
// Printings on a magazine's own pages. Every other magazine printing here is a page Cauzin placed.
const editorial=new Set(['add-in-out inCider','castle-game II Computing','fastermind A+','flash-math II Computing','mad-menus MacUser','orrery II Computing',
 'prepayment-plan inCider','sound-of-pascal MacUser','stuntcopter MacUser','telephone-suite inCider','typeright II Computing']);
// Magazines whose pages have been checked. A new one has to be looked at before it counts as an advert.
const checked=new Set(['A+','BYTE','II Computing','MacUser','Nibble','Nibble Mac','The Apple II Review','inCider']);

test('Who paid for the page? counts the printings in the catalog',()=>{
 const kinds={advert:0,booklet:0,editorial:0},byCauzin=new Set();
 for(const r of paper)for(const p of r.printings){
  const kind=booklets.has(p.publication)?'booklet':editorial.has(r.id+' '+p.publication)?'editorial':'advert';
  assert(kind==='booklet'||checked.has(p.publication),'Look at '+r.id+' in '+p.publication+': advert or editorial?');
  kinds[kind]++;if(kind!=='editorial')byCauzin.add(r.id);
 }
 const total=kinds.advert+kinds.booklet+kinds.editorial;
 assert.deepEqual(quoted(stories,/It lists (\d+) for (\d+) programs, because some were printed more than once: (\d+) in adverts, (\d+) in Cauzin’s own booklets and only (\d+) on/),
  [total,paper.length,kinds.advert,kinds.booklet,kinds.editorial]);
 // "Most of the printed programs in this museum were in Cauzin's adverts or its own booklets"
 assert(byCauzin.size>entries.filter(r=>!r.medium).length/2);
 // "most of our magazine printings were adverts", which is not the same as most of all printings
 assert(kinds.advert>kinds.editorial);
 assert(kinds.advert<total/2);
});

test('What ran out first? was measured on the whole collection',()=>{
 const programs=entries.length+other.length;
 assert.deepEqual(quoted(stories,/We measured all (\d+) programs in the library/),[programs],'Measure the new programs, then correct the story');
 const [smaller,all]=quoted(stories,/more than (\d+) of our (\d+) programs/);
 assert.equal(all,programs);assert(smaller<all);
 assert.deepEqual(quoted(paths,/We measured all (\d+)\./),[programs]);
});

test('Link previews say what their page list says',()=>{
 for(const r of JSON.parse(paths)){
  const head=read('assets/brand/'+r.head),plain=s=>s.replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#x27;','\'').replaceAll('&#39;','\'');
  const found=[...head.matchAll(/(?:name|property)="(?:og:|twitter:)?description" content="([^"]*)"/g)].map(m=>plain(m[1]));
  assert.deepEqual([...new Set(found)],[r.description],r.path);
 }
});

test('The picks preview counts the picks',()=>{
 const words=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
 assert.equal(paths.match(/Try (\w+) early programs, from/)?.[1],words[JSON.parse(read('catalog/picks.json')).length]);
});

test('The library preview includes the same programs as the library',()=>{
 const route=JSON.parse(paths).find(p=>p.route==='library');
 assert.equal(quoted(route.description,/Browse (\d+) programs/)[0],entries.length+other.length)
});
