// Arm only on a visible route. A shared link to a program, a search or a
// tab change elsewhere must never start a front-page picture request.
export function whenVisible(element:HTMLElement,read:()=>void){
 let observer:IntersectionObserver|undefined;
 const close=()=>{observer?.disconnect();observer=undefined};
 function open(){
  close();
  if(!('IntersectionObserver' in window)){read();return}
  const watching=observer=new IntersectionObserver(changes=>{
   if(observer!==watching||!changes.some(c=>c.isIntersecting))return;
   close();read()
  });
  watching.observe(element)
 }
 return {open,close}
}
