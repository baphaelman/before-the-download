import {checked} from '../checked';
import {sha} from '../settings';
import {fetchIIIF} from '../print/iiif';

// Only a selected, previously measured archive range is accepted.
const prefix='https://mirrors.apple2.org.za/ftp.apple.asimov.net/documentation/hardware/io/cauzin_softstrip/Cauzin%20Softstrip%20';
const pdf={sampler:prefix+'Apple%20Sampler%20Library.pdf',magazine:prefix+'-%20Magazine%20Strips.pdf'};
export async function fetchVerified(info:any,signal:AbortSignal){
 return checked('scan:'+info.sha256,signal,job=>requestVerified(info,job))
}
async function requestVerified(info:any,signal:AbortSignal){
 if(info.iiif)return fetchIIIF(info.iiif,info.length,info.sha256,signal);
 const url=pdf[info.source as 'magazine'|'sampler'];
 if(!url||info.length<1||info.length>12000000)throw Error('Unknown page');
 const end=info.offset+info.length-1;
 const res=await fetch(url,{headers:{Range:'bytes='+info.offset+'-'+end},referrerPolicy:'no-referrer',credentials:'omit',redirect:'error',signal});
 if(res.status!==206||(res.headers.has('content-length')&&Number(res.headers.get('content-length'))!==info.length)){
  await res.body?.cancel();throw Error('The archive did not return the requested page.')
 }
 const body=new Uint8Array(await res.arrayBuffer());
 if(body.length!==info.length||await sha(body)!==info.sha256)throw Error('This is a different scan. Check the source before using it.');
 return body
}
