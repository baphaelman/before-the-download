export const repo='https://github.com/baphaelman/before-the-download';
export const data=(window as any).galleryCatalog;
export const entries=data.entries as any[];
export const local=data.local;
export const $=(id:string)=>document.getElementById(id)!;
// A visitor's own click on a player's start button (Read & run, Load & run,
// Read & play) plays the same opening as arriving from inside the site:
// the strips read one by one, or the tape turning. Scripted clicks don't.
export const readingStarted=(e?:Event)=>{if(e?.isTrusted)window.dispatchEvent(new Event('medium-read'))};
export const show=(id:string,vis:boolean)=>$(id).hidden=!vis;
export const set=(id:string,text:string)=>$(id).textContent=text;
export const escape=(t:string='')=>String(t).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
export const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function sha(b:Uint8Array){
 const d=await crypto.subtle.digest('SHA-256',b);
 return Array.from(new Uint8Array(d)).map(c=>c.toString(16).padStart(2,'0')).join('')
}
export function download(name:string,b:Uint8Array,type='application/octet-stream'){
 const url=URL.createObjectURL(new Blob([b],{type}));const a=document.createElement('a');
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
