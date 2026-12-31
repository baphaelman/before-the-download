import { readFileSync, writeFileSync, readdirSync, mkdirSync, mkdtempSync, renameSync, copyFileSync, cpSync } from 'node:fs';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {logo} from '../src/gallery/identity.mjs';
import {symbol} from '../src/gallery/marks.mjs';
import {emulator} from './bbc.mjs';
import {archive as basicodeArchive} from '../src/gallery/basicode.mjs';
import {howToHTML} from '../src/gallery/howto.mjs';
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)),'..'));
const file=p=>readFileSync(p,'utf8'),object=p=>JSON.parse(file(p)),b64=p=>readFileSync(p).toString('base64');
const safeJSON=d=>JSON.stringify(d).replace(/</g,'\\u003c');
const fonts=[
 ['Fraunces','@fontsource-variable/fraunces','fraunces-latin-wght-normal','100 900','normal'],
 ['Fraunces','@fontsource-variable/fraunces','fraunces-latin-wght-italic','100 900','italic'],
 ['DM Sans','@fontsource-variable/dm-sans','dm-sans-latin-wght-normal','100 1000','normal'],
 ['Barlow Condensed','@fontsource/barlow-condensed','barlow-condensed-latin-900-italic','900','italic'],
 ['Plex Mono','@fontsource/ibm-plex-mono','ibm-plex-mono-latin-500-normal','500','normal']
];
const fontCSS=fonts.map(([name,pack,face,w,style])=>'@font-face{font-family:"'+name+'";font-style:'+style+';font-weight:'+w+';font-display:swap;src:url("data:font/woff2;base64,'+b64('node_modules/'+pack+'/files/'+face+'.woff2')+'") format("woff2")}').join('\n');
const licenses=[...new Set(fonts.map(f=>f[1]))].map(p=>[p,file('node_modules/'+p+'/LICENSE')]);
// Only the checked diagrams and previews go into docs. Let the browser
// request each PNG when needed, including on a direct link to an exhibit.
const hash=b=>createHash('sha256').update(b).digest('hex');
const images=new Map();
function png(group,name,digest){
 if(!/^[a-z0-9-]+[.]png$/.test(name))throw Error('Invalid PNG name '+name);
 const path='/'+group+'/'+name, bytes=readFileSync('assets'+path);
 if(hash(bytes)!==digest)throw Error('Image mismatch: '+path);
 images.set(path,bytes);
 return path
}
// A local preview builds into an ignored folder, never docs.
const preview=process.env.SITE_OUT;
if(preview&&!/^local\/[a-z0-9-]+\/$/.test(preview))throw Error('Preview builds belong in local/<name>/');
const facsimiles={};
for(const [id,{label,caption,strips}] of Object.entries(object('assets/strips/manifest.json'))){
 facsimiles[id]={label,caption,strips:strips.map(({width,height,file,sha256})=>({width,height,uri:png('strips',file,sha256)}))}
}
// Musical exhibits run the recovered programs. The old examples page's
// recording, score and Pennants illustration have no route in this gallery.
const siteData={
 picks:object('catalog/picks.json'),
 facsimiles,
 entries:readdirSync('catalog/editions').filter(n=>n.endsWith('.json')).sort().map(n=>object('catalog/editions/'+n)),
 files:Object.fromEntries(['switch','masterguess','red2blue','mad-menus','stuntcopter','solitaire','world-clock','push','explorer'].map(id=>[id,object('archive/'+id+'.json')])),
 notices:licenses.concat([['cpu6502 and Apple2js',file('vendor/cpu6502/LICENSE')],['Mozilla PDF.js · JBIG2',file('vendor/jbig2/LICENSE')],['JPEG 2000',file('vendor/JPEG2000-LICENSE')]])
};
siteData.introductions=object('src/gallery/introductions.json');
siteData.howto=object('src/gallery/howto.json');
siteData.outputs={};
for(const [id,sample] of Object.entries(object('assets/output/manifest.json'))){
 const record=siteData.entries.find(r=>r.id===id);
 if(!record?.programHashes.includes(sample.edition)||!['screen','paper','notes','window'].includes(sample.kind))throw Error('Output edition mismatch: '+id);
 siteData.outputs[id]={kind:sample.kind,uri:png('output',id+'.png',sample.image)}
}
siteData.objects={};
for(const [id,sample] of Object.entries(object('assets/objects/manifest.json'))){
 if(!/^[a-z0-9-]+$/.test(id))throw Error('Invalid page '+id);
 const path='/objects/'+id+'.webp',source=readFileSync('assets'+path);
 if(hash(source)!==sample.image)throw Error('Preview mismatch '+id);
 images.set(path,source);siteData.objects[id]=path
}
for(const [name,digest] of Object.entries(object('src/gallery/finds-media.json'))){
 const bytes=readFileSync('assets/stories/finds/'+name);
 if(hash(bytes)!==digest)throw Error('New finds excerpt mismatch '+name);
 images.set('/art/finds/'+name,bytes)
}
// Mad Menus can also run on a whole old Mac at Infinite Mac. Visitors drag in this
// floppy image: an empty HFS disk with only the program printed on the strip, no Apple software.
const floppy=readFileSync('archive/mad-menus.dsk');
if(hash(floppy)!=='2ca31dca43e42b9b9bb354c863fcfb298177a0e5f3f3c6b3972d421c806bf95f')throw Error('Mad Menus floppy mismatch');
images.set('/disks/mad-menus.dsk',floppy);
siteData.notices.push(['BASICODE · Rob Hagemans',file('vendor/basicode/LICENSE')]);
// Bubbles runs on jsbeeb, built into its own bundle that loads only when a visitor presses Watch Bubbles.
siteData.notices.push(['jsbeeb 3.4.0 · Matt Godbolt and contributors','jsbeeb, a BBC Micro emulator, by Matt Godbolt and contributors.\nSource: https://github.com/mattgodbolt/jsbeeb (version 3.4.0)\n\nLicensed under the GNU General Public License, version 3 or later. The full text is at https://beforethedownload.org/bbc/LICENSE.txt.\n\nThe BBC Micro bundle in /bbc/ is compiled from jsbeeb 3.4.0 by tools/bbc.mjs in this site\u2019s public source. It compiles the 6502 instructions ahead of time and leaves out the WebAssembly video drain. The bundle is distributed under the same license.\n\nThe BBC\u2019s operating system and BASIC ROMs are not covered by this license and are not part of this site. Your browser fetches them from bbc.xania.org/roms/ when you press Watch Bubbles.']);
const docs=preview||'docs/',brand='assets/brand/',app='src/gallery/';
const read=name=>file(app+name);
const routes=object(brand+'paths.json');
const folder=name=>mkdirSync(name,{recursive:true});
folder(docs);
const layout=file('src/shell.html');
const part=(first,last)=>layout.slice(layout.indexOf(first),layout.indexOf(last,layout.indexOf(first)));
const player=part('<section id="record"','<section id="extras"').replace('class="page exhibitPage"','class="page exhibitPage" data-room');
const dialogs=part('<dialog id="visitorNote"','<script type="application/json"');
const ink=part('<section class="howgrid"','  <div class="essays">');
// The anthology page decoder runs in a worker, so readings never freeze the page.
const readerCode=(await build({entryPoints:['src/print/decode-worker.mjs'],bundle:true,target:'es2022',platform:'browser',format:'iife',write:false,minify:true,legalComments:'none'})).outputFiles[0].text;
const readerJS='/reader/decode-'+hash(readerCode).slice(0,12)+'.js';
siteData.decoder=readerJS;
const built=await build({entryPoints:[app+'main.ts'],bundle:true,target:'es2022',platform:'browser',format:'iife',write:false,minify:true,legalComments:'none'});
const code='window.galleryCatalog='+safeJSON(siteData)+';\n'+built.outputFiles[0].text;
const js='/gallery-'+hash(code).slice(0,12)+'.js';
const bbcCode=await emulator(app+'bbc-machine.ts');
const bbcJS='/bbc/bbc-'+hash(bbcCode).slice(0,12)+'.js';
const grain='<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".79" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)" opacity=".96"/></svg>';

const basicodeFiles=Object.values(object(app+'basicode-sources.json')).map(p=>basicodeArchive+p.file);
const otherPrograms=object(app+'room-programs.json');
const policy="default-src 'none'; img-src 'self' data: blob: https://archive.org https://*.archive.org https://www.brutaldeluxe.fr/projects/cassettes/apple/; font-src data:; media-src data: blob:; connect-src 'self' https://beforethedownload.goatcounter.com/count https://bbc.xania.org/roms/os.rom https://bbc.xania.org/roms/BASIC.ROM " + basicodeFiles.join(' ') + " https://mirrors.apple2.org.za/ftp.apple.asimov.net/emulators/rom_images/apple.rom https://mirrors.apple2.org.za/ftp.apple.asimov.net/emulators/rom_images/Apple%20Disk%20II%2016%20Sector%20Interface%20Card%20ROM%20P5%20-%20341-0027.bin-with-D4-D7%20data%20bits%20swapped.bin https://mirrors.apple2.org.za/ftp.apple.asimov.net/images/masters/Apple%20DOS%203.3%20August%201980.dsk https://iiif.archive.org/image/iiif/3/ https://archive.org/download/World_of_Spectrum_June_2017_Mirror/ https://*.us.archive.org/view_archive.php https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'; script-src 'self'; frame-src 'none'";
const common=['style','print/exhibit','museum/gallery','museum/entrance','pascal/style','tape/style','machine/style','mac/accessory','mac/style','records/dress','records/style'].map(n=>file('src/'+n+'.css')).join('\n');
const ui=['museum','rooms','vinyl','detail','analog-gallery','finish','object','launch','print','issue','web','structure','originals','paperbyte','singles'].map(n=>read(n+'.css')).join('\n');
const star=Array.from({length:36},(_,i)=>{const a=i*Math.PI/18,q=i%2?42:50;return (50+q*Math.cos(a)).toFixed(2)+'% '+(50+q*Math.sin(a)).toFixed(2)+'%'}).join(',');
const css=(common+'\n'+ui).replaceAll('@@STAR@@',star).replaceAll('@@FONTS@@',fontCSS).replaceAll('@@GRAIN@@','data:image/svg+xml;base64,'+Buffer.from(grain).toString('base64'));
const cssPath='/site-'+hash(css).slice(0,12)+'.css';
let html=read('frame.html').replace('/site.css',cssPath).replace('/gallery.js',js);
for(const [key,text] of Object.entries({HOME:read('home.html'),ROOMS:read('rooms.html'),AIR:read('air.html'),CARDS:read('cards.html'),ORIGINALS:read('originals.html'),STORIES:read('stories.html'),ISSUE:read('issue.html'),PLAYER:player,DIALOGS:dialogs,INK:ink})){
 html=html.replaceAll('@@'+key+'@@',()=>text)
}
const aliases={'MacUser8612December1986':'mac','byte-magazine-1986-08':'byte','inCider_1986-05':'inc','byte-page':'byte7-187',mac10:'mac10-171'};
const paperCount=siteData.entries.filter(r=>!r.medium).length;
html=html.replaceAll('@@BBC@@',bbcJS);
html=html.replaceAll('@@COUNT@@',String(siteData.entries.length+otherPrograms.length)).replaceAll('@@AIRCOUNT@@',String(otherPrograms.filter(r=>r.href.startsWith('#air/')).length)).replaceAll('@@PAPER@@',String(paperCount));
html=html.replaceAll('{{mark}}',logo).replace(/\{\{([a-zA-Z]+)\}\}/g,(_,n)=>symbol(n));
html=html.replace(/src="@@[AV]@@([a-zA-Z0-9_-]+)\.jpe?g"/g,(_,n)=>'data-photo-src="'+(aliases[n]||n)+'"');
const manifest=object(app+'photos.json');
for(const [,key] of html.matchAll(/data-photo-src="([^"]+)"/g))if(!manifest[key])throw Error('Missing source '+key);
const dirs=new Set(routes.map(r=>r.route));
for(const r of siteData.entries)if(!dirs.has('item/'+r.id))throw Error('Missing route '+r.id);
for(const [path,body] of [[js,code],[cssPath,css],[bbcJS,bbcCode],[readerJS,readerCode],['/bbc/LICENSE.txt',file('node_modules/jsbeeb/LICENSE')],...images]){
 folder(dirname(docs+path.slice(1)));
 writeFileSync(docs+path.slice(1),body)
}
cpSync(brand+'identity',docs+'identity',{recursive:true});

for(const r of routes){
 folder(docs+r.path);
 const head='<meta http-equiv="Content-Security-Policy" content="'+policy+'">\n'+file(brand+r.head);
 let out=html.replace('@@HEAD@@',()=>head);
 const pane=r.route.split('/')[0],room=pane==='item'?'record':pane;
 if(room!=='home')out=out.replace('id="home" data-room>','id="home" data-room hidden>').replace(new RegExp('id="'+room+'"([^>]*?) data-room([^>]*?) hidden>'),'id="'+room+'"$1 data-room$2>');
 if(pane==='item'){
  const id=r.route.split('/')[1],text=siteData.introductions[id];
  if(!text)throw Error('Missing program introduction for '+id);
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const opening='<header class="exhibitHead"><div><h1>'+escape(r.headline)+'</h1></div><p class="programIntro">'+escape(text)+'</p></header>';
  out=out.replace('<div id="programHeader"></div>',()=>'<div id="programHeader">'+opening+'</div>');
  if(!siteData.howto[id]?.length&&!preview)throw Error('Missing How to use it for '+id);
  out=out.replace('<div id="howTo"></div>',()=>'<div id="howTo">'+howToHTML(siteData.howto[id])+'</div>')
 }
 if(/@@[A-Z]+@@|museum-work|file:\/\//.test(out))throw Error('Check public markup '+r.path);
 writeFileSync(docs+r.path+'index.html',out)
}
// The museum's first day had a New finds section. Its addresses now lead to the rooms and stories.
for(const [from,to] of Object.entries({'/finds/':'/stories/','/finds/bubbles/':'/air/bubbles/','/finds/stereo/':'/air/stereo/','/finds/flower/':'/cards/flower/','/finds/disk/':'/stories/readers/'})){
 folder(docs+from);
 writeFileSync(docs+from+'index.html','<!doctype html><html lang="en"><meta charset="utf-8"><title>Moved · Before the Download</title><link rel="canonical" href="https://beforethedownload.org'+to+'"><meta http-equiv="refresh" content="0; url='+to+'"><meta name="robots" content="noindex"><p>This page moved to <a href="'+to+'">'+to+'</a>.</p></html>\n')
}
copyFileSync(brand+'sitemap.xml',docs+'sitemap.xml');
writeFileSync(docs+'CNAME','beforethedownload.org\n');
writeFileSync(docs+'robots.txt','User-agent: *\nAllow: /\nSitemap: https://beforethedownload.org/sitemap.xml\n');
writeFileSync(docs+'.nojekyll','');writeFileSync(docs+'catalog.json',JSON.stringify(siteData.entries,null,2)+'\n');
writeFileSync(docs+'404.html','<!doctype html><html lang="en"><title>Page missing · Before the Download</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="'+cssPath+'"><main class="widthHouse room"><h1>That page is missing.</h1><p>Try the <a href="/library/">library</a> or return to <a href="/">Before the Download</a>.</p></main></html>');
// Retire old generated files only after all pages reference the new pair.
// Keep even uncommitted versions in a fresh, ignored directory.
const old=readdirSync(docs,{withFileTypes:true}).filter(f=>f.isFile()
 && /^(?:gallery-[a-f0-9]{12}\.js|site-[a-f0-9]{12}\.css)$/.test(f.name)
 && '/'+f.name!==js && '/'+f.name!==cssPath);
const oldBBC=readdirSync(docs+'bbc').filter(n=>/^bbc-[a-f0-9]{12}\.js$/.test(n)&&'/bbc/'+n!==bbcJS).map(n=>({name:'bbc/'+n}));
old.push(...oldBBC);
if(old.length){
 folder('local/previous-builds');
 const backup=mkdtempSync('local/previous-builds/build-');
 for(const {name} of old)renameSync(docs+name,backup+'/'+name.replace('/','-'));
 console.log('Preserved',old.length,'previous assets in',backup)
}
console.log('Compiled',routes.length,'pages for',siteData.entries.length,'programs',js,cssPath)
