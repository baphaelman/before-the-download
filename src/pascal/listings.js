// Only the four source fragments in the cataloged MacBinary TEXT file
// are accepted. The browser supplies the earlier Shell and its Toolbox
// calls. This is not a general Pascal loader or a Macintosh executable.
function check(ok,detail='Unexpected Pascal listing'){
 if(!ok)throw Error(detail)
}
export async function openListings(bytes,fingerprint){
 check(bytes instanceof Uint8Array&&bytes.length===11648,'Choose the recovered two-issue MacBinary file.');
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 check(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===fingerprint,
  'This file does not match the recovery from both issues.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 check(view.getUint32(65)===0x54455854&&view.getUint32(83)===11054);
 const source=new TextDecoder('macintosh').decode(bytes.subarray(128,128+view.getUint32(83)));
 return compile(source)
}

// A small set of Pascal expressions and statements. Each is interpreted
// against maps of variables, array indices and record fields only.
function compile(source){
 const pieces=source.replace(/\r/g,'\n').split(/^Listing \d+:[^\n]*\n/m);
 check(pieces.length===5);
 let tokens=[],at=0,budget=0;
 const is=s=>tokens[at]===s;
 function take(s){if(!is(s))return false;at++;return true}
 function next(s){
  check(at<tokens.length&&(!s||is(s)));
  return tokens[at++]
 }
 function name(){
  const id=next();check(/^[a-z]\w*$/.test(id));return id
 }
 function fragment(index,parse){
  const words=pieces[index].replace(/\{[^}]*\}/g,' ').match(/'[^']*'|\$\w+|\w+|:=|\.\.|\S/g);
  tokens=words.map(w=>w.startsWith("'")?w:w.toLowerCase());at=0;
  const result=parse();check(at===tokens.length);return result
 }
 function tick(){check(--budget>=0,'Listing operation limit reached')}
 const cell=(owner,key)=>({owner,key});
 function get(env,id){
  for(const frame of env)if(frame.has(id))return cell(frame,id);
  throw Error('Unknown Pascal variable')
 }
 const read=ref=>ref.owner.get(ref.key);
 const put=(ref,value)=>ref.owner.set(ref.key,value);
 function variable(id){
  const path=[];
  while(at<tokens.length){
   if(take('^'))continue; // Guest pointers alias the same allocated record.
   if(take('[')){path.push(expr());next(']')}
   else if(take('.')){const field=name();path.push(()=>field)}
   else break
  }
  return env=>{
   let ref=get(env,id);
   for(const key of path){
    const record=read(ref);
    check(record instanceof Map);
    ref=cell(record,key(env));
    if(!record.has(ref.key))put(ref,new Map())
   }
   return ref
  }
 }
 function call(id){
  const args=[];
  if(take('(')){
   do{args.push(expr())}while(take(','));
   next(')')
  }
  return env=>{
   tick();
   const fn=read(get(env,id));check(typeof fn==='function');
   return fn(...args.map(f=>f(env)))
  }
 }
 function atom(){
  if(take('(')){const f=expr();next(')');return f}
  if(take('-')){const f=atom();return env=>-f(env)}
  if(take('@')){const ref=variable(name());return env=>ref(env)}
  const word=next();
  if(word.startsWith("'"))return ()=>word.slice(1,-1);
  if(/^\d+$/.test(word))return ()=>Number(word);
  if(/^\$[a-f0-9]+$/.test(word))return ()=>parseInt(word.slice(1),16);
  if(is('('))return call(word);
  const ref=variable(word);
  return env=>read(ref(env))
 }
 function expr(){
  let left=atom();
  while(is('+')||is('-')||is('div')){
   const op=next(),a=left,b=atom();
   left=env=>op==='+'?a(env)+b(env):op==='-'?a(env)-b(env):Math.trunc(a(env)/b(env))
  }
  return left
 }
 function sequence(){
  const actions=[];
  while(at<tokens.length&&!is('end')){actions.push(statement());next(';')}
  return env=>{for(const f of actions)f(env)}
 }
 function statement(){
  if(take('begin')){const body=sequence();next('end');return body}
  if(take('with')){
   const field=expr();next('do');const body=statement();
   return env=>body([field(env),...env])
  }
  if(take('for')){
   const id=name();next(':=');const lo=expr();next('to');const hi=expr();
   next('do');const body=statement();
   return env=>{
    const ref=get(env,id),end=hi(env);
    for(let i=lo(env);i<=end;i++){tick();put(ref,i);body(env)}
   }
  }
  if(take('case')){
   const choose=expr();next('of');const branch=new Map();
   while(!take('end')){
    const n=Number(next());next(':');
    branch.set(n,is(';')?()=>{}:statement());next(';')
   }
   return env=>branch.get(choose(env))?.(env)
  }
  const id=name();
  if(is('(')||is(';'))return call(id);
  const ref=variable(id);next(':=');const value=expr();
  return env=>put(ref(env),value(env))
 }
 function declarations(){
  const setup=[];
  while(!is('begin')&&at<tokens.length){
   if(take('procedure')){
    const id=name(),params=[];
    if(take('(')){
     do{params.push(name());next(':');name()}while(take(';'));
     next(')')
    }
    next(';');const init=declarations(),body=statement();next(';');
    setup.push(env=>env[0].set(id,(...args)=>{
     check(args.length===params.length);
     const frame=new Map(params.map((n,i)=>[n,args[i]]));
     const local=[frame,...env];init(local);body(local)
    }))
   }else if(take('const')){
    while(!is('var')&&!is('begin')&&!is('procedure')){
     const id=name();next('=');const value=expr();next(';');
     setup.push(env=>env[0].set(id,value(env)))
    }
   }else{
    next('var');
    while(!is('begin')&&!is('procedure')){
     const id=name();next(':');
     // All guest aggregates use the same map representation.
     while(!take(';'))next();
     setup.push(env=>env[0].set(id,new Map()))
    }
   }
  }
  return env=>{for(const init of setup)init(env)}
 }
 const routines=fragment(1,declarations);
 const setup=fragment(2,sequence);
 const dispatch=fragment(3,()=>{next('filemenu');next(':');const f=statement();next(';');return f});
 const main=fragment(4,()=>{const body=statement();next('.');return body});

 return function launch(){
  budget=40000;
  const title=[],menu=[],screen={title,menu};
  let x=0,y=0,playing=[],waiting=false;
  const nothing=()=>{};
  const run=new Map(Object.entries({
   true:true,finished:false,filemenu:1,item_no:0,menutopic:null,mywindow:1,
   newmenu:(_id,label)=>{screen.file=label;return menu},
   appendmenu:(list,label)=>list.push(label),insertmenu:nothing,
   setrect:(_r,left,top,right,bottom)=>{screen.width=right-left;screen.height=bottom-top},
   eraserect:nothing,invalrect:nothing,getwindowpic:nothing,killpicture:nothing,
   openpicture:nothing,closepicture:nothing,setwindowpic:nothing,
   stringwidth:s=>s.length*8,moveto:(a,b)=>{x=a;y=b},drawstring:text=>title.push({x,y,text}),
   initthings:nothing,setupthings:()=>setup([run]),setport:nothing,
   maineventloop:()=>{waiting=true},closethings:()=>{if(!waiting)run.set('finished',true)},
   newhandle:()=>new Map([['mode',null],['triplets',new Map()]]),
   hlock:nothing,hunlock:nothing,disposhandle:nothing,newptr:()=>new Map(),disposptr:nothing,
   swsynthptr:v=>v,ftsndrecptr:v=>v,pointer:v=>v,swmode:-1,ftmode:1,
   startsound:(buffer,_size,completion)=>{
    check(completion===-1);
    if(buffer instanceof Map){
     check(buffer.get('mode')===-1);
     for(const t of buffer.get('triplets').values()){
      const count=t.get('count'),ticks=t.get('duration'),level=t.get('amplitude');
      if(!(count||ticks||level))break;
      check(count>0&&ticks>0&&level>0);
      playing.push({count,ticks,level})
     }
    }else{
     const tone=read(buffer);check(tone.get('mode')===1);
     const voice=tone.get('sndrec'),waves=[];
     for(let i=1;i<=4;i++){
      const rate=voice.get('sound'+i+'rate'),phase=voice.get('sound'+i+'phase');
      const address=voice.get('sound'+i+'wave');
      check(Number.isInteger(rate)&&Number.isInteger(phase)&&address.key===0);
      waves.push({rate,phase,shape:address.owner})
     }
     playing.push({ticks:voice.get('duration'),waves})
    }
   }
  }));
  routines([run]);main([run]);
  check(waiting&&title.length&&menu.length===4&&screen.width===492&&screen.height===300);
  return {...screen,select(item){
   check(waiting&&Number.isInteger(item)&&item>=1&&item<=menu.length);
   budget=40000;playing=[];run.set('item_no',item);dispatch([run]);
   if(run.get('finished')){waiting=false;run.get('closethings')()}
   return {sounds:playing,quit:!waiting}
  }}
 }
}
