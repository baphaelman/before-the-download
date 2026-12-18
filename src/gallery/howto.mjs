// Short basic instructions right above every player, from src/gallery/howto.json.
// Plain words only. A key the visitor presses is written [[Return]] and shown as a key cap.
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const stepHTML=step=>String(step).split(/\[\[(.+?)\]\]/).map((part,i)=>i%2?'<kbd>'+escape(part)+'</kbd>':escape(part)).join('');
export function howToHTML(steps){
 if(!Array.isArray(steps)||!steps.length)return '';
 return '<section class="howTo" aria-labelledby="howToTitle"><h2 id="howToTitle">How to use</h2><ul>'+
  steps.map(s=>'<li>'+stepHTML(s)+'</li>').join('')+'</ul></section>'
}
