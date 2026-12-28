'use strict';
const $=id=>document.getElementById(id),view=$('view'),ctx=view.getContext('2d',{alpha:false});
let g=ctx;
const {PI,cos,sin,abs,max,min,round,floor,hypot,atan2}=Math,clamp=(v,a=0,b=1)=>min(b,max(a,v));
const night='#070c20',dark='#04071a',blue='#182442',teal='#39e4f3',ice='#afffff',pink='#ff407d',gold='#ffad46',white='#effdff';
function random(s){return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
function box(c,x,y,w,h){g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h))}
function line(c,x,y,X,Y,w=1){
 let n=max(abs(X-x),abs(Y-y),1);g.fillStyle=c;
 for(let i=0;i<=n;i++)g.fillRect(round(x+(X-x)*i/n),round(y+(Y-y)*i/n),w,w)
}
function polygon(c,...p){g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(round(p[i]),round(p[i+1]));g.closePath();g.fill()}
function disc(c,x,y,r){for(let j=-floor(r);j<=r;j++){let w=round(Math.sqrt(r*r-j*j));box(c,x-w,y+j,2*w+1,1)}}
function glow(c,x,y,r,v=.6){
 let f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,c);f.addColorStop(1,c+'00');g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=v;box(f,x-r,y-r,2*r,2*r);g.restore()
}
function gradient(y,Y,...cols){let f=g.createLinearGradient(0,y,0,Y);cols.forEach((c,i)=>f.addColorStop(i/(cols.length-1),c));return f}
function text(s,x,y,c=white,k=9,align='left'){g.font='bold '+k+'px monospace';g.textAlign=align;g.fillStyle=c;g.fillText(s,round(x),round(y))}
function layer(f){let old=g,a=document.createElement('canvas');a.width=480;a.height=270;g=a.getContext('2d');f();g=old;return a}
function wire(x,y,u,v,b,c=night,w=1){for(let i=x;i<u;i++){let q=(i-x)/(u-x);box(c,i,y+(v-y)*q+b*4*q*(1-q),1,w)}}
function sign(x,y,col,s=1){
 g.save();g.translate(x,y);g.scale(s,s);box(night,-3,-3,17,51);box(col,-1,-1,13,47);box(night,0,0,11,45);
 for(let [a,b,u,v] of [[4,2,6,3],[1,5,9,5],[9,5,1,11],[5,9,5,13],[7,9,9,11],[1,20,9,20],[7,17,7,27],[5,26,7,27],[6,21,1,26],[2,33,4,35],[1,42,6,40],[6,40,9,35]])line(col,a,b,u,v);
 glow(col,5,21,29,.29);g.restore()
}
const palettes=[
 ['#100d35','#563167','#f26873','#312453','#182449','#3588a4'],
 ['#081737','#166492','#61d2d4','#215680','#123456','#2789ad'],
 ['#1b1020','#87343a','#ffb756','#753842','#381e38','#be6359'],
 ['#120f39','#443e90','#fc69ad','#472b73','#20214e','#666cbd'],
 ['#02172d','#145670','#31c8bf','#164562','#0b2b45','#2595af'],
 ['#250f2b','#90345e','#ff8751','#632253','#291d45','#a94674']
];
function tower(x,y,w,d,a,r){
 let color=d===2?night:a[d+3],shade=d===2?'#122140':a[d+4],f=round(w*.23);
 box(color,x,y,w,270-y);box(shade,x,y,f,270-y);box(color,x+f*.48,y-4,w*.66,5);
 for(let j=0;j<4;j++){let m=x+floor(r()*w),h=floor(r()*28);box(color,m,y-h,1,1+h);box(r()>.5?pink:ice,m,y-h,1,1)}
 for(let i=0;i<w-4;i+=4){
  let c=[gold,ice,'#49a0da',pink][floor(r()*4)];
  for(let j=4;j<265-y;j+=5)if(r()>.42)box(r()>.72?c:shade,x+i+1,y+j,1+floor(r()*3),r()<.16?2:1)
 }
 if(w>25){
  for(let h=10;h<260-y;h+=17)box(color,x-1,y+h,w+3,3);
  let c=r()<.52?pink:teal;box(c,x+w-4,y+1,1,w*1.9);glow(c,x+w-4,y+17,12,.31)
 }
}
function skyline(i,menu){
 let a=palettes[i],r=random(271+i*77),x=menu?291:114+i*43,y=i===5?106:66;
 box(gradient(0,176,a[0],a[1],a[2]),0,0,480,270);
 for(let n=0;n<180;n++)box('#fff3',r()*480,r()*95,r()*3,1);
 glow(a[2],x,y,122,.55);
 if(!i||i===3||i===5){
 let radius=menu?44:33;
 disc(i===5?'#ffe29b':'#99edf2',x,y,radius);glow('#8bcbf9',x,y,radius*1.7,.52);
 for(let j=-radius;j<=radius;j+=3){let h=Math.sqrt(radius*radius-j*j);box('#3e89bd30',x-h,y+j,2*h,1)}}
 for(let n=0;n<60;n++)box('#b07fc03b',r()*480-40,18+r()*99,12+r()*91,1+r()*2);
 for(let d=0;d<2;d++){
  for(let j=-9;j<480;){
   let w=8+floor(r()*(d?35:21)),h=round(64+r()*73)+d*18;
   if(d===1&&abs(j-x)<30)h+=40;
   tower(j,h,w,d,a,r);j+=w-1
  }
  box(gradient(48,198,a[1]+'12',a[2]+'9b'),0,0,480,235)
 }
 for(let j=0;j<6;j++){let X=(j*91+54*i+38)%478-22,Y=round(75+r()*82);if(abs(X-x)<34)Y+=55;tower(X,Y,round(18+r()*29),2,a,r)}
 for(let k=0;k<2;k++){
  let y=153+k*27;box(blue,0,y,480,5);box(a[5],0,y,480,1);
  for(let j=0;j<480;j+=36){box(night,j,y+5,5,70);line(blue,j+3,y+22,j+22,y+4,2);box(gold,j+1,y+2,3,1)}
 }
 box(gradient(112,234,a[4]+'00',a[4],night),0,105,480,170);
 for(let j=0;j<760;j++)box(r()<.5?a[5]+'60':a[2]+'66',r()*480,202+r()**1.6*68,1+r()*14,1);
 if(!menu){
  for(let X of [0,445]){
   box(night,X,0,35,270);
   for(let q=0;q<5;q++){
    let u=X+q*7;box('#19253f',u,0,4,270);box('#354360',u,0,1,266);
    for(let j=q*7;j<260;j+=42)box(dark,u-1,j,7,3)
   }
   for(let j=0;j<6;j++)box(dark,X,j*46,35,5)
  }
  let z=(i%2)?81:382;box(night,z,0,36,186);box(blue,z+3,0,6,184);box(a[5],z+9,0,1,186);
  for(let j=5;j<185;j+=11){box(blue,z+14,j,19,6);box(j%2?a[2]:a[5],z+17,j+2,8,1)}
  sign(z-3,36,i%2?teal:pink,1.3);
  if(i===2||i===4){
   for(let j=0;j<11;j++){
    let v=51*j-28;box('#070e22bf',v,0,12,200);line('#1c3049',v,26,v+51,102,3);box(a[5],v,0,1,195)
   }
   box('#0b1023',0,0,480,28);for(let j=40;j<480;j+=90){box(a[2],j,28,34,2);glow(a[2],j+16,29,37,.55)}
  }
  for(let j=0;j<5;j++)wire(0,-6+j*5,480,4-j*6,24+8*j,dark,j===2?3:1)
  box(gradient(0,37,dark,'#04071a00'),0,0,480,37)
 }else{
  tower(403,13,63,2,a,r);tower(0,10,43,2,a,r);sign(434,34,pink,2);
  wire(0,-18,476,11,46,dark,2);wire(0,-16,474,17,51);wire(283,-16,480,35,24,dark,3);
  for(let j=0;j<6;j++)box(night,458+j*4,0,3,250)
 }
}
function craft(x,y,d,s,c){
 g.save();g.translate(round(x),round(y));g.scale(d*s,s);
 polygon(night,-22,1,-18,-3,-12,-3,-6,-8,6,-7,13,-3,22,-1,25,1,16,4,-17,4);
 polygon('#4186ab',-10,-3,-5,-7,4,-6,10,-3);box('#2b3759',-19,-1,39,2);box(ice,16,0,8,1);
 box(c,-22,-1,6,2);box(teal,-14,4,7,1);box(teal,10,4,7,1);
 glow(c,-20,0,11,.68);glow(ice,22,0,7,.48);g.restore()
}
function air(t,i){
 let r=random(838),a=palettes[i];
 if(i!==2&&i!==4)for(let j=0;j<6;j++){let d=j%2?-1:1,x=((t*(13+j*5)+137*j)%610)-60;
 craft(d<0?480-x:x,49+(j*37+i*8)%110,d,.3+(j%3)*.17,pink)}
 if(i!==2&&i!==4){
 for(let n=0;n<172;n++){
  let x=r()*510,y=(r()*300+t*(101+r()*121))%300-20;
  line(n%5?'#96d9ff46':'#e3faff85',x-y*.1,y,x-y*.1-1,y+3+r()*6)
 }}
 for(let n=0;n<36;n++){let x=r()*480,y=230+r()*40;box(a[2]+'66',x+sin(n+t*2)*5,y,2+r()*15,1)}
}
function deck(x,y,w,id){
 let r=random(round(x*47+y));
 box(dark,x,y,w,12);box('#607794',x,y,w,2);box(ice,x,y,w,1);
 for(let j=0;j<w-10;j+=12){
  box('#25314a',x+j,y+3,11,5);box('#344461',x+j,y+4,8,1);
  box(night,x+j+2,y+6,8,2);if(r()>.54)box(id%2?pink:teal,x+j+3,y+6,6,1)
 }
 if(y>209){
  for(let j=0;j<w-20;j+=26){
   box('#0d162e',x+j,y+12,23,60);line('#34405a',x+j,y+15,x+j+20,y+33,2);line(dark,x+j+18,y+14,x+j,y+31,3)
  }
 }else{
  for(let k=6;k<w-22;k+=63){polygon(night,x+k,y+12,x+k+23,y+12,x+k+8,y+23);box('#243755',x+k+4,y+12,3,9)}
  wire(x+6,y+12,x+w-7,y+11,6+r()*18,night)
 }
 for(let j of [x,x+w-10]){box(gold,j,y,10,2);box('#ffe5a0',j,y,3,2);glow(gold,j+5,y,9,.24)}
}
function district(i,t){
 if(i===1){
  let x=round(t*59%825)-343;
  for(let j=0;j<5;j++){
   let u=x+j*67;
   box('#0e2145',u,139,66,13);box('#507791',u+1,139,64,1);
   for(let w=3;w<61;w+=7)box('#baa687',u+w,142,5,3);
   box('#be4574',u+2,149,63,1);box(ice,u+64,147,2,2)
  }
 }
 if(i===2||i===4){
  let c=i===2?'#9f6c58':'#227784';
  for(let k of [0,1]){
   let x=k?312:123,y=k?151:97,r=k?39:51;
   disc('#0c1020',x,y,r);disc(c,x,y,r-2);disc('#12182e',x,y,r-4);
   g.save();g.translate(x,y);
   for(let j=0;j<9;j++){
    let a=j*PI*2/9+t*(k?.41:-.34);g.save();g.rotate(a);
    polygon('#27324a',3,3,9,-7,r-7,-8,r-9,4,22,9);line(c,10,-7,r-8,-8);g.restore()
   }
   disc(night,0,0,11);disc(c,0,0,7);disc(blue,0,0,5);
   for(let j=-r+4;j<r;j+=4){let w=Math.sqrt(r*r-j*j);box('#030816aa',-w,j,2*w,1)}
   g.restore()
  }
 }
 if(i===3){
  g.save();g.translate(132,44);box('#111735',-3,-3,105,92);box('#e9438b',0,0,99,85);box('#431e58',1,1,97,83);
  box(gradient(1,84,'#3b1153','#e04681'),2,2,95,81);
  disc('#ffbc8f',35,40,27);
  polygon('#1c1239',14,82,18,68,28,58,24,46,24,25,32,15,45,15,54,24,53,33,58,41,54,42,53,49,42,50,41,58,60,66,67,82);
  disc('#261844',22,22,13);line(gold,8,31,41,9);line('#fb8c86',46,27,54,29,2);
  if(t%3>.13)box(ice,46,31,7,2);
  box(pink,44,35,5,1);box('#ec966a',48,45,6,1);line(teal,28,58,51,71,3);
  sign(76,9,ice,1.4);
  for(let j=3;j<84;j+=3)box('#22184088',2,j,95,1);
  box('#ffffff33',2,3+(t*19)%75,95,4);g.restore()
 }
 if(i===5){
  for(let j=0;j<9;j++){
   let y=46+j*19;box('#0e1431',211,y,33,20);line('#473957',211,y,242,y+19,2);line('#493a5b',242,y,211,y+19,2);box('#894460',211,y,33,1)
  }
  box(night,225,23,5,40);box(pink,226,32,3,2);glow(pink,227,33,13);
  let u=sin(t*.65)*406;
  polygon('#fff2a021',227,44,227+u,3,227+u,92);box(gold,216,40,22,5);glow(gold,227,43,21)
 }
}
