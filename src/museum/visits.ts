// The shelf lives only in this browser. A visit records opening an entry,
// independent of any decision to request its scan. No timestamps or IDs for people.
export type CatalogState = {id:string,runs:boolean};
type Shelf = {stars?:string[],seen:string[],hearts:string[],notes:Record<string,string>,known:string[],playable:string[]};
type Changes = {added:string[],enabled:string[]};
type Store = Pick<Storage,'getItem'|'setItem'>;
const empty=():Shelf=>({seen:[],hearts:[],notes:{},known:[],playable:[]});

export function openShelf(key:string,catalog:CatalogState[],storage?:Store,session?:Store) {
 const ids=new Set(catalog.map(r=>r.id));
 const current=Array.from(ids),runs=catalog.filter(r=>r.runs).map(r=>r.id);
 let state=empty(),persistent=!!storage;
 const list=(xs:any)=>Array.isArray(xs)?Array.from(new Set<string>(xs.filter(s=>ids.has(s)))):[];
 function sync(){
  if(!persistent)return;
  try{
   const raw=storage!.getItem(key);
   if(!raw){state=empty();return}
   const v=JSON.parse(raw);
   const notes=Object.fromEntries(current.filter(id=>typeof v?.notes?.[id]==='string').map(id=>[id,v.notes[id].slice(0,600)]));
   state={stars:Array.isArray(v?.stars)?list(v.stars):undefined,seen:list(v?.seen),hearts:list(v?.hearts),notes,known:list(v?.known),playable:list(v?.playable)}
  }catch{persistent=false}
 }
 function save(){
  if(!persistent)return;
  try{storage!.setItem(key,JSON.stringify(state))}catch{persistent=false}
 }
 sync();
 const changed:Changes={added:[],enabled:[]};
 if(state.known.length){
  const previous=new Set(state.known),worked=new Set(state.playable);
  changed.added=current.filter(id=>!previous.has(id));
  changed.enabled=runs.filter(id=>previous.has(id)&&!worked.has(id));
  // Keep the comparison through refreshes in the same tab. A new visit
  // compares the last recorded edition with this one.
  try{
   const old=JSON.parse(session?.getItem(key)||'null');
   if(!changed.added.length&&!changed.enabled.length){
    changed.added=list(old?.added);changed.enabled=list(old?.enabled).filter(id=>runs.includes(id))
   }
  }catch{}
 }
 state.known=current;state.playable=runs;save();
 try{session?.setItem(key,JSON.stringify(changed))}catch{}
 function edit(id:string,fn:()=>void){
  if(!ids.has(id))return;
  sync();fn();save()
 }
 return {
  sync,changed,
  get persistent(){return persistent},
  get seen(){return state.seen},
  get favorites(){return state.hearts},
  picks(initial:string[]){return state.stars??list(initial)},
  star(id:string,initial:string[]){edit(id,()=>{
   const current=state.stars??list(initial);
   state.stars=current.includes(id)?current.filter(s=>s!==id):[id,...current]
  })},
  addPicks(incoming:string[],initial:string[]){
   sync();state.stars=list([...incoming,...(state.stars??initial)]);save()
  },
  note:(id:string)=>state.notes[id]||'',
  mark(id:string){edit(id,()=>{state.seen=[id,...state.seen.filter(s=>s!==id)]})},
  toggle(id:string){edit(id,()=>{state.hearts=state.hearts.includes(id)?state.hearts.filter(s=>s!==id):[id,...state.hearts]})},
  write(id:string,note:string){edit(id,()=>{
   const value=note.trim().slice(0,600);
   if(value)state.notes[id]=value;else delete state.notes[id]
  })}
 }
}
export function browserStore(key:'localStorage'|'sessionStorage'){
 try{return window[key]}catch{return undefined}
}
