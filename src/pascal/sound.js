// Substitute for the synchronous StartSound calls recorded by the guest.
// Tick counts, waveform, phase resets and note order come from the listing.
const clock=1e6/44.93,sampleRate=44100;
function oscillator(event){
 if(event.count){
  const hz=783360/event.count;
  if(hz>=sampleRate/2)return {hz:[],sample:()=>0};
  const omega=2*Math.PI*hz/sampleRate;
  return {hz:[hz],sample:i=>{
   let y=0;
   // Limit the harmonics of the square wave to the audible passband.
   for(let k=1;k*hz<=17500;k+=2)y+=Math.sin(i*omega*k)/k;
   return y*4/Math.PI*event.level/25*.124
  }}
 }
 const active=event.waves.filter(w=>w.rate);
 const tables=active.map(w=>Uint8Array.from({length:256},(_,i)=>w.shape.get(i)));
 const n=Math.round(clock*event.ticks/60),wave=new Float32Array(n+1);
 for(let i=0;i<n;i++){
  for(let j=0;j<active.length;j++){
   const part=active[j],index=Math.floor((part.phase+i*part.rate)/65536)&255;
   wave[i]+=(tables[j][index]/127.5-1)*.095
  }
 }
 wave[n]=wave[n-1];
 return {hz: event.waves.slice(0,2).map(w=>w.rate*clock/16777216),sample:i=>{
  const x=i*n/(sampleRate*event.ticks/60),k=Math.floor(x);
  return wave[k]+(wave[k+1]-wave[k])*(x-k)
 }}
}

export function perform(sounds){
 const ticks=sounds.reduce((n,s)=>n+s.ticks,0);
 if(!Number.isInteger(ticks)||ticks<=0||ticks>3600)throw Error('Invalid sound length');
 const length=ticks*sampleRate/60;
 const pcm=new Float32Array(length),notes=[];
 let offset=0;
 for(const event of sounds){
  const {hz,sample}=oscillator(event),size=event.ticks*sampleRate/60;
  hz.forEach((frequency,i)=>{
   if(frequency>0)notes.push([offset/sampleRate,size/sampleRate,69+12*Math.log2(frequency/440),i+1])
  });
  for(let i=0;i<size;i++)pcm[offset+i]=sample(i)*Math.min(1,i/54,(size-i-1)/54);
  offset+=size
 }
 return {pcm,notes,seconds:ticks/60}
}

export function recording({pcm}){
 const buffer=new ArrayBuffer(44+2*pcm.length),d=new DataView(buffer);
 const tag=(at,s)=>Array.from(s,(c,i)=>d.setUint8(at+i,c.charCodeAt(0)));
 const u16=(i,n)=>d.setUint16(i,n,true),u32=(i,n)=>d.setUint32(i,n,true);
 tag(0,'RIFF');u32(4,buffer.byteLength-8);tag(8,'WAVEfmt ');
 u32(16,16);u16(20,1);u16(22,1);u32(24,sampleRate);u32(28,sampleRate*2);
 u16(32,2);u16(34,16);tag(36,'data');u32(40,2*pcm.length);
 for(let i=0;i<pcm.length;i++)d.setInt16(44+i*2,Math.round(32767*pcm[i]),true);
 return new Blob([buffer],{type:'audio/wav'})
}
