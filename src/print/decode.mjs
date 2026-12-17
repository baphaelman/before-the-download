// One fixed, fingerprint-checked subset of the anthology. No JS PDF document parser.
import {Jbig2Image} from '../../vendor/jbig2/decoder.mjs';
import {JpxImage} from 'jpeg2000';

class Stream extends Uint8Array {
  readInt8(i){return (this[i]<<24)>>24}
  readUInt16BE(i){return (this[i]<<8)+this[i+1]}
  readUInt32BE(i){return ((this[i]<<24)|(this[i+1]<<16)|(this[i+2]<<8)|this[i+3])>>>0}
}

const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw))).map(b=>b.toString(16).padStart(2,'0')).join('');
function jpeg2000(bytes,part){
  const decoder=new JpxImage();
  decoder.parse(new Stream(bytes.buffer,bytes.byteOffset,bytes.byteLength));
  const {width:w,height:h}=part;
  if(decoder.width!==w||decoder.height!==h||decoder.componentsCount!==1||!decoder.tiles.length)throw Error('Unexpected page layer dimensions');
  const out=new Uint8Array(w*h);
  for(const t of decoder.tiles){
    for(let j=0;j<t.height;j++)out.set(t.items.subarray(j*t.width,(j+1)*t.width),(t.top+j)*w+t.left);
  }
  return out
}
export async function renderMagazine(raw,record){
 if(raw.byteLength!==record.length||await digest(raw)!==record.sha256)throw Error('The page differs from the verified edition.');
 const parts=role=>record.parts.find(p=>p.role===role);
 const cut=p=>raw.subarray(p.offset-record.offset,p.offset-record.offset+p.length);
 const pm=parts('mask'),pi=parts('ink'),pb=parts('paper');
 const w=pb.width,h=pb.height,W=pm.width,H=pm.height;
 if(w!==pi.width||h!==pi.height||W>5300||H>7300||w>2650||h>3650)throw Error('Unexpected scan size');
 const data=cut(pm);
 const mask=new Jbig2Image().parseChunks([{data,start:0,end:data.length}]);
 const stride=Math.ceil(W/8);
 if(mask.length!==stride*H)throw Error('Unexpected ink-mask length');
 const paper=jpeg2000(cut(pb),pb),ink=jpeg2000(cut(pi),pi);
 const image=new Uint8ClampedArray(w*h);
 for(let y=0;y<h;y++){
   const y0=Math.round(y*H/h),y1=Math.round((y+1)*H/h);
   for(let x=0;x<w;x++){
    const x0=Math.round(x*W/w),x1=Math.round((x+1)*W/w);
    let count=0;
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++)count+=(mask[j*stride+(i>>3)]>>(7-(i&7)))&1;
    const pos=y*w+x;
    image[pos]=paper[pos]+(ink[pos]-paper[pos])*(count/((y1-y0)*(x1-x0)));
   }
 }
 return {width:w,height:h,image:orient(image,w,h,record.matrix)}
}

function orient(pixels,w,h,m){
 if(!m||Math.abs(m[1])<.000001&&Math.abs(m[2])<.000001)return pixels;
 const [a,b,c,d,e,f]=m,det=a*d-b*c;
 const tx=d/det,ty=-b*h/w/det;
 const result=new Uint8ClampedArray(w*h);
 for(let y=0;y<h;y++){
   const v=(y+.5)/h-f,u=.5/w-e;
   let X=(u*d-v*c)*w/det-.5,Y=(v*a-u*b)*h/det-.5;
   for(let x=0;x<w;x++,X+=tx,Y+=ty){
     const i=Math.floor(X),j=Math.floor(Y),q=j*w+i;
     if(i<0||j<0||i>=w-1||j>=h-1){result[y*w+x]=255;continue}
     const S=X-i,T=Y-j;
     result[y*w+x]=(1-T)*((1-S)*pixels[q]+S*pixels[q+1])+T*((1-S)*pixels[q+w]+S*pixels[q+w+1]);
   }
 }
 return result;
}
