// A modern listening aid. The notes come from the selected performance.
export function noteGraph(audio:HTMLAudioElement,graph:HTMLCanvasElement,events:number[][]){
 const ctx=graph.getContext('2d')!;
 let drawFrame=0;
 function draw(){
  graph.setAttribute('aria-valuemax',String(Math.ceil(audio.duration||30)));graph.setAttribute('aria-valuenow',String(Math.floor(audio.currentTime||0)));
  const w=graph.width,h=graph.height,len=audio.duration||Math.max(...events.map(e=>e[0]+e[1])),min=Math.min(...events.map(e=>e[2])),max=Math.max(...events.map(e=>e[2]));
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#d2d6d4';
  for(let j=1;j<6;j++)ctx.fillRect(0,j*h/6,w,2);
  ctx.fillRect(w/2,0,2,h);
  for(const [t,n,m,v] of events){
   ctx.fillStyle=v===1?'#1448c9':'#df4a2c';
   ctx.fillRect(t/len*w,10+(h-30)*(max-m)/(max-min),Math.max(3,n/len*w-3),9)
  }
  ctx.fillStyle='#172043';ctx.fillRect(w*(audio.currentTime||0)/len,0,4,h);
 }
 draw();
 const step=()=>{draw();if(!audio.paused)drawFrame=requestAnimationFrame(step)};
 audio.onplaying=()=>{cancelAnimationFrame(drawFrame);step()};audio.onseeked=audio.onloadedmetadata=draw;
 graph.onkeydown=e=>{
  if(!audio.duration)return;
  const move=({ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,Home:-audio.duration,End:audio.duration} as any)[e.key];
  if(!move)return;
  e.preventDefault();audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+move))
 };
 graph.onclick=e=>{if(audio.duration)audio.currentTime=audio.duration*(e.clientX-graph.getBoundingClientRect().left)/graph.clientWidth}
 return ()=>{
  audio.onplaying=audio.onseeked=audio.onloadedmetadata=null;
  graph.onclick=graph.onkeydown=null;
  cancelAnimationFrame(drawFrame)
 }
}
