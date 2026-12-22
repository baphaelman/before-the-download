import {readable,supports} from './capabilities';
import {icon} from '../icons';
import {$,set,data,entries,repo,escape as e,show} from '../settings';

export function contribute(r?:any){
 const title=r?.title||'';
 $('help').innerHTML=`<div class="over">Contribute</div><h1>One page is enough.</h1><p class="lede">You don’t need to write software. Correct a credit, tell us what you played or recommend a program for Curator’s Picks.</p>
 <div class="essays">
 <article><span class="num">01</span><h3>Identify a program</h3><p>For a barcode, note the magazine, month and printed page. For a cassette, look for a serial number and note which side holds the program.</p></article>
 <article><span class="num">02</span><h3>Check a detail</h3><p>Look for a byline, compare a second printing or test a program. Include the keys you pressed and what you expected to see.</p></article>
 <article><span class="num">03</span><h3>Share a lead</h3><p>Send a public archive link or a description. We check the source, software and permissions before adding files. Your report will have a public record on GitHub.</p></article>
 </div>
 <div class="detailsGrid">
 <div><h2>Draft a contribution</h2>
 ${r?.question?'<p class="callout"><strong>'+e(title)+'</strong><br>'+e(r.question)+'</p>':''}
 <form id="reportForm">
 <label>What did you find?<select id="kind"><option>A printed program</option><option>A cassette program</option><option>A correction</option><option>An answer to a catalog question</option><option>A play test</option><option>A recommendation</option><option>A matching file or reprint</option></select></label>
 <label>Title or publication<input type="text" id="subject" required maxlength="100" placeholder="For example, MacUser, October 1986"></label>
 <label>Public link, page or tape number<input id="source" type="text" maxlength="320" placeholder="Printed page 163, PDF page 171"></label>
 <label>What should we check?<textarea id="observation" required rows="4" maxlength="750" placeholder="Tell us what you noticed and where we can verify it."></textarea></label>
 <p class="note">GitHub reports are public. Leave out private information and share a link. Do not attach someone else’s software, recordings or scans.</p>
 <div class="actions"><button class="cta" type="submit">Review on GitHub ${icon('external')}</button><button class="secondary" type="button" id="copy">Copy draft</button><button class="secondary" type="button" id="saveDraft">Save draft</button></div>
 <p id="contributionStatus" role="status">Nothing is sent while you type. Sign in to GitHub and choose Create to post.</p>
 <textarea readonly hidden id="plainDraft" rows="6" aria-label="Draft text"></textarea>
 </form></div>
 <aside><div class="callout"><h3>Looking for a first task?</h3><p><a href="#collection/play">Try a program</a> and compare its behavior with the printed directions. Tell us about a missing detail, a confusing prompt or a different printing. A second issue with the same title is especially helpful.</p></div>
 <h3>Other ways to help</h3><p>Search <a href="${repo}/issues" target="_blank" rel="noreferrer">existing reports</a> before posting. If you use GitHub, you can <a href="${repo}/issues/new/choose" target="_blank" rel="noreferrer">choose a guided form</a> or propose a catalog edit.</p>
 <p><a href="${repo}/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer">Contributor guide ${icon('external')}</a></p><p><a href="${repo}/issues/new?template=rights.yml" target="_blank" rel="noreferrer">Credit or rights concern ${icon('external')}</a></p></aside></div>`;
 const input=(id:string)=>$(id) as HTMLInputElement;
 input('subject').value=title;input('source').value=r?.url||'';
 if(title)input('kind').value=r?.question?'An answer to a catalog question':'A correction';
 const value=(id:string)=>input(id).value.trim();
 function draft(){
  const head=value('kind')+' — '+value('subject');
  const lines=[head,value('source')];
  if(r?.question&&value('kind')==='An answer to a catalog question')lines.push(r.question);
  lines.push(value('observation'));
  if(r)lines.push('Catalog record — https://baphaelman.github.io/paper-programs/#item/'+r.id);
  return {head,body:lines.filter(Boolean).join('\n\n')};
 }
 const form=$('reportForm') as HTMLFormElement;
 form.onsubmit=event=>{
  event.preventDefault();
  if(!value('subject')||!value('observation')){set('contributionStatus','Please include the title and your observation.');return}
  const {head,body}=draft();
  const url=new URL(repo+'/issues/new');url.searchParams.set('title',head);url.searchParams.set('body',body);
  const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.click();
  set('contributionStatus','Finish on GitHub. If a new tab didn’t open, copy the draft and use the guided form.');
 };
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(draft().body);set('contributionStatus','Draft copied. Nothing was posted.')}
  catch{show('plainDraft',true);input('plainDraft').value=draft().body;input('plainDraft').select();set('contributionStatus','The draft is selected. Use your normal copy command.')}
 };
 $('saveDraft').onclick=()=>{
  const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(draft().body);a.download='paper-programs-contribution.txt';a.click();set('contributionStatus','Draft prepared as a text file. Nothing was posted.')
 }
}
export function about(){
 $('help').innerHTML=`<div class="over">About &amp; credits</div><h1>Preserving a printing</h1><div class="storyBlock">
 <p class="lede">Paper Programs is a noncommercial collection of software that once arrived on paper. We keep track of the particular edition, even when a game with the same name survives somewhere else.</p>
 <h2>One name, different versions</h2><p>The printed <a href="#item/hour-glass">Hour Glass</a> and <a href="https://archive.org/details/nibbledisks_nib09">Nibble’s disk edition</a> share 85 of 109 lines. Six of the sand coordinates differ. That’s why we retain evidence of both versions.</p>
 <p>Software preservation builds on work by others. <a href="https://www.gamingalexandria.com/wp/type-in-programs/">Gaming Alexandria</a> preserves type-in listings, and <a href="https://github.com/badvision/NibbleShortsCollection">Nibble Shorts</a> collects disk programs. Here the starting point is a printed barcode.</p>
 <h2>What you can try</h2>
 <p>Play the keys of <a href="#item/music-composer">Music Composer</a>, try <a href="#item/poster-printer">Poster Printer</a> or bring the October page of <a href="#item/sound-of-pascal">The Sound of Pascal</a> to life. Its four strips hold the music listings. Choose Read &amp; play to open the program in this tab.</p>
 <p>Try the <a href="#collection/records">record exhibits</a> or browse <a href="#collection/play">the whole collection</a>. This site can recover ${entries.filter(readable).length} Apple II programs from their printed pages. Red to Blue runs separately as a PC utility.</p>
 <p>The two <a href="#collection/tapes">1979 cassettes</a> each contain two copies of a program. The browser reads matching bytes from a floppy on mirrors.apple2.org.za and shows the tape photo from brutaldeluxe.fr. Both hosts receive normal requests when you open the program. The public player recreates the data tones. Open a matching tape recording to hear its actual signal. It stays in the browser.</p>
 <p>In September 1978, <em>Interface Age</em> put <a href="#collection/records">two programs on one record</a>. The letter writer also runs from the Internet Archive’s scan of page 94. For the record itself you can select the original ZIP. It stays in the tab. Side one needs a separate click to load 12 KB of Apple Integer BASIC from the Apple II mirror.</p>
 <p>Our Apple II interpreter and emulator run the recovered instructions. Timing, colors and random numbers can differ from the old machine. Graphics use a simulated display, and printer output stays in the browser. In the two CBS lessons you can skip the publisher’s introduction. We hold the algebra results on screen so you can read them.</p>
 <p>Some entries start a whole Apple II. Opening one reads about 25 KB of Apple II system software from the Apple II mirror. Each program has a separate virtual disk. Restart keeps its files until the page reloads. Only the emulated disk can be changed. Try recovering a practice note with <a href="#item/disk-doctor">Disk Doctor</a> or swapping turns on two virtual computers in <a href="#item/m-battleship">Modem Battleship</a>.</p>
 <p><a href="#item/demo">Hi-res Packer</a> pairs a strip from 1986 with three listing pages from the Internet Archive. <a href="#item/telephone-suite">Telephone suite</a> uses a simulated modem that only shows text. The <a href="#item/masterguess">MasterGuess</a> application and <a href="#item/switch">Switch</a> accessory run from the preserved files in a simulated Macintosh. No Macintosh system software is required.</p>
 <h2>Source and permissions</h2><p>Our project code is available on <a href="${repo}">GitHub</a> under the MIT license. Historical files carry their own terms. The <a href="${repo}/tree/main/archive">archive notes</a> distinguish recovered binaries from author-posted source. Original scans, Apple firmware and system disks are excluded from the public release.</p>
 <p>A screen or printout shows a sample run of the named edition. In the collection, Show printed pages displays the scans. Read strips can then make silent previews for compatible programs without loading any system files. A reconstructed barcode is drawn from the recovered data. The example strip uses <a href="https://github.com/Lumenman/stripgen">stripgen</a>. Star Catch runs on Will Scullin’s <a href="https://github.com/whscullin/cpu6502">cpu6502</a> processor core. Our disk reader adapts parts of <a href="https://github.com/whscullin/apple2js">Apple2js</a>. <a href="${repo}/tree/main/music">Music notes and credits</a>.</p>
 <h2>Privacy and corrections</h2><p>Favorites, notes, opened titles and a list of current editions are saved in this browser. We compare that list on your next visit to flag new arrivals and newly playable programs. There are no accounts. Page visits are counted without cookies. Your personal list never goes to us. Input files are processed in your browser. On the front page and How it works, the featured images load from the Internet Archive or the Apple II mirror as you scroll to them. These archives see your IP address and which image you request. In the collection, you choose when to load a page or group of pages. A shared program link waits for your click. You can also use your own file. GitHub hosts the site and handles the public discussion. <a href="#help">Report a correction</a> or <a href="${repo}/issues/new?template=rights.yml">request a rights review</a>.</p>
 <details><summary>Font and processor licenses</summary>${data.notices.map(([name,text]:string[])=>'<h3>'+e(name)+'</h3><pre class="license">'+e(text)+'</pre>').join('')}</details></div>`
}
