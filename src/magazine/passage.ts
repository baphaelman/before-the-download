import locations from '../../catalog/locations.json';

// Measured on the verified 2,318 × 3,288 composite. Coordinates below
// refer to the crop used by the viewer, with the first row at the top.
// These are visual limits. Two files can share part of the same row.
export const issueKey='magazine-28';
export const games=['robot-minefield','grand-prix','kentucky-derby'];
export const issueStrips=locations.records['grand-prix'][0].boxes;
export type Span={id:string,start:number,end:number};
export const bands:Span[][]=[
 [{id:games[0],start:.04981,end:.62888},{id:games[1],start:.62888,end:.99468}],
 [{id:games[1],start:.03125,end:.20937},{id:games[2],start:.20937,end:.99522}]
];

// Edges of the sixteen sampled cells of one letter, in the same crops.
// Strip one ends with the E of OVER. Strip two resumes after its header.
export const join=[
 {name:'E',x:.13605,y:.99349,width:.17842,height:.00119},
 {name:'R',x:.14083,y:.03125,width:.18059,height:.00116}
];
// A pin points to a letter even when its actual row is too thin to see
// at page scale. Rotating the strip counterclockwise sends its top to
// the left and the leftmost byte to the bottom.
export function letterPin(i:number,view:'page'|'strip'|'horizontal'){
 const b=join[i],x=b.x+b.width/2,y=b.y+b.height/2;
 const [left,top,w,h]=issueStrips[i];
 const pin=document.createElement('span');
 pin.className='bytePin '+view+'Pin';
 pin.dataset.trace=b.name;
 pin.setAttribute('aria-hidden','true');
 pin.style.left=(view==='page'?left+x*w:view==='horizontal'?y:x)*100+'%';
 pin.style.top=(view==='page'?top+y*h:view==='horizontal'?1-x:y)*100+'%';
 const label=document.createElement('b');label.textContent=b.name;
 pin.append(label);
 return pin
}
export const stripColor=(id:string)=>['#006951','#174abe','#943e19'][games.indexOf(id)]||'#174abe';
// Two other issues also place file boundaries inside a strip. Keep
// the physical sequence number even when a title starts on strip 3.
const other:Record<string,Record<number,Span[]>>={
 'magazine-12':{
  // PREPAYMENT PLAN.T (an EXEC text file) ends a little under halfway down strip 3.
  3:[{id:'prepayment-plan',start:0.034525,end:0.476615},{id:'add-in-out',start:0.803281,end:0.994597}],
  4:[{id:'add-in-out',start:0.035093,end:0.145152}]
 },
 'magazine-14':{
  1:[{id:'menumaker',start:0.067013,end:0.893808}]
 },
 'magazine-19':{
  5:[{id:'comet-quiz',start:0.033887,end:0.352877}]
 },
 'magazine-20':{
  5:[{id:'comet-halley',start:0.033234,end:0.503155}]
 },
 'magazine-22':{
  2:[{id:'dino-math',start:0.037112,end:0.668682}]
 },
 'magazine-26':{
  4:[{id:'bongo-bash',start:0.034452,end:0.417445}]
 },
 'magazine-30':{
  3:[{id:'m-battleship',start:0.031179,end:0.260143}]
 },
 'magazine-38':{
  2:[{id:'scramble',start:0.048975,end:0.848218}]
 },
 'magazine-39':{
  2:[{id:'loan-reduction',start:0.036595,end:0.108118}],
  1:[{id:'scroll-demo',start:0.054191,end:0.583688}]
 },
 'magazine-43':{
  2:[{id:'organ-apple',start:0.047634,end:0.43202}],
  1:[{id:'beep-customizer',start:0.066645,end:0.971889}]
 },
 'magazine-44':{
  2:[{id:'scramble',start:0.047142,end:0.499164}]
 },
 'magazine-45':{
  2:[{id:'apple-badminton',start:0.032674,end:0.770064}]
 },
 'magazine-49':{
  2:[{id:'concentration',start:0.031863,end:0.553766}]
 },
 'magazine-50':{
  1:[{id:'spinner-demo1',start:0.118908,end:0.994128}]
 },
 'magazine-31':{
  2:[{id:'block',start:.039519,end:.417209},{id:'typeright',start:.417209,end:.991597}],
  3:[{id:'typeright',start:.032015,end:.579473},{id:'flash-math',start:.579473,end:.994163}],
  4:[{id:'flash-math',start:.033194,end:.994019}]
 },
 'magazine-32':{
  1:[{id:'castle-game',start:.045274,end:.973001}],
  2:[{id:'castle-game',start:.032922,end:.97342}],
  3:[{id:'castle-game',start:.03356,end:.454325},{id:'orrery',start:.454325,end:.995251}],
  4:[{id:'orrery',start:.033689,end:.994255}]
 }
};
export function fileBands(key:string,sequence:number,id:string):Span[]|undefined{
 // Separate sets on one page can both start at 1. For example Ant Race
 // and Apple Badminton each have a different second strip on page 45.
 const spans=key===issueKey?bands[sequence-1]:other[key]?.[sequence];
 return spans?.some(span=>span.id===id)?spans:undefined
}
export function focusPoint(part:Span,sequence:number){
 if(part.id==='grand-prix'){
  const letter=join[sequence-1];
  return (letter.y+letter.height/2)*100
 }
 return 50*(part.start+part.end)
}
