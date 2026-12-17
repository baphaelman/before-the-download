// Read only the named entries in the verified Floppy ROM 5 transfer.
// Nothing is uploaded, persisted, or extracted onto the visitor's disk.
const archiveHash='d280ba2a3ea0d9e27dc6b9adcbabd30a1416148fa0006f07993bf5cc7131f57d';
const archiveSize=11089332;
export async function digest(bytes){
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function readFloppyFiles(file,side,signal){
 const match=side===1?/^Disk\/(DRESS[123]\.wav|dress[3456]\.txt)$/:side===2?/^Disk\/LETTER[23]\.wav$/:null;
 if(!match)throw Error('Choose record side 1 or 2.');
 const check=ok=>{if(!ok)throw Error('Choose the original Floppy ROM 5 ZIP from the Internet Archive.')};
 signal?.throwIfAborted();
 check(file?.size===archiveSize);
 const bytes=await file.arrayBuffer();
 check(await digest(bytes)===archiveHash);
 const dir=new DataView(bytes),word=i=>dir.getUint16(i,true),long=i=>dir.getUint32(i,true);
 const end=bytes.byteLength-22,files={};
 check(long(end)===0x06054b50);
 // The local headers do not give the correct lengths. Use the central directory.
 for(let j=long(end+16);j<end;j+=46+word(j+28)+word(j+30)+word(j+32)){
  signal?.throwIfAborted();
  const record=long(j+42);
  check(long(j)===0x02014b50&&long(record)===0x04034b50);
  const name=new TextDecoder().decode(bytes.slice(j+46,j+46+word(j+28)));
  if(!match.test(name))continue;
  const at=record+30+word(record+26)+word(record+28),method=word(record+8);
  check((method===0||method===8)&&at+long(j+20)<=end);
  const blob=new Blob([bytes.slice(at,at+long(j+20))]);
  const raw=method===8?blob.stream().pipeThrough(new DecompressionStream('deflate-raw')):blob.stream();
  const payload=await new Response(raw).arrayBuffer();
  check(payload.byteLength===long(j+24));
  files[name.slice(5,-4)]=new Uint8Array(payload)
 }
 check(Object.keys(files).length===(side===1?7:2));
 return files
}
