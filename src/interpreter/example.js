// A newly written, redistributable Applesoft file for offline testing.
// This is an original program in the old file format, not a historical scan.
export function pennantExample() {
  const HOME=0x97, PRINT=0xba, INPUT=0x84, IF=0xad, THEN=0xc4;
  const FOR=0x81, EQ=0xd0, TO=0xc1, NEXT=0x82, LEN=0xe3, MID=0xea;
  const SPC=0xc3, GET=0xbe, GOTO=0xab, END=0x80, MORE=0xcf;
  const listing=[
    [10, HOME, ':', PRINT, '"PAPER PENNANTS"'],
    [20, PRINT, ':', INPUT, '"ONE WORD (UP TO 12 LETTERS)? ";W$'],
    [30, IF, LEN, '(W$)', MORE, '12', THEN, '20'],
    [40, IF, 'W$', EQ, '""', THEN, '20'],
    [50, PRINT, ':', FOR, 'I', EQ, '1', TO, LEN, '(W$)'],
    [60, PRINT, SPC, 'I);"> ";', MID, '(W$,I,1);" <"'],
    [70, NEXT, 'I'],
    [80, PRINT, ':', PRINT, '"ANY KEY TO PRINT ANOTHER."'],
    [90, GET, 'K$:', GOTO, '10'],
    [100, END]
  ];
  const data=[0,0];
  for (const [line,...parts] of listing) {
    const body=parts.flatMap(c=>typeof c==='number' ? [c] : [...c].map(ch=>ch.charCodeAt(0)));
    const next=2049+data.length-2+5+body.length;
    data.push(next&255,next>>8,line&255,line>>8,...body,0);
  }
  data.push(0,0);
  data[0]=(data.length-2)&255;
  data[1]=(data.length-2)>>8;
  return Uint8Array.from(data);
}
