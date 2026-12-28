'use strict';
function portrait(t){
 g.save();g.translate(317,38);g.scale(1.48,1.48);
 const shade='#542a54',skin='#cb6460',tan='#ffae79',deep='#271c43',navy='#101634',blue='#224068',blue2='#306998',shine='#52d1db';
 let p=polygon;
 p(dark,52,27,74,18,86,20,98,34,105,58,112,69,95,61,89,52,96,74,119,94,103,91,91,84,77,63,73,42);
 p(blue,71,24,82,21,96,35,103,58,96,49,90,36,78,29);p('#594078',79,20,88,20,99,32,105,51,95,36);
 p(dark,25,90,57,73,82,65,91,72,85,96,111,113,143,159,-34,159,-23,131,10,113);
 p(blue,83,89,101,109,116,117,129,134,140,158,91,158,75,131,47,128);
 p('#152548',84,105,94,105,120,134,115,135,93,118,77,124,67,118);
 p(shade,0,124,18,105,47,82,60,102,19,134,-6,157,-29,157);
 p('#d14850',-25,141,-7,123,17,109,-12,135,-29,153);p(pink,-29,144,-21,133,10,113,-11,131);
 p(blue2,86,102,110,111,118,119,125,133,116,123,99,113);
 p(shade,18,32,47,21,65,48,57,73,69,89,34,112,32,85,17,81);
 p(skin,9,32,30,16,58,29,50,56,40,75,25,87,14,87,10,83,11,78,8,75,10,72,7,70,8,66,1,64,0,62,10,48,7,42);
 p(tan,8,34,28,27,23,42,12,44,10,49,15,50,14,55,4,62,9,64,10,68,16,69,9,70,11,72,16,73,11,74,15,78,13,81,18,85,14,86,10,83,10,78,8,75,10,72,7,70,8,66,0,64,-1,62,9,48,6,42);
 p(shade,18,47,32,42,27,56,18,56,14,52);p(deep,9,46,32,40,23,46,15,49);p(navy,12,50,24,49,19,54,13,54);
 box(tan,15,51,4,2);box(ice,14,51,2,2);box(white,13,51,1,1);
 p('#f99265',13,57,27,54,22,60,12,65);p(shade,23,64,39,51,44,56,31,76,24,82,18,83,28,73);p(deep,6,71,19,70,13,72);
 line(deep,3,64,11,64);box(white,1,62,4,1);line('#ffca8c',19,58,23,57);
 p(deep,24,87,49,65,48,78,30,92);p(navy,37,87,51,69,69,86,48,98);
 p(navy,2,40,-3,29,5,15,19,6,10,5,38,0,53,2,71,13,78,30,74,55,62,72,60,58,50,69,39,73,43,59,35,57,28,67,34,48,32,34,22,39,9,41,21,32);
 p(blue,0,32,5,16,25,6,42,3,62,11,71,21,55,16,49,22,34,19,15,31,19,24);
 p(blue2,4,22,11,13,32,5,45,5,30,8,16,17,27,14,17,20,3,28);
 p(shine,-2,30,6,13,22,6,14,5,40,-1,56,3,29,3,11,13,4,21);
 p(blue2,53,7,70,14,77,26,76,34,70,22);p(deep,24,26,42,17,62,22,41,23,34,30,29,43,26,55,27,31);
 p(blue,27,30,36,22,30,39,24,48);p(blue,50,30,68,24,72,37,61,48);
 for(let n=0;n<6;n++)line(n===3?teal:blue2,3+n*4,28-n,13+n*5,20-n);
 p(navy,50,36,52,13,58,13,65,41);line(shine,54,14,57,32,2);
 disc(dark,55,48,16);disc(blue2,55,48,14);disc(blue,56,49,13);disc(navy,55,48,10);disc('#c44852',55,48,7);disc(gold,55,48,6);disc(navy,55,48,4);box(ice,54,46,2,4);
 line(blue2,47,54,34,62,2);line(teal,47,54,35,61);box(navy,31,59,6,4);box(ice,31,60,5,1);
 glow(gold,53,48,12,.43);line(shine,69,48,78,24);box(pink,77,23,2,3);
 p(navy,14,109,8,89,22,93,37,101,81,69,87,69,83,98,49,123,21,137);
 p(blue,15,107,10,92,26,99,32,109,79,76,80,92,43,117,26,130);
 p(blue2,31,108,79,73,82,78,53,94);p(gold,24,108,78,70,88,67,84,72,74,75,33,105,25,111);
 line(ice,27,107,78,70);line(pink,10,90,22,95,2);line('#526393',42,121,74,98,2);
 p(navy,87,125,108,130,116,144,96,139);p(gold,90,128,95,129,101,138,96,136);
 for(let n=0;n<3;n++)line('#68becd',97+4*n,130+n,102+4*n,138+n);
 for(let n=0;n<8;n++)box(shine,48+n*3,112-2*n,2,1);
 if((t%4.8)<.13)box(shade,13,50,8,4);g.restore()
}
// Two-link inverse kinematics for planted shoes and climbing hands.
function joint(x,y,u,v,l,h,bend){
 let dx=u-x,dy=v-y,d=max(.01,hypot(dx,dy)),a=clamp((l*l-h*h+d*d)/(2*d),0,l),b=bend*Math.sqrt(max(0,l*l-a*a));
 return [x+(dx*a+dy*b)/d,y+(dy*a-dx*b)/d]
}
function limb(x,y,u,v,w,c,h){
 let l=hypot(u-x,v-y)||1,a=(v-y)/l*w*.5,b=(x-u)/l*w*.5;
 polygon(c,x+a,y+b,x-a,y-b,u-a*.72,v-b*.72,u+a*.72,v+b*.72);
 line(h,x+a*.77,y+b*.77,u+a*.64,v+b*.64)
}
// Poses are in local pixel space. Between contacts we interpolate the targets,
// then solve the limbs so that wrists and soles remain attached to the surface.
const mix=(x,y,u)=>x+(y-x)*u;
function pose(table,u){
 let j=1;while(j<table.length-1&&u>table[j][0])j++;
 const a=table[j-1],b=table[j],f=clamp((u-a[0])/(b[0]-a[0]));
 return a.slice(1).map((v,k)=>mix(v,b[k+1],f))
}
// Time, shoe, swing wrist, toe pitch. During stance the shoe travels
// backwards by exactly the character's horizontal displacement.
const stride=[[0,9,-1,-6,6,-1],[.12,2.52,-1,-3,9,0],[.24,-3.96,-1,4,7,0],[.34,-9.36,-1,10,3,2],[.43,-13,-6,12,0,3],[.55,-12,-13,11,1,3],[.66,-5,-14,7,5,3],[.77,4,-11,1,9,2],[.90,11,-6,-4,7,0],[1,9,-1,-6,6,-1]];
const stroll=[[0,8,-1,-3,12,-1],[.25,1,-1,2,12,0],[.54,-7.12,-1,6,10,1],[.68,-6,-4,4,11,2],[.84,3,-4,-2,12,1],[1,8,-1,-3,12,-1]];
// Hip, upper spine, chin, planted hand, leading ankle, trailing ankle.
const tumble=[
 [0,0,-17,5,-26,8,-31,12,-19,9,-1,-9,-2],
 [.12,0,-11,7,-17,11,-21,14,-6,7,-1,-10,-2],
 [.25,-3,-12,6,-12,10,-10,10,-1,1,-1,-12,-6],
 [.38,-5,-16,3,-10,5,-5,8,-1,-4,-8,-14,-12],
 [.5,-3,-16,-3,-7,0,-4,6,-2,6,-15,1,-21],
 [.62,1,-10,-8,-6,-12,-7,0,-3,11,-7,7,-15],
 [.75,0,-5,-7,-12,-7,-17,2,-10,10,-1,5,-3],
 [.88,0,-7,4,-15,8,-18,13,-14,8,-1,-3,-1],
 [1,0,-16,5,-25,8,-30,13,-22,10,-1,-8,-2]
];
function actor(p,t){

 const air=p.floor<0,roll=p.roll>0,climb=p.climb>0,shoot=p.aim>0&&!p.hang&&!climb&&!roll;
 const speed=abs(p.vx),low=p.low||0,cycle=p.phase%1,sprint=clamp((speed-50)/58);
 const moving=clamp((speed-3)/37),land=sin(PI*clamp(p.land/.21)),breath=sin(t*3.2)*.45;
 const lean=(p.lean||0)*p.face;
 const strideY=pose([[0,0],[.14,2],[.32,0],[.43,-1.4],[.5,0]],cycle%.5)[0];
 let hx=-low*2,hy=-20+low*10+land*5+moving*strideY;
 let sx=hx+1.4+lean*4+land*2.4+low*3,sy=hy-11+low*4+breath;
 let nx=sx+1.7+lean,ny=sy-5,wrists=[],ankles=[],hands=0;
 for(let j=0;j<2;j++){
  let u=(cycle+j*.5)%1;
  let walk=pose(stroll,u),[x,y,a,b,toe]=pose(stride,u).map((v,i)=>mix(walk[i],v,sprint));
  ankles[j]=[mix(j?5:-5,x,moving)+low*(j?3:-3),mix(-1,y,moving),toe*moving];
  wrists[j]=[sx+mix(j?1:4,a,moving),sy+mix(12,b,moving)]
 }
 if(low>.15)for(let j=0;j<2;j++){wrists[j][0]+=low*5;wrists[j][1]=min(-3,wrists[j][1])}
 if(air){
  let u=clamp((p.vy+252)/512);
  hy=-18+4*sin(PI*u);sx=3+3*sin(PI*u);sy=hy-10;nx=sx+2;ny=sy-5;
  let a=pose([[0,-10,-1,8,-7,10,-6,-9,6],[.26,-13,-9,8,-11,12,-4,-10,4],[.5,-10,-11,8,-8,10,-1,-9,3],[.8,-5,-5,9,-1,11,6,-7,7],[1,-3,-2,6,-1,8,8,-6,8]],u);
  ankles=[[a[0],a[1],2],[a[2],a[3],0]];wrists=[[sx+a[4],sy+a[5]],[sx+a[6],sy+a[7]]]
 }
 if(p.hang||climb){
  const u=p.hang?0:clamp(1-p.climb/.62),ex=(p.edge-round(p.x))*p.face,ey=round(p.ledgeY)-round(p.y);
  const a=pose([[0,-2,-16,1,-27,2,-32,-4,-1,2,-8],[.27,-4,-16,0,-27,3,-32,-5,-2,2,-12],[.52,-3,-14,5,-23,8,-28,-7,-3,5,-12],[.72,-3,-10,4,-17,7,-22,-8,1,5,-2],[1,0,-16,3,-25,5,-30,-5,-1,5,-1]],u);
  [hx,hy,sx,sy,nx,ny]=a;ankles=[[a[6],a[7],2],[a[8],a[9],1]];
  // The hands stay in world space. The shoulders travel less than the hips.
  if(p.grip){
   const h=p.grip,k=1-clamp(u/.43),weight=k*k*(3-2*k);
   const sw=sin(h.angle),leg=sin(h.legs),anchor=ex-6+2.5*sw;
   const chestY=ey+10.4+breath*.72;
   const hipX=anchor+13.5*sw,hipY=chestY+11.6*cos(h.angle);
   const feet=hipX+15*leg;
   sx=mix(sx,anchor,weight);sy=mix(sy,chestY,weight);
   hx=mix(hx,hipX,weight);hy=mix(hy,hipY,weight);
   nx=mix(nx,anchor+.65-1.6*sw,weight);ny=mix(ny,chestY-5.1,weight);
   for(let j=0;j<2;j++){
    let a=ankles[j],bend=j?1.6*sin(h.age*4.4)+3:0;
    a[0]=mix(a[0],feet+(j?2:-4)-.7*h.spin,weight);
    a[1]=mix(a[1],hipY+cos(h.legs)*16.6-bend,weight);
   }
  }
  let release=clamp((u-.64)/.3);
  wrists=[0,1].map(j=>[mix(ex+j*3,sx+(j?6:-5),release),mix(ey-1,sy+9,release)]);
  if(u>.46&&u<.85)ankles[1]=[ex+6,ey-1,0]
 }
 if(roll){
  let a=pose(tumble,1-p.roll/.52);
  [hx,hy,sx,sy,nx,ny]=a;wrists=[[a[6]-2,a[7]],[a[6],a[7]]];ankles=[[a[10],a[11],1],[a[8],a[9],0]]
 }
 if(p.hurt>0&&!p.hang&&!climb){sx-=4;nx-=7;sy+=2;ny+=4}
 if(p.use>0&&!air){wrists[1]=[sx+10,sy-1];nx+=1}
 let angle=p.pitch||0,dx=cos(angle),dy=sin(angle);
 if(shoot){
  sx-=p.recoil*14;nx=sx+1;ny=sy-4;
  for(let j=0;j<2;j++)wrists[j]=[sx+dx*(11+2*j),sy+dy*(11+2*j)+1-j]
 }
 g.save();if(p.inv>0&&floor(t*15)%2===0)g.globalAlpha*=.58;g.translate(round(p.x),round(p.y));g.scale(p.face,1);
 function leg(j){
  let [x,y,toe]=ankles[j],bend=roll&&p.roll<.31?-1:1;
  let [k,b]=joint(hx,hy,x,y,10.8,10.4,bend);
  let col=j?'#445477':'#1b2942',hi=j?'#9cb0be':'#62728a';
  limb(hx,hy,k,b,6.5,col,hi);disc(col,k,b,2.2);
  limb(k,b,x,y,4.5,j?'#1b3054':'#101c36',hi);
  box(j?'#bc6a41':'#6e4954',k-1,b-1,4,2);
  line(night,x-1,y-2,x+3,y+toe-2,3);line(j?ice:'#50758a',x-1,y,x+5,y+toe)
 }
 function arm(j){
  let [u,v]=wrists[j],x=sx+(j?-1:1)+(p.hang&&j?2:0),y=sy+1;
  let [k,b]=joint(x,y,u,v,7.2,7.5,-1);
  if(!shoot&&!air&&!roll&&u<x+3){k=x-5;b=y+5}
  if(shoot&&dy<.6){k=x+5*dx;b=y+5+5*dy}
  const c=j?'#ef6b36':'#943758',h=j?'#ffd982':'#c9686a';
  limb(x,y,k,b,4.7,c,h);disc(c,k,b,1.9);limb(k,b,u,v,3.5,j?'#263e5b':night,j?teal:'#687198');
  box(j?tan:'#846675',u-1,v-1,3,3)
 }
 const tan='#ffc188';
 leg(0);arm(0);leg(1);
 limb(hx,hy,sx,sy,10,'#a93d43','#fb5b45');
 limb(sx,sy,hx,hy,8,'#ed7134','#ffe29a');
 line('#17233d',sx-5,sy,hx-5,hy-3,4);line(teal,sx-5,sy+1,sx-5,sy+5);
 line('#ffbb42',sx-4,sy-1,sx+3,sy-2,2);
 box(night,hx-4,hy-1,9,3);box(ice,hx+2,hy,2,1);box('#354565',hx-4,hy,3,4);
 g.save();g.translate(nx,ny);if(roll)g.rotate(atan2(ny-sy,nx-sx)+PI/2);
 box('#c36c59',-2,-3,5,6);box(tan,1,-2,2,5);box(tan,3,0,1,1);
 polygon(night,-4,0,-3,-4,1,-5,4,-3,3,-2,-1,-2,-1,2,-4,2);
 line('#61e3ff',-3,-4,1,-5);box(night,-1,-1,5,2);box(ice,1,-1,3,1);box(gold,-3,-1,2,2);
 if(!roll){
  let d=3+moving*4+(air?2:0)-(p.grip?.rate||0)*.77,y=4-moving*5+sin(t*8+cycle*PI*2)*1.3+clamp(p.vy*.019,-4,4)*-1;
  line(night,-4,-2,-6,-4,2);line(night,-6,-4,-4-d,y,2);line('#3781a5',-6,-4,-5-d,y)
 }
 g.restore();
 if(shoot){
  let [x,y]=wrists[1];g.save();g.translate(x,y);g.rotate(angle);
  box(night,-2,-2,12,4);box('#92ccdc',0,-2,9,1);box(teal,3,0,4,1);box(night,-1,1,3,3);
  if(p.recoil>.055){polygon(gold,9,-2,19,0,9,2);box(white,9,-1,6,2);glow(gold,12,0,10,.57)}
  g.restore()
 }
 arm(1);g.restore()
}
function drone(d){
 let x=round(d.x),y=round(d.y),b=d.boss?1.55:1;
 g.save();g.translate(x,y);g.scale(d.dir*b,b);
 let c=d.flash>0?white:'#647b9c',hot=d.cd<.56?gold:pink;
 polygon(night,-13,-6,-6,-10,8,-10,15,-4,11,4,4,9,-5,8,-12,3);
 polygon(c,-12,-5,-5,-9,8,-9,14,-4,4,-5,-5,-3);
 polygon('#2c3956',-11,0,-5,-2,12,-2,9,6,-2,6);box(night,0,-3,14,6);box(hot,6,-2,6,2);box(white,8,-2,3,1);
 box(night,-17,-4,6,10);box(c,-17,-3,4,3);box(teal,-16,6,5,2);glow(teal,-14,8,7);
 box(night,2,4,15,4);box(c,7,4,11,1);glow(hot,11,-1,d.cd<.56?14:8);g.restore()
}
