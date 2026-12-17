import config from './layout.json';

// This optical sampler is deliberately limited to our own known, unscaled
// example image. The offline reader handles arbitrary historical paper.
export function decode(sample:(x:number,y:number)=>number) {
  const {rows,start,margin,row,step} = config;
  const raw = new Uint8Array(rows*2);
  for(let y=0;y<rows;y++){
    const bits:number[]=[];
    for(let b=0;b<18;b++){
      const px=margin+(5.5+2*b)*step, py=start+(y+.5)*row;
      const contrast=sample(px,py)-sample(px+step,py);
      if(Math.abs(contrast)<54)throw Error('Not enough contrast to read this row.');
      bits.push(contrast>0?1:0)
    }
    let odd=0,even=0;
    for(let k=0;k<16;k++){
      const v=bits[k+1];
      if(k%2)odd^=v;else even^=v;
      raw[y*2+(k>>3)]|=v<<(k%8)
    }
    if(odd!==bits[0]||even!==bits[17])throw Error('The row check failed.');
  }
  const end=5+raw[3]+raw[4]*256;
  if(end>raw.length||raw[12]!==1||raw[17]!==1)throw Error('Incomplete example.');
  let sum=0;
  for(const byte of raw.subarray(6,end))sum=(sum&255)+(sum>>8)+byte;
  if((((sum&255)+(sum>>8)+raw[5])&255)!==0)throw Error('The strip checksum failed.');
  let cursor=23;
  while(cursor<end&&raw[cursor]!==0&&raw[cursor]!==255)cursor++;
  const name=String.fromCharCode(...raw.slice(23,cursor));
  const payload=raw.slice(cursor+2+raw[cursor+1],end);
  if(name!=='STARCATCH'||payload.length!==config.bytes||payload.length!==raw[20]+256*raw[21]+65536*raw[22])throw Error('Unexpected file.');
  return payload;
}
export function readPage(image:HTMLImageElement){
  if(image.naturalWidth!==config.width||image.naturalHeight!==config.height)throw Error('The image hasn’t loaded yet.');
  const c=document.createElement('canvas');c.width=config.width;c.height=config.height;
  const context=c.getContext('2d')!;context.drawImage(image,0,0);
  const rgba=context.getImageData(0,0,c.width,c.height).data;
  return decode((x,y)=>rgba[(y*c.width+x)*4]);
}
