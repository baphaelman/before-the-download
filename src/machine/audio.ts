import {hz} from './computer';

// Integrate speaker edges over each audio sample. Silence between edges
// should not leave a DC offset or a growing queue of scheduled sounds.
export class Sound {
  private context?:AudioContext;
  private edges:number[]=[];
  private next=0;
  private last=0;
  private sign=1;
  private ended=false;
  enabled=false;
  async toggle(){
    if(this.enabled){this.enabled=false;await this.context?.suspend();return}
    const ctx=this.context??=new AudioContext();
    await ctx.resume();
    if(!this.ended){this.enabled=true;this.next=0}
  }
  edge=(cycle:number)=>{if(this.enabled&&this.edges.length<24000)this.edges.push(cycle)};
  reset(){this.edges=[];this.last=0;this.next=0}
  play(cycles:number,speed:number){
    const ctx=this.context,from=this.last;
    this.last=cycles;
    const edges=this.edges;this.edges=[];
    if(!ctx||!this.enabled||!from||cycles<=from||!edges.length)return;
    const step=hz*speed/ctx.sampleRate,n=Math.ceil((cycles-from)/step);
    if(n>ctx.sampleRate/5)return;
    const audio=ctx.createBuffer(1,n,ctx.sampleRate),samples=audio.getChannelData(0);
    let j=0;
    for(let i=0;i<n;i++){
      const end=from+(i+1)*step;
      let pos=end-step,sum=0;
      while(j<edges.length&&edges[j]<end){
        sum+=this.sign*(edges[j]-pos);pos=edges[j++];this.sign=-this.sign
      }
      samples[i]=.10*(sum+this.sign*(end-pos))/step
    }
    if(this.next<ctx.currentTime||this.next>ctx.currentTime+.14)this.next=ctx.currentTime+.03;
    const node=ctx.createBufferSource();
    node.buffer=audio;node.connect(ctx.destination);node.start(this.next);
    this.next+=audio.duration
  }
  dispose(){this.ended=true;this.enabled=false;void this.context?.close()}
}
