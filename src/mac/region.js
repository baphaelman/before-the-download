// QuickDraw regions. A region is a bounding box plus, when it is not a
// plain rectangle, one byte per pixel inside the box. Conversion to and
// from the Macintosh inversion-point format keeps guest memory in the
// format the original program and its resources use.
export class Rgn {
 constructor(t=0,l=0,b=0,r=0,mask=null){
  if(b<=t||r<=l){t=l=b=r=0;mask=null}
  this.t=t;this.l=l;this.b=b;this.r=r;this.mask=mask
 }
 static rect(t,l,b,r){return new Rgn(t,l,b,r)}
 get w(){return this.r-this.l}
 get h(){return this.b-this.t}
 get empty(){return this.b<=this.t}
 get isRect(){return !this.mask}
 has(y,x){
  if(y<this.t||y>=this.b||x<this.l||x>=this.r)return false;
  return !this.mask||this.mask[(y-this.t)*this.w+x-this.l]===1
 }
 // Spans [x0,x1) of row y.
 spans(y,out=[]){
  out.length=0;
  if(y<this.t||y>=this.b)return out;
  if(!this.mask){out.push(this.l,this.r);return out}
  const w=this.w,base=(y-this.t)*w;
  for(let x=0;x<w;){
   while(x<w&&!this.mask[base+x])x++;
   if(x>=w)break;
   const s=x;while(x<w&&this.mask[base+x])x++;
   out.push(this.l+s,this.l+x)
  }
  return out
 }
 full(){
  if(this.mask)return this;
  const m=new Uint8Array(this.w*this.h).fill(1);
  return new Rgn(this.t,this.l,this.b,this.r,m)
 }
 // Shrink to the occupied box and drop the mask when it is a rectangle.
 normal(){
  if(!this.mask||this.empty)return this;
  const w=this.w;let t=this.b,b=this.t,l=this.r,r=this.l,count=0;
  for(let y=0;y<this.h;y++)for(let x=0;x<w;x++)if(this.mask[y*w+x]){
   count++;const Y=y+this.t,X=x+this.l;
   if(Y<t)t=Y;if(Y>=b)b=Y+1;if(X<l)l=X;if(X>=r)r=X+1
  }
  if(!count)return new Rgn();
  if(count===(b-t)*(r-l))return new Rgn(t,l,b,r);
  const m=new Uint8Array((b-t)*(r-l));
  for(let y=t;y<b;y++)for(let x=l;x<r;x++)m[(y-t)*(r-l)+x-l]=this.mask[(y-this.t)*w+x-this.l];
  return new Rgn(t,l,b,r,m)
 }
 static combine(a,c,op){
  if(op==='and'){
   const t=Math.max(a.t,c.t),l=Math.max(a.l,c.l),b=Math.min(a.b,c.b),r=Math.min(a.r,c.r);
   if(b<=t||r<=l)return new Rgn();
   if(!a.mask&&!c.mask)return new Rgn(t,l,b,r)
   return Rgn.pixels(t,l,b,r,(y,x)=>a.has(y,x)&&c.has(y,x))
  }
  if(a.empty)return op==='diff'?new Rgn():c.copy();
  if(c.empty)return a.copy();
  if(op==='diff'){
   if(!a.mask&&!c.mask&&c.t<=a.t&&c.b>=a.b&&c.l<=a.l&&c.r>=a.r)return new Rgn();
   return Rgn.pixels(a.t,a.l,a.b,a.r,(y,x)=>a.has(y,x)&&!c.has(y,x))
  }
  const t=Math.min(a.t,c.t),l=Math.min(a.l,c.l),b=Math.max(a.b,c.b),r=Math.max(a.r,c.r);
  return Rgn.pixels(t,l,b,r,op==='or'?(y,x)=>a.has(y,x)||c.has(y,x):(y,x)=>a.has(y,x)!==c.has(y,x))
 }
 static pixels(t,l,b,r,test){
  const w=r-l,m=new Uint8Array(w*(b-t));
  for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(test(y,x))m[(y-t)*w+x-l]=1;
  return new Rgn(t,l,b,r,m).normal()
 }
 copy(){return new Rgn(this.t,this.l,this.b,this.r,this.mask&&this.mask.slice())}
 offset(dv,dh){return new Rgn(this.t+dv,this.l+dh,this.b+dv,this.r+dh,this.mask)}
 // InsetRgn: positive values shrink, negative values grow.
 inset(dv,dh){
  if(!this.mask)return new Rgn(this.t+dv,this.l+dh,this.b-dv,this.r-dh);
  if(!dv&&!dh)return this.copy();
  const grow=dv<0||dh<0,ax=Math.abs(dh),ay=Math.abs(dv);
  if(grow){
   const t=this.t-ay,l=this.l-ax,b=this.b+ay,r=this.r+ax;
   return Rgn.pixels(t,l,b,r,(y,x)=>{
    for(let j=-ay;j<=ay;j++)for(let i=-ax;i<=ax;i++)if(this.has(y+j,x+i))return true;
    return false
   })
  }
  return Rgn.pixels(this.t,this.l,this.b,this.r,(y,x)=>{
   for(let j=-ay;j<=ay;j++)for(let i=-ax;i<=ax;i++)if(!this.has(y+j,x+i))return false;
   return true
  })
 }
 // Macintosh region bytes: rgnSize, rgnBBox, then inversion points.
 static decode(view,p){
  const size=view.getUint16(p),t=view.getInt16(p+2),l=view.getInt16(p+4),b=view.getInt16(p+6),r=view.getInt16(p+8);
  if(size<=10)return new Rgn(t,l,b,r);
  const w=r-l,h=b-t;
  if(w<=0||h<=0)return new Rgn();
  const m=new Uint8Array(w*h),row=new Uint8Array(w);
  let q=p+10,y=t;
  while(q<p+size){
   const line=view.getInt16(q);q+=2;
   if(line===0x7fff)break;
   for(;y<line&&y<b;y++)if(y>=t)m.set(row,(y-t)*w);
   const points=[];
   for(;;){const x=view.getInt16(q);q+=2;if(x===0x7fff)break;points.push(x)}
   for(let i=0;i+1<points.length;i+=2)for(let x=Math.max(l,points[i]);x<Math.min(r,points[i+1]);x++)row[x-l]^=1
  }
  for(;y<b;y++)m.set(row,(y-t)*w);
  return new Rgn(t,l,b,r,m).normal()
 }
 encode(){
  const out=[];
  const word=v=>out.push((v>>8)&255,v&255);
  word(0);word(this.t);word(this.l);word(this.b);word(this.r);
  if(this.mask){
   const w=this.w;let prev=new Uint8Array(w);
   for(let y=this.t;y<=this.b;y++){
    const cur=y<this.b?this.mask.subarray((y-this.t)*w,(y-this.t+1)*w):new Uint8Array(w);
    const points=[];let state=0;
    for(let x=0;x<=w;x++){
     const d=x<w?cur[x]^prev[x]:0;
     if(d!==state){points.push(this.l+x);state=d}
    }
    if(points.length){word(y);for(const x of points)word(x);word(0x7fff)}
    prev=cur
   }
   word(0x7fff)
  }
  out[0]=(out.length>>8)&255;out[1]=out.length&255;
  return Uint8Array.from(out)
 }
}
// Shapes as regions, in the same pixel coverage QuickDraw uses for
// rectangles. Ovals and rounded corners follow the inscribed ellipse.
export function ovalRgn(t,l,b,r){
 const w=r-l,h=b-t;
 if(w<=0||h<=0)return new Rgn();
 return roundRgn(t,l,b,r,w,h)
}
export function roundRgn(t,l,b,r,ow,oh){
 const w=r-l,h=b-t;
 if(w<=0||h<=0)return new Rgn();
 ow=Math.min(Math.max(ow,0),w);oh=Math.min(Math.max(oh,0),h);
 if(ow<2||oh<2)return new Rgn(t,l,b,r);
 const m=new Uint8Array(w*h),rx=ow/2,ry=oh/2;
 for(let y=0;y<h;y++){
  let inset=0;
  const cy=y+.5<ry?ry-(y+.5):y+.5>h-ry?(y+.5)-(h-ry):-1;
  if(cy>=0){const k=1-(cy*cy)/(ry*ry);inset=Math.round(rx-rx*Math.sqrt(Math.max(0,k)))}
  for(let x=inset;x<w-inset;x++)m[y*w+x]=1
 }
 return new Rgn(t,l,b,r,m).normal()
}
// Even-odd polygon fill sampled at pixel centres.
export function polyRgn(points){
 if(points.length<3)return new Rgn();
 let t=Infinity,l=Infinity,b=-Infinity,r=-Infinity;
 for(const [x,y] of points){t=Math.min(t,y);b=Math.max(b,y);l=Math.min(l,x);r=Math.max(r,x)}
 const n=points.length;
 return Rgn.pixels(t,l,b,r,(y,x)=>{
  const px=x+.5,py=y+.5;let inside=false;
  for(let i=0,j=n-1;i<n;j=i++){
   const [xi,yi]=points[i],[xj,yj]=points[j];
   if((yi>py)!==(yj>py)&&px<(xj-xi)*(py-yi)/(yj-yi)+xi)inside=!inside
  }
  return inside
 })
}
