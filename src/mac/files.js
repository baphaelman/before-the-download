// Exact editions accepted by the newer Macintosh players. Each program
// opens only when its resource fork matches a recorded SHA-256.
export const EDITIONS={
 'mad-menus':{
  // The printed October 1986 edition: MacBinary header and Finder bytes
  // as printed, program content as the three period CD copies hold it.
  forks:['592d76f8233a8b66c508510bde1704a22958e1f803591103a687111a0ed6860f'],
  name:'Mad Menus'
 },
 stuntcopter:{
  // StuntCopter 1.2 as preserved on the Macintosh Repository disk.
  forks:['77819d6b56d1b6e5ffb01ac9575e73c381864baf73c289ad7da41ebb6bf1e91c'],
  name:'StuntCopter 1.2'
 },
 // Nibble Mac, May/June 1986: the printed editions, read from the strips.
 solitaire:{forks:['ff0a81038386d5b18921fe06a0cf97ecb781f26de1e15ec6f74b74ce5ba2637a'],name:'Solitaire 1.0'},
 'world-clock':{forks:['167926ecee31edf164883f65ba5b2639e079b33dfdbc253de4d2a2b79448e6bd'],name:'World Clock'},
 push:{forks:['e5fef51578a1e2934074b7ff53e22eeca412b2d71186b7487be0c1f4201c52e3'],name:'Push'},
 explorer:{forks:['ec04464e1930f6d50a16b9c3932ee7bd9738229126cc813038a7a81647a1ff10'],name:'Explorer'}
};
const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
// Accept a MacBinary file or a bare resource fork.
export function resourceFork(bytes){
 const macBinary=bytes.length>128&&bytes[0]===0&&bytes[1]>0&&bytes[1]<64&&bytes[74]===0&&bytes[82]===0;
 if(!macBinary)return bytes;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const data=v.getUint32(83),rsrc=v.getUint32(87),at=128+((data+127)&~127);
 return bytes.slice(at,at+rsrc)
}
export async function verifiedFork(id,bytes){
 const fork=resourceFork(bytes);
 const digest=hex(await crypto.subtle.digest('SHA-256',fork));
 if(!EDITIONS[id].forks.includes(digest))throw Error('This is not the expected edition of '+EDITIONS[id].name+'.');
 return fork
}
