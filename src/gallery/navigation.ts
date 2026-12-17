import paths from '../../assets/brand/paths.json';
export const links=new Map(paths.map(p=>[p.route,p]));
const byPath=new Map(paths.map(p=>[p.path,p.route]));
const legacy:Record<string,string>={collection:'library','collection/all':'library','collection/play':'library','collection/favorites':'library/saved','collection/records':'library/discs','collection/sound':'library/listen','home/incider':'paper',help:'contribute','collection/latest':'library/latest',extras:'sources',game:'sources',pennants:'sources',finds:'stories','finds/bubbles':'air/bubbles','finds/stereo':'air/stereo','finds/flower':'cards/flower','finds/disk':'stories/readers'};
export function routeKey(){
 const raw=location.hash.slice(1);
 if(!raw)return byPath.get(location.pathname)||'home';
 if(Object.hasOwn(legacy,raw))return legacy[raw];
 return raw.replace(/^collection\//,'library/').replace(/^run\//,'item/').replace(/^help\//,'contribute/')
}
export const address=(key:string)=>links.get(key)?.path||'/#'+key;
export function markLinks(){
 for(const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')){
  const key=a.hash.slice(1);
  if(!key||key==='content')continue;
  a.dataset.dest=key;a.href=address(key)
 }
}
