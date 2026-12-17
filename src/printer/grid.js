// The first and last rows of the example on Apple Sampler Library p. 60.
// This is the 60-character input. The recovered program supplies the design.
export const loveMessage='**CAUZIN-SYSTEMS**COMPUTER-READABLE-PRINT***CAUZIN-SYSTEMS**';

// A printer advances one column even for a space. Position each mark by
// its cell so font substitution and kerning can never move its neighbors.
export function drawGrid(ctx,lines,margin=32,screen=false) {
  const {width,height}=ctx.canvas;
  const cols=Math.max(...lines.map(row=>row.length));
  const pitch=screen ? .8 : .6;
  const dy=Math.min((width-2*margin)/(cols*pitch),(height-2*margin)/lines.length);
  const dx=dy*pitch;
  const left=(width-cols*dx)/2,top=(height-lines.length*dy)/2;
  ctx.fillStyle=screen?'black':'#fffbed';
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle=screen?'#eff6eb':'#152040';
  ctx.font='bold '+dy+'px "Courier", "Courier New", monospace';
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  lines.forEach((line,y)=>{
    for(let x=0;x<line.length;x++){
      if(line[x]!==' ')ctx.fillText(line[x],left+(x+.5)*dx,top+(y+.5)*dy,dx);
    }
  });
}
