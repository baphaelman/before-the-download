// Prompt numbers identify inputs in the fingerprinted editions. The two
// players use the same guide. The guest still handles all decisions and grading.
type Guide={text:string,example?:string,keys?:string};
const enter=(text:string,example?:string):Guide=>({text:text+' Press Return.',example});
const tap=(keys:string,text:string):Guide=>({keys,text:text+' No Return needed.',example:keys.split('').join(' · ')});
const anyKey=(text:string):Guide=>({text,example:'Press any key'});
const again=tap('YN','Press Y to try again or N to finish.');
const next:Guide={text:'Press Return by itself to continue.',example:'Leave blank'};
const clear=anyKey('Press any key to clear the picture and return to text.');
const draw=anyKey('Press any key to start drawing.');
const example=anyKey('Press any key to continue the worked example.');
const yesNo=tap('YN','Press Y for instructions or N for practice.');
const ticket=enter('Use an amount within your player’s bank. Omit the dollar sign.','10');
const horse=enter('Choose a horse by number, from 1 to 5.','1–5');
const month=enter('Enter the month as a number from 1 to 12.','1–12');
const year=enter('Enter the four-digit year.','1985');
const word=enter('Type one short word. A period ends the list.','OAK');
const side=(part:string)=>enter('Type only the '+part+' side. Use X for the variable and / for a fraction.',part==='left'?'Left side only':'Right side only');
const term=(op:string)=>enter('Enter only the term to '+op+'. Use - for a negative or / for a fraction.','One term');
const cost=enter('Enter the yearly cost in dollars, without a $ or comma.','60');
const notes:Record<string,Record<number,Guide>>={
 'brians-theme':{40:{text:'Press Return to draw. Each picture has a new center. Esc stops the program.'}},
 'color-demosoft':{
  380:enter('1 shows color names, 2 numbers, 3 a kaleidoscope and 4 the sketching screen.','1–4'),
  450:{text:'Press Return to go back to the menu.'}
 },
 'typing-trainer':{
  60:tap('123','Choose 1 for beginner, 2 for intermediate or 3 for expert.'),
  220:tap('ABCDEFGHIJKLMNOPQRSTUVWXYZ','Type the leftmost letter to clear it. A miss leaves it in place.'),
  350:enter('Y to play another round or N to finish.','Y or N')
 },
 'speed-drills':{
  15:enter('Enter a starting number, such as 5, to set the sequence of problems.','5'),
  360:enter('0 starts the drill. Choose 1–4 to change a setting first. The default gives you about three seconds.','0–4'),
  410:enter('Type +, -, * or / for addition, subtraction, multiplication or division.','+'),
  510:enter('Enter the smallest number in this range, such as 10.','10'),
  560:enter('Enter the largest number in the range, such as 99.','99'),
  680:enter('Enter the allowed percentage error from 0 to 25. Use 0 for exact answers.','0'),
  730:enter('100 is about 3 seconds. Enter 0 for unlimited time, or a number up to 10000.','100'),
  830:enter('Type a positive upper limit for the divisor.','10'),
  1110:enter('Type your answer before time runs out. Backspace erases a digit.','A number'),
  1620:enter('C continues, N changes the drill, and S shows your score.','C, N or S')
 },
 'loan-reduction':{
  3003:enter('Type the largest amount in the table without a currency symbol or comma. The article uses 3000.','3000'),
  3005:enter('Enter a positive step between amounts. The article uses 250.','250'),
  3007:enter('Enter the highest annual rate as a percent. Type 12 for 12%.','12'),
  3009:enter('Type the step between rates. A quarter of a percentage point is .25.','.25'),
  3011:enter('Enter the number of months, such as 36.','36'),
  3012:enter('N shows the payment table. Y lets you change an entry. END finishes.','N, Y or END'),
  3015:enter('Choose a field from 1 to 5, then enter its new value when asked.','1–5'),
  7010:anyKey('Press any key to return to the table settings.')
 },
 'paint-brush':{
  90:{text:'Type S and press Return to start. Then P paints and W finds the brush.',example:'S'},
  550:{text:'Pick a color to paint here. Move with U, D, L or R and press Return. P paints. W finds your brush.',example:'U, D, L, R, P, W or E'},
  1520:{text:'Pick a color below or type 0–15 and press Return. 1 is crimson. 0 erases.',example:'0–15 · 1 is crimson'}
 },
 triangle:{
  40:anyKey('Press any key to begin choosing the triangle settings.'),
  60:enter('Use a decimal between 0 and 1, such as 0.15.','0.15'),
  80:{text:'Pick a color or enter 0–7 and press Return. Try 2 for violet or 6 for blue. 0 and 4 draw black.',example:'0–7 · 2 is violet'},
  100:enter('Use a whole number above 10. Try 25 for your first drawing.','25'),
  110:draw,150:clear
 },
 'polar-coords':{
  70:anyKey('Press a key to start. Different keys can produce different drawings.'),
  530:tap('YN','Press Y for a complex pattern or N for a simpler one.'),
  640:{keys:'0123456789',text:'Press one speed digit. 0 draws fastest, 9 slowest. No Return needed.',example:'0 fast – 9 slow'},
  710:anyKey('Press S to stop or another key to try again.'),130:clear
 },
 'grand-prix':{
  190:enter('Start in gear 1. Then hold your gear or move one gear up or down.','Gear 1–5'),
  230:enter('Use a number of 1 or more. From a standstill try 40. A low value can stall the car.','40'),
  270:enter('Choose brake pressure from 0 to 2. 0 means no braking.','0–2')
 },
 'bar-graph':{120:enter('Enter three heights from 0 to 39 on one line, like 8,22,35.','8,22,35'),410:enter('Type Y to draw another graph or N to finish.','Y or N')},
 amazing:{100:enter('Enter width and length together, like 7,5. Use whole numbers above 1.','7,5')},
 mugwump:{300:enter('Use two digits from 0 to 9 with a comma. Count right, then up. Try 4,5.','4,5')},
 'perpetual-calendar':{200:enter('Use month,day,year, such as 12,25,1985. Years run from 1801 to 2399.','12,25,1985'),510:anyKey('Press Q to quit or another key to try a new date.')},
 'car-cost':{
  140:enter('Enter miles per year without a comma, such as 12000.','12000'),
  170:enter('Enter miles per gallon, greater than zero.','30'),
  200:enter('Enter dollars per gallon, such as 3.50. Leave out the $.','3.50'),
  230:enter('Enter one monthly loan payment in dollars. Use 0 for no loan.','250'),
  260:enter('Enter the full year’s insurance cost in dollars.','900'),290:cost,320:cost,350:cost,380:cost,410:cost
 },
 'codes-master':{110:enter('Type 1 to encode or 2 to decode.','1 or 2'),150:enter('Enter a small whole number. Keep it to decode the message later.','4'),170:enter('Type the message on one line without commas.','Your message'),340:next},
 'digital-diamond':{820:{keys:'123456789',text:'Press an unused batter’s number, 1–9. Wait for the next lineup. No Return needed.',example:'Batter 1–9'}},
 'electric-abacus':{710:enter('Enter a whole number with up to nine digits. Leave out commas.','12'),1930:enter('Use A to add, S to subtract, M to multiply, D to divide, C to clear or Q to quit.','A, S, M, D, C or Q'),2000:enter('Use up to nine digits. Keep the result positive or zero. Avoid dividing by zero.','3')},
 'golden-days':{360:month,380:enter('Enter the day of the month from 1 to 31.','1–31'),400:year,420:month,440:year,780:anyKey('Press any key to print to the paper preview.'),700:anyKey('Choose Paper to view the chart. Return to Screen and press a key to continue.'),720:again},
 'hour-glass':{250:enter('Enter whole minutes. Try 1 for a short run.','1'),270:tap('MNGS','Choose M, N, G or S for the desert. The timer starts immediately.')},
 'jumping-fallout':{610:{keys:'12345678',text:'Press a row number from 1 to 8. No Return needed.',example:'Row 1–8'},650:{keys:'0123456789',text:'Press a single digit for the number of places to shift left. No Return needed.',example:'One digit'},790:enter('Enter a name for the high score.','Name'),830:enter('Type Y to play again or N to finish.','Y or N')},
 'kentucky-derby':{1010:enter('Enter a name for the first player.','First name'),1030:enter('Enter a name for the second player.','Second name'),160:horse,230:horse,190:ticket,260:ticket,790:anyKey('Press Q to quit or any other key for the next race.')},
 'robot-minefield':{440:tap('NSEW','Move one square with N, S, E or W. The robots go first.'),950:anyKey('Press any key to play again.')},
 'the-monster-in-the-marsh':{80:anyKey('Press any key to begin.'),230:tap('123','Press 1 to step, 2 to wait or 3 to toss a rock when offered.'),2060:tap('123','Press 1 for left, 2 for right or 3 for straight ahead.'),420:anyKey('Press any key to continue.'),850:anyKey('Press any key to continue.')},
 'sheep-station':{
  150:enter('Enter acres to buy, 0 to skip, 666 for help or 999 to quit.','Acres'),
  280:enter('Enter acres to sell or 0 to skip.','Acres'),
  360:enter('Type Y to trade sheep or N to continue.','Y or N'),
  400:enter('Enter acres to use for grazing.','Acres'),
  480:enter('Enter kilograms of food. Avoid 666 here because the original can get stuck.','Kilograms'),
  580:enter('Enter the number of acres to sow.','Acres'),
  660:enter('Enter kilograms of grain to plant, within your available stock.','Kilograms'),
  1480:enter('Enter the number of sheep to trade.','Sheep'),1540:enter('Type G for grain or M for money.','G or M')
 },
 hammurabi:{321:enter('Enter acres to buy or 0 to skip.','Acres'),341:enter('Enter acres to sell or 0 to skip.','Acres'),411:enter('Enter the total bushels to feed everyone this year.','Total bushels'),441:enter('Enter the number of acres to plant with seed.','Acres')},
 jumble:{50:enter('Start with a nonzero whole number. Wait for the scrambled letters to disappear.','1'),2100:enter('Type your guess as one word.','Your guess'),120:enter('Type Y to play again or N to finish.','Y or N')},
 temperature:{180:tap('1234','Press 1 for Celsius, 2 Fahrenheit, 3 Kelvin or 4 Rankine.'),200:enter('Type the temperature as a number, without a degree sign.','72'),480:again},
 'tv-plot':{740:tap('YN','Press Y for another plot or N to finish.')},
 fastermind:{205:anyKey('Press any key to begin. This printing gives eight guesses.'),300:enter('Use four digits from 1 to 9. Repeats are allowed. Black means the right position.','Four digits')},
 'polar-hex-sign':{10:draw},'surface-plane':{10:draw},circle:{199:clear},snowflake:{360:clear},vortex:{250:clear},
 love:{60:enter('Type 1–60 characters without commas or use the text from page 60.','Your message'),80:anyKey('Press any key to make the printout. Look for LOVE in the gaps.')},
 sunrise:{
  120:tap('YN','Press Y for a paper copy or N for the screen. Times are in GMT.'),
  200:enter('Use month,day together, such as 7,4 for July 4.','7,4'),
  240:enter('Latitude in degrees,minutes. North is positive. For south use two minus signs, like -33,-52.','37,46'),
  300:enter('Longitude in degrees,minutes. West is positive. For east use two minus signs, like -151,-12.','122,25'),
  340:enter('Give the location a short name, without a comma.','Place name'),360:enter('Enter the number of days for the table. Times are in GMT.','5')
 },
 telephones:{
  160:enter('Choose 1 for name to number, 2 for number to names or 3 to quit.','1, 2 or 3'),
  200:enter('Type a short name or word.','PAPER'),370:enter('Try a short number like 23. Each extra digit can triple the list.','23'),
  520:{text:'Press Return alone for the screen. For a paper preview, type 1 and press Return.',example:'Blank or 1'},
  580:{text:'Press Return for 40 columns or enter a width up to 132 and press Return.',example:'Blank for 40'},
  640:{text:'Press Return for no pauses or enter a line count and press Return.',example:'Blank for no pauses'},950:next
 },
 'word-search':{310:enter('Choose the width of the virtual paper in columns. Try 80.','80'),320:tap('YN','Press Y to print an answer key too, or N for just the puzzle.'),330:enter('Choose the grid width. Each letter uses two printer columns. Try 12.','12'),350:enter('Enter the number of rows. Try 12.','12'),360:enter('Choose a maximum of at least two words. Try 3.','3'),430:enter('Enter a title for your puzzle.','Puzzle title'),480:word,832:tap('YN','Press Y to try placing the words again or N to continue.'),1040:enter('Enter the number of copies to print to the paper preview.','1'),1070:anyKey('Press a key for each printout, including the answer key if you chose one.')},
 'bubble-sort':{2160:next,3100:enter('Enter a menu number. 3 sorts colors. 5 opens the menu for numbers.','1–6'),3250:enter('Type 1 for normal speed or 2 for slow.','1 or 2'),3300:enter('Type 1 for vertical, 2 for horizontal or 3 for both.','1, 2 or 3'),3400:enter('Type 1 to sort numbers, 2 for colors or 3 to end.','1, 2 or 3'),4120:enter('Type Y to sort another list or N to finish.','Y or N'),500:next,540:next,3030:next,3350:next,3455:next,3460:next,3520:next},
 algebra:{
  170:enter('Enter any name. The lesson uses the first ten characters.','Name'),250:tap('YN','Press Y for the worked example or N to practice.'),
  300:{keys:'123456789',text:'Press 1–9 for the problem count. The five equations repeat. No Return needed.',example:'1–9 problems'},
  1090:tap('12345*','Choose a rule with 1–5 or press * to quit.'),1640:anyKey('Press any key to continue after the feedback.'),4090:example,
  1760:term('add'),1880:term('subtract'),2030:term('multiply by'),2240:term('divide by'),2360:side('left'),2450:side('right')
 },
 addition:{
  330:yesNo,375:next,496:tap('2','The worked example asks you to press 2.'),562:tap('1','The worked example asks you to press 1.'),
  1530:next,2910:next,1930:{keys:'0123456789*',text:'Press one digit at a time. Include zero for an empty carry. * ends practice.',example:'One digit or *'},
  2565:tap('MP','Press M for the main menu or P for more problems.')
 }
};
export function promptGuide(id:string,n:number,screen=''):Guide|undefined {
 if(id==='addition'&&n===4025){
  const text=screen.replace(/\s+/g,' ');
  if(text.includes('NUMBER OF COLUMNS'))return enter('Enter 1–9 for columns. This sampler always uses three.','1–9 columns');
  if(text.includes('NUMBER OF ROWS'))return enter('Enter 2–9 for rows. This sampler always uses three.','2–9 rows');
  if(text.includes('NUMBER OF PROBLEMS'))return enter('Enter how many problems to try, from 1 to 9.','1–9 problems');
  return enter('Use 1–10 letters for a name.','Name')
 }
 return notes[id]?.[n]
}
