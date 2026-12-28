'use strict';
// Three interchangeable renderers. The current camera, world and input are shared.
let sumi=true,living=true,land=null,mirror=null,landing=0,landingX=0,landingY=0;
function illustration(){
 if(sumi)sumi=false;
 else if(living)living=false;
 else sumi=living=true;
 $('switch').dataset.style=sumi?'sumi':living?'wash':'classic';
 $('variant').textContent=sumi?'Ink 2.5D':living?'Living Ink':'Original';
 $('switch').setAttribute('aria-pressed',String(living));$('switch').blur()
}
$('switch').onclick=illustration;
window.addEventListener('keydown',e=>{
 if(!e.ctrlKey&&!e.metaKey&&!e.repeat&&e.code==='KeyV'&&['play','home'].includes(mode))illustration()
});
function wash(g,y0,y1,a,b){
 let grad=g.createLinearGradient(0,y0,0,y1);
 grad.addColorStop(0,a);grad.addColorStop(1,b);return grad
}
function ridge(g,w,y,amplitude,layer,seed,dark,pale){
 const r=rng(seed);
 const nodes=Array.from({length:514},()=>r()-.5);
 function noise(x){
  let t=x-floor(x),i=floor(x)%512;return nodes[i]+smooth(t)*(nodes[i+1]-nodes[i])
 }
 const pts=[];let wobble=0;
 for(let i=0;i<=w+2;i+=2){
  let value=0;
  for(let j=0;j<7;j++)value+=noise(1+i/235*(2**j))*amplitude*(.50**j);
  wobble=.83*wobble+r()-.5;
  const h=y+value+wobble*2;
  pts.push([i,h]);
  if(layer>0&&r()<.64){
   const z=layer*(2+9*r());
   poly(g,[[i-1.8,h+3],[i-.8,h-z*.5],[i+.6,h-z],[i+2.2,h+5]],dark)
  }
 }
 poly(g,[...pts,[w+2,545],[0,545]],wash(g,y-26,y+116,dark,pale))
}
function mountainScroll(){
 const w=2150,g=surface(w,570,1.18);
 ridge(g,w,240,168,0,318,'#91a3a3','#f4f5eb');
 ridge(g,w,316,129,.7,257,'#768888','#f6f6ed');
 pagoda(g,765,398,.81,'#586b6b');
 pagoda(g,1650,399,1.17,'#526263');
 ridge(g,w,397,90,1.2,195,'#516568','#e9eee8');
 ridge(g,w,463,68,1.7,991,'#384e50','#becbc6');
 const r=rng(614);
 for(let i=0;i<1200;i++){
  let x=r()*w,y=244+232*r();
  stroke(g,x,y,x+18+r()*135,y-.5,.3+2*r(),'#f8f7f319')
 }
 return g.canvas
}
function mountains(g,w,cam,y,alpha){
 if(!land)land=mountainScroll();
 // One continuous painted scroll traversed at a fraction of the player's speed.
 let start=clamp((cam+w*.32)*.126,0,1060);
 g.save();g.globalAlpha=alpha;
 g.drawImage(land,-start, y-570,max(2150,w+1060),570);g.restore()
}
function haze(g,w,y,tone,drift){
 g.save();
 for(let j=0;j<4;j++){
  let h=y-48*j,wave=sin(t*.31+j)*11;
  let grad=g.createLinearGradient(0,h-46,0,h+26);
  grad.addColorStop(0,'#f5f5f000');grad.addColorStop(.64,tone);grad.addColorStop(1,'#f5f5f000');
  let dx=drift*.06+wave;
  g.fillStyle=grad;g.beginPath();g.moveTo(0,h+30);
  for(let x=0;x<w+45;x+=40)g.lineTo(x,h-37+sin(x/94+j+dx*.07)*18+cos(x*.012+dx*.09+j)*6);
  g.lineTo(w+45,h+35);g.fill()
 }
 g.restore()
}
function moon(g,x,y,r,a=1){
 g.save();g.globalAlpha=a;
 const glow=g.createRadialGradient(x,y,r*.9,x,y,r*2.55);
 glow.addColorStop(0,'#fffff8da');glow.addColorStop(1,'#fcf9ef00');
 dot(g,x,y,r*2.55,glow);dot(g,x,y,r,'#fffdf3');g.restore()
}
function titleWash(){
 const w=W,y=540;
 c.save();c.beginPath();c.rect(0,0,W,y);c.clip();
 mountains(c,w,0,y+26,portrait?.30:.36);
 c.fillStyle=wash(c,260,506,paper,'#f7f6f200');c.fillRect(0,0,w,510);
 haze(c,w,522,'#f7f6f2b0',0);
 c.restore()
}
function lightShafts(w,cam,opacity){
 c.save();c.globalCompositeOperation='screen';
 const v=lessMotion?0:t;
 for(let i=0;i<9;i++){
  const x=.64*w+sin(i*436)*.31*w+sin(v*.2+i)*7-35*sin(cam*.001);
  const b=(i%4+1)*12,skew=200+40*sin(83*i);
  c.globalAlpha=opacity*(.12+.05*cos(i*334+v*.37));
  const g=c.createLinearGradient(x,0,x+b,.51*b);
  g.addColorStop(0,'#fffdeb00');g.addColorStop(.34,'#fffdeb');g.addColorStop(1,'#fffdeb00');
  c.fillStyle=g;c.beginPath();c.moveTo(x,0);c.lineTo(x+b*2,0);c.lineTo(x-skew+b*3,487);c.lineTo(x-skew-38,487);c.fill()
 }
 c.restore()
}
function squall(){
 return smooth((hero.x-3430)/650)*(1-smooth((hero.x-6050)/950))
}
function lightning(w,intensity){
 if(lessMotion||intensity<.3)return;
 const cycle=(elapsed*.156+1.1),age=cycle%1;
 if(age>.068)return;
 const strength=(1-age/.068)**2*intensity;
 const r=rng(floor(cycle)*321+5);
 c.save();c.globalAlpha=strength*.48;c.shadowBlur=14;c.shadowColor='#fff';
 let x=w*(.22+r()*.54),y=14;
 function bolt(x,y,len,deep){
  for(let j=0;j<len;j++){
   let a=x+(r()-.5)*19,b=y+3+r()*12;
   stroke(c,x,y,a,b,deep*1.1,'#fffffa');
   if(r()<.14&&deep>1)bolt(a,b,8,deep-1);
   x=a;y=b
  }
 }
 bolt(x,y,37,2);
 c.shadowBlur=0;c.globalAlpha=.14*strength;c.fillStyle='#f7f8f4';c.fillRect(0,0,w,H);c.restore()
}
function inkWorld(w,cam,base){
 const storm=squall(),v=lessMotion?0:t,shrine=smooth((hero.x-5800)/1550);
 c.save();
 c.fillStyle=wash(c,0,base,'rgb('+[127-53*storm,149-51*storm,149-44*storm].join(',')+')','#eef0e7');c.fillRect(0,0,w,base);
 moon(c,w*(.71-.18*shrine)-sin(cam/1230)*56,235+38*shrine,clamp(w*.076,38,86),1-storm*.9);
 mountains(c,w,cam,base,.94);
 lightning(w,storm);
 for(let j=0;j<3;j++){
  c.globalAlpha=[.195,.35,.68][j]*(1-shrine*.85);
  let d=cam*[.205,.44,.71][j]+j*630;
  let z=1220;
  for(let x=-(d-Math.floor(d/z)*z);x<w;x+=z){
   c.save();c.beginPath();c.rect(x,0,z+.4,base+2);c.clip();
   const drift=sin(v*(.48+j*.21)+j)*.005;
   c.transform(1,0,drift,1,-drift*base,0);
   c.drawImage(trees[j],x-7,0,z+16,base+79);c.restore()
  }
  c.globalAlpha=1;
  if(j===1)haze(c,w,base-78,'#f6f5efa8',cam)
 }
 c.fillStyle=wash(c,base-367,base-8,'#f4f5f000','#eaece5e8');c.fillRect(0,base-375,w,380);
 haze(c,w,base-5,'#f9faf497',cam);
 if(!sumi)lightShafts(w,cam,(1-storm)*1.6);
 c.fillStyle=wash(c,0,155,'#0c1c20ef','#10202500');c.fillRect(0,0,w,155);
 for(let [u,vv,s,a] of leaves){
  const gy=(vv*560+v*17*s)%560,xx=u*w+sin(v*.85+a)*22-cam*.81-gy*(.18+storm*.32);
  c.globalAlpha=(.34+.59*s)*clamp((560-gy)/48);
  looseLeaf(c,(xx%w+w)%w,gy,s*1.12,v*.79+a,gy>319?ink:'#fff')
 }
 c.restore()
}
function pool(y,originX,home=false){
 if(y>=H-1)return;
 const h=H-y,depth=h*1.62,scalePx=scene.height/H;
 const w=min(economy?600:1220,Math.ceil(scene.width));
 const v=lessMotion?0:t,storm=home?0:squall();
 if(!mirror||mirror.canvas.width!==w)mirror=surface(w,248);
 const m=mirror;
 m.drawImage(scene,0,(y-depth)*scalePx,scene.width,depth*scalePx,0,0,w,248);
 c.save();c.beginPath();c.rect(0,y,W,h);c.clip();c.fillStyle='#dce1da';c.fillRect(0,y,W,h);
 c.globalAlpha=home?.38:.55;
 const stride=economy?4:2;
 for(let i=0;i<h;i+=stride){
  const z=i/h;
  const ripple=(sin(v*2.1+i*.49)+cos(v*1.5-i*.29)+sin(v*3.9-i*1.39)*.5)*(1+storm);
  const dx=(.73+z*4.88)*ripple;
  let row=clamp(246-z*244+ripple*(1+z*5),0,245);
  c.drawImage(m.canvas,0,row,w,stride+.7,dx-8,y+i,W+16,stride+.24)
 }
 c.globalAlpha=1;
 c.fillStyle=wash(c,y,y+h,home?'#f7f6f221':'#e7eee627',paper);c.fillRect(0,y,W,h);
 const r=rng(231);
 for(let i=0;i<W*(economy?.19:.53);i++){
  let x=r()*W,z=r()**1.64,b=y+z*h,d=sin(v*1.2+b*.4);
  c.globalAlpha=(1-z)*(.24+.22*d);
  stroke(c,x+d*5,b,x+d*5+6+z*55*r(),b+.18,.4+z*.71,i%5?'#fffef5':'#405252')
 }
 if(storm>.12)for(let j=0;j<36;j++){
  const a=(v*1.47+j*.376)%1;
  c.globalAlpha=(1-a)*storm*.55;c.strokeStyle=ink;c.lineWidth=.6;c.beginPath();c.ellipse(W*r(),y+h*r()*.62,2+21*a,1+3*a,0,.22,5.86);c.stroke()
 }
 if(!home&&landing>0&&landingY>=465){
  const z=1-landing/.66;
  for(let i=0;i<3;i++){
   c.globalAlpha=.43*(1-z);c.strokeStyle=i===1?paper:ink;c.lineWidth=1;c.beginPath();
   c.ellipse(originX,y+8,9+z*(68+i*20),1+z*(4+i*1.3),0,.07,PI-.06);c.stroke()
  }
 }
 c.restore()
}
function footwork(g,i,walk,inAir,b,vy,speed){
 // Two segments meeting at the knee. The forward foot plants during the stance half-cycle.
 const active=mode==='play'||mode==='pause'||mode==='ending';
 const run=active?clamp(speed/220):0, phase=active?hero.step+(i>0?0:PI):0;
 const fall=inAir?clamp(vy/510,-1,1):0;
 const hx=i*1.5,hy=-14+b*.65;
 const fx=inAir?i*(6+fall*2):i*2+sin(phase)*run*7.9;
 const fy=inAir? (i===1?-6+fall*3:-2-fall*2):-1.1-max(0,cos(phase))*run*6.2;
 const dx=fx-hx,dy=fy-hy,d=max(1,Math.hypot(dx,dy));
 const h=sqrt(max(0,8.15**2-d*d*.25));
 const kx=(hx+fx)*.5+dy/d*h,ky=(hy+fy)*.5-dx/d*h;
 stroke(g,hx,hy,kx,ky,3.45,i>0?black:'#253434');stroke(g,kx,ky,fx,fy,2.38,black);stroke(g,fx,fy,fx+2.85,fy+.22,1.7,black)
}
