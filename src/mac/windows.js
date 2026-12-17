import {define,Macintosh,SCREEN,initPort} from './toolbox.js';
import {Rgn,roundRgn} from './region.js';
import {P,BLACK,WHITE} from './quickdraw.js';
// Desktop and Window Manager. The desk pattern, the menu bar outline
// and the rounded screen corners are drawn here because there is no
// System file to draw them. They approximate the look of a 1986 Mac.
const BAR=20;
const W={kind:108,visible:110,hilited:111,goAway:112,strucRgn:114,contRgn:118,updateRgn:122,defProc:126,
 dataHandle:130,titleHandle:134,titleWidth:138,controls:140,next:144,pic:148,refCon:152,size:156};
export {W,BAR};
function desk(mac){
 const port=mac.wmgr,qd=mac.qd;
 const screen=Rgn.rect(0,0,SCREEN.height,SCREEN.width);
 const rounded=roundRgn(0,0,SCREEN.height,SCREEN.width,16,16);
 mac.thePort=port;
 qd.paint(screen,BLACK,8,port);
 qd.paint(Rgn.combine(rounded,Rgn.rect(0,0,BAR-1,SCREEN.width),'and'),WHITE,8,port);
 qd.paint(Rgn.rect(BAR-1,0,BAR,SCREEN.width),BLACK,8,port);
 qd.paint(mac.grayRgn,Array.from(mac.ram.subarray(0xa3c,0xa44)),8,port)
}
define({
 0xa912(){// InitWindows
  const port=this.newPtr(108);
  initPort(this,port);
  this.wmgr=port;this.w32(0x9de,port);
  this.grayRgn=Rgn.combine(roundRgn(0,0,SCREEN.height,SCREEN.width,16,16),Rgn.rect(0,0,BAR,SCREEN.width),'diff');
  const gray=this.newHandle(10);this.qd.setRegion(gray,this.grayRgn);this.w32(0x9ee,gray);
  desk(this);
  this.thePort=port
 },
 0xa930(){this.menuBar=[];this.menuChanged=true},// InitMenus
 0xa97b(){this.pop32()},// InitDialogs
 0xa9cc(){},// TEInit
 0xa9e6(){},// InitAllPacks
 0xa9e5(){this.pop16()},// InitPack
 0xa9b4(){},// SystemTask
 0xa9b3(){this.pop32();this.pop32()},// SystemClick
 0xa910(){this.w32(this.pop32()&0xffffff,this.wmgr)}// GetWMgrPort
});
Object.assign(Macintosh.prototype,{redrawDesk(){desk(this)}});
