// PAPERBYTE. Each column is one frame. These are the measured centres on
// the four 2233px IIIF scans and the fingerprints of those scans. All program
// data comes from the page images fetched when the visitor starts the reader.
export const pages=[
 {size:1429251,sha:'b264fd0a23e5f1d3fd57c077f8b9484153acf6f026eaa890e44702f54be4db98',x:[102, 147, 192, 236, 281, 326, 371, 416, 460, 505, 550, 595, 640, 685, 730, 775, 820, 865, 910, 955, 1000, 1046, 1091, 1136, 1181, 1227, 1272, 1317, 1362, 1408, 1452, 1498, 1543, 1589, 1634, 1680, 1725, 1770, 1816, 1861]},
 {size:1431500,sha:'31bc2c7beea87d5b530eceecc53f680ea2a74954fd83e410129504597cacd0cd',x:[256, 302, 347, 393, 438, 484, 530, 575, 620, 666, 712, 757, 803, 848, 894, 939, 984, 1030, 1075, 1121, 1166, 1212, 1257, 1302, 1348, 1393, 1438, 1484, 1529, 1574, 1619, 1664, 1709, 1754, 1799, 1844, 1889, 1934, 1979, 2024]},
 {size:1443210,sha:'265eb3fd7a2ae8ab3bf7c4bb0a7291d81783b0d30fb0c008bff33d83acae2812',x:[130, 175, 220, 265, 310, 355, 400, 445, 490, 535, 580, 625, 670, 715, 760, 806, 851, 896, 942, 987, 1032, 1078, 1123, 1169, 1214, 1260, 1305, 1350, 1396, 1441, 1486, 1532, 1578, 1623, 1668, 1714, 1760, 1805, 1850, 1896]},
 {size:1354914,sha:'d1d4692eeac20a565da6299dbca203e4dd7cc59e7f949ba0eda6d2599d61d673',x:[232, 277, 322, 368, 413, 458, 504, 549, 594, 640, 685, 731, 776, 822, 866, 912, 958, 1002, 1048, 1093, 1138, 1184, 1228, 1274, 1319, 1364, 1410, 1455, 1500, 1545, 1590, 1634, 1680, 1724, 1770, 1814, 1859, 1904, 1947, 1990]},
];
const book='Super-Wumpus_Jack_Emmerichs_1978';
export const scanURL=i=>'https://iiif.archive.org/image/iiif/3/Super-Wumpus-Jack-Emmerichs-1978%2F'+book+'_jp2.zip%2F'+book+'_jp2%2F'+book+'_00'+(66+i)+'.jp2/full/2233,/0/default.jpg';

// Each narrow bar is a zero and each wide bar a one, high bit first.
// A frame starts with 96 hex, checksum, sequence number and payload length.
export function parseFrame(widths,sequence,cut){
 const byte=i=>{
  let v=0;
  for(let j=0;j<8;j++)v=v*2+Number(widths[i+j]>=cut);
  return v
 };
 for(let i=0;i<32&&i+32<widths.length;i++){
  if(byte(i)!==0x96||byte(i+16)!==sequence)continue;
  const n=byte(i+24),end=i+32+n*8;
  if(end>=widths.length||widths[end]>=cut||(sequence===159?n!==0:n<3||n>32))continue;
  const data=Uint8Array.from({length:n},(_,k)=>byte(i+32+8*k));
  if((byte(i+8)+sequence+n+data.reduce((a,b)=>a+b,0))%256===0)return data
 }
}
export function readColumn(data,x,sequence,stride=4){
 for(const dx of [0,-2,2,-4,4,-6,6,-8,8,-10,10]){
  for(const threshold of [128,100,152]){
   const bars=[];
   let width=0;
   // Majority across three neighbouring pixels rejects isolated specks.
   for(let p=(x+dx)*stride;p<data.length;p+=2233*stride){
    if((data[p-stride]<threshold)+(data[p]<threshold)+(data[p+stride]<threshold)>=2)width++;
    else if(width){if(width>=2)bars.push(width);width=0}
   }
   for(const cut of [7,8,6,9]){
    const payload=parseFrame(bars,sequence,cut);
    if(payload)return payload
   }
  }
 }
 throw Error('Could not read column '+(sequence%40+1)+' on page '+(65+Math.floor(sequence/40))+'.')
}
export function assemble(frames){
 const memory=new Uint8Array(3896);
 if(frames.length!==160||frames[159]?.length!==0)throw Error('Missing last frame.');
 let next=0;
 for(const frame of frames.slice(0,-1)){
  const address=frame[0]*256+frame[1];
  if(address!==next||frame.length<3)throw Error('Unexpected load address.');
  memory.set(frame.subarray(2),address);
  next+=frame.length-2
 }
 if(next!==memory.length)throw Error('Incomplete memory image.');
 return memory
}
