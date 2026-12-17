// Restricted Apple Integer BASIC encoder for syntax on pp. 79–80.
// Test against the complete output of the original Apple II tokenizer.
// No text, line numbers or program tokens are supplied by the gallery.
const tokens={
  '+':0x12,'*':0x14,'#':0x17,'>=':0x18,'>':0x19,'<':0x1c,OR:0x1e,
  PEEK:0x2e,'$':0x40,CALL:0x4d,DIM:0x4e,TAB:0x50,END:0x51,FOR:0x55,
  TO:0x57,NEXT:0x59,RETURN:0x5b,GOSUB:0x5c,GOTO:0x5f,IF:0x60,
  POKE:0x64,VTAB:0x6f,')':0x72,':':3
};
const high=text=>Array.from(text,c=>128|c.charCodeAt(0));
function line(text){
  const match=/^(\d+) (.+)$/.exec(text);
  if(!match)throw Error('Missing line number in the dress program.');
  const n=Number(match[1]),data=[0,n&255,n>>8],src=match[2];
  if(src.startsWith('REM')){
    // LIST adds a space after a token when displaying its name.
    data.push(0x5d,...high(src.slice(3).replace(/^ /,'')));
  }else{
    const parts=src.match(/"[^"]*"|[A-Z][A-Z0-9]*|\d+|>=|\S/g);
    let statement='';
    for(let i=0;i<parts.length;i++){
      const part=parts[i],prev=parts[i-1],next=parts[i+1],after=parts[i+2];
      if(!statement)statement=part;
      if(part===':')statement='';
      if(part.startsWith('"')){data.push(0x28,...high(part.slice(1,-1)),0x29);continue}
      if(/^\d/.test(part)){
        const value=Number(part);
        data.push(part.charCodeAt(0)|128,value&255,value>>8);
        continue;
      }
      let code=tokens[part];
      switch(part){
        case '=':code=statement==='IF'?0x16:statement==='FOR'?0x56:prev==='$'?0x70:0x71;break;
        case '-':code=['CALL','POKE','('].includes(prev)?0x36:0x13;break;
        case 'THEN':code=/^\d/.test(next)?0x24:0x25;break;
        case 'INPUT':code=next?.startsWith('"')?0x53:0x52;break;
        case 'PRINT':code=!next||next===':'?0x63:0x61;break;
        case '(':code=statement==='DIM'?(prev==='$'?0x22:0x34):prev==='$'?0x2a:prev==='PEEK'?0x3f:0x2d;break;
        case ',':
          if(statement==='POKE')code=0x65;
          else if(statement==='INPUT')code=after==='$'?0x26:0x27;
          else if(statement==='DIM')code=after==='$'?0x43:0x44;
          else code=0x23;
          break;
        case ';':code=next&&next!==':'?0x45:0x47;break;
      }
      if(code!==undefined)data.push(code);
      else if(/^[A-Z]/.test(part))data.push(...high(part));
      else throw Error('Unrecognized symbol in the dress program.');
    }
  }
  data.push(1);
  if(data.length>255)throw Error('Line in the dress program is too long.');
  data[0]=data.length;
  return data;
}

export function tokenize(rows){
  const lines=[];
  // The first five cells hold a right-aligned line number. Wrapped strings
  // continue after the sixth cell, with all intervening blanks significant.
  for(const row of rows){
    if(row.slice(0,5).trim()){
      lines.push(row.trimStart());
    }else{
      const i=lines.length-1;
      if(lines[i].split('"').length%2===1)lines[i]=lines[i].trimEnd()+' ';
      lines[i]+=row.slice(6);
    }
  }
  return Uint8Array.from(lines.flatMap(s=>line(s.trimEnd())));
}
