// Both halves of a lesson are part of the same edition. The introduction
// and practice program are checked together, even if the visitor skips one.
import geometry from './geometry.json';
import {pageImage,samplePlane,readPacket} from '../sampler/index';
import {assembleMagazine} from '../magazine/index';
type Lesson = keyof typeof geometry;
export const isLesson=(id:string):id is Lesson=>Object.prototype.hasOwnProperty.call(geometry,id);
export const lessonPage=(id:string)=>isLesson(id)?geometry[id].page:undefined;
export const gridsForLesson=(id:string)=>isLesson(id)?geometry[id].packets:undefined;

export async function recoverLesson(file:Blob,id:Lesson,hashes:string[]){
 const g=geometry[id],names=Object.keys(g.files);
 const titles=names.map(s=>s.toLowerCase().replace(/\./g,'-'));
 const catalog=Object.values(g.files).map((digest,i)=>({id:titles[i],programHashes:[digest]}));
 if(hashes.length!==catalog.length||!catalog.every(t=>hashes.includes(t.programHashes[0])))
  throw Error('Lesson file list differs from the catalog.');
 const image=await pageImage(file,g);
 const packets:Uint8Array[]=[];
 for(const grid of g.packets){
  const plane=await samplePlane(image,grid);
  let match:Uint8Array|undefined;
  for(const radius of [0,.8,1]){
   const raw=readPacket(plane,grid,radius);
   const part=raw.slice(0,5+raw[3]+256*raw[4]);
   const hash=await crypto.subtle.digest('SHA-256',part);
   if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')===grid.sha){
    match=part;break
   }
  }
  if(!match)throw Error('One strip failed verification.');
  packets.push(match)
 }
 const strips=g.packets.map((p,i)=>({bytes:packets[i].length,sha256:p.sha}));
 const files=await assembleMagazine(packets,{titles,strips},catalog);
 return {image,programs:new Map(names.map((name,i)=>[name,files[titles[i]]]))}
}
