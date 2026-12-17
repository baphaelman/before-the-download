import {checked} from '../checked';
import {diskURL} from '../tape/read.js';
import type {Parts} from './computer';

// Fixed ranges only. This module is called on a launch, never by a gallery
// photograph, background preview, or a visitor opening a shared URL.
const rom='https://mirrors.apple2.org.za/ftp.apple.asimov.net/emulators/rom_images/';
const resources = {
  system:[rom+'apple.rom',12288,'378ba00c86a64cca49cedaca7de8d5d351983ebc295d9d11e0752febfc346249'],
  controller:[rom+'Apple%20Disk%20II%2016%20Sector%20Interface%20Card%20ROM%20P5%20-%20341-0027.bin-with-D4-D7%20data%20bits%20swapped.bin',
    256,'de1e3e035878bab43d0af8fe38f5839c527e9548647036598ee6fe7ec74d2a7d'],
  boot:[diskURL,12288,'1b7443ac1cbddeeab814093397097d6e0b7caf47ef9edb1babbad3c9b006b390']
} as const;

export async function readSystem(signal:AbortSignal,offline?:Parts):Promise<Parts>{
  async function read(name:keyof Parts){
  if(offline)return request(name,signal);
  return checked('apple:'+resources[name][2],signal,job=>request(name,job))
 }
 async function request(name:keyof Parts,signal:AbortSignal){
    const [url,size,digest]=resources[name];
    let bytes=offline?.[name];
    if(!offline){
      const range=name==='boot';
      const res=await fetch(url,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        cache:'no-store',headers:range?{Range:'bytes=0-'+(size-1)}:{}});
      if(res.status!==(range?206:200)||Number(res.headers.get('content-length')??size)!==size){
        await res.body?.cancel();throw Error('Unexpected system file.');
      }
      bytes=new Uint8Array(await res.arrayBuffer())
    }
    if(bytes?.length!==size)throw Error('Incomplete system file.');
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    if(Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')!==digest)
      throw Error('System fingerprint mismatch.');
    return bytes
  }
  const [system,controller,boot]=await Promise.all([read('system'),read('controller'),read('boot')]);
  return {system,controller,boot}
}
