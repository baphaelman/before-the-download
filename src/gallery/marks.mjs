export const logo=`<svg class="museumMark" aria-hidden="true" viewBox="0 0 50 42" xmlns="http://www.w3.org/2000/svg" fill="#e14026"><path d="M1 21 22 4v10L13 21l9 7v10z"/><path d="M16 21 37 4v10l-9 7 9 7v10z"/><path d="M31 21 49 6v30z"/></svg>`;
const line={
 up:'M12 20V4m-7 7 7-7 7 7',
 right:'M3 12h17m-7-7 7 7-7 7',upRight:'M5 19 19 5M5 5h14v14',
 close:'M5 5l14 14M19 5 5 19',left:'M21 12H4m7-7-7 7 7 7',down:'M12 3v18M5 14l7 7 7-7',
 heart:'M12 20.7 3.7 12.8C-2 6.8 5.5.1 10.8 5L12 6.3 13.2 5C18.5.1 26 6.8 20.3 12.8Z',
 search:'M16.2 16.2 21 21M18.2 10.7a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
 shuffle:'M3.5 5.5H6C11 5.5 13 18.5 18 18.5H21M17.5 15l3.5 3.5-3.5 3.5M3.5 18.5H6C8 18.5 9 17 10.3 15M13.7 9C15 7 16 5.5 18 5.5H21M17.5 2 21 5.5 17.5 9',
 play:'M7.5 4.75 19 12 7.5 19.25z',pause:'M7.25 5h2.5v14h-2.5zM14.25 5h2.5v14h-2.5z',
 expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 book:'M12 6v15M2 4q5-2 10 2 5-4 10-2v15q-5-2-10 2-5-4-10-2z',
 tape:'M2 5h20v14H2z M6 19l1.5-3h9l1.5 3 M9 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0M19 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0M7 8h10m-10 4h10',
 sound:'M3 10h4l5-5v14l-5-5H3z M16 8q4 4 0 8m3-11q7 7 0 14'
};
export function symbol(key){
 if(key==='mark')return logo;
 if(!line[key])throw Error('No such symbol '+key);
 return `<svg class="sign sign-${key}" role="presentation" aria-hidden="true" viewBox="0 0 24 24" fill="${['play','pause'].includes(key)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${line[key]}"/></svg>`
}
