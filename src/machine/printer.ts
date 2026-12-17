// A plain-paper slot 1 printer. Keep text and carriage returns, consume
// the width and emphasis instructions sent by the verified programs.
export class Printer {
  text='';
  private col=0;
  private wide=false;
  private state:'plain'|'escape'|'parameter'|'width'='plain';
  write(value:number,memory:Uint8Array){
    const c=value&127;
    if(this.state==='parameter'){this.state='plain';return}
    if(this.state==='escape'){this.state=c===33?'parameter':'plain';return}
    if(this.state==='width'){
      if(c>=48&&c<=57)return;
      this.state='plain';
      if(c===78){this.wide=true;return}
    }
    if(c===9){this.state='width';return}
    if(c===27){this.state='escape';return}
    if(c===13){this.col=0;if(this.text.length<65536)this.text+='\n'}
    else if(c>=32&&c<127){
      this.col++;
      if(this.text.length<65536)this.text+=String.fromCharCode(c)
    }
    if(!this.wide)memory[36]=this.col%40;
  }
}
