// Original shapes, including small optical variants designed on a 32-unit grid.
export const choices=[
 ['sleeve','Record sleeve','A dark disc slips out of a folded red sleeve.'],
 ['letter','Block B','The first letter of the masthead, with two open counters and a second ink.'],
 ['spool','Cassette','Two reels, a tape window and the blue ink from the printer’s marks.']
];
const shape={
 sleeve:`<circle cx="18" cy="14" r="13.6" fill="#201e19"/><circle cx="18" cy="14" r="6" fill="#f9bb39"/><circle cx="18" cy="14" r="1.9" fill="#221e1a"/><path fill="#fff1ca" d="M0 5.3 26.7 32H0Z"/><path fill="#c5371d" d="M0 8 24 32H0Z"/><path fill="#da4625" d="M0 8 12 20 0 32Z"/>`,
 letter:`<path fill="#edaa2b" d="M4 4h15q11 0 11 8 0 4-4 6 5 2 5 6 0 8-11 8H4Z"/><path fill="#b52b18" d="M1 1h16q11 0 11 8 0 4-4 6 5 2 5 6 0 8-11 8H1Z"/><path fill="#fff0cf" d="M9 7h8q4 0 4 3t-4 3H9zm0 11h9q4 0 4 3t-4 3H9z"/><path stroke="#fff0cf" d="M1 15h27"/>`,
 spool:`<rect width="32" height="24" y="4" rx="3" fill="#183337"/><path fill="#1d8790" d="M0 8h32v12H0z"/><path fill="#ffcc62" d="M0 8h32v3H0z"/><rect x="3" y="10" width="26" height="10" rx="5" fill="#fef1cf"/><g fill="#142d30"><circle cx="8" cy="15" r="3"/><circle cx="24" cy="15" r="3"/><path d="M13 13h6v4h-6Z"/></g><path fill="#e24b25" d="M5 28l2-5h18l2 5Z"/>`
};
export function insignia(name='sleeve',app=false){
 if(!shape[name])throw Error('Unknown mark');
 const pad=app?'<rect width="32" height="32" fill="#f9eed3"/>':'';
 const place=app?'translate(4 4) scale(.75)':'';
 return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="museumMark" viewBox="0 0 32 32">${pad}<g transform="${place}">${shape[name]}</g></svg>`;
}
export const mark='letter';
export const logo=insignia(mark);

