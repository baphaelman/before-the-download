// This text belongs to the gallery. Nothing here selects a menu option,
// solves an exercise, or substitutes a new screen for the original.
const guides:Record<string,Record<number,string>>={
 demo:{
  30:'Tap P to pack a picture. After you save it, tap U to unpack it. Esc quits.',
  60:'Type PAGE for the author’s half-black, half-white example or PICTURE for our colored rings. Press Return.',
  90:'Tap Y to save the compressed picture on the virtual disk.',
  140:'Enter the same name, PAGE or PICTURE, without the .PCK ending. Press Return.',
  150:'Press Y to restore the picture. The original program shows it full-screen for a moment.',
  180:'Press Return when you have finished looking at the restored picture.',
  190:'N returns to the menu. Y offers to save the restored image.'
 },
 'happy-birthday':{
  140:'Type a name of 1–20 letters and press Return. The computer will sing it back in lights and sound.',
  160:'Tap one digit for the number of letters on the first note. Use 1 for a short name. No Return here.',
  190:'Enter F for flashing, I for inverse or N for normal lettering. Press Return to play.',
  340:'Press Y to save the tune on this virtual disk, or N to finish. Restart lets you enter another name.',
  370:'To replay a saved tune, type BRUN followed by its filename, such as BRUN ADA.BDAY, and press Return.'
 },
 'ant-race':{160:'Type the number of players and press Return. One player is fine.',420:'Choose an ant from 1–8 and press Return.',470:'Enter your wager, then press Return.',1190:'Space starts another race. Q finishes.',1480:'Type your three initials one letter at a time. The program records scores on this temporary disk.'},
 'comet-halley':{9801:'A reads a sighting. B replaces it. C takes you back.',9815:'Use four digits for month and day. For example, enter 0512 for May 12, then press Return.',9822:'Type a short description and press Return.'},
 'beep-customizer':{340:'Enter a length from 1–255 and press Return, or just press Return to keep the current length.',370:'Enter a pitch from 1–255 and press Return. B at the next menu plays your new beep.',560:'Return accepts the default memory address on this virtual disk.'},
 'tower-puzzle':{1105:'Y reads the instructions, N goes straight to the rings. Tap one letter.',210:'Enter 1–10 rings and press Return. Try two rings for a short puzzle.',280:'Tap the starting pole, 1–3 from left to right. Q quits.',295:'Tap a destination pole from 1–3. A larger ring cannot sit on a smaller one.'},
 'stack-attack':{240:'Tap Y to start or N to let the computer go first.',340:'First choose a level from 1–4. The next two digits give a column and a row.',360:'Tap the column from 1–4.',380:'Tap the row from 1–4. Give the computer time to think, or speed it up below.'},
 'flash-math':{8110:'Choose a timer from 1–9 or 0 to turn it off. Tap one digit.',8230:'Tap 1 for flashcards or 2 to answer ten questions.',8630:'Type your answer and press Return. Press a key when ready for the next problem.'},
 'typeright':{10290:'Choose a speed from 1–4. Tap one digit.',10390:'Now tap a level from 1–4.',10510:'Press Space, then type each falling letter before it lands.'},
 'castle-game':{9610:'Tap 1 for shapes or 2 for formulas. At normal speed the castle takes about 27 seconds to draw.',8070:'Enter the number of the matching answer and press Return. Enter 8 for help.'},
 'scramble':{535:'Tap Y for instructions or N to choose a level.',560:'Tap 1, 2 or 3. The computer will spend a few seconds shuffling the tiles.'},
 'cash-budget':{187:'Enter 1–20 periods and press Return. Each period needs a full set of amounts.',705:'The disk is in slot 6. Enter 6 and press Return.',710:'Use drive 1. Enter 1 and press Return.',717:'Type a short filename starting with a letter, such as BUDGET, and press Return. Use the same name to reopen it.'},
 'menumaker':{15:'This disk is already in the drive. Press Return to view its directory.',25:'There is one runnable title on this new disk. Type 1 and press Return.',30:'The name must match the directory. Type MENUMAKER and press Return.'},
 'orrery':{330:'Enter the year, month and day separated by commas, such as 1986,5,12. Press Return.',350:'Enter how many days to show, such as 365, then press Return. Very short spans can end immediately.',370:'Enter the number of days per step, such as 7, then Return. Press a key to stop the motion.'},
 'bongo-bash':{2050:'Press Space for instructions, Return to start or N for a new maze.',3000:'Tap a difficulty. Level 6 is easiest.'},
 'organ-apple':{850:'Press a key to open the organ. Play the marked keys on the screen or your keyboard.',890:'Play the letters and numbers printed on the organ. Space silences a note. Esc leaves the keyboard.',930:'Y quits. N returns to the organ.'}
};
export function guide(r:any,line:number,display:string,graphics:boolean){
 const id=r.id;
 if(id==='tomorrows-world'){
  if(line===20)return 'Type your name and press Return.';
  if(line===60)return 'Press Y for the credits. N asks for your name again.';
  if(display.trimEnd().endsWith(']'))return 'The program has ended. Choose Restart to run it again.';
  return 'The credits are rolling. Your name comes last.'
 }
 if(id==='tower-puzzle'&&(line===1105||line===1110)){
  if(display.includes('PLAY AGAIN'))return 'Tap Y to play again, or N to finish.';
  if(display.includes('HIT'))return 'Press Return for the next page of instructions.';
  return guides[id][1105]
 }
 if(id==='flash-math'&&(line===8630||line===8690))return 'In the quiz, type a number and press Return. In flashcard mode, Esc ends practice.';
 if(id==='apple-badminton'&&(graphics||line===7590||line===7600))return 'Left player moves with A and D, hits with F. Right player moves with J and L, hits with K. F or K starts. The blinking player serves.';
 if(id==='m-battleship'){
  if(line===1115)return 'Press a key to offer a rematch, or Q to disconnect both computers.';
  if(line===1635)return 'Your opponent offered a rematch. Y accepts and changes who starts.';
  if(line===305)return 'Fire three times. Aim with the arrows, then tap K for each shot. Pass the screen at the end of your turn.';
  return 'Use arrows to aim. Press K on the first and last squares of each ship, in a straight line. Confirm with Y. The two modems talk inside this tab.'
 }
 if(id==='concentration'&&graphics)return 'Enter a letter and number like A1, then Return for each card. Matched a pair? Solve the problem before the timer runs out.';
 if(id==='bongo-bash'&&line<1000&&graphics)return 'Use the arrows to move. Space drops a tree. Return picks it up. Control + Q ends the run.';
 if(id==='menumaker'&&display.trimEnd().endsWith(']'))return 'Type RUN MENU and press Return. Choose a title by its letter.';
 if(id==='cauzin-demo'&&line<200)return 'Tap 1–8. Some pictures take a while to appear. Use the left and right arrows for Space Pilot.';
 if(id==='cider-zap')return 'Try recovering our practice note. Press a key, then 5, Return twice for slot 6 and drive 1, then R when PAPER appears.';
 if(id==='disk-doctor')return 'Try recovering our practice note. Enter 3 and press Return. Type PAPER and press Return. This disk lives only in this tab.';
 if(id==='one-liners'&&line===30)return 'Enter hours, minutes, then seconds, with Return after each. For a short timer, try 0, 0 and 3.';
 return guides[id]?.[line]??r.hint
}
