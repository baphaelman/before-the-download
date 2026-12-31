// Offline checks only. Matching metadata or a checksum cannot establish permission.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../', import.meta.url));
const hash = data => createHash('sha256').update(data).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const positive = n => Number.isSafeInteger(n) && n > 0;
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const fields = new Set([
  'id', 'title', 'printings', 'dated', 'dateNote', 'review', 'question', 'stripHeader', 'platform', 'category', 'source', 'url', 'sources', 'description',
  'author', 'credit', 'creditNote', 'hint', 'trial', 'edition', 'diskMatch',
  'programHashes', 'permission', 'status', 'pageRefs', 'barcodeCount', 'notice',
  'evidence', 'sourceCode', 'player', 'medium', 'engine', 'cannotRun'
]);

function publicLink(value) {
  if (!text(value) || !value.startsWith('https://') || /[\s\\]/.test(value)) return false;
  try {
    const u = new URL(value);
    return !u.username && !u.password && u.hostname.includes('.') && !u.hostname.endsWith('.local')
      && !/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.)/.test(u.hostname);
  } catch { return false; }
}

const pageFields = new Set(['publication', 'link', 'page', 'area', 'caption']);

function validBox(box) {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return false;
  const [x, y, width, height] = box;
  return x >= 0 && y >= 0 && width > 0 && height > 0 &&
    x + width <= 1.000001 && y + height <= 1.000001;
}

export function checkRecords(entries) {
  const errors = [], identifiers = new Map(), contents = new Map();
  if (!entries.length) return ['No catalog entries found.'];
  for (const [file, r] of entries) {
    const fail = reason => errors.push(file + ' — ' + reason);
    if (!object(r)) { fail('Expected one JSON object.'); continue; }
    for (const k of Object.keys(r)) if (!fields.has(k)) fail('Unknown field ' + k);
    for (const k of ['id','title','platform','category','source','description']) {
      if (!text(r[k])) fail('Missing or empty ' + k);
    }
    if (!text(r.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id) || file !== r.id + '.json') {
      fail('Use a lowercase, hyphenated id matching the file name.');
    }
    if (identifiers.has(r.id)) fail('Duplicate id with ' + identifiers.get(r.id));
    identifiers.set(r.id, file);
    const flexi=r.medium==='flexi' && r.status==='tested' && text(r.hint) && !r.player &&
      r.printings?.[0]?.printed==='September 1978' && (
       (r.id==='floppy-letters' && r.platform==='IMSAI' && r.engine==='letters') ||
       (r.id==='floppy-dress' && r.platform==='Apple II' && r.engine==='dress'));
    const paperbyte=r.id==='super-wumpus'&&r.platform==='Motorola 6800'&&r.engine==='paperbyte'&&
      r.status==='tested'&&!r.player&&!r.medium&&text(r.hint)&&r.printings?.[0]?.publication==='Paperbyte';
    if (!flexi && !paperbyte && !['Apple II', 'IBM PC', 'Macintosh'].includes(r.platform)) fail('Unknown platform.');
    if (!flexi && 'medium' in r && (r.medium!=='cassette'||r.platform!=='Apple II'||!r.diskMatch||!r.dated))fail('Expected a verified cassette or flexi disc edition.');
    if (!['Game','Sound','Art','Utility','Learning','Other'].includes(r.category)) fail('Unknown category.');
    if (!['wait','trial','tested','music','archive'].includes(r.status)) fail('Unknown status.');
    if (r.status === 'archive') {
      // exchange-library: distributed by a users' group library and printed in a
      // magazine, with no notice in the file; shown with credits and an
      // invitation to rights holders, on the curator's documented approval.
      if (!['public-domain','redistributable','exchange-library'].includes(r.permission) || !text(r.notice) || !publicLink(r.evidence)) {
        fail('An archive file requires documented permission, a notice and a public evidence link.');
      }
    } else if (r.permission !== 'catalog') fail('Use catalog permission for metadata only.');
    if (!publicLink(r.url)) fail('Provide an HTTPS source URL without credentials.');
    for (const key of ['sourceCode','evidence']) {
      if (key in r && !publicLink(r[key])) fail('Invalid ' + key + ' URL.');
    }
    for (const key of ['author','credit','creditNote','hint','trial','review','question','notice']) {
      if (key in r && !(key === 'author' && r[key] === null) && !text(r[key])) fail('Expected text for ' + key);
    }
    if ('stripHeader' in r && !/^000000[0-9a-f]{18}(01|81)000000$/.test(r.stripHeader)){
      fail('Expected only a 16-byte Softstrip header, without directory or file content.');
    }
    if ('dated' in r && (!object(r.dated) || !Number.isInteger(r.dated.year) ||
        r.dated.year<1800 || r.dated.year>2100 || !text(r.dated.label) || Object.keys(r.dated).length!==2)){
      fail('Provide a dated credit with a year and an evidence label.');
    }
    if ('printings' in r && (!Array.isArray(r.printings) || !r.printings.length ||
        r.printings.some(p=>!object(p)||!text(p.publication)||!text(p.printed)||!text(p.page)||!publicLink(p.url)||
          Object.keys(p).some(k=>!['publication','printed','page','url'].includes(k))))){
      fail('Check the publication, printing date, page and public source URL.');
    }
    if ('dateNote' in r && !text(r.dateNote)) fail('The date note must be text.');
    if ('sources' in r && (!Array.isArray(r.sources) || !r.sources.length || !r.sources.every(text))) {
      fail('Provide a nonempty list of source references.');
    }
    if ('diskMatch' in r && typeof r.diskMatch !== 'boolean') fail('diskMatch must be true or false.');
    if (r.status !== 'wait' && !text(r.trial)) fail('Describe the test or comparison in trial.');
    if ('engine' in r) {
      const apple=r.engine==='apple2'&&r.player&&r.medium!=='cassette';
      const mac=r.engine==='mac68k'&&r.status==='archive'&&r.platform==='Macintosh'&&
        ['switch','masterguess','mad-menus','stuntcopter','solitaire','world-clock','push','explorer'].includes(r.id)&&text(r.hint)&&!r.player;
      if(!apple&&!mac&&!flexi&&!paperbyte)fail('Invalid emulator edition.');
    }
    if ('player' in r && (!['text','graphics','printer','music'].includes(r.player) ||
        r.platform !== 'Apple II' || !['trial','tested'].includes(r.status) || !text(r.hint))) {
      fail('A browser player needs a checked Apple II edition, screen type and controls.');
    }
    if (r.status === 'trial' && !text(r.hint)) fail('Give the player a hint.');
    if ('cannotRun' in r && (!text(r.cannotRun) || r.player || r.engine || r.status !== 'tested' || !['Apple II','Macintosh'].includes(r.platform))) {
      fail('A program shown but not run explains why, without a player.');
    }

    const fingerprints = 'programHashes' in r ? r.programHashes : [];
    if (!Array.isArray(fingerprints) || !fingerprints.every(digest) || new Set(fingerprints).size !== fingerprints.length) {
      fail('Use a list of distinct lowercase SHA-256 fingerprints in programHashes.');
    } else if (!fingerprints.length) {
      if (r.status !== 'wait' || r.diskMatch || 'edition' in r) fail('Only unmatched leads can omit fingerprints.');
    } else {
      const identity = hash([...fingerprints].sort().join('|'));
      if ('edition' in r && r.edition !== identity) fail('Edition fingerprint disagrees with the program files.');
      if (contents.has(identity)) fail('Identical file set to ' + contents.get(identity) + '. Check for a reprint.');
      contents.set(identity, file);
    }
    if ('pageRefs' in r) {
      if (!Array.isArray(r.pageRefs) || !r.pageRefs.length) { fail('Invalid pageRefs list.'); continue; }
      for (const [index, page] of r.pageRefs.entries()) {
        if (!object(page) || Object.keys(page).some(k => !pageFields.has(k)) ||
            !text(page.publication) || !text(page.caption) || !positive(page.page) ||
            !publicLink(page.link) || !Array.isArray(page.area) || !page.area.length || !page.area.every(validBox)) {
          fail('Check publication, page, caption, link and normalized strip area in pageRefs[' + index + '].');
        }
      }
    }
    if ('barcodeCount' in r && (!positive(r.barcodeCount) ||
        (r.pageRefs && r.pageRefs[0]?.area?.length !== r.barcodeCount))) {
      fail('barcodeCount must count the strips in the first source view.');
    }
  }
  return errors;
}

export function auditCatalog(root = repository) {
  const dir = resolve(root, 'catalog/editions');
  const errors = [], entries = [];
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith('.json')) {
      errors.push(file.name + ' — Only individual JSON records belong in catalog/editions.');
      continue;
    }
    try { entries.push([file.name, JSON.parse(readFileSync(resolve(dir, file.name), 'utf8'))]); }
    catch (error) { errors.push(file.name + ' — ' + error.message); }
  }
  errors.push(...checkRecords(entries));
  try {
    const picks=JSON.parse(readFileSync(resolve(root,'catalog/picks.json'),'utf8'));
    const ids=new Set(entries.map(([,r])=>r?.id));
    if (!Array.isArray(picks) || picks.some(id=>!ids.has(id)) || new Set(picks).size!==picks.length) {
      errors.push('Use unique catalog IDs in the curated list.');
    }
  } catch { errors.push('Missing or malformed curated list.'); }
  const linked = new Set();
  for (const [name, record] of entries) {
    if (record?.status !== 'archive' || !/^[a-z0-9-]+$/.test(record.id)) continue;
    linked.add(name);
    try {
      const a = JSON.parse(readFileSync(resolve(root, 'archive', name), 'utf8'));
      const bytes = Buffer.from(a.data, 'base64');
      if (!bytes.length || a.encoding !== 'base64' || bytes.toString('base64') !== a.data ||
          hash(bytes) !== a.sha256 || !record.programHashes.includes(a.sha256) ||
          !text(a.filename) || basename(a.filename) !== a.filename || /[\\\x00-\x1f]/.test(a.filename) ||
          !publicLink(a.source) || !publicLink(a.evidence) || a.notice !== record.notice) {
        errors.push(name + ' — Check the archive data, digest, file name, source and original notice.');
      }
    } catch (error) { errors.push(name + ' — Cannot verify archive file. ' + error.message); }
  }
  for (const name of readdirSync(resolve(root, 'archive'))) {
    if (name.endsWith('.json') && !linked.has(name)) errors.push(name + ' — Missing corresponding archive entry.');
  }
  return { count: entries.length, archived: linked.size, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = auditCatalog();
  if (result.errors.length) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
  } else console.log('Checked ' + result.count + ' catalog entries and ' + result.archived + ' archive files.');
}
