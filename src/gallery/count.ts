// One count per page opened, so we know whether anyone comes and what they see.
// It sends the page's public address and title and, on arrival, the site that linked here.
// Our own code asks; no outside script runs, and no cookies go either way.
import {links} from './navigation';
export const counter='https://beforethedownload.goatcounter.com/count';
let last='',arrived=false;
export function countPage(route:string){
 // Only museum pages count. Saved shelves, searches and half-typed addresses fall back to their room.
 const [room,slug]=route.split('/');
 const path=(links.get(route)||links.get(room+'/'+slug)||links.get(room))?.path;
 if(!path||path===last||location.hostname!=='beforethedownload.org'||navigator.webdriver)return;
 last=path;
 const ask=new URLSearchParams({p:path,t:document.title});
 if(!arrived){
  arrived=true;
  try{const from=new URL(document.referrer);if(from.host!==location.host&&/^https?:$/.test(from.protocol))ask.set('r',from.origin)}catch{}
 }
 fetch(counter+'?'+ask,{mode:'no-cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}).catch(()=>{})
}
