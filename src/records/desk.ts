import {LetterMachine} from './machine.js';
import {download} from '../settings';
const save=(filename:string,txt:string)=>download(filename,new TextEncoder().encode(txt),'text/plain');

// The three inputs stand in for paper tape and two user-supplied memory buffers.
// The greeting, name parsing, punctuation and date all come from the Z80 program.
export function letterDesk(host:HTMLElement,program:Uint8Array){
 host.innerHTML=`<section class="flexDesk">
  <div class="caseHead"><strong>Address tape</strong><button type="button" class="resetExample">Restore example</button></div>
  <div class="mailInputs">
   <label>Recipient and address<textarea id="recipient" rows="4" spellcheck="false" maxlength="630">Dr Ada Hart
15 Orchard Lane
Rosewood  CA  90210</textarea></label>
   <label>Message<textarea id="letterBody" rows="4" maxlength="900">Bring the record to the next computer club meeting.
I think the other side has a dress pattern on it.

Yours,
Jo</textarea></label>
  </div>
  <div class="mailChoice"><label>Command<select class="cmd">
   <option value="L">L · Full letter</option><option value="E">E · Envelope</option>
   <option value="T">T · Message only</option><option value="O">O · My own greeting</option>
   <option value="A">A · Address list</option><option value="B">B · Double-spaced list</option>
   <option value="S">S · Skip an address</option><option value="M">M · Inset margin</option>
   <option value="P">P · Postscript</option>
  </select></label>
  <label><span class="secondLabel">Address no.</span><select class="addressNo"><option>1</option></select><input id="extraText" type="text" maxlength="64" hidden aria-label="Greeting or postscript"></label></div>
  <div class="letterPage"><pre class="typed" aria-label="Printed result" tabindex="0"></pre></div>
  <div class="caseHead"><span class="stamp"></span><button class="saveMail" type="button">Save text</button></div>
  <p class="mailGuide" role="status">Edit this fictional example. Start with Mr, Mrs, Miss, Ms or Dr and a name. A blank line separates addresses. Try fictional names only.</p>
 </section>`;
 const get=(sel:string)=>host.querySelector<HTMLElement>(sel)!;
 const address=get('#recipient') as HTMLTextAreaElement,message=get('#letterBody') as HTMLTextAreaElement;
 const cmd=get('.cmd') as HTMLSelectElement,recip=get('.addressNo') as HTMLSelectElement;
 const extra=get('#extraText') as HTMLInputElement,out=get('.typed'),saveMail=get('.saveMail') as HTMLButtonElement;
 const initial=[address.value,message.value];
 let printed='',previous='L';
 const stash:{[id:string]:string}={P:'P.S. Please bring the club directory.',O:'Dear Joe'};
 function show(){
  const command=cmd.value;
  if(previous==='P'||previous==='O')stash[previous]=extra.value;
  const need=command==='O'||command==='P';
  if(need&&previous!==command)extra.value=stash[command];
  previous=command;
  get('.secondLabel').textContent=command==='P'?'Postscript':command==='O'?'Greeting':'Address no.';
  extra.hidden=!need;recip.hidden=need;
  const tape=address.value.trim().split(/\n\s*\n/),index=Math.min(Math.max(0,recip.selectedIndex),tape.length-1);
  const all=['A','B','P','T','M'].includes(command);
  recip.disabled=all||tape.length<2;
  if(recip.length!==Math.min(12,tape.length)){
   recip.replaceChildren(...tape.slice(0,12).map((_,i)=>new Option(String(i+1),String(i+1))));
   recip.selectedIndex=index
  }
  try{
   if(!address.value.trim())throw Error('Begin with a fictional name and address.');
   if(!all&&command==='L'&&(!/\S+\s+\S+/.test(tape[index].split('\n')[0])||!/[A-Za-z0-9]/.test(tape[index].split('\n')[0][0])))
    throw Error('The first line needs a name with spaces, such as Dr Ada Shaw.');
   const m=new LetterMachine(program);
   m.load({address:address.value,body:message.value,ps:command==='P'?extra.value:'',greeting:command==='O'?extra.value:''});
   if(!all)for(let n=0;n<index;n++)m.issue('S');
   if(command==='M'){
    for(const line of message.value.split('\n')){
     const part=new LetterMachine(program);
     part.load({address:address.value,body:line});part.issue('M');part.issue('T');
     m.paper+=part.paper+'\r\n'
    }
   }else m.issue(command);
   printed=(command==='S'?m.console:m.paper).replace(/\r+\n/g,'\n').replaceAll('\r','\n');
   out.textContent=printed;
   get('.stamp').textContent=command==='S'?'Console · Skipped names':'Diablo printer · '+printed.length+' characters';
   saveMail.disabled=!printed;
   const info:Record<string,string>={
    L:'Edit this fictional example. Start with a title such as Mr or Dr and a name. Use fictional addresses. Leave a blank line between recipients.',
    O:'Supply your own greeting. The original calls this its “oddball” routine.',
    E:'The printer copies one address from the tape. Separate additional recipients with a blank line.',
    T:'Only the message goes to the printer.',A:'Every address on the tape gets one line. Use a blank line between addresses.',
    B:'Each address is followed by a blank line.',S:'The console shows the names it has skipped, through the selected address.',
    M:'Each line uses the program’s margin command followed by its text command.',
    P:'Type a postscript to print separately, as the original operator would.'
   };
   get('.mailGuide').textContent=info[command]
  }catch(e){
   out.textContent='';printed='';get('.stamp').textContent='Waiting for input';
   saveMail.disabled=true;get('.mailGuide').textContent=(e as Error).message
  }
 }
 for(const node of [address,message,cmd,extra,recip])node.oninput=show;
 get('.resetExample').onclick=()=>{stash.P='P.S. Please bring the club directory.';stash.O='Dear Joe';previous='L';address.value=initial[0];message.value=initial[1];cmd.value='L';recip.selectedIndex=0;show()};
 saveMail.onclick=()=>save('letter.txt',printed);
 show();
 return (next:Uint8Array)=>{program=next;show()}
}
