// The printer feeds the letters sideways along the roll. Rotate just the
// guest's printed marks. There is no replacement alphabet or host typesetting.
export function posterDots(text:string){
 const rows=text.replace(/\n+$/,'').split('\n');
 const height=rows.reduce((n,row)=>Math.max(n,row.length),0);
 const marks:[number,number][]=[];
 for(let i=0;i<rows.length;i++){
  for(let j=0;j<rows[i].length;j++)if(rows[i][j]!==' ')marks.push([i,height-1-j])
 }
 return {width:rows.length,height,marks}
}
