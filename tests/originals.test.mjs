import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const page=read('src/gallery/originals.html');

test('Looking for originals has its own address, apart from the rooms',()=>{
 const route=json('assets/brand/paths.json').find(r=>r.route==='originals');
 assert.equal(route?.path,'/originals/');
 assert(read('assets/brand/'+route.head).includes('rel="canonical" href="https://beforethedownload.org/originals/"'));
 assert(read('assets/brand/sitemap.xml').includes('<loc>https://beforethedownload.org/originals/</loc>'));
 assert(read('src/gallery/home.html').includes('href="#originals"'));
 assert(read('src/gallery/rooms.html').includes('href="#originals"'));
 assert(!read('src/gallery/rooms.html').includes('id="originals"'));
});

test('The real object comes first and loads only from the Internet Archive',()=>{
 assert(page.indexOf('class="findObject')<page.indexOf('class="storyWords"'));
 const photos=json('src/gallery/photos.json'),previews=json('assets/objects/manifest.json');
 const keys=[...page.matchAll(/data-photo-src="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(keys,['cvg36-cover','cvg36-11']);
 for(const k of keys){assert(previews[k]);assert(photos[k].startsWith('https://iiif.archive.org/'))}
 // Other hosts appear only as plain links a visitor follows, never as fetched bytes.
 assert(!/(?:src|data-[a-z-]+)="https?:\/\/(?!iiif\.archive\.org)/.test(page));
 assert(!/\.(?:tzx|tap|z80|rom)\b/i.test(page));
});

test('The recording is fetched from the one archive address the page policy allows',()=>{
 const code=read('src/gallery/originals.ts'),build=read('tools/build.mjs');
 const url=code.match(/twinsRecording='([^']+)'/)[1];
 assert(url.startsWith('https://archive.org/download/World_of_Spectrum_June_2017_Mirror/'));
 const connect=build.match(/connect-src ([^;]*);/)[1].split(' ');
 assert(connect.includes('https://archive.org/download/World_of_Spectrum_June_2017_Mirror/'));
 assert(connect.includes('https://*.us.archive.org/view_archive.php'));
 assert(!/spectrumcomputing|worldofspectrum/.test(code+connect.join(' ')));
});
