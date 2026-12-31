import {readFileSync,existsSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {auditCatalog} from './check-catalog.mjs';
import {diskURL} from '../src/tape/read.js';

const hash=b=>createHash('sha256').update(b).digest('hex');
const read=file=>readFileSync(file,'utf8'),json=file=>JSON.parse(read(file));
const out=auditCatalog();
assert.deepEqual(out.errors,[]);
const assets=readdirSync('docs').filter(n=>/^(gallery-.+\.js|site-.+\.css)$/.test(n));
assert.equal(assets.length,2);
const js=assets.find(n=>n.startsWith('gallery-')),css=assets.find(n=>n.startsWith('site-'));
for(const name of [js,css])assert(name.includes(hash(readFileSync('docs/'+name)).slice(0,12)));
const source=read('docs/'+js);
assert(source.startsWith('window.galleryCatalog='));
const embedded=JSON.parse(source.slice('window.galleryCatalog='.length,source.indexOf(';\n')));
for(const field of ['audio','track','local','tapes','owner','system'])assert(!Object.hasOwn(embedded,field),field);
const images=(group,name,expected)=>{
 assert.match(name,/^[a-z0-9-]+\.png$/);
 const relative='/'+group+'/'+name;
 assert.equal(hash(readFileSync('assets'+relative)),expected);
 assert.equal(hash(readFileSync('docs'+relative)),expected);
 return relative
};
const outputs=json('assets/output/manifest.json');
assert.deepEqual(Object.keys(embedded.outputs),Object.keys(outputs));
for(const [id,card] of Object.entries(embedded.outputs)){
 const info=outputs[id];
 assert.equal(card.kind,info.kind);
 assert.equal(card.uri,images('output',id+'.png',info.image));
 assert(embedded.entries.find(r=>r.id===id).programHashes.includes(info.edition))
}
const strips=json('assets/strips/manifest.json');
assert.deepEqual(Object.keys(embedded.facsimiles),Object.keys(strips));
for(const [id,edition] of Object.entries(strips)){
 const rows=edition.strips.map(({width,height,file,sha256})=>({width,height,uri:images('strips',file,sha256)}));
 assert.deepEqual(embedded.facsimiles[id].strips,rows)
}
assert.deepEqual(embedded.picks,json('catalog/picks.json'));
assert.equal(embedded.entries.length,out.count);
assert.deepEqual(embedded.entries,json('docs/catalog.json'));
assert.equal(Object.keys(embedded.files).length,out.archived);
for(const record of embedded.entries)assert.deepEqual(record,json('catalog/editions/'+record.id+'.json'));
for(const [k,v] of Object.entries(embedded.files)){
 assert.equal(embedded.entries.find(r=>r.id===k)?.status,'archive');
 assert.equal(hash(Buffer.from(v.data,'base64')),v.sha256)
}
assert.equal(hash(readFileSync('archive/Switch.ras')),'3bcda6182cdf5cd8acda3e0372e25ca8f25840faadaaa7fb53d45a7afb09cef4');
const privateAsset=/data:image\/(?:jpeg|webp)|\.dsk["']|\/Users\/|\.codex\/|session-0[1-9]|@@[A-Z]+@@|paperprograms-curator-|museum-work\/|file:\/\/\//;
// The one disk image this site hosts: Mad Menus alone on a floppy, for Infinite Mac.
const floppy='/disks/mad-menus.dsk',approved=s=>s.replaceAll(diskURL,'').replaceAll(floppy,'');
assert.deepEqual(readdirSync('docs/disks'),['mad-menus.dsk']);
assert.equal(hash(readFileSync('docs'+floppy)),'2ca31dca43e42b9b9bb354c863fcfb298177a0e5f3f3c6b3972d421c806bf95f');
for(const name of assets)assert(!privateAsset.test(approved(read('docs/'+name))),name);
const domain=read('docs/CNAME').trim();
assert.equal(domain,'beforethedownload.org');
const routes=json('assets/brand/paths.json'),paths=new Set();
for(const r of routes){
 assert(!paths.has(r.path));paths.add(r.path);
 const html=read('docs'+r.path+'index.html');
 assert(!privateAsset.test(approved(html)),r.path);
 assert(html.includes('<script src="/'+js+'" defer></script>'));
 assert(html.includes('href="/'+css+'"'));
 assert(html.includes('rel="canonical" href="https://'+domain+r.path+'"'));
 assert(html.includes("script-src 'self'")&&!html.includes("script-src 'unsafe-inline'"));
 assert(html.includes('mailto:hello@'+domain));
 assert(existsSync('docs/'+r.card));
 assert(read('docs/sitemap.xml').includes('<loc>https://'+domain+r.path+'</loc>'))
}
console.log('Verified',paths.size,'public pages, two shared bundles, catalog, program fingerprints, image files and script policy.');

// The first visit must include the actual finds, even when all archives are offline.
const album=json('src/gallery/finds-media.json');
// A program shown but not run has no screen of its own; its card shows the page.
assert.equal(Object.keys(outputs).length,embedded.entries.filter(r=>!r.cannotRun).length);
assert.deepEqual(readdirSync('docs/art'),['finds']);
assert.deepEqual(readdirSync('docs/art/finds').sort(),Object.keys(album).sort());
for(const [name,digest] of Object.entries(album))assert.equal(hash(readFileSync('docs/art/finds/'+name)),digest,name);
const pages=json('assets/objects/manifest.json');
const printings=json('catalog/locations.json').records;
for(const [key,{image,width,height}] of Object.entries(pages)){
 assert(width<=480&&height<=640);
 const path='/objects/'+key+'.webp';
 assert.equal(embedded.objects[key],path);
 assert.equal(hash(readFileSync('docs'+path)),image)
}
for(const r of embedded.entries){
 assert(embedded.outputs[r.id]||r.cannotRun);
 for(const p of printings[r.id]||[])assert(embedded.objects[p.key],p.key)
}
const main=read('docs/index.html');
for(const [,key] of main.matchAll(/data-(?:photo-src|page)="([^"]+)"/g))assert(pages[key],key);
for(const id of ['broadcast','tvHold','tvRun','channelGraph','radioDialog','stitchCaption'])assert(main.includes('id="'+id+'"'),id);
// Bubbles: one lazily loaded emulator bundle, no ROMs, and exactly the two ROM addresses it may fetch.
const machines=readdirSync('docs/bbc').filter(n=>n.endsWith('.js'));
assert.equal(machines.length,1);
assert(machines[0].includes(hash(readFileSync('docs/bbc/'+machines[0])).slice(0,12)));
assert.deepEqual(readdirSync('docs/bbc').sort(),['LICENSE.txt',machines[0]].sort());
assert(main.includes('data-machine="/bbc/'+machines[0]+'"'));
const machine=read('docs/bbc/'+machines[0]);
assert(!/new Function|\beval\(/.test(machine)&&machine.includes('No compiled'));
assert(!source.includes('No compiled')&&source.includes('https://bbc.xania.org/roms/os.rom'));
assert(!readdirSync('docs',{recursive:true}).some(n=>/\.rom$/i.test(n)));
const connect=main.match(/connect-src ([^;]*);/)[1].split(' ').filter(u=>u.includes('xania'));
assert.deepEqual(connect,['https://bbc.xania.org/roms/os.rom','https://bbc.xania.org/roms/BASIC.ROM']);
const basicode=main.match(/connect-src ([^;]*);/)[1].split(' ').filter(u=>u.includes('raw.githubusercontent.com'));
assert.deepEqual(basicode,['Best_of_Basicode_5/05L_Hoofdrekenen.bc2','Best_of_Basicode_5/05R_Bingo75.bc2','Chip_Shop_Basicode_2/16_Car_Race.bc2','Various/LetsGetDigital.bc2'].map(n=>'https://raw.githubusercontent.com/robhagemans/basicode/master/'+n));
assert(!main.includes('Hear the museum’s sample'));
assert(!source.includes('data:image/svg+xml,')&&!main.includes('/art/maze.svg'));
assert.deepEqual(readdirSync('docs/share').sort(),routes.map(r=>r.card.slice(6)).sort());
for(const r of routes){
 assert(r.card.endsWith('-'+hash(readFileSync('docs/'+r.card)).slice(0,12)+'.png'));
 assert(!/illustrat/i.test(read('assets/brand/'+r.head)))
}
console.log('Checked original pages, program screens, New finds excerpts and shared images.');
const intros=json('src/gallery/introductions.json');
assert.deepEqual(embedded.introductions,intros);
assert.deepEqual(Object.keys(intros).sort(),embedded.entries.map(r=>r.id).sort());
assert.equal(new Set(Object.values(intros)).size,embedded.entries.length);
for(const route of routes.filter(r=>r.route.startsWith('item/'))){
 const id=route.route.split('/')[1],text=intros[id];
 assert(text.trim()&&!/[\r\n]/.test(text));
 const html=read('docs'+route.path+'index.html');
 const intro=/<p class="programIntro">([^<]*)<\/p>/g;
 assert.deepEqual([...html.matchAll(intro)].map(m=>m[1].replaceAll('&amp;','&')), [text],route.path)
}
