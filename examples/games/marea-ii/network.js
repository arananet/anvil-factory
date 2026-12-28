'use strict';
function ring(x,y,r,c){
 g.strokeStyle=c;g.lineWidth=1;g.beginPath();g.arc(round(x),round(y),r,0,PI*2);g.stroke()
}
function marker(x,y,c,label){
 let h=round(y+sin(time*4)*2);
 box(night,x-10,h-13,21,11);text(label,x,h-5,c,8,'center');polygon(c,x-4,h-1,x+4,h-1,x,h+3)
}
function extras(){
 if(L.lift){
  let [j,y0,y1]=L.lift,[x,y,w]=L.floor[j];
  for(let u of [x+6,x+w-6]){
   box(night,u-2,24,5,y0-12);box('#6886ae',u,25,1,y0-13);
   for(let k=y1;k<y0;k+=8)box('#54929c',u-2,k,4,1);
   box(gold,u-3,y-7,7,8);glow(gold,u,y-4,8)
  }
  for(let v of [y1,y0]){box('#6fd3f778',x,v,w,1);box(teal,x,v,4,2);box(teal,x+w-4,v,4,2)}
  let m=x+w/2;box(night,m-10,y-14,20,14);text(L.lower?'▼':'▲',m,y-4,teal,10,'center')
 }
 if(L.cell&&!cell){
  let [x,y]=L.cell;box(night,x-8,y-21,16,21);box(teal,x-4,y-23,8,3);
  box('#4674a2',x-6,y-19,12,17);box(night,x-5,y-18,10,15);
  for(let j=0;j<3;j++)box(ice,x-3,y-8-j*4,6,3);
  glow(teal,x,y-12,26,.41);marker(x,y-30,ice,'+')
 }
 if(L.rescue&&!rescued.includes(index)){
  let [x,y]=L.rescue;
  box('#4c2959',x-7,y-15,12,15);box('#bc98df',x-5,y-20,8,7);box(night,x-4,y-18,8,3);
  line('#9368c8',x-4,y-11,x-11,y-4,4);box(night,x-12,y-3,19,3);
  line('#e1a7ff',x+2,y-13,x+8,y-17+sin(time*4)*3,2);
  glow('#ab4ede',x,y-13,21,.48);marker(x,y-27,'#ecc6ff','SOS')
 }
 for(let [x,y,off] of relays){
  let c=off?'#47647d':gold;box(night,x-9,y-24,19,24);box(c,x-6,y-22,13,20);box(night,x-4,y-21,9,18);
  if(!off){glow(gold,x,y-12,20);marker(x,y-32,gold,'E');if(foes.length)line('#6effec9c',x,y-24,foes[0].x,foes[0].y)}
 }
}
function boxes(){
 for(let [x,y] of L.cover||[]){
  let active=safe()&&touchPoint([x,y]);
  box('#081224',x-19,y-26,38,26);box(active?teal:'#74879a',x-19,y-26,38,2);
  box('#283854',x-17,y-23,34,21);box('#101b34',x-15,y-20,30,16);
  for(let j=0;j<4;j++)line('#3c4f68',x-13+j*7,y-6,x-8+j*7,y-18,2);
  box(night,x-8,y-19,16,13);text('▼',x,y-9,active?teal:ice,8,'center');
  box(active?teal:'#648192',x-16,y-3,31,1)
 }
}
function sights(d){
 if(!d.boss&&hypot(p.x-d.x,p.y-d.y)>216){ring(d.x,d.y,19,'#69bffaae');return}
 if(d.stun>0){
  for(let j=0;j<3;j++)box(teal,d.x+cos(time*6+j*2)*12,d.y-15+sin(time*6+j*2)*3,3,2);return
 }
 if(d.target){
  let [x,y]=d.target;
  let c=d.cd<.3?pink:gold;g.save();g.globalAlpha=clamp(1-d.cd,.24,.83);
  g.setLineDash([4,3]);g.lineWidth=1;g.strokeStyle=c;g.beginPath();g.moveTo(d.x,d.y);g.lineTo(x,y);g.stroke();g.restore();
  ring(x,y,6+d.cd*8,c);line(c,x-3,y,x+3,y);line(c,x,y-3,x,y+3)
 }
 if(d.boss&&shield()){ring(d.x,d.y,29,teal);glow(teal,d.x,d.y,35,.3)}
}
function radar(){
 let heat=p.hot?pink:p.heat>.67?gold:'#8ca2bd';
 box('#273952',98,7,34,4);box(heat,98,7,34*p.heat,4);
 box('#273952',98,14,34,3);box(teal,98,14,34*(1-emp/5),3);
 text('SOS '+rescued.length+'/3',327,16,'#e6bcff',8,'center');
 if(pulse>0){g.save();g.globalAlpha=clamp(pulse*3);ring(p.x,p.y-21,156*(1-pulse/.52),teal);ring(p.x,p.y-21,144*(1-pulse/.52),ice);g.restore()}
}
function instruction(){
 if(sweep>0&&p.y>194)return 'Get to a walkway or take cover!';
 if(over)return 'NO SIGNAL  ·  Restarting sector';
 if(p.hang)return mobile?'◀ ▶ Swing   ▲ Climb   ▼ Drop':'← → Swing    ↑ Climb    ↓ Drop';
 if(p.climb)return '';
 if(L.cell&&!cell&&touchPoint(L.cell))return 'E   /   TAKE BATTERY';
 if(!rescued.includes(index)&&touchPoint(L.rescue))return 'E   /   CALL FOR RESCUE';
 if(relays.some(v=>!v[2]&&touchPoint(v)))return 'E   /   BREAK ANCHOR';
 if(!linked&&touchPoint(L.terminal,26)){
  if(index===endRoom&&foes.length)return 'Destroy the guardian';
  if(L.cell&&!cell)return 'Find the blue battery';
  return L.grid?'E   /   REPAIR CIRCUIT':'E   /   ACTIVATE TERMINAL'
 }
 if(nearExit()&&index<endRoom)return linked?'E   /   EXIT':'Activate the amber panel';
 if(p.aim>.25&&foes.length&&!foes[0].boss&&foes.every(d=>hypot(p.x-d.x,p.y-d.y)>216))return 'Move closer to bypass the blue shield';
 if(p.hot)return 'Overheated · Cooling down';
 if(safe())return 'In cover · Release ↓ to stand';
 if(noticeT>0&&elapsed>2.9)return notice;
 if(index===0&&p.x<165)return p.x<79?(mobile?'Move with ▶':'Move with → or D'):(cell?'Run and hold jump to climb':'Find the blue battery');
 if(index===0&&linked&&p.x<360)return 'Jump the gap and enter the blue door';
 if(index===1&&p.x<94)return 'Stop by a crate and press ↓';
 if(index===1&&p.x<160)return 'Press ↓ while running to roll';
 if(index===2&&!linked&&p.y>178)return p.x>255?'Return to the lower left platform':'Jump right from the left edge';
 if(index===8&&!rescued.includes(8)&&p.x<104&&p.y<120)return 'SOS below · Hold ↓ and press E';
 if(index===3&&cell&&!linked&&p.y>196)return 'Go left and climb onto the sign';
 if(index===4&&!cell)return 'Ride the lift. Battery at top left';
 if(index===6&&p.x<200)return 'C   /   Pulse to disable lasers';
 if(index===endRoom&&foes.length)return shield()?'Press E to break both anchors':'Dodge the laser and fire at the core';
 if(noticeT>0)return notice;
 if(linked)return 'Head for the blue exit  →';
 if(L.cell&&!cell)return 'Find the blue battery';
 if(foes.length)return mobile?'✛ Fire     C Pulse':'X Fire     C Pulse';
 return 'Find the amber terminal'
}
function gridUI(){
 shade();
 box('#0a152bf5',70,24,340,222);box(teal,70,24,340,2);box('#4388ab',70,244,340,2);
 text('RESTORE LINK',240,45,ice,13,'center');
 text('Rotate the tiles to connect both ends.',240,61,white,9,'center');
 let active=liveCells();
 for(let j=0;j<9;j++){
  let x=179+j%3*41,y=72+floor(j/3)*41,col=active.has(j)?teal:'#617791';
  box(puzzle.sel===j?gold:'#29405f',x,y,40,40);box('#0c1d35',x+2,y+2,36,36);
  for(let [mask,a,b] of [[1,0,-20],[2,20,0],[4,0,20],[8,-20,0]]){
   if(puzzle.tiles[j]&mask){line(col,x+17,y+17,x+17+a,y+17+b,6);line(active.has(j)?white:'#8da3ba',x+19,y+19,x+19+a,y+19+b,1)}
  }
  disc(col,x+20,y+20,5);disc(night,x+20,y+20,2)
 }
 box(teal,153,130,26,6);box(puzzle.done?teal:gold,301,130,25,6);
 text('GRID',146,137,teal,10,'right');text('GATE',335,137,gold,10);
 text(puzzle.done?'LINK ONLINE':mobile?'Tap a tile to rotate':'Arrows to select · E or Enter to rotate',240,211,ice,9,'center');
 text('BACK',240,235,gold,10,'center')
}
