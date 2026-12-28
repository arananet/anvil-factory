'use strict';
let W,H=670,scale,ratio,portrait,unit,origin,edgeX,t=0,mode='home',view=0,elapsed=0,fall=0,phase=0;
let touch=innerWidth<=960||navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches;
let keys=new Set(),held=new Map(),buffer=0,grace=0,lastTime=0,noticeUntil=0;
const hero={x:0,y:540,vx:0,vy:0,face:1,jumps:0,floor:0,step:0},r=rng(918);
const leaves=Array.from({length:67},()=>[r(),r(),.3+r()*.66,r()*6]);
const flock=[[.305,.176,1,-.22],[.34,.148,.82,.25],[.325,.209,.58,.09],[.378,.185,.5,-.33],[.366,.122,.48,.13]];
// Lower only rendering cost on devices that cannot sustain the full effect.
let economy=false,slowFrames=0,limited=false;
function resize(){
 const width=innerWidth,height=innerHeight;
 portrait=width<=height;
 scale=height/H;
 W=width/scale;ratio=min(devicePixelRatio||1,2,(economy?940:2100)/width,(economy?690:1500)/height);
 scene.width=width*ratio;scene.height=height*ratio;
 origin=W*(portrait?.27:.25);edgeX=W*(portrait?.591:.495);
 plate=null;unit=min(1,W/517);c.setTransform(scale*ratio,0,0,scale*ratio,0,0);
}
resize();window.addEventListener('resize',resize);
function backdrop(){
 c.fillStyle=paper;c.fillRect(0,0,W+2,H+2)
}
function cover(offset=0,show=true){
 c.save();c.translate(-offset,0);
 if(living)titleWash();
 let k=min(1,W/680);
 c.drawImage(edge,edgeX-105*k,0,max(1340*k,W-edgeX+110*k),620);
 if(sumi){distantTemple();forestLight(true);toro(edgeX-12,540,portrait?.6:.82)}
 const a=rng(41);
 scratch(c,a,origin-4,edgeX+98,540,1.12,ink);
 for(let i=0;i<19;i++){
  let x=edgeX-22+a()*124;grass(c,a,x,540+max(0,x-edgeX)*.05,a()*.84,ink)
 }
 for(let i=0;i<16;i++){let x=edgeX-38+a()*66;dot(c,x,539+a()*4,a()*1.1,ink)}
 if(show)traveler(c,origin,540,portrait?.84:1.14,t,0,1,false);
 for(let [x,y,s,a] of flock)bird(c,x*W+sin(t*.52+x*30)*4,y*H*(innerHeight<540?.77:1)+sin(t*.77+y*36)*3,s*(portrait?.57:.87),a,sin(t*1.46+x*90)*.49,black);
 for(let [u,v,s,a] of leaves.slice(0,25)){
  let h=(v*560+t*13*s)%560,x=edgeX+(u-.6)*min(200,W*.24)-h*.095+sin(a+t*.72)*15;
  if(h>524||h<100)continue;
  c.globalAlpha=.35+.6*s;
  looseLeaf(c,x,h,s*.85,t*.84+a,x>edgeX+4?'#edeee6':ink)
 }c.restore();if(living)pool(544,origin,true)
}
function loop(ms){
 if(!document.hidden&&lastTime&&mode!=='pause'&&mode!=='story'&&!prevFrame){
  const gap=ms-lastTime;
  slowFrames=clamp(slowFrames+(gap>120?3:gap>46?1:-.5),0,15);
  if(!limited&&slowFrames>=8){limited=true;slowFrames=0}
  else if(!economy&&slowFrames>=10){
   economy=true;resize();document.body.classList.add('economy')
  }
 }
 const dt=clamp((ms-lastTime)/1000,0,.08);lastTime=ms;
 if(mode!=='pause')t+=dt;
 backdrop();
 if(mode==='home'||mode==='help')cover();else if(mode==='story')drawStory();else game(dt);
 overlay(dt);
 requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

// Each stretch is measured in world units. Raised ledges can be crossed from below.
const ledges=[
 [-130,610,540],[700,1040,515],[1140,1320,458],[1420,1640,395],[1720,2030,490],
 [2165,2530,535],[2660,2800,468],[2920,3110,345],[3170,3300,413],[3400,3780,505],
 [3910,4020,455,33],[4140,4280,384],[4410,4620,313],[4700,4840,430,40],[4970,5320,530],
 [5450,5570,464],[5710,5860,360,35],[5990,6120,438],[6250,6430,345],[6590,6820,430],
 [6950,7120,500],[7260,7900,540]
].map(([start,end,y,amp=0],i)=>({start,end,y,amp,i,x:start,w:end-start}));
const thorns=[[1854,64,490],[2285,74,535],[3555,96,505],[5086,84,530]];
const plumes=[0,3,7,12,18].map((index,i)=>({index,x:i?(ledges[index].start+ledges[index].end)/2:275,y:ledges[index].y-43,got:false,when:0}));
const goal=7610;
let count=0,checkpoint=0,bursts=[],finishedAt=0,hint=0,look=0;
function say(text,seconds=3.2){
 $('caption').textContent=text;$('caption').style.opacity=1;noticeUntil=elapsed+seconds
}
function burst(x,y,n,white=false){
 for(let i=0;i<n;i++){let v=r()*155+34,a=r()*2*PI;bursts.push({x,y,vx:v*cos(a),vy:v*sin(a)-36,a,color:white?'#fffef7':ink,life:.4+r()*.62})}
}
function spawn(){
 let p=ledges[checkpoint];Object.assign(hero,{x:checkpoint===0?0:p.x+min(55,p.w*.36),y:p.y,vy:0,vx:0,jumps:0,face:1,floor:checkpoint,step:0});
 view=hero.x;look=0;grace=.1;buffer=0;fall=0;
}
function pressed(key){return keys.has(key)||[...held.values()].includes(key)}
function move(dt){
 if(freeze>0){freeze-=dt;return}
 if(slow>0){slow-=dt;dt*=.57}
 landing=max(0,landing-dt);elapsed+=dt;retreat=max(0,retreat-dt);shock=max(0,shock-dt);glint=max(0,glint-dt);
 if(fall>0){
  fall-=dt;
  if(fall<=0){spawn();if(checkpoint===0)hint=0;burst(hero.x,hero.y-20,12)}
  return
 }
 let p=hero,dir=stage==='shadows'||state==='reset'?0:Number(pressed('right'))-Number(pressed('left'));
 for(let l of ledges)if(l.amp){
  let a=l.start+l.amp*sin(elapsed*1.45+l.i);if(p.floor===l.i)p.x+=a-l.x;l.x=a
 }
 if(fight)p.face=1;else if(dir)p.face=dir;
 weapon(dt);
 p.vx+=clamp(dir*228-p.vx,-dt*1670,dt*1670);
 if(p.floor>=0){grace=.108;p.jumps=0}
 else if((grace-=dt)<0&&p.jumps===0)p.jumps=1;
 if(buffer>0&&p.jumps<2){
  p.vy=p.jumps===0?-518:-488;p.jumps++;p.floor=-1;grace=0;buffer=0;
  breeze(p.x,p.y,p.jumps===2);burst(p.x,p.y,p.jumps===1?5:10,p.jumps===2)
 }
 buffer=max(0,buffer-dt);
 p.x=clamp(p.x+p.vx*dt,fight?goal-269:-100,stage==='swords'?min(goal-16,foe-30):goal-178);p.step+=abs(p.vx)*dt*.057;
 let old=p.y;p.vy+=1270*dt;p.y+=p.vy*dt;p.floor=-1;
 if(p.vy>=0)for(let l of ledges){
  if(p.x>=l.x-5&&p.x<=l.x+l.w+5&&old<=l.y+.01&&p.y>=l.y){
   if(p.vy>300){burst(p.x,l.y,5);landing=.66;landingX=p.x;landingY=l.y}
   p.floor=l.i;p.y=l.y;p.vy=0;p.jumps=0;
   if(!l.amp)checkpoint=l.i;
   break
  }
 }
 if(p.y>695||thorns.some(([x,w,y])=>!cut.has(x)&&p.x>x+3&&p.x<x+w-3&&p.y>y-18&&p.y<=y+5)){
  fall=.52;burst(p.x,min(545,p.y)-12,25);return
 }
 for(let f of plumes)if(!f.got&&abs(p.x-f.x)<32&&p.y<=f.y+53&&p.y>=f.y-182){
  cue('papel',.175,1+count*.045);f.got=true;f.when=elapsed;burst(f.x,f.y,22,true);count++;$('score').textContent=count+' / 5';
  if(count===5)say('Five cranes. Hana is at the shrine.',4)
 }
 if(hint===0&&p.x>369){hint++;say(touch?'Tap jump to cross.':'Press Space to jump.',3.5)}
 if(hint===1&&p.x>1450){hint++;say(katanaHint()+' to cut the thorns or jump over them.',4.3)}
 if(hint===2&&p.x>2370){hint++;say(touch?'Tap again in midair to jump higher.':'Press Space again in midair to jump higher.',5.2)}
 if(hint===3&&p.x>3610&&!fight){hint++;say('Wait for the branch to swing closer.')}
 if(!fight&&p.x>=goal-179&&p.floor===ledges.length-1){
  if(count===5){
   startDuel()
  }else{
   const missing=plumes.find(f=>!f.got);checkpoint=missing.index;spawn();
   say('Hana left a crane here. Pick it up to open the shrine.',4.5)
  }
 }
 if(fight)duel(dt);
 look+=((p.face===-1?-1:0)-look)*min(1,dt*4.2);
 view+=(p.x-view)*min(1,dt*11)
}
function ground(l){
 let {x,w,y,amp,i}=l,g=rng(1276+i*374);
 c.save();c.translate(x,y);
 if(amp){
  path(c,`M0 0 L${w} 0 Q${w*.6} 15 ${w*.4} 10 L15 6Z`,black);
  for(let j=0;j<5;j++)branch(c,g,20+g()*(w-40),5,4+g()*10,1.3,2,ink,false);
  for(let z of [12,w-12]){
   stroke(c,z,3,z-(x-l.start),-y,1.15,ink);dot(c,z,2,3,ink)
  }
 }else{
  const outline=[[0,0],[w,0],[w-2,6]];
  for(let xx=w;xx>0;xx-=4)outline.push([xx,5+g()*4+5*Math.pow(abs(xx-w/2)*2/w,7)]);
  poly(c,outline,ink);
  for(let k=0;k<w*.39;k++){
   let xx=g()*w,h=g()**4*27;
   stroke(c,xx,2,xx-g()*5,7+h,g()*1.1,ink)
  }
  for(let side of [-1,1]){
   for(let j=0;j<9;j++){
    let xx=side===1?g()*22:w-g()*22;
    branch(c,g,xx,3,4+g()*16,1.54+side*.41,2,black,false)
   }
  }
 }
 scratch(c,g,0,w,0,2.3,black);scratch(c,g,0,w,2,1.2,ink);
 for(let j=0;j<w/28;j++){
  let xx=g()*w;grass(c,g,xx,.5,g()**2*.8,ink);dot(c,xx-g()*9,-1,g()*2.2,ink)
 }
 if(!amp&&i!==0&&i%3!==0){
  const a=i%2?15:w-14;
  branch(c,g,a,1,14+g()*16,-1.5,3,ink,false);grass(c,g,a,0,1.3,ink)
 }
 c.restore()
}
function bramble(x,w,y){
 let g=rng(x);
 for(let i=0;i<16;i++){
  let xx=x+(w-5)*i/16,h=13+g()*18;
  poly(c,[[xx-3,y],[xx+g()*11-4,y-h],[xx+9,y]],black)
 }
 for(let j=0;j<11;j++)branch(c,g,x+g()*w,y,9,-1.6,2,black,false)
}
function origami(f){
 let x=f.x,y=f.y+5*sin(elapsed*2.6+f.index);
 c.save();c.translate(x,y);
 const glow=c.createRadialGradient(0,0,6,0,0,50);
 glow.addColorStop(0,'#ffffffed');glow.addColorStop(1,'#fffffa00');
 dot(c,0,0,50,glow);
 c.rotate(.13*sin(t*1.9));
 crane(c,0,5,1.36);c.restore()
}
let endStart=[];
function finale(dt){
 const initial=elapsed-finishedAt;
 if(!lessMotion&&initial<.25)dt*=.53;
 elapsed+=dt;let age=elapsed-finishedAt;
 swing+=dt;shock=max(0,shock-1.66*dt);retreat=freeze=slow=glint=0;
 if(initial<.57&&age>=.57)cue('filo',.14,.7);
 if(initial<3.56&&age>=3.56)cue('papel',.19,.94);
 const run=smooth((age-.8)/2.35),reach=smooth((age-2.8)/.65);
 hero.x=endStart[0]+(goal+102-endStart[0])*run;
 hero.y=endStart[1]+(540-endStart[1])*smooth(age/.45);
 hero.vx=run>0&&run<1?135*sin(PI*run):0;hero.step+=hero.vx*dt*.077;hero.floor=21;
 look=endStart[3]*(1-smooth(age));view=endStart[2]+(hero.x-endStart[2])*smooth(age/2);
 if(age>5.65){dissolve(.75);mode='win';updateUI()}
 return reach
}
function shrine(){
 c.save();c.translate(goal,540);
 const age=mode==='ending'||mode==='win'?elapsed-finishedAt:0;
 let halo=c.createRadialGradient(50,-85,18,50,-85,241);
 halo.addColorStop(0,'#fff');halo.addColorStop(1,'#f8f7f000');dot(c,50,-85,241,halo);
 pagoda(c,215,-4,1.49,'#6c797758');
 torii(c,117,0,1.15);
 const g=rng(357);for(let j=0;j<13;j++)grass(c,g,175+g()*55,0,1.42,ink);
 c.restore()
}
function sanctuaryActors(){
 c.save();c.translate(goal,540);
 const age=mode==='ending'||mode==='win'?elapsed-finishedAt:0;
 const approach=smooth((age-1.7)/1.56);
 hana(c,140-24*approach,0,1.03,smooth((age-2.8)/.64));
 duelArt(age);
 if(age>0&&age<1.14){
  // Kuro loses his blade. Its arc finishes behind the torii.
  const fallTime=clamp(age/1.14);
  c.save();c.translate(foe-goal-11+112*fallTime,-41-132*4*fallTime*(1-fallTime)+32*fallTime);
  c.rotate(-1.7+fallTime*11);c.globalAlpha=clamp((1-fallTime)*4);
  path(c,'M0 -1Q20 0 40 -5Q25 1 0 1Z',ink);
  stroke(c,-11,0,0,0,2.5,ink);stroke(c,0,-4,0,4,1.6,black);c.restore()
 }
 if(age>3.56){
  const flight=smooth((age-3.56)/2.04);
  crane(c,111+flight*40,-18-flight*100,.76+flight*.75)
 }
 for(let i=0;i<count;i++){
  let a=i*1.257+.51*t,rx=107+cos(a)*39,ry=-68+sin(a)*27;
  if(age>0){rx+=age*(i-2)*22;ry-=age*47}
  crane(c,rx,ry,.58)
 }
 c.restore()
}
function woods(width,cam,q){
 let progress=clamp((hero.x-6550)/1000),shade=.28+.16*sin(hero.x*.0026);
 for(let i=0;i<3;i++){
  c.globalAlpha=[.18,.23,shade][i]*q*(1-.76*progress);
  let offset=cam*[.19,.41,.65][i]+i*657;
  for(let x=-((offset%1220+1220)%1220);x<width;x+=1220)c.drawImage(trees[i],x,0,1220.4,670)
 }
 c.globalAlpha=q;
 let fade=c.createLinearGradient(0,135,0,625);
 fade.addColorStop(0,'#f7f6f200');fade.addColorStop(.57,'#f7f6f217');fade.addColorStop(1,paper);
 c.fillStyle=fade;c.fillRect(0,0,width+1,626);
 const top=c.createLinearGradient(0,0,0,175);
 top.addColorStop(0,'#111c1dfa');top.addColorStop(.41,'#18232491');top.addColorStop(1,'#19232300');
 c.fillStyle=top;c.fillRect(0,0,width+1,175);
 for(let [u,v,s,a] of leaves){
  let y=(v*550+elapsed*19*s)%550,xx=u*width+sin(t*.83+a)*22-cam*.78-y*.14;
  c.globalAlpha=q*(.4+.58*s);looseLeaf(c,(xx%width+width)%width,y,s*.94,t*.79+a,y>345?ink:'#fff')
 }c.globalAlpha=1
}
function game(dt){
 let embrace=0;
 if(mode==='play'&&(!prevFrame||performance.now()-blendTime>blendDuration*600)){
  for(let left=dt;left>0&&mode==='play';left-=1/120)move(min(left,1/120))
 }else if(mode==='ending'){
  embrace=finale(dt)
 }
 if(elapsed>noticeUntil)$('caption').style.opacity=0;
 const end=mode==='ending'||mode==='win'?smooth((elapsed-finishedAt)/3.2):0;
 const focus=smooth(duelZoom)*(1-end);
 const zoom=unit*(1+end*.59+focus*clamp(W/unit/508-1,0,.64)),width=W/zoom,bottom=portrait?506:540;
 const center=.32-.34*look+.155*end;
 let cam=(view-width*center)*(1-focus)+(goal-66-width*.5)*focus;
 c.save();
 if(!lessMotion&&shock>0){
  c.translate(shock*13*sin(t*191),shock*11*cos(t*159))
 }
 c.save();c.scale(zoom,1);
 if(living)inkWorld(width,cam,bottom+32);else woods(width,cam,1);
 c.restore();if(sumi)forestLight(false,cam);
 c.save();c.scale(zoom,1);weather(width,cam);c.restore();
 c.save();c.translate(0,bottom-540*zoom);c.scale(zoom,zoom);c.translate(-cam,0);
 if(cam+width>goal-240)shrine();
 for(let l of ledges)if(l.x+l.w>cam-55&&l.x<cam+width+55){if(sumi)deck(l,cam,width,bottom,zoom);ground(l)}
 if(cam+width>goal-240)sanctuaryActors();
 for(let a of thorns)if(!cut.has(a[0])&&a[0]>cam-140&&a[0]<cam+width)bramble(...a);
 for(let f of plumes)if(!f.got&&f.x>cam-55&&f.x<cam+width+55)origami(f);
 c.globalAlpha=1;
 for(let trail of streaks){
  c.globalAlpha=trail.life*1.32;kuro(c,trail.x,540,1.23,.83)
 }
 c.globalAlpha=1;
 if(retreat>0)c.globalAlpha=.45+.28*sin(t*34);
 if(!fall)traveler(c,hero.x,hero.y,1.11,t,hero.floor<0?0:sin(hero.step)*abs(hero.vx)/228,hero.face,hero.floor<0,abs(hero.vx),hero.vy,embrace);
 c.globalAlpha=1;
 for(let f of plumes)if(f.got){
  let age=elapsed-f.when;
  if(age<3.2){
   c.globalAlpha=clamp((3.2-age)*2);
   bird(c,f.x+age*145,f.y-10-110*age+sin(age*6)*9,.87,-.3,sin(age*13),'#fff');c.globalAlpha=1
  }
 }
 for(let b of bursts){
  if(mode!=='pause'){b.x+=dt*b.vx;b.y+=dt*b.vy;b.vy+=dt*147;b.life-=dt}
  c.globalAlpha=clamp(b.life*2);looseLeaf(c,b.x,b.y,b.life*.76,b.a+4*t,b.color)
 }bursts=bursts.filter(b=>b.life>0);c.globalAlpha=1;
 windAndSparks(dt);c.restore();
 if(living)pool(bottom+22,(landingX-cam)*zoom);
 if(sumi)rushes(cam,zoom)
 if(mode==='ending'){
  const a=elapsed-finishedAt;
  const bar=H*.055*smooth(a/.43)*(1-smooth((a-4.85)/.78));
  c.fillStyle=ink;c.fillRect(0,0,W,bar);c.fillRect(0,H-bar,W,bar);
  if(a<.34&&!lessMotion){
   c.globalAlpha=(1-smooth(a/.34))*.8;
   c.translate((hero.x-cam+32)*zoom,bottom-28*zoom);
   c.rotate(-.22);
   poly(c,[[-W*.42,0],[0,-2],[W*.5,0],[0,3]],'#fffef7');
   c.globalAlpha=1
  }
 }
 if(shock>0&&!lessMotion){
  c.globalAlpha=shock*.66;c.fillStyle=paper;c.fillRect(0,0,W,H);c.globalAlpha=1
 }
 c.restore();

}
let muted=false;
const wind=$('wind'),music=$('music');
wind.volume=.14;music.volume=.69;
function ambience(){
 if(muted||mode==='pause'||document.hidden)quiet();else audioOn();
 for(const track of [wind,music]){
  if(muted||mode==='pause'||document.hidden||(mode==='home'&&track===music))track.pause();
  else track.play().catch(()=>{})
 }
}
function clearInput(){
 keys.clear();held.clear();buffer=queued=0;
 for(let b of $('pad').children)b.classList.remove('down')
}
function updateUI(){
 clearInput();
 let play=mode==='play',menu=mode==='home',intro=mode==='help',won=mode==='win';
 document.body.dataset.mode=mode;$('story').hidden=mode!=='story';
 $('home').hidden=!menu;$('pause').hidden=!play;$('meter').hidden=!play;
 combatHUD();
 $('pad').hidden=!play||!touch;$('caption').hidden=!play;
 $('modal').hidden=!(intro||mode==='pause'||won);
 $('tools').hidden=!(menu||play||mode==='story');
 if(!$('modal').hidden){
  $('heading').textContent=won?'Home again':intro?'How to play':'Paused';
  $('description').textContent=won?'Hana hugged her mother and slipped one last crane into her hand. “This one will show us the way home.”':fight&&mode==='pause'?'Dodge or slash the shadows. Parry when Kuro’s blade flashes, then strike when he lowers his guard.':'Follow the five paper cranes to rescue Hana. If you fall, you return to the last stable platform.' ;
  $('retry').hidden=!won;$('list').hidden=won;$('swordKey').textContent=touch?'Sword':'X / J';
  $('key').textContent=touch?'⌃':'Space';$('twice').textContent=touch?'⌃ × 2':'Space × 2';
  $('ok').textContent=won?'Play again':intro?'Play':'Continue';
  $('ok').focus({preventScroll:true})
 }
 if(document.activeElement&&$('modal').hidden)document.activeElement.blur();
}
function begin(){
 landing=0;
 dissolve(.85);mode='play';resetDuel();checkpoint=elapsed=hint=count=finishedAt=0;
 for(let f of plumes)f.got=false;
 $('craneIcon').style.display='';$('shadowLabel').hidden=true;$('score').textContent='0 / 5';bursts=[];spawn();updateUI();ambience();
 say(touch?'Collect five cranes and rescue Hana.':'Move with ← and → to follow Hana’s cranes.',5.8)
}
function pause(){
 if(mode==='play'){mode='pause';updateUI();ambience()}
 else if(mode==='pause'){mode='play';updateUI();ambience()}
}
function home(){resetDuel();dissolve(.46);mode='home';updateUI();ambience()}
$('pause').onclick=pause;$('start').onclick=()=>tell(0);
$('help').onclick=()=>{mode='help';updateUI()};
$('back').onclick=home;
$('retry').onclick=()=>{
 begin();hint=4;count=5;checkpoint=ledges.length-1;
 plumes.forEach(f=>{f.got=true;f.when=-8});
 spawn();hero.x=goal-178;view=hero.x;startDuel();beginBlades()
};
$('ok').onclick=()=>mode==='pause'?pause():mode==='win'?begin():tell(0);
$('sound').onclick=()=>{
 muted=!muted;$('sound').classList.toggle('off',muted);
 $('sound').setAttribute('aria-label',$('sound').title=muted?'Unmute':'Mute');
 ambience();$('sound').blur()
};
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{$('full').hidden=true}
 $('full').blur()
};
document.addEventListener('fullscreenchange',()=>{
 let full=!!document.fullscreenElement;
 $('full').classList.toggle('on',full);
 $('full').setAttribute('aria-label',$('full').title=full?'Exit full screen':'Full screen')
});
const map={KeyX:'attack',KeyJ:'attack',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump',ArrowUp:'jump',KeyW:'jump'};
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code==='Escape'||e.code==='KeyP'){
  if(e.repeat)return;
  if(mode==='help'||mode==='win'||mode==='story')home();else pause();return
 }
 if(mode==='home'&&(e.code==='Enter'||e.code==='Space')&&e.target===document.body&&!e.repeat){e.preventDefault();tell(0);return}
 if(mode==='story'){
  if(e.repeat){e.preventDefault();return}
  if(e.code==='ArrowLeft'&&page>0){e.preventDefault();tell(page-1)}
  else if(e.code==='ArrowRight'||((e.code==='Enter'||e.code==='Space')&&e.target===document.body)){e.preventDefault();$('next').click()}
  return
 }
 if(mode!=='play')return;
 let k=map[e.code];if(!k)return;
 if(e.target.tagName==='BUTTON'&&e.code==='Space'&&e.target.matches(':focus-visible'))return;
 e.preventDefault();keys.add(k);if(k==='attack'&&!e.repeat)queued=.16;if(k==='jump'&&!e.repeat)buffer=.135
});
window.addEventListener('keyup',e=>keys.delete(map[e.code]));
window.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'&&!touch){touch=true;if(mode==='play')$('pad').hidden=false}
 if(mode==='play'&&e.target===document.body){if(e.pointerType==='mouse')queued=.16;else buffer=.135}
},true);
for(let button of $('pad').children){
 button.onpointerdown=e=>{
  e.preventDefault();button.setPointerCapture(e.pointerId);held.set(e.pointerId,button.id);button.classList.add('down');
  if(button.id==='attack')queued=.16;else if(button.id==='jump')buffer=.135
 };
 button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{
  held.delete(e.pointerId);if(!pressed(button.id))button.classList.remove('down')
 }
}
window.addEventListener('blur',()=>{if(mode==='play')pause();clearInput()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause();if(mode!=='home')ambience();else if(document.hidden)wind.pause()});
window.addEventListener('contextmenu',e=>e.preventDefault());
