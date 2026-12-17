import {wave,type Tone} from './index';

export function soundSwitch(button:HTMLButtonElement){
 let ctx:AudioContext|undefined,source:AudioBufferSourceNode|undefined,enabled=false;
 const stop=()=>{source?.stop();source=undefined};
 function update(){
  button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'Sound on':'Sound off'
 }
 update();
 button.onclick=async()=>{
  try{
   if(!enabled){
    ctx??=new AudioContext();
    await ctx.resume();
   }else stop();
   enabled=!enabled;update()
  }catch{button.textContent='No sound';button.disabled=true}
 };
 return {
  play(tone:Tone,rate:number){
   if(!enabled||!ctx)return;
   stop();
   const samples=wave(tone,ctx.sampleRate),audio=ctx.createBuffer(1,samples.length,ctx.sampleRate);
   audio.getChannelData(0).set(samples);
   source=ctx.createBufferSource();source.buffer=audio;
   source.connect(ctx.destination);
   // Faster drawing shortens the sound window without changing its pitch.
   source.start(0,0,tone.seconds/Math.max(1,rate))
  },
  stop,
  dispose(){stop();void ctx?.close();ctx=undefined;enabled=false}
 }
}
