import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync('node_modules/pdfjs-dist/image_decoders/pdf.image_decoders.mjs','utf8');
const original=src.slice(0,src.indexOf('/******/'))+src.slice(src.indexOf(';// ./src/shared/util.js'),src.indexOf(';// ./src/shared/image_utils.js'));
const body=original.replace('new Function("");','return false;');
assert(body.includes('class Jbig2Image')&&!body.includes('WebAssembly')&&!body.includes('new Function'));
const header='// Adapted from Mozilla PDF.js 4.10.38, Apache-2.0. Retain only the JBIG2 decoder and the shared helpers before it. JS dynamic-code feature detection disabled.';
assert.equal(readFileSync('vendor/jbig2/decoder.mjs','utf8'),header+'\n'+body+'\nexport {Jbig2Image};\n');
console.log('Verified the JBIG2 decoder against the pinned PDF.js source.');
