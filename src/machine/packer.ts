// The spring 1986 strip carries DEMO alone. It points readers to Michael
// Ackerman's Hi-res Packer in Call-A.P.P.L.E., October 1985. Listing 2 on
// pp. 30–32 prints the companion as individual hexadecimal instructions.
// Each measurement locates one row's first address digit and byte count.
// The only exemplars for OCR come from the printed addresses themselves.
import scans from './packer.json';
import {fetchIIIF} from '../print/iiif';
export const packerScans=scans;
const size=390,origin=0x1000;
const fingerprint='f0506a0cbd18d8ef0e865ad6e56eebc63dd204a399ad810d9728d88a96e5aaf9';
const error=()=>new Error('Hi-res Packer needs the three matching October 1985 listing pages.');
async function hash(data:Uint8Array) {
  const value=await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(value),n=>n.toString(16).padStart(2,'0')).join('')
}
type Glyph={pixels:Uint8Array,width:number,x:number,y:number};
const cells=15*19;
function sample(g:Glyph,dx:number,dy:number,out:Float64Array) {
  let i=0,norm=0;
  for(let y=-9;y<=9;y++)for(let x=-7;x<=7;x++){
    const ink=g.pixels[(y+dy+g.y)*g.width+g.x+x+dx];
    out[i++]=ink;norm+=ink*ink
  }
  return Math.sqrt(norm)||1
}
function readDigits(addresses:Glyph[][],text:Glyph[]) {
  const refs=addresses.map(group=>{
    const ref=new Float64Array(cells),tmp=new Float64Array(cells);
    for(const glyph of group){
      sample(glyph,0,0,tmp);
      for(let i=0;i<cells;i++)ref[i]+=tmp[i]
    }
    const scale=Math.hypot(...ref);
    if(!scale)throw error();
    return ref.map(n=>n/scale)
  });
  const buf=new Float64Array(cells);
  return text.map(glyph=>{
    let best=0,choice=-1;
    // Find the best normalized match allowing up to three pixels of drift.
    for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
      const scale=sample(glyph,x,y,buf);
      for(let digit=0;digit<16;digit++){
        const ref=refs[digit];
        let dot=0;
        for(let i=0;i<cells;i++)dot+=ref[i]*buf[i];
        if(dot>best*scale){best=dot/scale;choice=digit}
      }
    }
    if(choice<0)throw error();
    return choice
  })
}
async function pixels(blob:Blob,rect:number[]){
  const [left,top,w,h]=rect;
  const img=await createImageBitmap(blob,left,top,w,h);
  const el=document.createElement('canvas');
  try{
    el.width=w;el.height=h;
    const ctx=el.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw error();
    ctx.drawImage(img,0,0);
    const data=ctx.getImageData(0,0,w,h).data;
    const ink=new Uint8Array(w*h);
    for(let i=0;i<ink.length;i++){
      const k=i*4;
      const light=Math.round(.299*data[k]+.587*data[k+1]+.114*data[k+2]);
      ink[i]=Math.max(0,Math.min(140,218-light))
    }
    return ink
  }finally{img.close();el.width=el.height=1}
}

// No network. Recheck the full JPEGs, including in the personal edition,
// then verify the length and digest against an independent hand transcription.
export async function recognizePacker(pages:Blob[]){
  if(pages.length!==scans.length)throw error();
  const refs:Glyph[][]=Array.from({length:16},()=>[]),text:Glyph[]=[];
  let addr=origin;
  for(const [i,scan] of scans.entries()){
    const image=pages[i];
    if(image?.size!==scan.size||await hash(new Uint8Array(await image.arrayBuffer()))!==scan.jpeg)throw error();
    const ink=await pixels(image,scan.rect);
    const [left,top,width]=scan.rect;
    for(const [x,y,n] of scan.rows){
      const at=(col:number)=>({pixels:ink,width,x:x-left+Math.round(17.9*col),y:y-top});
      // The high nibble of every printed address is 1. Skip this redundant sample.
      for(let j=1;j<4;j++)refs[addr>>(12-4*j)&15].push(at(j));
      for(let j=0;j<n;j++)text.push(at(6+3*j),at(7+3*j));
      addr+=n
    }
  }
  if(addr!==origin+size||text.length!==2*size)throw error();
  const digits=readDigits(refs,text);
  const bytes=Uint8Array.from({length:size},(_,i)=>digits[i*2]*16+digits[i*2+1]);
  if(await hash(bytes)!==fingerprint)throw error();
  return {name:'HI-RES PACKER',type:4,data:Uint8Array.of(origin&255,origin>>8,size&255,size>>8,...bytes)}
}
export async function readPacker(signal:AbortSignal,offline?:Uint8Array[]){
  const pages=await Promise.all(scans.map(async(p,i)=>{
    const bytes=offline?offline[i]:await fetchIIIF(p.url,p.size,p.jpeg,signal);
    return new Blob([bytes],{type:'image/jpeg'})
  }));
  if(signal.aborted)throw error();
  return {pages,file:await recognizePacker(pages)}
}

// Modern input for the original compressor. $80, the alternate Apple black,
// avoids conversion of $00 to $80 (the packer reserves zero as a marker).
export function packerPicture(page=false){
  const data=new Uint8Array(8192);
  for(let y=0;y<192;y++)for(let c=0;c<40;c++){
    const addr=(y&7)*1024+((y>>3)&7)*128+(y>>6)*40+c;
    const ring=Math.round(Math.hypot((c-20)*7,y-96)/9);
    data[addr]=page?(y<96?128:255):[0x2a,0x55,0x80,0xff][ring%4]
  }
  return {name:page?'PAGE':'PICTURE',type:4,data:Uint8Array.of(0,32,0,32,...data)}
}
