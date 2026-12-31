// The cassette text archive uses CRLF. Only the line endings may differ
// from the bytes we recovered from the broadcast, disc or CD.
export const archive='https://raw.githubusercontent.com/robhagemans/basicode/master/';
export async function verifiedText(bytes,entry){
 if(bytes.length>entry.bytes*2)throw Error('Archive file changed.');
 const text=String.fromCharCode(...bytes).replaceAll('\r\n','\r');
 if(text.length!==entry.bytes)throw Error('Archive file changed.');
 const data=Uint8Array.from(text,c=>c.charCodeAt(0));
 const sha=await crypto.subtle.digest('SHA-256',data);
 const hex=Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('');
 if(hex!==entry.sha)throw Error('Archive file changed.');
 return text.replaceAll('\r','\n')
}
