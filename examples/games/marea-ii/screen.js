'use strict';
const skies=[],cover=layer(()=>skyline(0,true)),face=layer(()=>portrait(1));
function city(i){return skies[i]||(skies[i]=layer(()=>skyline(i,false)))}
function logo(){
 g.save();g.translate(34,62);g.transform(1,0,-.18,1,0,0);
 const glyphs=[
 [0,44,0,0,11,0,22,20,33,0,44,0,44,44,34,44,34,18,22,38,10,18,10,44],
 [0,44,16,0,30,0,46,44,35,44,23,10,17,28,27,28,30,36,14,36,11,44],
 [0,44,0,0,35,0,42,7,42,21,35,28,44,44,31,44,20,23,30,23,32,20,32,12,30,9,10,9,10,44],
 [0,44,0,0,39,0,39,9,11,9,11,17,34,17,34,26,11,26,11,35,39,35,39,44]
 ];
 let k=0;
 for(let j of [0,1,2,3,1]){
  g.save();g.translate(k,0);
  for(let [y,c] of [[5,night],[3,'#26749b'],[0,gradient(0,44,white,ice,'#56c9ef')]]){
   g.save();g.translate(0,y);polygon(c,...glyphs[j]);g.restore()
  }
  g.restore();k+=[49,49,48,42][j]
 }
 g.restore();
 for(let i=0;i<3;i++)box(pink,29-i*2,123+i*3,32,1);
 text('T H E   L A S T   S I G N A L',68,130,'#ffabc4',10);
 box(pink,249,125,9,2)
}
function shade(){box('#040717cf',0,0,480,270)}
function options(){
 if(stage==='title')return save?['CONTINUE  '+String(save+1).padStart(2,'0'),'NEW GAME','CONTROLS']:['START GAME','CONTROLS'];
 if(stage==='pause')return ['RESUME','RESTART SECTOR','CONTROLS','MAIN MENU'];
 return [stage==='help'?'BACK':stage==='intro'?'ENTER THE DOCKS':'MAIN MENU']
}
function rect(j){
 if(stage==='title')return [32,160+j*25,151,21];
 if(stage==='pause')return [160,97+j*28,160,22];
 return [157,227,166,24]
}
function menu(){
 options().forEach((s,j)=>{
  const [x,y,w,h]=rect(j),on=choice===j;
  if(on){
   polygon(teal,x,y,x+w,y,x+w-6,y+h,x-5,y+h);box(white,x,y,w,1);
   polygon(night,x+9,y+6,x+15,y+h/2,x+9,y+h-5)
  }else{box('#050a20d9',x-3,y,w,h);box('#5096ba',x-3,y,2,h)}
  text(s,x+23,y+h*.70,on?dark:ice,10)
 })
}
function home(){
 g.drawImage(cover,0,0);air(time,0);
 let f=g.createLinearGradient(0,0,319,0);f.addColorStop(0,'#060b21ee');f.addColorStop(.67,'#080d2990');f.addColorStop(1,'#080d2900');
 box(f,0,0,330,270);g.drawImage(face,0,0);
 if(time%4.9<.12)box('#542a54',336,112,13,6);
 box(gradient(219,270,'#060a1b00','#050720a6'),0,219,480,51);
 logo();menu();text('II   /   RESCUE PROTOCOL',32,151,ice,8);text('BAY NINE   /   2097',30,248,'#9aaad0',8);
}
function cinema(won){
 g.drawImage(city(won?5:1),0,0);air(time,won?5:1);
 if(won){
  for(let j=0;j<12;j++){
   let h=clamp((age-j*.14)/1.8)*61;
   box(blue,j*40,177-h,38,h);box(ice,j*40,177-h,38,2);glow(teal,j*40+17,177-h,25)
  }
  deck(0,183,480,1);actor({...p,x:203,y:183,face:1,vx:0,inv:0,aim:0,use:0},time)
 }else{
  craft(180+min(2,age)*36,97+sin(time*2)*2,1,2.8,pink);
  polygon('#72ffff26',232,100,263,100,323,183,151,183);
  deck(0,177,480,1)
 }
 box(night,0,0,480,33);box(gradient(110,185,'#04071a00',dark),0,110,480,160);
 text(won?'BAY NINE    /    05:47':'BAY NINE    /    03:12',21,21,ice,9);
 text(won?'SIGNAL RECEIVED':'THE LAST SIGNAL',240,173,gold,15,'center');
 let lines=won?['The floodgate rises. Lights return along the harbor.',rescued.length===3?'All three crews check in. “Iria, everyone is safe.”':'Rescue channels open  '+rescued.length+' / 3']:['Iria, the seawall gave way. Three crews are stranded.','Follow the SOS signals. Restore power to the lighthouse.'];
 lines.forEach((s,j)=>text(s,240,193+j*14,white,10,'center'));menu()
}
function controlsPage(){
 g.drawImage(cover,0,0);shade();text('CONTROLS',240,33,teal,15,'center');
 let rows=[
 [mobile?'◀   ▶':'← →   /   A D','Run left or right'],
 [mobile?'▲':'SPACE  /  ↑','Jump. Hold to climb.'],
 [mobile?'▼':'↓  /  S','Crouch or let go'],
 [mobile?'▶ + ▼':'RUN + ↓','Roll under lasers'],
 [mobile?'✛':'X  /  J','Fire at close range'],
 ['E','Interact or rescue'],['C','Disable drones and lasers'],
 ['↓ + E','Drop to a lower platform'],
 [mobile?'Ⅱ':'P  /  ESC','Pause game']
 ];
 rows.forEach(([k,v],j)=>{text(k,57,52+j*16,gold,10);text(v,181,52+j*16,white,10)});
 text('On a ledge, alternate ← and → to swing.',240,210,ice,10,'center');menu()
}
function machines(){
 const [x,y]=L.terminal,c=linked?teal:gold;
 if(index<endRoom){
  let y=L.exit,v=linked?teal:pink;
  box(dark,439,y-50,41,50);box('#293b60',441,y-48,38,48);box(night,445,y-44,30,44);
  if(!linked){for(let k=0;k<9;k++)box('#324067',445,y-42+5*k,29,3)}
  box(v,444,y-45,32,2);box(v,443,y-45,1,45);glow(v,459,y-44,21,.48);
  if(linked){for(let j=0;j<3;j++){line(v,450+j*7,y-29,455+j*7,y-23,2);line(v,455+j*7,y-23,450+j*7,y-17,2)}}
  else{box(night,453,y-29,13,14);box(v,457,y-27,5,6);box(night,458,y-26,3,3);box(v,455,y-23,9,6)}
 }
 box(night,x-6,y-24,12,24);box('#426889',x-5,y-23,3,22);box(night,x-10,y-32,20,14);box(c,x-8,y-30,16,9);box(night,x-7,y-29,14,7);
 for(let j=0;j<3;j++)box(c,x-5,y-28+j*2,5+round(4*sin(j+time*3)),1);
 box(c,x-3,y-13,6,1);glow(c,x,y-24,22,.55);
 if(!linked){let v=y-40+round(sin(time*4)*2);polygon(c,x-5,v-5,x+5,v-5,x,v)}
 for(let [x,y] of L.lasers||[]){
  box(night,x-4,y-38,9,38);box(blue,x-3,y-38,3,38);
  if(!linked&&emp<2){
   box(pink,x-15,y-28,31,3);box('#ffebf5',x-14,y-27,29,1);
   for(let k of [-15,15])glow(pink,x+k,y-26,13)
  }
 }
}
function scene(){
 g.save();if(!reduced&&shake>0)g.translate(round(sin(time*187)*2),round(cos(time*109)*2));
 g.drawImage(city(L.art),0,0);district(L.art,time);air(time,L.art);box('#05092133',0,0,480,270);
 machines();extras();
 if(sweep>0){
  let v=sweep>.41?pink:white;
  box('#ff173338',0,195,480,20);
  if(sweep>.41)for(let j=0;j<480;j+=10)box(v,j,198,6,1);
  else{box(pink,0,199,480,8);box(v,0,201,480,4)}
 }
 for(let a of L.floor){
  deck(...a,index);
  for(let n=0;n<a[2]/22;n++)box('#d2ffff93',a[0]+(n*47+floor(time*9)*17)%a[2],a[1]-1,2,1)
 }
 for(let d of foes){
  sights(d);drone(d);
  if(d.boss){box(night,d.x-26,d.y-23,52,5);box(pink,d.x-25,d.y-22,50*d.hp/19,3)}
 }
 if(p.floor>=0){
  let [x,y,w]=L.floor[p.floor];g.save();g.beginPath();g.rect(x,y,w,10);g.clip();g.translate(0,y*1.44);g.scale(1,-.44);g.globalAlpha=.31;actor(p,time);g.restore()
 }
 if(!safe())boxes();
 if(!over)actor(p,time);
 if(safe())boxes();
 for(let b of shots){
  let c=b.good?teal:pink;line(c,b.x,b.y,b.x-b.vx*.028,b.y-b.vy*.028,2);glow(c,b.x,b.y,b.good?7:10);box(white,b.x,b.y,2,2)
 }
 for(let b of sparks)box(b.c,b.x,b.y,2,1);
 if(flash&&!reduced)box('#ff284933',0,0,480,270);g.restore();
 box('#05061cd9',0,0,480,24);text('IRIA',9,16,ice,9);
 for(let i=0;i<5;i++){let x=38+i*10;polygon(i<p.hp?teal:blue,x,8,x+8,8,x+6,15,x-2,15)}
 text(String(index+1).padStart(2,'0')+' / 10  '+L.name,219,16,white,8,'center');
 box(linked?teal:gold,361,8,7,7);
 radar();let s=instruction();
 if(s){
  let size=mobile?8:10,lines=[s],x=mobile?223:240;
  if(mobile&&s.length>35){
   let i=s.lastIndexOf(' ',Math.ceil(s.length*.59));
   if(i>0)lines=[s.slice(0,i),s.slice(i+1)]
  }
  let w=max(...lines.map(z=>z.length))*size*.607+10;
  box('#05091deb',x-w/2,lines.length>1?236:240,w,lines.length>1?26:18);
  lines.forEach((z,j)=>text(z,x,lines.length>1?246+10*j:253,over?pink:white,size,'center'))
 }
 if(fade>0)box(dark,0,0,480,270*fade/.34);
 if(stage==='grid')gridUI();
 if(stage==='pause'){shade();text('PAUSED',240,73,ice,17,'center');menu()}
}
let returnMode='title';
function select(){
 let opt=options()[choice]||'';
 if(stage==='help'){mode(returnMode);return}
 if(stage==='won'){mode('title');return}
 if(stage==='intro'){rescued=[];room(0);return}
 if(opt==='CONTROLS'){returnMode=stage;mode('help');return}
 if(stage==='pause'){
  if(choice===0)pause();else if(choice===1){soundOn();room(index)}else{soundOn();mode('title')}
  return
 }
 if(stage==='title'){
  soundOn();if(save&&choice===0)room(save);else mode('intro')
 }
}
const map={ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r',KeyS:'d',ArrowDown:'d',ArrowUp:'j',Space:'j',KeyW:'j',KeyX:'x',KeyJ:'x',KeyE:'e',KeyC:'c',ShiftLeft:'walk',ShiftRight:'walk'};
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 let k=map[e.code];
 if(k||e.code==='Enter')e.preventDefault();
 if(e.repeat)return;
 if(stage==='grid'){
  if(e.code==='Escape')leaveGrid(false);
  else if(k==='e'||e.code==='Space'||e.code==='Enter')twist(puzzle.sel);
  else if(['r','l','j','d'].includes(k))puzzle.sel=(puzzle.sel+9+({r:1,l:-1,j:-3,d:3})[k])%9;
  return
 }
 if(e.code==='Escape'||e.code==='KeyP'){
  if(stage==='help')mode(returnMode);else if(stage==='intro')mode('title');else pause();return
 }
 if(e.code==='KeyH'&&stage==='title'){returnMode='title';mode('help');return}
 if(stage!=='play'){
  let n=options().length;
  if(e.code==='ArrowDown'||e.code==='ArrowUp')choice=(choice+(k==='d'?1:-1)+n)%n;
  if(e.code==='Enter'||e.code==='Space')select();
  return
 }
 if(k){controls.add(k);action(k)}
});
window.addEventListener('keyup',e=>controls.delete(map[e.code]));
function hit(e){
 let b=view.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*480,y=(e.clientY-b.top)/b.height*270;
 return options().findIndex((s,j)=>{let [a,b,w,h]=rect(j);return x>a-6&&x<a+w+4&&y>b-2&&y<b+h+2})
}
view.onpointermove=e=>{if(stage==='grid'){view.style.cursor='pointer';return}if(stage==='play'){view.style.cursor='crosshair';return}let i=hit(e);if(i>=0)choice=i;view.style.cursor=i>=0?'pointer':'default'};
view.onpointerdown=e=>{
 if(stage==='grid'){
  let b=view.getBoundingClientRect(),x=(e.clientX-b.left)*480/b.width,y=(e.clientY-b.top)*270/b.height;
  if(y>218&&y<245&&abs(x-240)<50)leaveGrid(false);
  else if(x>=179&&x<302&&y>=72&&y<195)twist(floor((x-179)/41)+3*floor((y-72)/41));
  return
 }
 if(stage==='play'){if(e.pointerType==='mouse')action('x');return}let i=hit(e);if(i>=0){choice=i;select()}};
for(let b of $('keys').children){
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pad.set(e.pointerId,b.dataset.k);b.classList.add('active');action(b.dataset.k)};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{pad.delete(e.pointerId);b.classList.remove('active')}
}
$('pause').onclick=()=>{pause();$('pause').blur()};
$('sound').onclick=()=>{
 quiet=!quiet;$('waves').setAttribute('d',quiet?'M16 9L22 15M22 9L16 15':'M16 9Q19 12 16 15M19 6Q25 12 19 18');
 if(quiet){if(master)master.gain.value=0;music.pause()}else if(stage!=='pause')soundOn();$('sound').blur()
};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}$('full').blur()};
if(!document.fullscreenEnabled)$('full').hidden=true;
window.onblur=()=>{clearPad();if(stage==='play')pause()};
document.onvisibilitychange=()=>{if(document.hidden){if(stage==='play')pause();music.pause();if(master)master.gain.value=0}else if(ac&&stage!=='pause'&&stage!=='help')soundOn()};
function frame(ms){
 let dt=clamp((ms-last)/1000,0,.08);last=ms;
 if(stage!=='pause')for(let left=dt;left>0;left-=1/120)tick(min(left,1/120));
 if(stage==='title')home();else if(stage==='help')controlsPage();else if(stage==='intro'||stage==='won')cinema(stage==='won');else scene();
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
