// Pass paths.json from the chosen release. Unknown and personal UI states
// deliberately have no share link. Existing hash links still belong to the app.
export function addressBook(paths) {
 const byKey=new Map(),byURL=new Map();
 for(const {route,path} of paths){
  if(!/^\/(?:[a-z0-9-]+\/)*$/.test(path)||byURL.has(path)||byKey.has(route))throw Error('Invalid or duplicate path');
  byURL.set(path,route);byKey.set(route,path)
 }
 const routeFor=pathname=>byURL.get(pathname.endsWith('/')?pathname:pathname+'/');
 const pathFor=key=>byKey.get(key.replace(/^#/,''));
 return {routeFor,pathFor}
}
