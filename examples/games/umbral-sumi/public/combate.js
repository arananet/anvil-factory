'use strict';
// All combat positions use the same coordinates as the ledges.
const lessMotion=matchMedia('(prefers-reduced-motion:reduce)').matches;
let fight=false,round=0,beat=0,wave=null,retreat=0,stage='trail';
let swing=1,queued=0,slice=0,spent=false,parried=false;
let foe=0,state='guard',clock=0,lives=3,guard=3,from=0,target=0,duelZoom=0;
let freeze=0,shock=0,glint=0,slow=0,streaks=[],splinters=[],gusts=[],cut=new Set();
const katanaHint=()=>touch?'Tap the sword':'Press X';
function combatHUD(){
 const show=mode==='play',swords=stage==='swords';
 $('duel').hidden=!show||!swords;$('meter').hidden=!show||swords;
 $('shadowLabel').hidden=stage!=='shadows';$('craneIcon').style.display=fight?'none':'';
 $('score').textContent=fight?round+' / 3':count+' / 5';
 $('left').hidden=$('right').hidden=stage==='shadows';
 for(const [id,n] of [['renHP',lives],['kuroHP',guard]]){
  const box=$(id);box.setAttribute('aria-valuenow',n);
  [...box.children].forEach((el,i)=>el.classList.toggle('lost',i>=n))
 }
}
function resetDuel(){
 fight=false;stage='trail';state='guard';swing=1;spent=false;parried=false;
 beat=round=retreat=freeze=shock=glint=slow=queued=slice=duelZoom=clock=0;
 streaks=[];gusts=[];splinters=[];cut.clear();wave=null;guard=lives=3;foe=goal+14
}
function startDuel(){
 fight=true;stage='shadows';round=beat=0;foe=goal+14;clearInput();combatHUD();
 say('Dodge the shadows or cut them with your katana.',3.6)
}
function beginBlades(retry=false){
 stage='swords';guard=lives=3;foe=goal+14;
 state='guard';clock=0;retreat=0;wave=null;parried=false;
 if(retry){Object.assign(hero,{x:goal-174,y:540,vx:0,vy:0,floor:ledges.length-1,face:1});swing=1;clearInput()}
 combatHUD();
 say((retry?'Try again. ':'')+katanaHint()+' at the flash. Strike again to counter.',3.8)
}
function spark(x,y,power=1){
 if(!lessMotion){shock=.18*power;freeze=.065*power;slow=.22*power}
 for(let i=0;i<22*power;i++){
  const a=r()*PI*2,v=(65+315*r())*power;
  splinters.push({x,y,vx:cos(a)*v,vy:sin(a)*v,life:.27+r()*.27,bright:i%3!==0})
 }
 cue('acero',.23*power,.96+.12*r())
}
function breeze(x,y,high){
 gusts.push({x,y,age:0,scale:high?1.28:1});
 cue('salto',high?.167:.135,(high?1.11:.92)+r()*.067)
}
function weapon(dt){
 swing+=dt;
 if(queued>0&&swing>.38&&state!=='reset'){
  slice=swing<.85?1-slice:0;swing=queued=0;spent=false;
  cue('filo',.33,slice?1.1:.92)
 }
 queued=max(0,queued-dt);
 if(!striking()||fight)return;
 for(let [x,w,y] of thorns){
  let d=hero.face>0?x-hero.x:hero.x-x-w;
  if(cut.has(x)||d< -w||d>65||hero.y<y-44||hero.y>y+14)continue;
  cut.add(x);burst(x+w*.5,y-13,27);cue('papel',.27,.86);
  for(let i=0;i<19;i++)splinters.push({x:x+w*r(),y:y-7,vx:(r()-.4)*170,vy:-120-r()*124,life:.6,bright:false});
  if(!lessMotion)freeze=.039
 }
}
function striking(){return swing<.27&&!spent}
function shadows(dt){
 beat+=dt;
 if(retreat>0)return;
 let delay=round===0?2.65:1.26;
 if(beat>delay&&!wave){wave={x:goal};cue('filo',.2,.69)}
 if(!wave)return;
 wave.x-=dt*(205+round*34);
 let distance=wave.x-hero.x;
 let deflect=distance>=-10&&distance<69&&striking()&&hero.y>494;
 if(deflect){
  spent=true;spark(wave.x,524,.8);burst(wave.x,524,16)
 }else if(abs(distance)<16&&hero.y>513){
  burst(hero.x,hero.y-10,18);retreat=.44;beat=0;wave=null;
  say('Jump or strike before the shadow reaches you.',2.3);return
 }
 if(deflect||distance< -26){
  wave=null;beat=0;round++;combatHUD();burst(goal+14,502,11,true);
  if(round===3)beginBlades();
  else say(round===1?'Two shadows left.':'One last shadow.',1.26)
 }
}
function stance(name){state=name;clock=0}
function openGuard(blocked){
 stance('open');parried=blocked;
 if(blocked){
  spark((hero.x+foe)/2,510,1.15);spent=true;glint=0;
  say('Now! Counter with your katana.',1.25)
 }else say('Strike before he recovers!',1.16)
}
function damage(){
 lives--;combatHUD();retreat=.68;shock=lessMotion?0:.22;
 hero.vx=-200;burst(hero.x,505,19);cue('filo',.38,.63);
 if(lives===0){stance('reset');say('Catch your breath, Ren.',1.32)}
 else{from=foe;stance('back');say('Wait for the flash to parry.',1.8)}
}
function victory(){
 mode='ending';finishedAt=elapsed;hero.face=1;hero.vx=hero.vy=0;
 endStart=[hero.x,hero.y,view,look];burst(foe,502,48);glint=.19;
 updateUI()
}
function duel(dt){
 duelZoom=min(1,duelZoom+dt*.83);
 if(stage==='shadows'){shadows(dt);return}
 clock+=dt;
 const p=hero,gap=foe-p.x;
 const a=guard===3?1.08:guard===2?.88:.76;
 if(state==='reset'){if(clock>1.38)beginBlades(true);return}
 if(state==='guard'){
  if(clock>2.38){say('Watch Kuro’s blade.',1.3);stance('windup')}
 }else if(state==='windup'){
  if(clock>=a-.29&&clock-dt<a-.29){
   glint=.32;cue('filo',.14,1.4)
  }
  if(clock>=a-.29&&striking()&&p.y>=490){
   // A well-timed draw meets Kuro halfway.
   from=foe;target=p.x+49;stance('bind');spent=true;
  }else if(clock>=a){
   from=foe;target=p.x+43;stance('dash');cue('filo',.32,.84)
  }
 }else if(state==='bind'||state==='dash'){
  const v=clamp(clock/(state==='bind'?.136:.26));
  foe=max(p.x+36,from+(target-from)*smooth(v));
  if(clock% .034<dt)streaks.push({x:foe,life:.18});
  if(state==='dash'&&striking()&&p.y>488&&foe-p.x<=84){openGuard(true);return}
  if(v===1){
   if(state==='bind')openGuard(true);
   else if(foe-p.x>74||p.y<494)openGuard(false);
   else damage()
  }
 }else if(state==='open'){
  if(striking()&&gap<87&&p.y>=469){
   spent=true;guard--;combatHUD();spark(foe-14,506,guard===0?1.43:1);burst(foe,508,11,true);
   if(guard===0){victory();return}
   from=foe;stance('back');say(guard===1?'Kuro prepares his last attack.':'Kuro steps back.',1.02)
  }else if(clock>(parried?1.56:1.22)){
   from=foe;stance('back');say('Move closer and strike when his guard drops.',1.6)
  }
 }else if(state==='back'){
  foe=from+(goal+14-from)*smooth(clock/.58);
  if(clock>.98)stance('windup')
 }
 if((state==='guard'||state==='windup')&&gap<78&&striking()){
  spent=true;spark(foe-27,508,.55)
 }
}
function duelArt(age){
 let x=foe-goal;
 if(age<.85){
  c.save();c.globalAlpha=1-smooth(age/.84);
  const swords=stage==='swords',dashing=state==='dash'||state==='bind';
  let power=swords?(dashing?.92:state==='windup'?-.34*clamp(clock*3):.08):smooth((beat-(round===0?2.65:1.26)+.6)/.6);
  if(wave)power=clamp((wave.x-goal+60)/68);
  const weakened=state==='open'?1:state==='back'?1-smooth(clock/.55):0;
  kuro(c,x+age*65,-age*22-(state==='back'?24*sin(PI*clamp(clock/.58)):0),1.23,power,-1,weakened);
  if(!swords&&power>0&&!wave){
   c.globalAlpha=power*.6;stroke(c,0,-1,-305,-1,2,ink);
   for(let i=0;i<12;i++)dot(c,-i*24,-4,1.3,ink)
  }
  if(state==='windup'||glint>0){
   const k=clamp(glint*7);
   if(k>0){
    const cx=x-12,cy=-72;
    c.save();c.translate(cx,cy);c.rotate(.18+clock*.23);c.scale(k,k);
    const glow=c.createRadialGradient(0,0,0,0,0,43);
    glow.addColorStop(0,'#fffffe');glow.addColorStop(.34,'#fffffeb0');glow.addColorStop(1,'#ffffff00');
    dot(c,0,0,43,glow);c.shadowColor=ink;c.shadowBlur=4;
    path(c,'M-40 0L-4 -3L0 -26L3 -3L40 0L4 3L0 27L-4 3Z','#fff');c.restore()
   }
  }
  c.restore()
 }
 if(wave){
  const z=wave.x-goal;
  for(let i=0;i<33;i++){
   const v=i/33;c.globalAlpha=1-v;dot(c,z+v*62,-12+sin(i+t*20)*v*10,11*(1-v)+1,black)
  }
  c.globalAlpha=1;
  path(c,`M${z-14} -10 Q${z-1} -24 ${z+15} -31 L${z+5} -15 L${z+19} -8Z`,ink);
  stroke(c,z-8,-12,z+2,-15,1.2,paper)
 }
}
function sweep(g){
 if(swing>.36)return;
 const k=clamp(swing/.29),sign=slice?-1:1;
 g.save();g.translate(hero.x+10*hero.face,hero.y-28);g.scale(hero.face,sign);
 const start=-1.62+2.19*k*k,end=-1.42+2.46*(1-(1-k)**3);
 g.globalAlpha=clamp((.34-swing)*7);
 for(let i=0;i<4;i++){
  g.beginPath();g.arc(0,0,59+i*3,start+i*.055,end,false);g.lineWidth=i===0?5:1.1;
  g.strokeStyle=i%2?'#142225ad':'#fffffa';g.stroke()
 }
 g.restore()
}
function windAndSparks(dt){
 if(mode==='pause')dt=0;
 for(const b of splinters){
  b.life-=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=dt*530;
  c.globalAlpha=clamp(b.life*5);
  stroke(c,b.x,b.y,b.x-b.vx*.044,b.y-b.vy*.044,1.6,b.bright?'#fffef0':ink)
 }
 for(const b of gusts){
  b.age+=dt;const h=b.age/.38;
  c.globalAlpha=clamp((1-h)*.71);
  for(let j=0;j<2;j++){
   c.strokeStyle=j?paper:'#24343487';c.lineWidth=1.2;c.beginPath();
   c.ellipse(b.x,b.y+j*2,4+36*h*b.scale,1+5*h,0,.14+j,4.9+j);c.stroke()
  }
 }
 c.globalAlpha=1;
 splinters=splinters.filter(b=>b.life>0);gusts=gusts.filter(b=>b.age<.38);
 streaks=streaks.filter(b=>(b.life-=dt)>0);
 sweep(c)
}
function weather(width,cam){
 const rain=clamp((hero.x-3600)/1000)*(1-clamp((hero.x-6450)/1040));
 c.save();
 if(rain>0){
  c.globalAlpha=.105*rain;c.fillStyle='#1b343b';c.fillRect(0,0,width,H);
  c.lineWidth=.8;c.strokeStyle='#f6faf8';c.globalAlpha=rain*.62;c.beginPath();
  for(let i=0;i<width*.21;i++){
   let x=((i*131.7-cam*.53-t*117)%(width+24)+width+24)%(width+24),y=(i*861.1+t*(378+i%9*37))%568;
   c.moveTo(x,y);c.lineTo(x-4,y+14+i%14)
  }c.stroke()
 }
 if(hero.x>5100){
  c.globalAlpha=.76*clamp((hero.x-5150)/1950);
  for(let i=0;i<32;i++){
   const m=leaves[i];let x=(m[0]*width-cam*.23+sin(t+i)*21+width*20)%width,y=222+m[1]*312+cos(t*1.3+i)*15;
   dot(c,x,y,1.43+.65*sin(t*3+i),paper)
  }
 }
 c.restore()
}
