'use strict';
const $=s=>document.getElementById(s), PI=Math.PI,{sin,cos,abs,min,max,floor,sqrt}=Math;
const clamp=(a,b=0,c=1)=>max(b,min(a,c));
function rng(n){return function(){n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
const ink='#172122',black='#121b1c',paper='#f7f6f2',scene=$('scene'),c=scene.getContext('2d',{alpha:false});
function surface(w,h,d=1){
 const a=document.createElement('canvas');a.width=Math.ceil(w*d);a.height=Math.ceil(h*d);const b=a.getContext('2d');b.scale(d,d);return b
}
function stroke(g,x,y,u,v,width,color){
 g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
}
function dot(g,x,y,r,color){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill()}
function poly(g,pts,col){g.fillStyle=col;g.beginPath();for(let p of pts)g.lineTo(...p);g.closePath();g.fill()}
function path(g,d,col){g.fillStyle=col;g.fill(new Path2D(d))}
function paperAndInk(){
 const r=rng(177),g=surface(540,540),data=g.createImageData(540,540);
 for(let i=0;i<data.data.length;i+=4){const v=255-r()**2*27;data.data.set([v,v,v,255],i)}g.putImageData(data,0,0);
 for(let i=0;i<27000;i++){
  const x=540*r(),y=540*r();stroke(g,x,y,x+1+13*r(),y+r()*3-1.5,r()*.85,r()<.52?'#30353115':'#ffffffaa')
 }
 $('paper').style.backgroundImage='url('+g.canvas.toDataURL()+')';
 const b=surface(520,155);
 for(let i=0;i<480;i++){
  const y=19+r()*116,h=abs(y-78)/60,x=42+r()*17+r()*h*52,u=483-r()*24-r()*h*46;
  b.globalAlpha=.55+r()*.45;b.beginPath();b.moveTo(x,y);b.quadraticCurveTo(222,y-5+r()*8,u,y-4+r()*7);b.lineWidth=1+r()*4;b.strokeStyle=black;b.stroke()
 }
 for(let i=0;i<1000;i++){const x=r()*480+20,y=20+115*r();if(abs(x-260)+.6*abs(y-80)<229)stroke(b,x,y,x+r()*27,y-r(),r(),ink)}
 document.documentElement.style.setProperty('--swash','url('+b.canvas.toDataURL()+')')
}
paperAndInk();
function spray(g,r,x,y,w,h,amount,col){
 g.fillStyle=col;g.beginPath();
 for(let i=0;i<amount;i++){
  const a=r()*PI*2,l=sqrt(r()),xx=x+w*l*cos(a),yy=y+h*l*sin(a),k=.6+r()*2.1,sk=(r()-.5)*4;
  g.moveTo(xx-k,yy);g.lineTo(xx+sk,yy-1.48*k);g.lineTo(xx+k,yy);g.lineTo(xx-sk,yy+1.2*k)
 }g.fill()
}
function branch(g,r,x,y,len,a,depth,col,foliage){
 const u=x+cos(a)*len,v=y+sin(a)*len;
 g.strokeStyle=col;g.lineWidth=.22+depth*depth*.078;
 g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+u)/2+r()*4-2,(y+v)/2+r()*5-2,u,v);g.stroke();
 if(depth>0){
  branch(g,r,u,v,len*(.55+r()*.36),a+r()*.86-.43,depth-1,col,foliage);
  branch(g,r,u,v,len*(.45+r()*.38),a+(r()<.5?-1:1)*(.4+r()*.75),depth-1,col,foliage)
 }else if(foliage)spray(g,r,u,v,3+r()*8,3+r()*8,5+16*r(),col)
}
function trunk(g,r,x,y,w,tilt,col,top,leafy){
 const curve=r()*6.3,at=t=>x+tilt*t+sin(curve+t*6)*1.6*t+sin(11*t+curve)*.58;
 let lhs=[],rhs=[];
 for(let i=0;i<=138;i++){
  let t=i/138,xx=at(t)+r()*.72-.36,yy=y-t*(y+12),ww=w*(1-.44*t+.36*Math.exp(-t*142)+r()*.14);
  lhs.push([xx-ww*.5-r()*.38,yy]);rhs.push([xx+ww*.5+r()*.38,yy])
 }
 poly(g,[...lhs,...rhs.reverse()],col);
 for(let i=0;i<24;i++){
  let t=r()*.96,xx=at(t)+(r()-.5)*w,yy=y-t*y;
  stroke(g,xx,yy,xx+r()*.6-.3,yy-r()*26,.2+r()*.55,r()<.5?'#fcfaf282':col)
 }
 for(let j=0;j<5;j++){
  const yy=top+r()*115-94;
  branch(g,r,at(1-yy/y),yy,8+r()*30,-1.57+(r()-.5)*2.57,2+floor(r()*2),col,leafy&&j<4)
 }
 if(r()<.37){let yy=top+45+r()*197;branch(g,r,at(1-yy/y),yy,5+r()*13,-1.5+(r()<.5?-.93:1.1),2,col,false)}
 for(let i=0;i<3;i++)stroke(g,x,y-2*r(),x+r()*22,y+r()*1.5,.28+r(),col)
}
function scratch(g,r,x,end,y,sz,col){
 g.lineWidth=sz;g.strokeStyle=col;g.beginPath();g.moveTo(x,y);
 for(let i=x+3;i<end;i+=2+r()*4)g.lineTo(i,y+(r()-.5)*.86+.35*sin(i*.09));g.lineTo(end,y);g.stroke()
}
// A dense forest edge for the title. Its ragged contour is drawn from individual ink clusters.
function edgeArt(){
 const g=surface(1340,620,1.6),r=rng(9381);
 for(let i=0;i<3;i++){
  let x=105+i*6;
  while(x<1350){
   const y=539+i*5+r()*5,w=1.32+i*.48+r()*2.45,col=['#414c4b','#293232','#172020'][i],top=103+35*sin(x/111)+55*r();
   trunk(g,r,x,y,w,-9+r()*14,col,top,true);
   scratch(g,r,x,x+25+r()*118,y,.55+r()*.86,col); x+=5.5+r()*5.6
  }
 }
 for(let i=0;i<650;i++){
  let x=62+r()*1290,y=-14+r()*(154+23*sin(x/89)+17*cos(x/42))+max(0,92-x)*-.64;
  if(x<100&&y>84+(x-60)*1.45)continue;
  let col=['#172021','#202827','#1a2424','#121d1c','#202928'][floor(r()*5)];
  let w=6+r()*27;
  spray(g,r,x,y,w,w*.9,w*4,col);
  for(let k=0;k<4;k++)spray(g,r,x+(r()-.5)*w*1.9,y+(r()-.5)*w*2,6,8,15,col)
 }
 return g.canvas
}
function forestArt(layer){
 const g=surface(1220,670,1.4),r=rng(18+317*layer);
 for(let x=0;x<1220;){
  let y=545+r()*65,w=(2.5+r()*6)*(1+layer*.53),top=135+56*sin(x/115)+24*r();
  trunk(g,r,x,y,w,(r()-.5)*41,ink,top,true);x+=11+layer*14+r()*(19+layer*27)
 }
 for(let j=0;j<330;j++){
  const x=r()*1220,y=r()*(120+36*sin(x*.014))+2; spray(g,r,x,y,12+r()*32,12+r()*21,92,ink)
 }
 return g.canvas
}
function grass(g,r,x,y,k,col){
 for(let i=0;i<13;i++){
  let z=x+(r()-.5)*15,h=k*(2+r()*12);
  poly(g,[[z-1,y],[z+(r()-.5)*h*.95,y-h],[z+.6,y]],col)
 }
}
function bird(g,x,y,s,ang,wave,col){
 g.save();g.translate(x,y);g.rotate(ang);g.scale(s,s);
 let q=-4.5-6*wave;
 poly(g,[[-.7,.6],[-3,q*.59],[-8,q*.94],[-13,q*.89],[-8,q*1.13],[-3,q*.99],[1,q*.49],[6,q*.96],[11,q],[15,q*.67],[10,q*.74],[6,q*.56],[1,1.7],[-2,3]],col);
 g.restore()
}
// The free edge is a chain of equal-length links, pinned at the collar.
// Work in shoulder coordinates; gravity, air drag and changes in velocity act on the hem.
const cloth={chain:[],clock:0,v:0,vy:0,dir:1};
function drape(clock,face,speed,vy){
 let a=cloth.chain,dt=clock-cloth.clock;cloth.clock=clock;
 if(!a.length||dt>.15){
  a=cloth.chain=Array.from({length:13},(_,i)=>({x:-4-1.65*i,y:-34+2.32*i,px:-4-1.65*i,py:-34+2.32*i}));
  cloth.v=0;cloth.vy=0;cloth.dir=face
 }
 if(dt<=0)return a;
 let steps=Math.ceil(dt*120),h=dt/steps;
 const dv=(speed-cloth.v)*.035/steps,dvy=clamp(vy-cloth.vy,-390,390)*.03/steps;
 if(face!==cloth.dir){
  for(let p of a){p.x=p.px=-4+(p.x+4)*.38;p.py=p.y}
  cloth.dir=face
 }
 cloth.v=speed;cloth.vy=vy;
 for(let s=0;s<steps;s++){
  for(let i=1;i<a.length;i++){
   const p=a[i],u=i/12,air=sin(clock*3.3-u*3.5)+.48*sin(clock*6.6-u*8);
   const x=p.x,y=p.y,damp=Math.exp(-h*5.8);
   p.x+=((x-p.px)*damp-h*dv*u)+(-307-1.96*speed+119*air-65*sin(clock*1.36))*h*h;
   p.y+=((y-p.py)*damp-h*dvy*u)+(388-.82*speed-1.04*vy+155*air*u)*h*h;
   p.px=x;p.py=y;
  }
  for(let j=0;j<6;j++)for(let k=1;k<a.length;k++){
   const p=a[k-1],q=a[k],x=q.x-p.x,y=q.y-p.y,d=(1-2.87/(Math.hypot(x,y)||.01))*(k===1?1:.5);
   if(k>1){p.x+=x*d;p.y+=y*d}
   q.x=min(-4-k*.63,q.x-x*d);q.y=min(-3,max(-37,q.y-y*d));
  }
 }
 return a
}
function traveler(g,x,y,s,t,walk,face,inAir,speed=0,vy=0,embrace=0){
 g.save();g.translate(x,y);g.scale(s*face,s);g.lineCap='round';
 const physical=living&&(mode==='play'||mode==='ending'||mode==='pause');
 const brace=physical?max(0,sin(PI*clamp((.66-landing)/.26)))*4.4:0;
 const thrust=physical?sin(PI*clamp(swing/.36)):0;
 const b=sin(t*2.45)*.45-abs(walk)*1.45+embrace*10+brace+thrust*1.8,lean=speed*.012+embrace*3+brace*.48+thrust*2.6;
 for(let i of [-1,1]){
  if(physical){footwork(g,i,walk,inAir,b,vy,speed);continue}
  let foot=i*(inAir?6:walk*8+2),up=inAir?i*2-3:min(0,i*walk*4);
  stroke(g,i*1.8,-14+b*.52,foot,up-1.1,2.45,black);stroke(g,foot,up-1,foot+2.5,up-.8,1.51,black)
 }
 g.translate(lean,b);
 let ribbonY;
 if(sumi){
  silk.draw(g,t,face,speed,vy,b,lean);ribbonY=silk.at(0,10).y;
 }else{
 let a=drape(t,face,speed,vy),hem=a[12],end=Math.min(-3-b,-6+sin(t*3)*.65-b*.8);
 function fold(u,v){
  let j=u*12|0,k=min(12,j+1),f=u*12-j;
  let xx=a[j].x*(1-f)+a[k].x*f,yy=a[j].y*(1-f)+a[k].y*f;
  let roll=sin(11*u-t*4+v*5)*u+sin(23*v+u*4-t*2)*u**2;
  return [xx*(1-v)+(3+u*3-lean*u)*v+roll*.84,min(-2-b,yy*(1-v)+(-33+(33+end)*u)*v+2.1*sin(v*PI)*u+roll*1.15)]
 }
 let outline=[];
 for(let j=0;j<=12;j++)outline.push(fold(j/12,0));
 for(let k=1;k<=18;k++)outline.push(fold(1,k/18));
 for(let j=11;j>=0;j--)outline.push(fold(j/12,1));
 poly(g,outline,'#111b1c');
 for(let i=0;i<5;i++){
  const v=.05+i*.187+.027*sin(t*3+i),edge=[];
  for(let j=0;j<=12;j++)edge.push(fold(j/12,v+.031*sin(j*.45-t*4+i)));
  for(let j=12;j>=0;j--)edge.push(fold(j/12,v+.03+.117*sin(j*.215)+.025*cos(j*.42-t*4+i)));
  const grad=g.createLinearGradient(-6,-32,hem.x,hem.y);
  grad.addColorStop(0,'#62707025');grad.addColorStop(.64,i%2?'#070d0eca':'#435051ad');grad.addColorStop(1,'#0d161773');poly(g,edge,grad)
 }
 ribbonY=a[11].y;
 }
 // A high tied ponytail, a pale comb and the sword at her hip.
 const gust=sin(t*3.9)*2.1-speed*.011-vy*.005;
 path(g,`M-4 -42 Q-11 -52 -16 -45 C-22 -40 -20 ${-35+gust} -30 ${-36+gust} Q-21 ${-30+gust} -15 -40 Q-11 -45 -6 -39Z`,black);
 dot(g,-7,-45,3.78,ink);
 path(g,'M-6 -35 Q-8 -46 0 -46 Q6 -46 7 -40 L6 -38 L7 -36 L4 -33 L2 -30 L-4 -31Z',black);
 path(g,'M1 -42 Q4 -39 6 -40 L6 -38 L7 -36 L5 -36 L5 -34 L1 -35Z','#eee9d9');
 stroke(g,3.6,-38.5,5.8,-38,.82,black);
 path(g,'M1 -43 Q-1 -38 1 -32 Q-3 -36 -3 -41Z',black);
 stroke(g,-9,-43,-5,-46,.95,'#efeee5');
 stroke(g,-11,-47,-5,-44,.85,black);
 path(g,'M-8 -31L5 -32L8 -25L-7 -26Z','#253030');
 stroke(g,-7,-30,5,-30,.76,'#f5f3e47a');
 stroke(g,-7,-27.6,6,-27.6,.75,'#f5f3e47a');
 const active=mode==='play'||mode==='pause',drawn=(active&&(swing<.56||fight))||(mode==='ending'&&elapsed-finishedAt<.57);
 g.save();g.translate(4,-18);g.rotate(-.31);
 stroke(g,-34,0,0,0,2.68,black);stroke(g,-31,-.66,-2,-.66,.53,'#d5d6cb89');
 stroke(g,-32,-1,-32,1,.8,'#cfc9b5');
 if(!drawn){
  stroke(g,0,-3,0,3,1.6,ink);stroke(g,0,0,11,0,2.6,ink);
  for(let i=2;i<10;i+=2.5)stroke(g,i,-1,i+.8,1,.68,paper)
 }
 g.restore();
 if(drawn){
  const a=smooth((swing-.012)/.19),tail=smooth((swing-.23)/.25);
  const angle=(-1.47+2.32*a)*(slice?-1:1)*(1-tail)-.78*tail;
  const reach=sin(PI*clamp(swing/.37)),handX=13+reach*7,handY=-24+sin(angle)*6;
  stroke(g,2,-29,handX-6,handY+3,5.5,ink);stroke(g,handX-6,handY+3,handX,handY,3.7,ink);
  g.save();g.translate(handX,handY);g.rotate(angle);
  stroke(g,-9,0,3,0,2.7,black);stroke(g,3,-3,3,3,1.8,ink);
  path(g,'M3 -1Q24 -1 44 -5Q31 0 3 1.6Z',black);
  path(g,'M4 -.35Q24 -.2 41 -4Q25 .5 4 .83Z',paper);g.restore()
 }
 let f=(ribbonY+8)*.36+sin(t*4.2)*1.25-2,ext=-31-speed*.031;
 path(g,`M-3 -33 Q-13 -37 -21 ${-32+f*.5} Q-26 ${-30+f} ${ext} ${-34+f} Q-28 ${-28+f} -21 ${-30+f*.5} Q-13 -33 -3 -31Z`,ink);
 stroke(g,-5,-33.5,4,-32,.64,'#fff9');
 if(embrace)stroke(g,2,-29,4+9*embrace,-26,3.4,ink);
 g.restore()
}
function looseLeaf(g,x,y,s,a,col){
 g.save();g.translate(x,y);g.scale(s,s);g.rotate(a);
 path(g,'M-5 0Q-1 -4 5 -1Q1 3 -5 0',col);stroke(g,-6,1,-2,0,.4,col);g.restore()
}
const edge=edgeArt(),trees=[forestArt(0),forestArt(1),forestArt(2)];
