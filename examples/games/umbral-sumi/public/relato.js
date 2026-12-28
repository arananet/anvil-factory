'use strict';
const pages=[
 ['The promise','Ren, the most respected samurai on Mount Hiei, taught her daughter Hana to fold paper cranes. “Mother, if I ever get lost, I’ll leave you a trail of wings.”'],
 ['The abduction','One night, a ninja named Kuro took Hana from the village to a forest shrine. Hidden in the sleeve of her kimono were five paper cranes.'],
 ['The trail','At dawn, Ren found a paper crane on the path. One wing was shorter than the other. Hana always folded them that way.']
];
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
let page=0,prevFrame=null,blendTime=0,blendDuration=.68,plate=null;
function dissolve(duration=.68){
 const last=surface(scene.width,scene.height);last.drawImage(scene,0,0);
 prevFrame=last.canvas;blendTime=performance.now();blendDuration=duration
}
function overlay(dt){
 if(!prevFrame)return;
 const k=(performance.now()-blendTime)/(1000*blendDuration);
 c.save();
 if(k<.45){
  c.drawImage(prevFrame,0,0,W,H);
  c.globalAlpha=smooth(k/.45)
 }else c.globalAlpha=1-smooth((k-.45)/.55);
 c.fillStyle=paper;c.fillRect(0,0,W+2,H+2);c.restore();
 if(k>=1)prevFrame=null
}
function crane(g,x,y,s,turn=1){
 g.save();g.translate(x,y);g.scale(turn*s*.62,s*.62);g.lineJoin='round';g.lineWidth=.75;
 function part(a,col){poly(g,a,col);g.strokeStyle='#253030';g.stroke()}
 part([[-1,3],[8,-13],[13,-11],[9,-10],[6,3]],'#f5f4ec');
 part([[-3,4],[-15,-6],[3,2]],'#cbd0cc');
 part([[1,4],[12,-9],[7,4]],'#afb9b5');
 part([[-3,6],[-11,-13],[3,-2],[6,5]],'#fffef9');
 part([[-3,6],[3,-2],[7,4]],'#d8dedb');g.restore()
}
function hana(g,x,y,s,hug=0,dir=-1){
 g.save();g.translate(x,y);g.scale(dir*s,s);
 for(let side of [-1,1])stroke(g,side*2,-8,side*2,-.5,2.2,black);
 path(g,'M-3 -21 Q-5 -17 -4 -14 L-7 -3 Q-2 -1 7 -3 L4 -14 L5 -20Z',ink);
 path(g,'M-4 -20L4 -12L4 -15Z M4 -19L-3 -12L-2 -15Z M-4 -11H4V-13H-4Z','#e6e6dd');
 path(g,'M-3 -19L-7 -17L-9 -9L-4 -8L1 -16Z',ink);
 dot(g,0,-24,6,black);dot(g,-4,-29,3.1,black);
 path(g,'M1 -27L3 -24L4 -26L6 -23L5 -20L1 -20Z','#eee9dc');
 dot(g,4.5,-23,.48,black);stroke(g,-7,-30,-2,-28,.69,'#abb0a9');
 path(g,'M-4 -28Q-11 -27 -8 -14 Q-6 -17 -5 -21Z',black);
 stroke(g,3,-17,6+4*hug,-14-4*hug,3,ink);dot(g,7+4*hug,-14-4*hug,1.16,'#bcbeb5');
 g.restore()
}
function kuro(g,x,y,s,attack=0,face=-1,stagger=0){
 g.save();g.translate(x,y);g.scale(s*face,s);g.rotate(-stagger*.31);
 g.lineCap='round';g.lineJoin='round';
 const z=attack*7;
 stroke(g,-5,-21,-16,-44,2,black);stroke(g,-19,-39,-10,-42,1.6,black);
 path(g,'M-7 -24L4 -23L15 -3L20 -1L12 0L1 -10L-3 -15L-12 -4L-9 -1L-20 0L-14 -11Z',black);
 g.translate(z,-sin(t*2)*.67+3*attack);
 path(g,'M-7 -17L-10 -31L-5 -40L7 -39L10 -31L6 -19Z',ink);
 dot(g,2,-43,7.2,black);
 path(g,'M-5 -44L10 -44L8 -41L0 -42Z','#eae8de');
 stroke(g,5,-44,6,-42,1,black);
 path(g,`M-3 -45 Q-12 -48 -15 -44 T-32 ${-46+3*sin(5*t)} Q-19 -35 -12 -42 L-4 -43Z`,black);
 stroke(g,-7,-34,-18,-25,4,ink);stroke(g,-18,-25,-22,-18,3.3,black);
 stroke(g,6,-34,10+z,-27,5,ink);stroke(g,10+z,-27,14+z*1.64,-31+z*.8,4,ink);
 g.translate(14+z*1.64,-31+z*.8);g.rotate(-1.23+attack*1.68+stagger*1.6);
 if(mode!=='ending'){path(g,'M0 -1 Q16 -1 34 -6 Q25 -1 0 1Z',ink);stroke(g,1,-4,1,3,1.5,black)}g.restore()
}
function torii(g,x,y,k){
 g.save();g.translate(x,y);g.scale(k,k);
 for(let d of [-1,1]){
  g.save();g.scale(d,1);
  path(g,'M48 0L56 -155L70 -155L61 0Z M45 0L46 -20L65 -20L66 0Z',ink);
  stroke(g,59,-128,52,-22,1.15,'#e8e8df52');
  g.restore()
 }
 path(g,'M-100 -169 Q0 -146 100 -169 L94 -155 Q0 -134 -94 -155Z M-77 -151 Q0 -135 77 -151L74 -139 Q0 -126 -74 -139Z M-82 -122H82V-113H-82Z M-5 -147H5V-121H-5Z',black);
 g.strokeStyle=ink;g.lineWidth=2;g.beginPath();g.moveTo(-52,-111);g.quadraticCurveTo(0,-78,52,-111);g.stroke();
 for(let i=-2;i<=2;i++){
  g.save();g.translate(i*18,-96+i*i*2.2);g.rotate(-i*.16);
  path(g,'M-1 0L3 0L1 6H5L1 13H4L0 20H-3L0 11H-3L0 5H-2Z',black);g.restore()
 }
 g.restore()
}
function pagoda(g,x,y,s,col){
 g.save();g.translate(x,y);g.scale(s,s);
 stroke(g,0,-113,0,-161,1.6,col);
 for(let j=0;j<6;j++)dot(g,0,-132-j*4,2.7-j*.25,col);
 for(let j=0;j<4;j++){
  let u=1-j*.125;g.save();g.translate(0,-j*27);g.scale(u,1);
  g.fillStyle=col;g.fillRect(-31,-25,62,26);
  path(g,'M-59 -34Q-37 -26 0 -55Q34 -26 59 -34L42 -23Q0 -16 -42 -23Z',col);
  for(let i=-3;i<=3;i++)stroke(g,i*7,-16,i*7,-8,2,'#f7f6f294');g.restore()
 }g.restore()
}
function landscape(){
 const g=surface(W,H,min(2,scale*ratio)),random=rng(8104+page);
 g.fillStyle=paper;g.fillRect(0,0,W,H);
 let factor=min(1,W/570),y=H*.734;
 g.save();g.beginPath();g.rect(0,0,W,y+2);g.clip();
 const moonX=W*(page===1?.36:.63),moonY=y-(portrait?128:99);
 dot(g,moonX,moonY,68*factor,'#d2d5cf');
 if(page===1)dot(g,moonX+13*factor,moonY-10*factor,64*factor,paper);
 for(let layer=0;layer<4;layer++){
  const yy=y-100+layer*34,pts=[[0,y+9]];
  let wobble=0;
  for(let xx=0;xx<=W+3;xx+=2){
   wobble=wobble*.912+random()*3.4-1.7;
   pts.push([xx,yy+factor*(27*sin(xx*.017+layer*5)+13*sin(xx*.039+layer)+39*cos(xx*.009+layer*2))+wobble])
  }
  pts.push([W+3,y+9]);let wash=g.createLinearGradient(0,yy-60,0,yy+62);
  wash.addColorStop(0,['#c1c8c4','#a5aeac','#778988','#42514f'][layer]);wash.addColorStop(1,paper);
  poly(g,pts,wash);
  if(layer===1)pagoda(g,W*(page===1?.78:.23),y+1,factor*.89,'#647371')
 }
 if(page===1)torii(g,W*.68,y,.73*factor);
 for(let d of [-1,1]){
  g.save();if(d===-1){g.translate(W,0);g.scale(-1,1)}
  for(let j=0;j<13;j++){
   const x=random()*(portrait?.077:.15)*W,top=y-(1-x/(W*.22))*(150+random()*100);
   trunk(g,random,x,y,2+random()*3,random()*20-10,'#2c3d3b',top,true)
  }
  g.restore()
 }
 g.restore();const grad=g.createLinearGradient(0,portrait?268:201,0,y-80);grad.addColorStop(0,paper);grad.addColorStop(1,'#f7f6f200');
 g.fillStyle=grad;g.fillRect(0,0,W,y-78);
 for(let j=0;j<13;j++){
  let left=random()*.36*W; scratch(g,random,left,W-random()*.33*W,y+random()**2*10,.3+random()*1.25,ink)
 }
 for(let j=0;j<W*.12;j++){let x=random()*W;if(abs(x-W/2)>.16*W)grass(g,random,x,y+2,random()*1.8,black)}
 plate=g.canvas
}
function drawStory(){
 if(!plate)landscape();
 c.drawImage(plate,0,0,W,H);
 let s=min(2.18,W/172),y=H*.734,x=W/2;
 if(page===0){
  traveler(c,x-23*s,y,s,t,0,1,false,0,0,.77);hana(c,x+16*s,y,s*1.06);
  crane(c,x+2*s,y-19*s+sin(t*2)*1.5,.61*s)
 }else if(page===1){
  kuro(c,x+23*s,y,s,.075,1);hana(c,x-6*s,y,s,0,1);
  crane(c,x-58*s,y-7*s+sin(t*2)*2,.57*s)
 }else{
  traveler(c,x-28*s,y,s,t,0,1,false);
  for(let i=0;i<5;i++)crane(c,x+(3+i*15)*s,y-(6+i*i*2.8)*s+sin(i+t*2)*4,s*(.54-i*.035))
 }
 for(let [u,v,z,a] of leaves.slice(0,22)){
  let h=(v*255+22*t*z)%255;c.globalAlpha=.65*sin(PI*h/255);
  looseLeaf(c,W*u+sin(t+a)*14,y-244+h,z,t+a,ink)
 }c.globalAlpha=1
}
function tell(i){
 dissolve(.54);page=i;plate=null;mode='story';updateUI();ambience();
 $('storyTitle').textContent=pages[i][0];$('storyText').textContent=pages[i][1];
 $('next').textContent=i===2?'Find Hana':'Continue';
 $('skip').hidden=i===2;
 $('chapters').children[page].setAttribute('aria-current','step');
 [...$('chapters').children].forEach((v,j)=>{if(j!==i)v.removeAttribute('aria-current')});
 $('words').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:390,delay:195,fill:'backwards',easing:'ease-out'});
}
$('next').onclick=()=>page<2?tell(page+1):begin();
$('skip').onclick=()=>begin();
