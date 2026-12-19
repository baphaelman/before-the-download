// Browser services for the Macintosh environment: a canvas for the
// one-bit screen and a font provider. Apple's bitmap fonts are not part
// of this site, so text is drawn with a browser font and reduced to
// black and white pixels. Its shapes and widths are approximate.
import {SCREEN} from './toolbox.js';

// Mac Roman, the character set of the original text resources.
export const MAC_ROMAN='ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄¤‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
export const fromMac=s=>s.replace(/[\x80-\xff]/g,c=>MAC_ROMAN[c.charCodeAt(0)-128]);
export const toMac=s=>Array.from(s.replace(/\r?\n/g,'\r'),c=>{
 const n=c.charCodeAt(0);
 if(n<128)return n;
 const i=MAC_ROMAN.indexOf(c);return i<0?63:128+i
});

const families={0:'700 {s}px Chicago, Charcoal, "Helvetica Neue", Arial, sans-serif',1:'{w} {s}px Geneva, Verdana, Arial, sans-serif',
 2:'{w} {s}px "New York", Georgia, serif',3:'{w} {s}px Geneva, Verdana, Arial, sans-serif',4:'{w} {s}px Monaco, Menlo, monospace'};
// cells: draw each character at a whole-pixel advance, as a bitmap font
// does, so the same characters always give the same pixels (hex dumps,
// columns of times). Used by the newer players; older ones keep the
// whole-string rendering they were checked with.
export function browserFont({cells=false,threshold=96}={}){
 const c=document.createElement('canvas');c.width=1200;c.height=64;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 const cache=new Map();
 const css=(font,size,face)=>{
  const base=families[font]||families[1];
  return (face&2?'italic ':'')+base.replace('{s}',String(size)).replace('{w}',face&1?'700':'400')
 };
 function metrics(font,size){
  return {ascent:Math.round(size*.92)+(size>=12?1:0),descent:Math.ceil(size/4),widMax:size,leading:size>=12?0:1}
 }
 function render(text,font,size,face){
  const key=font+'/'+size+'/'+face+'/'+text;
  const hit=cache.get(key);if(hit)return hit;
  ctx.font=css(font,size,face);
  // Chicago's command-key, check and diamond characters, for the newer players.
  const shown=cells?fromMac(text).replace(/[\x11-\x13]/g,c=>'⌘✓◆'[c.charCodeAt(0)-17]):fromMac(text),bold=face&1&&font!==0?1:0;
  let advance,xs=null;
  if(cells){
   xs=[];advance=0;
   for(const ch of shown){xs.push(advance);advance+=Math.max(1,Math.round(ctx.measureText(ch).width))+bold}
  }else advance=Math.round(ctx.measureText(shown).width)+bold;
  const m=metrics(font,size),h=m.ascent+m.descent,w=Math.min(c.width,Math.max(1,advance+2));
  ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';
  if(xs)[...shown].forEach((ch,i)=>ctx.fillText(ch,xs[i],m.ascent));else ctx.fillText(shown,0,m.ascent);
  const px=ctx.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++)mask[i]=px[i*4+3]>threshold?1:0;
  if(face&4)for(let x=0;x<advance;x++)mask[(m.ascent+1)*w+x]=1;
  const out={w,h,ascent:m.ascent,left:0,advance,mask};
  if(cache.size>600)cache.clear();
  cache.set(key,out);return out
 }
 return {render,metrics}
}
// Paint the guest screen buffer into a canvas, only when it changed.
export function screenPainter(canvas){
 canvas.width=SCREEN.width;canvas.height=SCREEN.height;
 const ctx=canvas.getContext('2d',{alpha:false});
 const image=ctx.createImageData(SCREEN.width,SCREEN.height),px=new Uint32Array(image.data.buffer);
 const ink=0xff000000|0x1a1a1a,paper=0xffffffff;
 return mac=>{
  const ram=mac.ram;let i=0;
  for(let y=0;y<SCREEN.height;y++){
   const row=SCREEN.base+y*SCREEN.row;
   for(let b=0;b<SCREEN.row;b++){
    const v=ram[row+b];
    for(let k=128;k;k>>=1)px[i++]=v&k?ink:paper
   }
  }
  ctx.putImageData(image,0,0);mac.qd.dirty=false
 }
}
