import {playMachine} from '../machine/player';
import {bytes} from '../settings';
import {verify} from './finds-player';
import record from './tomorrows-world.json';

// The Apple II program BBC1 broadcast during Tomorrow's World on 3 December 1981,
// as read back from the sound. It runs on the same Apple II as the magazine
// programs: nothing is fetched until the visitor presses the button, then only
// the three Apple II system files. The name typed stays in this page.
const about={id:'tomorrows-world',title:'Tomorrow’s World',broadcast:true,hint:'Type your name and press Return.'};

export function broadcast(){
 const host=document.getElementById('creditsPlayer');
 if(!host)return;
 const resting=Array.from(host.childNodes);
 let session:{dispose:()=>void}|undefined,turn=0;
 host.querySelector('button')!.onclick=async()=>{
  const now=++turn,program=bytes(record.data);
  await verify(program,record.sha256);
  if(now!==turn)return;
  // A DOS 3.3 BASIC file starts with its length. The program itself is unchanged.
  const data=new Uint8Array(program.length+2);
  data.set([program.length&255,program.length>>8]);data.set(program,2);
  session=playMachine(about,[{name:'TOMORROWS.WORLD',type:2,data}],true,host)
 };
 window.addEventListener('gallery-leave',()=>{
  ++turn;
  if(!session)return;
  session.dispose();session=undefined;host.replaceChildren(...resting)
 })
}
