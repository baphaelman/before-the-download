import {openSwitch} from './switch.js';
import {data,bytes,escape as esc} from '../settings';

// Use the names and four-character file types in the preserved wrappers.
// The duplicate is a test of the original accessory's documented limit.
function member(id:string){
 const header=bytes(data.files[id].data);
 return {name:String.fromCharCode(...header.slice(2,2+header[1])),type:String.fromCharCode(...header.slice(65,69))}
}
export async function runSwitch(host:HTMLElement,body:Uint8Array){
 const app=member('masterguess');
 const directory=[app,member('switch'),{...app,name:app.name+' copy'}];
 let guest=await openSwitch(body,directory);
 const title=esc(guest.title);
 host.innerHTML=`<div class="macTop"><b>Macintosh desk accessory</b><span>Simulated desktop</span></div>
 <div class="macDisplay switchDesk" role="group" aria-label="Switch on a simulated Macintosh">
  <div class="switchBar"><b>${title}</b></div>
  <div class="switchList" role="group" aria-label="${title} menu">
   ${guest.items.map((item:string)=>`<button type="button" aria-pressed="false">${esc(item)}</button>`).join('')}
  </div>
  <div class="switchWindow"><div class="macHeading"><span>${title}</span></div><div class="guestNames"></div></div>
 </div>
 <div class="switchResult" role="status"></div>
 <p class="note">Switch reads the applications on a simulated disk. We added a copy of MasterGuess with a 16-character name to try the author’s limit. The original accessory closes after each choice. We keep its last display visible here.</p>`;
 const names=host.querySelector<HTMLElement>('.guestNames')!;
 const status=host.querySelector<HTMLElement>('.switchResult')!;
 const options=Array.from(host.querySelectorAll<HTMLButtonElement>('.switchList button'));
 function show(selected?:string){
  const current=guest.current;
  for(const button of options)button.setAttribute('aria-pressed',String(current===button.textContent));
  names.replaceChildren(...guest.lines.map((label:string)=>{
   const line=document.createElement('div');line.textContent=label;return line
  }));
  status.textContent=selected===undefined?'Choose an application. The little window shows what would open when you quit.':
   current!==selected?'That name is too long. Switch can store 15 characters, so '+current+' stays selected.':
   current+' would open next. Nothing changes on your own computer.'
 }
 let busy=false;
 options.forEach((button,i)=>{
  button.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();options[(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus({preventScroll:true})
  };
  button.onclick=async()=>{
   if(busy)return;
   busy=true;
   try{
    if(guest.closed)guest=await openSwitch(body,directory,guest.current);
    guest.select(i+1);show(guest.items[i])
   }catch{status.textContent='The original accessory stopped. Reopen the entry to try again.'}
   finally{busy=false}
  }
 });
 show()
}
