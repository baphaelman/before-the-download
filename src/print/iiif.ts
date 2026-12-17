// The archive's IIIF service explicitly permits cross-origin image reads.
// Do not treat a thumbnail, alternate page rendering or redirect as equivalent.
export async function fetchIIIF(url:string,size:number,expected:string,signal:AbortSignal){
 if(!url.startsWith('https://iiif.archive.org/image/iiif/3/')||
    !Number.isSafeInteger(size)||size<1||size>12000000||!/^[0-9a-f]{64}$/.test(expected))
   throw Error('No verified scan for this printing.');
 const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(response.status!==200||response.headers.get('content-type')?.split(';')[0]!=='image/jpeg'||
    (response.headers.has('content-length')&&Number(response.headers.get('content-length'))!==size)){
  await response.body?.cancel();
  throw Error('The archive did not return the expected JPEG.');
 }
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength!==size)throw Error('Incomplete page image.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==expected)throw Error('This scan differs from the measured page.');
 return new Uint8Array(bytes)
}
