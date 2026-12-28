'use strict';
const levels=[
 {art:0,name:'DOCK 09',floor:[[0,220,156],[199,151,128],[365,151,115]],exit:151,terminal:[263,151],cell:[115,220],info:'Iria, pick up the blue battery.'},
 {art:1,name:'OVERPASS',floor:[[0,200,212],[249,172,104],[379,119,101]],exit:119,terminal:[299,172],lasers:[[132,200]],drones:[[350,90,70]],cover:[[76,200]],info:'The drone spotted you. Take cover.'},
 {art:2,name:'PUMP STATION',floor:[[0,140,98],[130,200,105],[271,200,209],[173,122,108],[324,85,113]],exit:200,terminal:[383,85],drones:[[333,147,63]],cover:[[323,200]],rescue:[178,200],grid:true,info:'The pump lost power. Repair the circuit.'},
 {art:3,name:'NEON MARKET',floor:[[0,215,118],[159,175,124],[321,213,159],[256,100,131]],exit:213,terminal:[311,100],lasers:[[396,213]],drones:[[232,140,52],[409,85,39]],cell:[348,213],cover:[[62,215],[218,175]],info:'Get the battery below, then climb to the roof.'},
 {art:4,name:'FREIGHT LIFT',floor:[[0,215,138],[174,213,92],[313,104,167],[25,93,125]],lift:[1,213,103],exit:104,terminal:[374,104],cell:[71,93],drones:[[323,66,93]],cover:[[86,215]],info:'Ride the lift. Look left for the battery.'},
 {art:1,name:'EVACUATION ROUTE',floor:[[0,208,138],[182,166,90],[315,202,165],[73,96,116],[238,92,141]],exit:202,terminal:[305,92],rescue:[122,96],drones:[[211,114,96],[383,153,56]],cover:[[80,208],[375,202]],info:'Jump from the middle walkway to the high platform.'},
 {art:4,name:'SERVICE TUNNEL',floor:[[0,211,258],[285,154,74],[393,92,87]],exit:92,terminal:[314,154],lasers:[[110,211],[182,211]],grid:true,drones:[[355,108,50]],cover:[[54,211]],info:'Use your pulse to disable the barriers.'},
 {art:2,name:'COOLING TOWER',floor:[[0,213,124],[160,176,96],[293,212,187],[30,108,103],[180,91,92],[320,93,126]],exit:212,terminal:[390,93],cell:[75,108],drones:[[255,68,99],[376,156,65]],cover:[[205,176],[361,212]],info:'Head back to the left tower from the center.'},
 {art:3,name:'LAST CROSSING',floor:[[0,114,113],[149,180,85],[274,184,80],[378,113,102],[0,223,109]],lift:[2,184,104],exit:113,terminal:[405,113],rescue:[60,223],grid:true,drones:[[283,82,95],[122,139,55]],cover:[[74,114]],info:'The final signal is across the canal.'},
 {art:5,name:'LIGHTHOUSE',floor:[[0,215,480],[79,150,100],[266,150,116]],exit:215,terminal:[435,215],drones:[[300,81,109,true]],cover:[[56,215],[233,215],[390,215]],info:'Break both shield anchors.'}
];
const endRoom=levels.length-1;
let elapsed=0,cell=false,rescued=[],relays=[],puzzle=null,pulse=0,emp=0,sweep=0;
function persist(){
 try{localStorage.setItem('mareaNight2',JSON.stringify({save,rescued}))}catch{}
}
function touchPoint(pt,rad=22){return pt&&abs(p.x-pt[0])<rad&&abs(p.y-pt[1])<4&&p.floor>=0}
function safe(){return p.duck&&L.cover?.some(a=>touchPoint(a,20))}
function emit(){
 if(emp>0||over||p.climb||p.hang)return;
 pulse=.52;emp=5;cue(1490,48,.54,.21,'triangle');cue(3500,100,.43,.23,'noise');
 shots=shots.filter(b=>b.good);
 for(let d of foes){
  if(hypot(p.x-d.x,p.y-21-d.y)<155){
   d.stun=d.boss?1.28:3.9;d.cd=max(d.cd,1.4);d.target=null;burst(d.x,d.y,teal,12)
  }
 }
}
function interact(){
 if(p.hang){climb();return}
 if(p.climb||p.floor<0||p.roll)return;
 if(!cell&&touchPoint(L.cell)){cell=true;p.use=.32;cue(350,1320,.31);burst(p.x,p.y-15,teal,12);hint('Battery online. Find the amber panel.',2.3);return}
 if(!rescued.includes(index)&&touchPoint(L.rescue)){
  rescued.push(index);p.hp=5;p.use=.42;cue(380,940,.31);burst(p.x,p.y-20,ice,20);persist();hint('Evacuation channel open. Rescued '+rescued.length+' / 3',3);return
 }
 let relay=relays.find(a=>!a[2]&&touchPoint(a));
 if(relay){
  relay[2]=true;burst(relay[0],relay[1]-16,gold,22);cue(1150,65,.65,.17,'triangle');p.hp=min(5,p.hp+2);p.use=.28;
  hint(shield()?'One more anchor to go.':'Shield down. Fire at the core.',2.5);return
 }
 if(touchPoint(L.terminal,26)&&!linked){
  if(L.cell&&!cell){hint('Press E to collect the blue battery first.');return}
  if(index===endRoom&&foes.length){hint('The guardian is blocking the antenna.');return}
  if(L.grid){openGrid();return}
  connect()
 }else if(nearExit()){
  if(linked)room(index+1);else hint('Activate the amber terminal first.')
 }else if(down('d'))drop();else hint(linked?'Go to the door on the right.':'Move closer to interact.')
}
function shield(){return relays.some(a=>!a[2])}
function connect(){
 linked=true;p.use=.4;p.hp=5;cue(310,1320,.44);burst(L.terminal[0],L.terminal[1]-24,teal,18);
 if(index===endRoom){mode('won');save=0;try{localStorage.removeItem('mareaNight2')}catch{};return}
 hint('Link online. Go through the lit door.',2.4)
}
// Pipe masks use N E S W. Check connectivity by following matching ends.
const rotateMask=m=>(m<<1&15)|(m>>3);
function openGrid(){
 // West input on tile 3. East output on tile 5.
 const solved=[[6,12,5,9,3,10,3,10,9],[6,10,12,9,6,3,3,12,9],[6,12,6,9,5,6,3,3,9]][index===2?0:index===6?1:2];
 let tiles=solved.map((v,i)=>{for(let j=0;j<(i*3+index+1)%4;j++)v=rotateMask(v);return v});
 puzzle={tiles,sel:3,done:0,steps:0};mode('grid');cue(250,600,.25)
}
function liveCells(){
 let tiles=puzzle.tiles,s=new Set(),q=[];
 if(tiles[3]&8){s.add(3);q.push(3)}
 while(q.length){
  let j=q.pop();
  for(let [m,n,d] of [[1,4,-3],[2,8,1],[4,1,3],[8,2,-1]]){
   if((m===2&&j%3===2)||(m===8&&j%3===0))continue;
   let k=j+d;if((tiles[j]&m)&&(tiles[k]&n)&&!s.has(k)){s.add(k);q.push(k)}
  }
 }
 return s
}
function twist(i){
 if(!puzzle||puzzle.done)return;
 let a=puzzle.tiles;puzzle.sel=i;a[i]=rotateMask(a[i]);puzzle.steps++;cue(380,675,.07,.09,'square');
 if(liveCells().has(5)&&(a[5]&2)){puzzle.done=.65;cue(530,1460,.4)}
}
function leaveGrid(success){puzzle=null;mode('play');p.inv=max(p.inv,.7);if(success)connect()}
let stage='title',index=0,L,p,foes=[],shots=[],sparks=[],time=0,age=0,fade=0,shake=0,notice='',noticeT=0,linked=false,quiet=false,over=0,last=0,save=0,flash=0;
const controls=new Set(),pad=new Map(),down=k=>controls.has(k)||Array.from(pad.values()).includes(k);
let mobile=matchMedia('(pointer:coarse)').matches||innerWidth<=950;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
let music=$('track'),ac,master,hiss;
music.volume=.45;
function soundOn(){
 if(quiet)return;
 if(!ac&&window.AudioContext){
  ac=new AudioContext();master=ac.createGain();master.gain.value=.56;master.connect(ac.destination);
  let buf=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),v=buf.getChannelData(0);
  for(let j=0;j<v.length;j++)v[j]=Math.random()*2-1;
  hiss=buf;let src=ac.createBufferSource(),lp=ac.createBiquadFilter(),a=ac.createGain();
  src.buffer=buf;src.loop=true;lp.frequency.value=1750;a.gain.value=.064;
  src.connect(lp).connect(a).connect(master);src.start()
 }
 if(ac){ac.resume().catch(()=>{});master.gain.value=.56}
 music.play().catch(()=>{})
}
function cue(f,end,len=.1,vol=.12,type='sine'){
 if(!ac||quiet)return;
 let o=type==='noise'?ac.createBufferSource():ac.createOscillator(),a=ac.createGain(),t=ac.currentTime;
 if(type==='noise'){o.buffer=hiss;let filter=ac.createBiquadFilter();filter.frequency.value=f;filter.frequency.exponentialRampToValueAtTime(end,t+len);o.connect(filter).connect(a)}
 else{o.type=type;o.frequency.value=f;o.frequency.exponentialRampToValueAtTime(end,t+len);o.connect(a)}
 a.gain.value=vol;a.gain.exponentialRampToValueAtTime(.0001,t+len);a.connect(master);o.start();o.stop(t+len)
}
try{let data=JSON.parse(localStorage.getItem('mareaNight2'));save=clamp(data.save|0,0,endRoom);rescued=data.rescued.filter(x=>levels[x]?.rescue)}catch{}
function clearPad(){pad.clear();controls.clear();document.querySelectorAll('#keys button').forEach(b=>b.classList.remove('active'))}
let choice=0;
function mode(next){
 stage=next;age=choice=0;clearPad();$('pause').hidden=stage!=='play';document.body.className=stage==='play'?'play':'';
 if(stage==='pause'){music.pause();if(ac)master.gain.value=0}
}
function pause(){if(stage==='play')mode('pause');else if(stage==='pause'){mode('play');soundOn()}}
function hint(s,d=3){notice=s;noticeT=d}
function room(n){
 index=n;L=JSON.parse(JSON.stringify(levels[n]));elapsed=pulse=emp=sweep=0;L.travel=0;cell=false;puzzle=null;relays=n===endRoom?[[120,150,false],[338,150,false]]:[];mode('play');fade=.34;over=shake=flash=0;linked=false;
 p={low:0,hurt:0,heat:0,hot:0,lean:0,pitch:0,x:40,y:L.floor[0][1],face:1,floor:0,phase:0,vx:0,vy:0,roll:0,duck:false,hp:5,inv:0,aim:0,cd:0,recoil:0,slope:0,land:0,climb:0,hang:false,grace:0,buf:0,use:0,drop:-1,lock:0};
 foes=(L.drones||[]).map(([x,y,dist,boss],j)=>({x,y,x0:x,y0:y,dist,boss,hp:boss?19:4,stun:0,target:null,round:0,dir:-1,cd:2+j,flash:0,f:j*2.4}));
 shots=[];sparks=[];
 save=n;persist()
 hint(L.info,2.75)
}
// Angular position is measured in the facing direction. Separate lower-body
// inertia lets the feet carry through the turn after the hips reverse.
function takeHold(edge,edgeId,ledgeY,face){
 const speed=clamp(p.vx*face/125,-1,1),drop=clamp(p.vy/240,-1,1);
 const angle=clamp(((p.x-edge)*face+5)/19,-.39,-.1);
 const rate=clamp(speed*3.22+drop*.48,.36,3.76);
 Object.assign(p,{hang:true,edge,edgeId,ledgeY,face,grabX:p.x,grabY:p.y,vy:0,vx:0,
  lock:.14,aim:0,buf:0,duck:false,grace:0,grip:{angle,rate,legs:angle-.21,
  spin:rate*.32,age:0,climbNow:false,thrust:0}});
}
function swingStep(dt){
 const h=p.grip;
 h.age+=dt;
 const dir=(Number(down('r'))-Number(down('l')))*p.face;
 // Opposite inputs pump the swing. A held direction settles to a small lean.
 if(dir!==h.thrust){
  if(dir&&h.age>.12)h.rate+=dir*1.14;
  h.thrust=dir
 }
 const idle=(reduced?.016:.067)*sin(h.age*2.69);
 const torque=dir*4.35+idle*31;
 h.rate+=dt*(torque-32*sin(h.angle)-1.45*h.rate);
 h.angle+=h.rate*dt;
 if(abs(h.angle)>.69){h.angle=clamp(h.angle,-.69,.69);h.rate*=-.26}
 h.spin+=dt*(71*(h.angle-h.legs)-9.6*h.spin);
 h.legs=clamp(h.legs+h.spin*dt,-.87,.87);
 const u=clamp(h.age/.14),v=u*u*(3-2*u);
 p.x=mix(p.grabX,p.edge+p.face*(-6+16*sin(h.angle)),v);
 p.y=mix(p.grabY,p.ledgeY+37-16*(1-cos(h.angle)),v);
 if((h.climbNow||down('j')&&h.age>=.36)&&!p.lock)climb()
}
function releaseGrip(){
 const h=p.grip;
 p.hang=false;p.lock=.32;p.drop=p.edgeId;
 p.vx=p.face*clamp(16*cos(h.angle)*h.rate+2*cos(h.legs)*h.spin,-99,99);
 p.vy=clamp(16*-sin(h.angle)*h.rate,-10,40);
 p.grip=null
}
function climb(){
 if(!p.hang)return;
 if(p.lock>0){p.grip.climbNow=true;return}
 p.climb=.62;p.hang=false;p.startX=p.x;p.startY=p.y;p.endX=p.edge+p.face*12;
 cue(200,73,.26,.17,'noise')
}
function jump(){if(p.hang)climb();else if(!p.climb)p.buf=.18}
function action(k){
 if(stage!=='play'||over>0)return;
 if(k==='j')jump();
 if(k==='d'){
  if(p.hang)releaseGrip()
  else if(!p.climb&&!p.roll&&p.floor>=0){
   if(abs(p.vx)>18||down('r')||down('l')){
    p.face=down('l')?-1:down('r')?1:p.face;p.roll=.52;p.aim=0;cue(900,60,.48,.28,'noise')
   }else if(down('e'))drop()
  }
 }
 if(k==='e')interact();
 if(k==='c')emit();
 if(k==='x')fire()
}
function drop(){
 if(L.floor.some(([x,y,w])=>y>p.y&&p.x>=x&&p.x<=x+w)){p.drop=p.floor;p.y+=2;p.floor=-1;p.vy=32;p.lock=.4}
}
function nearExit(){return p.x>432&&p.floor>=0&&abs(p.y-L.exit)<3}
function burst(x,y,c,n){
 for(let i=0;i<n;i++){let a=Math.random()*PI*2,r=18+Math.random()*96;sparks.push({x,y,vx:cos(a)*r,vy:sin(a)*r-28,c,t:.2+Math.random()*.4})}
}
function damage(){
 if(p.inv>0||p.roll||over>0||p.climb)return;
 p.hp--;p.hurt=.16;p.inv=1.12;shake=.16;flash=.1;cue(155,30,.31,.24,'sawtooth');burst(p.x,p.y-19,pink,9);
 if(!p.hp)die()
}
function die(){if(over)return;over=1.1;cue(180,27,.7,.17,'triangle');clearPad()}
function fire(){
 if(safe()||p.hang||p.climb||p.roll||p.hot>0||p.cd>0||p.use>0)return;
 let y=p.y-(p.duck?14:27),x=p.x;
 let target=foes.slice().sort((a,b)=>hypot(a.x-x,a.y-y)-hypot(b.x-x,b.y-y))[0];
 let angle=0;
 if(target){
  let travel=target.stun>0?0:hypot(target.x-x,target.y-y)/370;
  let u=target.x0+sin((target.f+travel)*.99)*target.dist,v=target.y0+sin((target.f+travel)*2.6)*9;
  p.face=u>=x?1:-1;angle=atan2(v-y,abs(u-x));
 }
 p.pitch=angle;p.heat=min(1,p.heat+.226);if(p.heat>=.999){p.hot=1.58;cue(390,130,.45,.1,'square')}
 p.slope=clamp(Math.tan(angle),-.76,.76);p.cd=.207;p.recoil=.116;p.aim=.76;
 shots.push({x:x+cos(angle)*14*p.face,y:y+sin(angle)*14,vx:cos(angle)*370*p.face,vy:sin(angle)*370,good:true,t:1.65});
 cue(880,86,.156,.11,'sawtooth');cue(4100,320,.15,.18,'noise')
}
function player(dt){
 for(let key of ['cd','aim','use','land','inv','recoil','buf','lock','grace','hot','hurt'])p[key]=max(0,p[key]-dt);
 p.heat=max(0,p.heat-dt*(p.hot?.66:p.cd===0?.52:.025));
 p.lean+=((p.vx/125)-p.lean)*min(1,dt*10);
 p.low+=((p.duck?1:0)-p.low)*min(1,dt*19);
 if(p.climb){
  p.climb=max(0,p.climb-dt);
  let u=1-p.climb/.62,v=clamp((u-.37)/.63);
  p.y=p.startY+(p.ledgeY-p.startY)*sin(min(u*1.16,1)*PI/2)-4*sin(u*PI);
  p.x=p.startX+(p.endX-p.startX)*v*v*(3-2*v);
  if(!p.climb){p.grip=null;p.floor=p.edgeId;p.land=.16;p.y=p.ledgeY;cue(230,42,.14,.2,'noise')}
  return
 }
 if(p.hang){swingStep(dt);return}
 p.roll=max(0,p.roll-dt);
 let dir=Number(down('r'))-Number(down('l'));
 if(dir&&!p.roll&&p.aim<.47)p.face=dir;
 p.duck=down('d')&&p.floor>=0&&!p.roll;
 if(p.floor>=0)p.grace=.114;
 if(p.buf>0&&p.grace>0&&!p.roll){
  p.buf=p.grace=0;p.vy=-252;p.floor=-1;p.duck=false;cue(340,1730,.25,.15,'noise')
 }
 let target=dir*(p.duck?36:down('walk')?56:125),a=dt*(p.floor>=0?752:526);
 p.vx=p.roll?(112+51*sin((1-p.roll/.52)*PI))*p.face:p.vx+clamp(target-p.vx,-a,a);
 let start=p.x,old=p.y;
 p.x=clamp(p.x+p.vx*dt,8,472);p.vy+=565*dt;p.y+=p.vy*dt;p.floor=-1;
 for(let j=0;j<L.floor.length;j++){
  let [x,y,w]=L.floor[j];
  if(p.x>=x-2&&p.x<=x+w+2&&old<=y+.01&&p.y>=y&&p.vy>=0){
   if(p.vy>108){p.land=.21;cue(445,60,.13,.3,'noise');burst(p.x,y-1,ice,4)}
   p.y=y;p.vy=0;p.floor=j;p.drop=-1;break
  }
 }
 if(p.floor<0&&!p.roll&&!p.lock&&dir){
  for(let j=0;j<L.floor.length;j++){
   let [x,y,w]=L.floor[j],edge=dir>0?x:x+w;
   let gap=(edge-p.x)*dir,dy=p.y-y;
   if(dy<.1||dy>40||gap< -3||gap>12||p.vy< -184||j===p.drop)continue;
   if(dy<6&&p.vy<0&&p.vy*p.vy>2*565*(dy+1))continue;
   if((edge-start)*dir< -3)continue;
   takeHold(edge,j,y,dir);
   cue(310,90,.13,.13,'triangle');return
  }
 }
 if(p.floor>=0){
  let last=p.phase;p.phase+=abs(p.vx)*dt/mix(28,54,clamp((abs(p.vx)-50)/58));
  if(floor(last*2)!==floor(p.phase*2)&&!p.roll)cue(370,100,.11,.16,'noise')
 }
 if(down('x'))fire();
 for(let [x,y] of L.lasers||[])if(abs(p.x-x)<10&&abs(p.y-y)<9&&!p.roll&&!p.duck&&!linked&&emp<2)damage();
 if(p.y>275)die();
 if(nearExit()&&linked&&p.x>467&&index<endRoom)room(index+1)
}
function combat(dt){
 for(let d of foes){
  d.flash=max(0,d.flash-dt);
  if(d.stun>0){d.stun-=dt;continue}
  d.f+=dt;d.x=d.x0+sin(d.f*.99)*d.dist;d.y=d.y0+sin(d.f*2.6)*9;d.dir=d.x<p.x?1:-1;
  let rage=d.boss&&d.hp<=9;
  if(!d.target&&(safe()||hypot(p.x-d.x,p.y-d.y)>216&&!d.boss)){d.cd=max(d.cd,.94);continue}
  d.cd-=dt;
  if(d.cd<.87&&!d.target){
   d.target=[p.x,p.y-(p.duck?12:22)];cue(930,670,.1,.052)
  }
  if(d.cd<=0){
   if(rage&&d.round%3===1){sweep=1.42;cue(135,980,.81,.14,'triangle')}
   let a=atan2(d.target[1]-d.y,d.target[0]-d.x),v=rage?158:d.boss?126:117;
   for(let z of (rage?[-.32,-.16,0,.16,.32]:d.boss?[-.2,0,.2]:[0]))
    shots.push({x:d.x,y:d.y,vx:cos(a+z)*v,vy:sin(a+z)*v,t:4.4});
   d.round++;d.target=null;d.cd=rage?1.31:d.boss?1.8:2.35;cue(380,46,.27,.12,'triangle')
  }
 }
 for(let b of shots){
  b.x+=b.vx*dt;b.y+=b.vy*dt;b.t-=dt;
  if(b.good){
   for(let d of foes)if(d.hp>0&&hypot(b.x-d.x,b.y-d.y)<(d.boss?23:15)){
    b.t=0;
    if((d.boss&&shield())||(!d.boss&&hypot(p.x-d.x,p.y-d.y)>216)){burst(b.x,b.y,teal,6);cue(220,165,.08);break}
    d.hp--;d.flash=.11;burst(b.x,b.y,gold,6);cue(1700,236,.084,.21,'noise');
    if(!d.hp){burst(d.x,d.y,pink,32);shake=.19;cue(1200,37,.5,.36,'noise');if(d.boss){sweep=0;shots.forEach(v=>v.t=0);hint('Antenna clear. Activate the panel on the right.',5)}}
    break
   }
  }else if(safe()&&abs(b.x-p.x)<21&&b.y>p.y-29&&b.y<p.y+1){b.t=0;burst(b.x,b.y,ice,4)}
  else if(abs(b.x-p.x)<7&&b.y<=p.y&&b.y>p.y-(p.duck?20:35)&&!p.roll&&!safe()){damage();b.t=0}
 }
 foes=foes.filter(d=>d.hp>0);shots=shots.filter(b=>b.t>0&&b.x>-9&&b.x<490&&b.y<272&&b.y>-9)
}
function tick(dt){
 time+=dt;age+=dt;
 if(stage==='grid'){if(puzzle.done>0&&(puzzle.done-=dt)<=0)leaveGrid(true);return}
 if(stage!=='play')return;
 if(over>0){over-=dt;if(over<=0)room(index);return}
 fade=max(0,fade-dt);flash=max(0,flash-dt);shake=max(0,shake-dt);noticeT=max(0,noticeT-dt);
 elapsed+=dt;pulse=max(0,pulse-dt);emp=max(0,emp-dt);
 if(sweep>0){
  sweep=max(0,sweep-dt);
  if(sweep>0&&sweep<.41&&p.y>198&&!safe())damage()
 }
 if(L.lift){
  let [j,y0,y1]=L.lift,l=L.floor[j],prev=l[1];
  // Boarding trips the lift sensor. Wait for the rider to get safely aboard.
  if(p.floor===j||L.travel>.14)L.travel+=dt;
  else L.travel=0;
  if(p.floor!==j&&p.y>y1+50&&p.x<L.floor[j][0]&&L.travel>1.9)L.lower=true;
  if(L.lower){L.travel=max(0,L.travel-3*dt);if(L.travel<=0)L.lower=false}
  let k=clamp((L.travel-.39)/1.48);k=k*k*(3-2*k);
  l[1]=mix(y0,y1,k);if(p.floor===j)p.y+=l[1]-prev;
  if((p.hang||p.climb)&&p.edgeId===j){p.grabY+=l[1]-prev;p.ledgeY+=l[1]-prev;p.y+=l[1]-prev;if(p.climb)p.startY+=l[1]-prev}
 }
 player(dt);if(stage==='play')combat(dt);
 for(let q of sparks){q.x+=dt*q.vx;q.y+=q.vy*dt;q.vy+=255*dt;q.t-=dt}
 sparks=sparks.filter(q=>q.t>0)
}
