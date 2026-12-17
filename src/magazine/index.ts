// A magazine page may carry multiple files across several strips. Verify
// the complete printed set before releasing even the first program.
import geometry from './geometry.json';
import sets from './sets.json';
import type {DiskFile} from '../machine/computer';
import { readPacket, samplePlane } from '../sampler/index';
import { detokenize } from '../interpreter/index.js';

// corrections: [offset, as read, as printed] for print damage no reading can
// avoid (two flipped bits in one row pass the row parity). Each applies only to
// that exact misreading, and the strip must still pass its checksum and hash.
type Packet = {bytes:number, sha256:string, corrections?:[number,number,number][]};
type Member = {name:string,type:number[],id?:string,sha256?:string,index?:number};
type Directory = {titles:string[],strips:Packet[],textFile?:{name:string,sha256:string},files?:Member[]};
type Scan = {key:string,page:number,url:string,size:number,jpeg:string,width:number,height:number};
type Sheet = Directory & Omit<typeof geometry['magazine-28'],'strips'> & {
  turn?:number, pages?:Scan[], url?:string, size?:number, jpeg?:string,
  // A PDF set that continues on later anthology pages: [width,height] of each.
  sizes?:Record<string,[number,number]>,
  strips:(typeof geometry['magazine-28']['strips'][number]&{page?:number})[]
};
type Rendered = {image:Uint8Array | Uint8ClampedArray, width:number, height:number};
type Catalog = ReadonlyArray<{id:string, programHashes?:readonly string[]}>;
const pages:Record<string,Sheet> = geometry;
const extra=sets as unknown as Record<string,Sheet[]>;
function sheets(key:string) {
  return [...(Object.hasOwn(pages,key)?[pages[key]]:[]),...(Object.hasOwn(extra,key)?extra[key]:[])];
}
const titles = new Set([...Object.values(pages),...Object.values(extra).flat()].flatMap(s => s.titles));
export function availableMagazine(id:string,key?:string) {
  return key===undefined?titles.has(id):sheets(key).some(sheet=>sheet.titles.includes(id))
}
export function supportsPage(key:string) { return sheets(key).length>0 }
/** Other anthology pages (e.g. 'magazine-42') whose renders recoverMagazine needs for this page's sets. */
export function linkedPages(key:string):string[] {
  const own=Number(key.split('-')[1]);
  return [...new Set(sheets(key).filter(s=>!s.pages).flatMap(s=>s.strips)
    .filter(g=>g.page&&g.page!==own).map(g=>key.split('-')[0]+'-'+g.page))]
}
export function archiveScans(key:string):Scan[] {
  const sheet=sheets(key)[0];
  if(sheet?.pages)return sheet.pages;
  if(!sheet?.url)return [];
  return [{key,page:Number(key.split('-')[1]),width:sheet.width,height:sheet.height,
    url:sheet.url,size:sheet.size!,jpeg:sheet.jpeg!}]
}

// Keep companions attached only to an optically verified set. A loose BASIC
// file with the same name can never supply the code, shapes or text beside it.
const groups=new WeakMap<Uint8Array|Blob,DiskFile[]>();
export const diskFiles=(file:Uint8Array|Blob)=>groups.get(file);
export function programBlob(raw:Uint8Array){
  const blob=new Blob([raw]),group=diskFiles(raw);
  if(group)groups.set(blob,group);
  return blob
}
export function needsSet(id:string,key:string){
  return sheets(key).some(s=>s.titles.includes(id)&&(s.files?.length??0)>1)
}

function check(ok:unknown, reason:string):asserts ok {
  if (!ok) throw Error(reason);
}
const word = (b:Uint8Array,i:number) => b[i] + 256*b[i+1];
async function hash(data:Uint8Array) {
  const sha = await crypto.subtle.digest('SHA-256',new Uint8Array(data));
  return Array.from(new Uint8Array(sha),x=>x.toString(16).padStart(2,'0')).join('');
}

// Some programs were saved with BASIC moved above the hi-res page (e.g. at
// $4001). DOS relinks lines on LOAD, so only the check sees a copy rebased to
// $0801; one constant offset must explain every link. The bytes stay as printed.
export function rebased(file:Uint8Array){
  const end=file.indexOf(0,6),delta=word(file,2)-(2049+end-1);
  // Only a whole-page move (BASIC at $xx01) is rebased; anything else fails as before.
  if(end<0||delta<=0||delta&255)return file;
  const copy=file.slice();
  for(let at=2;at+1<copy.length&&word(copy,at);){
    const link=word(copy,at)-delta,next=link-2047;
    copy[at]=link&255;copy[at+1]=link>>8;
    if(next<=at)break; // detokenize rejects the copy
    at=next
  }
  return copy
}

// The final physical row may have unused cells. They are outside the packet.
async function verifyStrip(raw:Uint8Array, expected:Packet, sequence:number) {
  const n = 5+word(raw,3);
  check(n===expected.bytes && n<=raw.length && n>16,'Incomplete strip.');
  const bytes = raw.slice(0,n);
  for (const [at,misread,meant] of expected.corrections??[]) if (bytes[at]===misread) bytes[at]=meant;
  check(bytes[0]===0 && !bytes[1] && !bytes[2] &&
        bytes[12]===sequence && !bytes[13] && !bytes[14] && !bytes[15],
        'Unexpected header or sequence.');
  let sum=0;
  for (const b of bytes.subarray(6)) sum=(sum&255)+(sum>>8)+b;
  check(!(((sum&255)+(sum>>8)+bytes[5])&255),'Strip checksum failed.');
  // Distinct optical readings can pass the same one-byte check.
  check(await hash(bytes)===expected.sha256,'Strip fingerprint mismatch.');
  return bytes;
}

export async function assembleMagazine(raw:Uint8Array[], sheet:Directory, catalog:Catalog) {
  check(raw.length===sheet.strips.length && raw.length>0 && raw.length<=127,
        'Missing or additional strip.');
  const strips = await Promise.all(raw.map((b,i) =>
    verifyStrip(b,sheet.strips[i],i+1+(i+1<raw.length?128:0))
  ));
  const first = strips[0];
  const tag = first.subarray(6,12);
  check(strips.every(b=>tag.every((ch,i)=>b[6+i]===ch)),'Inconsistent strip identifiers.');
  const members:Member[]=sheet.files?.slice()??sheet.titles.map(id=>({id,type:[4,2],name:id.toUpperCase().replace(/-/g,'.')}));
  if(sheet.textFile)members.push({...sheet.textFile,type:[1,0]});
  check(first[16]===16 && first[17]===members.length && first[17]>0,
        'Unexpected platform or file count.');

  // All directory entries must fit inside strip one. The size counts the
  // complete DOS file, including length or load-address headers if present.
  let cursor=18;
  const names=new Set<string>();
  const directory=members.map(member=>{
    const [format,type]=member.type;
    check(cursor+7<=first.length && first[cursor]===format && first[cursor+1]===type,
      member.id&&format===4?'Expected an Applesoft file.':'Unexpected companion format.');
    const size=word(first,cursor+2)+65536*first[cursor+4];
    const start=cursor+5;
    let end=start;
    while(end<first.length && first[end]!==0 && first[end]!==255) end++;
    check(end>start && end-start<=30 && end+1<first.length,'Malformed filename.');
    const name=String.fromCharCode(...first.subarray(start,end));
    check(name===member.name&&!names.has(name),'Unexpected directory entry.');
    names.add(name);
    cursor=end+2+first[end+1];
    check(cursor<=first.length,'Truncated directory.');
    const {id}=member;
    if(!id){
      check((type===0&&format===1||type===4&&format===2)&&member.sha256,'Unknown companion file.');
      return {name,type,size,digest:member.sha256}
    }
    const hashes=catalog.find(item=>item.id===id)?.programHashes;
    const digest=hashes?.[member.index??0];
    // A title's own file is usually Applesoft, but may be a binary (BRUN) or a text file (EXEC).
    check((type===2&&format===4||type===4&&format===2||type===0&&format===1)&&sheet.titles.includes(id)&&digest&&
      (hashes?.length===1||member.index!==undefined),'Missing edition fingerprint.');
    return {name,id,type,size,digest}
  });
  const fragments=strips.map((b,i)=>b.subarray(i===0?cursor:16));
  const total=fragments.reduce((sum,b)=>sum+b.length,0);
  check(total===directory.reduce((sum,f)=>sum+f.size,0),'Directory length mismatch.');
  const stream=new Uint8Array(total);
  cursor=0;
  for(const piece of fragments){stream.set(piece,cursor);cursor+=piece.length}

  cursor=0;
  const result:Record<string,Uint8Array>=Object.create(null);
  const disk:DiskFile[]=[];
  for(const {id,name,type,size,digest} of directory){
    const file=stream.slice(cursor,cursor+size);
    cursor+=size;
    if(id&&type===2){
      check(size>=9&&word(file,0)===size-2,'Duplicate or truncated program.');
      check(await hash(file)===digest,'Recovered file differs from the catalog.');
      detokenize(rebased(file));
      result[id]??=file; // The first member is the loader for a multi-file title.
    }else if(id){
      check(type!==4||size>=5&&word(file,2)===size-4,'Duplicate or truncated program.');
      check(size>0&&await hash(file)===digest,'Recovered file differs from the catalog.');
      result[id]??=file;
    }else{
      check(type!==4||size>=4&&word(file,2)===size-4,'Truncated binary companion.');
      check(await hash(file)===digest,'The accompanying file did not match.');
    }
    disk.push({name,type,data:file})
  }
  for(const id of sheet.titles){
    check(result[id],'Missing entry program.');
    groups.set(result[id],disk)
  }
  return result;
}

export async function recoverPhotographs(key:string,images:Blob[],catalog:Catalog){
  const sheet=sheets(key)[0],scans=archiveScans(key);
  check(sheet&&images.length===scans.length&&scans.length,'Missing source page.');
  const packets=[];
  for(const grid of sheet.strips){
    const index=grid.page?scans.findIndex(s=>s.page===grid.page):0;
    const plane=await samplePlane(images[index],grid);
    packets.push(readPacket(plane,grid,grid.aperture))
  }
  return assembleMagazine(packets,sheet,catalog)
}

/** Pass the untouched grayscale render, before any canvas resizing or recompression.
 *  A set continuing on another page (see linkedPages) also needs that page's render in `linked`. */
export async function recoverMagazine(key:string,page:Rendered,catalog:Catalog,linked:Record<string,Rendered>={}) {
  const sets=sheets(key);
  check(sets.length&&!archiveScans(key).length,'No reader for this magazine page.');
  const own=Number(key.split('-')[1]);
  const source=(n?:number):Rendered|undefined=>!n||n===own?page:
    Object.hasOwn(linked,key.split('-')[0]+'-'+n)?linked[key.split('-')[0]+'-'+n]:undefined;
  if(sets.length===1)return recoverSet(sets[0],source,own,catalog);
  // Independent strip sets can start with the same sequence number. Never
  // combine their packets, or let one damaged set suppress a healthy one.
  const results=await Promise.allSettled(sets.map(sheet=>recoverSet(sheet,source,own,catalog)));
  const programs:Record<string,Uint8Array>=Object.create(null);
  for(const result of results)if(result.status==='fulfilled')Object.assign(programs,result.value);
  check(Object.keys(programs).length,'No set passed verification.');
  return programs
}
async function recoverSet(sheet:Sheet,source:(n?:number)=>Rendered|undefined,own:number,catalog:Catalog){
  const turn=sheet.turn===90;
  const main=source()!;
  check(main.width===(turn?sheet.height:sheet.width) && main.height===(turn?sheet.width:sheet.height) &&
        main.image.length===main.width*main.height,'Unexpected page dimensions.');
  const packets=sheet.strips.map(g=>{
    const page=source(g.page);
    check(page,'Missing source page.');
    if(g.page&&g.page!==own){
      const size=sheet.sizes?.[String(g.page)];
      check(!turn&&size&&page.width===size[0]&&page.height===size[1]&&
        page.image.length===page.width*page.height,'Unexpected page dimensions.');
    }
    const [left,top,right,bottom]=g.box,w=right-left;
    const plane=new Uint8Array(w*(bottom-top));
    for(let j=top;j<bottom;j++){
      if(turn){
        // This clipping was scanned sideways. Turn only the sampled region.
        for(let x=left;x<right;x++)plane[(j-top)*w+x-left]=page.image[(x+1)*page.width-1-j];
        continue;
      }
      const k=j*page.width+left;
      plane.set(page.image.subarray(k,k+w),(j-top)*w);
    }
    return readPacket(plane,g,g.aperture);
  });
  return assembleMagazine(packets,sheet,catalog);
}
