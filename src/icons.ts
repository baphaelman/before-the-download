// Use a geometric center for every symbol, regardless of baseline or font.
const shapes={
 heart:'M12 20.5 3.9 12.6C-1.5 7.1 5.8 0 11 5.3L12 6.4 13 5.3C18.2 0 25.5 7.1 20.1 12.6Z',
 note:'M4 3h16v12l-6 6H4z M14 21v-6h6M8 7h8M8 11h6',
 pick:'M12 2.2 15 8.4 21.9 9.3 17 14 18.1 21 12 17.7 5.9 21 7 14 2.1 9.3 9 8.4Z',
 star:'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z',
 right:'M4 12h16m-7-7 7 7-7 7',left:'M20 12H4m7-7-7 7 7 7',
 external:'M5 19 19 5M6 5h13v13',down:'M12 4v16m-7-7 7 7 7-7',
 expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
 close:'M5 5l14 14M19 5 5 19',prev:'M15.5 5 8.5 12l7 7',next:'M8.5 5l7 7-7 7',
 play:'M7 4L19 12 7 20Z',scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M2 12h20',
 page:'M5 3h10l4 4v14H5z M14 3v6h5 M9 13h6 M9 17h6',
 strip:'M3 4v16M7 4v16m3-16v16m5-16v16m2-16v16m4-16v16',
 reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
 search:'M16 16l5 5 M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 0 0 15 0Z',
 check:'M4 12l5 5 11-11',pause:'M8 5v14M16 5v14',
 sound:'M3 10h4l5-5v14l-5-5H3z M16 8q4 4 0 8m3-11q7 7 0 14'
};
export function icon(kind:keyof typeof shapes){
 return '<svg aria-hidden="true" class="symbol icon-'+kind+'" viewBox="0 0 24 24" fill="'+(kind==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[kind]+'"/></svg>'
}
