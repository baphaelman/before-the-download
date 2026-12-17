import {Macintosh} from './toolbox.js';
// The Sound Driver (.Sound, reference number -4) as programs of 1986 used
// it through PBWrite: four-tone, free-form and square-wave synthesizers.
// Samples are computed from the program's own records and wave tables
// in guest memory, once per 1/60-second tick, at the original 22,254.5 Hz
// rate. The host may play the samples; the timing works without audio.
export const RATE=22254.5;
const PER_TICK=370;
const PB={completion:12,result:16,refNum:24,buffer:32,reqCount:36,actCount:40};
Object.assign(Macintosh.prototype,{
 soundCall(name,op){
  const c=this.cpu,pb=c.a[0]&0xffffff;
  if(name===0xa006){// KillIO
   if(this.soundJob){this.w16(this.soundJob.pb+PB.result,0xffe5);this.soundJob=null}
   c.d[0]=0;return
  }
  if(name!==0xa003){c.d[0]=0;return}
  if(this.s16(pb+PB.refNum)!==-4){c.d[0]=0xffffffcd;this.w16(pb+PB.result,0xffcd);return}
  const buf=this.r32(pb+PB.buffer)&0xffffff,count=this.r32(pb+PB.reqCount),mode=this.s16(buf);
  if(this.soundJob)this.w16(this.soundJob.pb+PB.result,0xffe5);
  this.soundJob={pb,buf,count,mode,pos:0,phase:0,square:0};
  this.w16(pb+PB.result,1);
  c.d[0]=0;
  if(!(op&0x400)){// synchronous: wait in slices until done
   this.syncSound=pb
  }
 },
 // Advance the synthesizer by whole ticks. Returns Float32 samples when
 // the host asked for audio, otherwise only updates the guest records.
 soundTicks(n){
  const job=this.soundJob;
  if(!job||n<=0)return null;
  const out=this.audio?new Float32Array(n*PER_TICK):null;
  let o=0;
  for(let t=0;t<n&&this.soundJob;t++){
   if(job.mode===1){
    const rec=this.r32(job.buf+2)&0xffffff;
    const duration=this.s16(rec);
    if(duration<=0){this.finishSound();break}
    const rates=[0,1,2,3].map(i=>this.r32(rec+2+8*i)),phases=[0,1,2,3].map(i=>this.r32(rec+6+8*i)),waves=[0,1,2,3].map(i=>this.r32(rec+34+4*i)&0xffffff);
    for(let s=0;s<PER_TICK;s++){
     let sum=0;
     for(let i=0;i<4;i++){
      phases[i]=(phases[i]+rates[i])>>>0;
      sum+=waves[i]?this.ram[waves[i]+((phases[i]>>>16)&255)]:128
     }
     if(out)out[o++]=(sum/4-128)/128
    }
    for(let i=0;i<4;i++)this.w32(rec+6+8*i,phases[i]);
    this.w16(rec,duration-1)
   }else if(job.mode===0){
    const rate=this.r32(job.buf+2)/65536,len=job.count-6,wave=job.buf+6;
    for(let s=0;s<PER_TICK;s++){
     const i=Math.floor(job.pos);
     if(i>=len){if(out)o=o;break}
     if(out)out[o++]=(this.ram[wave+i]-128)/128;
     job.pos+=rate
    }
    if(Math.floor(job.pos)>=len)this.finishSound()
   }else if(job.mode===-1){
    let p=job.buf+2+6*job.square;
    const period=this.r16(p),amp=this.r16(p+2);
    if(!period){this.finishSound();break}
    for(let s=0;s<PER_TICK;s++){
     job.phase=(job.phase+1)%period;
     if(out)out[o++]=(job.phase<period/2?1:-1)*amp/255*.5
    }
    job.left=(job.left??this.r16(p+4))-1;
    if(job.left<=0){job.square++;job.left=undefined}
   }else this.finishSound()
  }
  return out?out.subarray(0,o):null
 },
 finishSound(){
  const job=this.soundJob;if(!job)return;
  this.w16(job.pb+PB.result,0);this.w32(job.pb+PB.actCount,job.count);
  this.soundJob=null;if(this.syncSound===job.pb)this.syncSound=0
 }
});
