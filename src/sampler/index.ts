// Local optical reader for the original JPEG streams in one 1985 Apple Sampler
// PDF. The calibration contains positions and fingerprints, never sample values.
import geometry from './geometry.json';
import expanded from './expanded.json';
import basic from './basic.json';

export type Grid = Pick<typeof geometry.mugwump,'box'|'rows'|'cells'|'step'|'tilt'|'points'|'shift'>;
const grids:Record<string,typeof geometry.mugwump> = {...geometry,...expanded,...basic};
export function basicImage(id:string){
  return Object.hasOwn(basic,id)?basic[id as keyof typeof basic]:undefined
}
export function available(id:string):boolean {
  return Object.prototype.hasOwnProperty.call(grids,id)
}

export function calibration(id:string){
  return available(id)?grids[id]:undefined
}

async function hash(data:ArrayBuffer) {
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
}

// Check strip length, strip checksum and the single-entry Apple II directory.
function unpack(raw:Uint8Array) {
  const end=5+raw[3]+256*raw[4];
  if(end>raw.length||end<27||raw[0]||raw[1]||raw[2]||raw[12]!==1||raw[13])return;
  let sum=0;
  for(let i=6;i<end;i++)sum=(sum&255)+(sum>>8)+raw[i];
  if(((raw[5]+(sum&255)+(sum>>8))&255)!==0)return;
  if(raw[16]!==16||raw[17]!==1||raw[19]!==2)return;
  const count=raw[20]+256*raw[21]+65536*raw[22];
  let name=23;
  while(name<end&&raw[name]!==0&&raw[name]!==255)name++;
  const from=name+2+raw[name+1];
  if(from+count>end||raw[from]+256*raw[from+1]!==count-2)return;
  return raw.slice(from,from+count)
}

// Return a bit stream before interpreting the directory. Multi-strip printings
// check all their headers and file boundaries together in the magazine reader.
export function readPacket(plane:Uint8Array,g:Grid,radius:number){
  const [left,top,right]=g.box,w=right-left;
  const at=(x:number,y:number)=>{
    const a=Math.floor(x),b=Math.floor(y),i=b*w+a,u=x-a,v=y-b;
    return (1-v)*((1-u)*plane[i]+u*plane[i+1])+v*((1-u)*plane[i+w]+u*plane[i+w+1])
  };
  // Center sample or a small 3×3 aperture around the same position.
  const sample=(x:number,y:number)=>{
    if(radius===0)return at(x,y);
    let sum=0;
    for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)sum+=at(x+j*radius,y+k*radius);
    return sum
  };
  const pairs=g.cells/2,signal=new Float64Array(pairs);
  const payload=new Uint8Array(Math.ceil(g.rows*(pairs-2)/8));
  let bit=0;
  for(let row=0;row<g.rows;row++){
    const j=Math.min(Math.floor(row/g.step),g.points.length-2);
    const fraction=(row-j*g.step)/Math.min(g.step,g.rows-1-j*g.step);
    const coordinate=(k:number)=>(g.points[j][k]*(1-fraction)+g.points[j+1][k]*fraction)/8;
    const origin=coordinate(0),base=coordinate(1)-top,pitch=(coordinate(2)-origin)/(g.cells-1);
    const cell=(k:number)=>{
      const offset=k*pitch+g.shift[k]/8;
      return sample(origin-left+offset,base+offset*g.tilt)
    };
    for(let p=0;p<pairs;p++)signal[p]=cell(2*p)-cell(2*p+1);
    // Each interleaved parity group includes a parity pair. If parity is
    // wrong, invert the least certain pair in that group before packing.
    for(let first=0;first<2;first++){
      let parity=0,weak=first;
      for(let k=first;k<pairs;k+=2){
        parity^=Number(signal[k]>0);
        if(Math.abs(signal[k])<Math.abs(signal[weak]))weak=k;
      }
      if(parity)signal[weak]=signal[weak]>0?-1:1;
    }
    for(let k=1;k<pairs-1;k++,bit++)if(signal[k]>0)payload[bit>>3]|=1<<(bit&7)
  }
  return payload
}

function readStrip(plane:Uint8Array,g:Grid,radius:number){
  return unpack(readPacket(plane,g,radius))
}

export async function pageImage(file:Blob,g:{size:number,offset:number,jpeg:string}){

  const start=file.size===g.size?0:g.offset;
  const image=file.slice(start,start+g.size,'image/jpeg');
  if(image.size!==g.size||await hash(await image.arrayBuffer())!==g.jpeg)
    throw Error('Choose the original Apple Sampler Library PDF from the link on this page. Resaved or cropped copies can have different image data.');
  if(typeof createImageBitmap!=='function')throw Error('This browser cannot decode the page image. Try a current browser or the offline reader.');
  return image
}
export async function samplePlane(image:Blob,g:Grid){
  const [left,top,right,bottom]=g.box,w=right-left,h=bottom-top;
  const plane=new Uint8Array(w*h);
  // Keep only the selected strip on the canvas. At full page size, a spread
  // can exceed the maximum canvas area on a phone.
  const crop=await createImageBitmap(image,left,top,w,h);
  const canvas=document.createElement('canvas');
  try{
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('There is not enough memory to read this page.');
    ctx.drawImage(crop,0,0);
    const rgba=ctx.getImageData(0,0,w,h).data;
    for(let j=0;j<plane.length;j++)plane[j]=Math.max(rgba[4*j],rgba[4*j+1],rgba[4*j+2])
  }finally{
    crop.close();canvas.width=canvas.height=1;
  }
  return plane
}
export async function recover(file:Blob,id:string):Promise<{bytes:Uint8Array,image:Blob}> {
  if(!available(id))throw Error('That entry needs the offline reader.');
  const g=grids[id];
  const image=await pageImage(file,g),plane=await samplePlane(image,g);
  for(const aperture of [0,0.8,1]){
    const bytes=readStrip(plane,g,aperture);
    if(bytes&&await hash(bytes.buffer as ArrayBuffer)===g.file)return {bytes,image}
  }
  throw Error('The strip did not match the archived file. Try the offline reader. No program was started.')
}
