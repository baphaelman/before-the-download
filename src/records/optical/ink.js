import {alphabet, lines, tables} from './grid.js';

function check(ok){
  if(!ok)throw Error('Unable to read all the characters on the dress pages.');
}
function unit(features){
  const length=Math.hypot(...features);
  check(length>0);
  for(let i=0;i<features.length;i++)features[i]/=length;
  return features;
}
// Represent a symbol by the amount of ink in a 6 by 8 grid.
function glyph(pixel,cx,cy,size){
  const values=new Float32Array(48);
  for(let i=0;i<48;i++){
    let value=0;
    const ox=cx+(i%6-3)*size,oy=cy+(Math.floor(i/6)-4)*size;
    for(let y=oy;y<oy+size;y++)for(let x=ox;x<ox+size;x++)value+=Math.max(0,140-pixel(x,y));
    values[i]=value;
  }
  return unit(values);
}
function nearest(glyph,examples){
  let best=-1,choice;
  for(const [key,reference] of examples){
    let dot=0;
    for(let i=0;i<48;i++)dot+=glyph[i]*reference[i];
    if(dot>best){best=dot;choice=key}
  }
  return choice;
}
// Only decode one page at a time. A narrow canvas reads one physical
// line at a time rather than keeping a second full-page RGBA buffer.
function strip(photo,channel){
  const canvas=document.createElement('canvas');
  canvas.width=photo.width;canvas.height=96;
  const pen=canvas.getContext('2d',{willReadFrequently:true});
  const w=photo.width;
  return y=>{
    pen.drawImage(photo,0,y-48,w,96,0,0,w,96);
    const rgba=pen.getImageData(0,0,w,96).data;
    return (x,dy)=>rgba[4*((dy+48)*w+x)+channel];
  };
}
function textCell(pixel,cx){
  let mass=0;
  for(let x=cx-18;x<cx+18;x++)for(let y=-32;y<32;y++)mass+=Math.max(0,135-pixel(x,y));
  if(mass<=10000)return null;
  const hist=new Int16Array(66);
  let left=23,right=-23;
  for(let x=cx-23;x<cx+23;x++){
    let count=0;
    for(let y=-33;y<33;y++)if(pixel(x,y)<110){count++;hist[y+33]++}
    if(count>2){left=Math.min(left,x-cx);right=Math.max(right,x-cx)}
  }
  const top=hist.findIndex(v=>v>2),bottom=hist.findLastIndex(v=>v>2);
  check(left<=right&&top>=0);
  // Preserve vertical position for dots, quotation marks and other small signs.
  const x=cx+Math.floor((left+right+1)/2),y=bottom-top<33?0:Math.floor((top+bottom+1)/2)-33;
  return glyph(pixel,x,y,8);
}
export function sampleText(photo,page){
  // A bright green streak crosses a column on p. 79. Red still carries ink.
  const read=strip(photo,page===79?0:1);
  const group=page===79?lines.slice(0,127):lines.slice(127);
  const cells=[];
  for(const [x,y,pitch] of group){
    const pixel=read(y);
    for(let i=0;i<38;i++){
      const q=x+pitch*i;
      const center=q%2===0.5?Math.floor(q):Math.round(q);
      cells.push(textCell(pixel,center));
    }
  }
  return cells;
}
export function transcribe(cells){
  const examples=[];
  for(const [letter,positions] of Object.entries(alphabet)){
    for(const position of positions){
      check(cells[position]);
      examples.push([letter,cells[position]]);
    }
  }
  const text=cells.map(cell=>cell?nearest(cell,examples):' ').join('');
  return text.match(/.{38}/g);
}

// In the smaller type on p. 81, separate the characters in each row
// using vertical ink projections. Split pairs joined by a speck of ink.
function boxes(pixel,x0){
  const parts=[];
  let start=x0;
  for(let x=x0;x<=x0+1100;x++){
    let count=0;
    if(x<x0+1100)for(let y=-26;y<26;y++)if(pixel(x,y)<110)count++;
    if(count>1)continue;
    if(x-start>=47)parts.push([start,(start+x)>>1],[(start+x+1)>>1,x]);
    else if(x-start>=10)parts.push([start,x]);
    start=x+1;
  }
  return parts;
}
export function samplePatterns(photo,sizes){
  const read=strip(photo,1);
  const refs=Array.from({length:16},()=>new Float32Array(48));
  const sets=tables.map(([left,centers],group)=>{
    const cells=[];
    centers.forEach((y,row)=>{
      const pixel=read(y),parts=boxes(pixel,left);
      check(parts.length===5+2*Math.min(8,sizes[group]-8*row));
      parts.forEach(([a,b],column)=>{
        if(column===4)return; // separator after address
        let top=26,bottom=-26;
        for(let dy=-26;dy<26;dy++){
          let count=0;
          for(let x=a;x<b;x++)if(pixel(x,dy)<110)count++;
          if(count>1){top=Math.min(top,dy);bottom=Math.max(bottom,dy)}
        }
        const cell=glyph(pixel,(a+b)>>1,(top+bottom+1)>>1,6);
        if(column<4){
          // Row addresses increase by eight and supply all 16 digit shapes.
          const ref=refs[((0x1000+8*row)>>(12-4*column))&15];
          for(let k=0;k<48;k++)ref[k]+=cell[k];
        }else cells.push(cell);
      });
    });
    return cells;
  });
  const examples=refs.map((ref,digit)=>[digit,unit(ref)]);
  return sets.map((cells,i)=>Uint8Array.from({length:sizes[i]},(_,k)=>
    nearest(cells[k*2],examples)*16+nearest(cells[k*2+1],examples)));
}
