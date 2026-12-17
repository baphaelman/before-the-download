// A calibration proves we can read a particular file. Running it also
// requires a separately checked interpreter path for that edition.
import locations from '../../catalog/locations.json';
import {lessonPage} from '../lessons/index';
import {calibration,basicImage} from '../sampler/index';
import {availableMagazine} from '../magazine/index';

type Entry = {id:string,player?:'text'|'graphics'|'printer'|'music'};
export const supports=(r:Entry)=>!!r.player;
export function readable(r:Entry){
 if(!supports(r))return false;
 const first=locations.records[r.id as keyof typeof locations.records]?.[0]?.key;
 if(!first)return false;
 const page=calibration(r.id)?.page??lessonPage(r.id);
 if(basicImage(r.id))return first==='basic-'+page;
 return first==='sampler-'+page||availableMagazine(r.id,first)
}
