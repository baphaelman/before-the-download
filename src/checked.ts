// Short-lived, bounded cache for verified bytes. Never persist scans, user
// files or firmware. Sharing an in-flight fetch must not share an abort.
const cache=new Map<string,Uint8Array>();
const requests=new Map<string,{job:AbortController,promise:Promise<Uint8Array>,waiting:number}>();
const budget=36*1024*1024;
let total=0;
export async function checked(key:string,signal:AbortSignal,load:(signal:AbortSignal)=>Promise<Uint8Array>){
 signal?.throwIfAborted();
 const prior=cache.get(key);
 if(prior){cache.delete(key);cache.set(key,prior);return prior.slice()}
 let entry=requests.get(key);
 if(!entry||entry.job.signal.aborted){
  const job=new AbortController();
  const promise=load(job.signal).then(bytes=>{
   job.signal.throwIfAborted();
   while(cache.size&&total+bytes.length>budget){
    const id=cache.keys().next().value!;total-=cache.get(id)!.length;cache.delete(id)
   }
   if(bytes.length<=budget){cache.set(key,bytes);total+=bytes.length}
   return bytes
  }).finally(()=>{if(requests.get(key)?.job===job)requests.delete(key)});
  entry={job,promise,waiting:0};requests.set(key,entry)
 }
 entry.waiting++;
 let rejectAbort:()=>void=()=>{};
 const cancel=new Promise<never>((_,reject)=>{
  rejectAbort=()=>reject(signal.reason);
  signal?.addEventListener('abort',rejectAbort,{once:true})
 });
 try{return (await Promise.race([entry.promise,cancel])).slice()}
 finally{
  signal?.removeEventListener('abort',rejectAbort);
  if(--entry.waiting===0)entry.job.abort()
 }
}
