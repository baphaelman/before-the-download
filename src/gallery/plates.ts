import {data} from '../settings';
import {refs} from '../print/sources';

export const plates:Record<string,string>=data.objects;
export const objectKey=(r:any)=>r.engine==='paperbyte'?'wumpus-cover':r.medium==='cassette'?r.id:r.medium==='flexi'?(r.engine==='dress'?'sep85':'sep86'):refs(r)[0]?.key;

export function preview(r:any,original=false){
 const output=data.outputs[r.id];
 if(!original&&output&&output.kind!=='notes'){
  const caption=output.kind==='paper'?'Sample printout':output.kind==='window'?'Player view':'Program screen';
  return {src:output.uri,caption,kind:output.kind}
 }
 const caption=r.medium==='cassette'?'Original tape':r.medium==='flexi'?'Flexi disc':'Printed page';
 return {src:plates[objectKey(r)],caption,kind:r.medium||'page'}
}
