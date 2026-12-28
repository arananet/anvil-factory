'use strict';
// A flared strip of silk, with a fully constrained collar and an unpinned hem.
// Coordinates are local to the upper body, in the same units as the figure.
const silk=(()=>{
 const cols=9,rows=12,points=[],links=[],at=(x,y)=>points[y*cols+x];
 let last=-1,dir=1,prevX=0,prevY=0,acc=0;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const u=i/(cols-1),v=j/(rows-1);
  let x=-5+9*u+v*(u*21-20),y=-33+v*(22+6*u),z=3.7*sin(PI*u)+(.65+v*1.38)*sin(u*PI*5+.25*v);
  points.push({u,v,x,y,z,ox:x,oy:y,oz:z,x0:x,y0:y,z0:z,w:j===0?0:1-.61*u*u})
 }
 function tie(a,b,s){
  const l=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  if(a.w+b.w)links.push([a,b,l,s/(a.w+b.w)])
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  let a=at(i,j);
  if(i)tie(a,at(i-1,j),.94);
  if(j)tie(a,at(i,j-1),.97);
  if(i&&j){tie(a,at(i-1,j-1),.51);tie(at(i-1,j),at(i,j-1),.51)}
  if(j>1)tie(a,at(i,j-2),.33);
  if(i>1)tie(a,at(i-2,j),.21)
 }
 // Project distances in alternating order to keep the cloth from drifting.
 function step(clock,vel,fall,dvx,dvy,floor,weather){
  const h=1/96,drag=.956-weather*.019;
  for(const p of points){
   if(!p.w)continue;
   const {x,y,z,u,v}=p;
   let lift=sin(clock*4.1-5.6*v+u*2.3)+sin(clock*6.1-8*v)*.44;
   let gust=(1-u)**1.28,air=(speedWind(clock)+vel*2.74)*gust;
   let ax=-air+(p.x0-x)*(12+127*u**5)-(dvx*3.1)*gust;
   let ay=254+weather*95+(p.y0-y)*(20+94*u**5)-(.56*vel+fall*.8)*gust+lift*gust*295-dvy*1.81;
   let az=93*(p.z0-z)+v*(128+vel*.56)*sin(14*u+clock*5.5-5*v);
   p.x+=(x-p.ox)*drag+h*h*ax;p.y+=(y-p.oy)*drag+h*h*ay;p.z+=(z-p.oz)*drag+h*h*az;
   p.ox=x;p.oy=y;p.oz=z
  }
  for(let k=0;k<5;k++){
   let f=k%2?links.length-1:0,inc=k%2?-1:1;
   for(;f>=0&&f<links.length;f+=inc){
    const link=links[f],a=link[0],b=link[1];
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
    const corr=(1-link[2]/sqrt(x*x+y*y+z*z+.000001))*link[3];
    a.x+=x*corr*a.w;a.y+=y*corr*a.w;a.z+=z*corr*a.w;
    b.x-=x*corr*b.w;b.y-=y*corr*b.w;b.z-=z*corr*b.w
   }
   for(const p of points){
    if(p.w===0)continue;
    const {u,v}=p;
    p.x=clamp(p.x,p.x0-14*v*(1-u**3),p.x0+9*v);
    if(u>.97)p.x=clamp(p.x,4-v,4+3*v);
    p.y=clamp(p.y,-33+v*(5+18*u),floor);
    if(p.y===floor)p.oy=floor;
    p.z=clamp(p.z,-6,9)
   }
  }
 }
 function speedWind(clock){return 330+185*sin(clock*1.6)+104*sin(clock*2.54+.94)}
 function draw(g,time,face,vel,fall,b,lean){
  let dt=time-last;
  if(last<0||dt>.25||dt<0){
   for(const p of points){p.x=p.ox=p.x0;p.y=p.oy=p.y0;p.z=p.oz=p.z0}
   acc=0;dt=0;prevX=vel;prevY=fall
  }
  if(face!==dir){for(const p of points){p.ox=p.x-(p.x0-p.x)*.18;p.oz=p.z}dir=face}
  last=time;acc+=min(dt,.075);let rain=mode==='play'?squall():0;
  let n=Math.floor(acc*96);
  if(n){
   const ax=clamp((vel-prevX)*96/n,-1350,1350),ay=clamp((fall-prevY)*96/n,-1770,1770);
   prevX=vel;prevY=fall;
   while(n-->0){step(time-acc,vel,fall,ax,ay,-2.7-b,rain);acc-=1/96}
  }
  for(const p of points){
   p.sx=p.x-lean*p.v*p.u+.27*p.z;
   p.sy=p.y-.13*p.z+.9*p.v*p.v*sin(p.u*8+time*3.2);
  }
  // Draw a continuous backing, then shade the mesh from the light-facing normals.
  const outline=[];
  for(let i=0;i<cols;i++)outline.push(at(i,0));
  for(let j=1;j<rows;j++)outline.push(at(cols-1,j));
  for(let i=cols-2;i>=0;i--)outline.push(at(i,rows-1));
  for(let j=rows-2;j>=1;j--)outline.push(at(0,j));
  g.beginPath();for(const p of outline)g.lineTo(p.sx,p.sy);g.closePath();g.fillStyle='#0d171a';g.fill();
  for(let i=0;i<cols-1;i++){
   for(let j=0;j<rows-1;j++){
    const a=at(i,j),p=at(i+1,j),q=at(i,j+1),d=at(i+1,j+1);
    let dx=p.x-a.x,dy=p.y-a.y,dz=p.z-a.z,ex=q.x-a.x,ey=q.y-a.y,ez=q.z-a.z;
    let nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
    const light=clamp((nx*.77-ny*.53+nz*.33)/sqrt(nx*nx+ny*ny+nz*nz+.00001));
    let value=Math.round(12+26*light**1.6+13*(1-a.v)*light);
    g.strokeStyle=g.fillStyle='rgb('+value+','+(value+10)+','+(value+12)+')';
    g.lineWidth=.44;g.beginPath();g.moveTo(a.sx,a.sy);g.lineTo(p.sx,p.sy);g.lineTo(d.sx,d.sy);g.lineTo(q.sx,q.sy);g.closePath();g.fill();g.stroke()
   }
  }
  g.beginPath();
  for(let i=0;i<cols;i++){const v=at(i,rows-1);g.lineTo(v.sx,v.sy-1.15)}
  g.strokeStyle='#bcc6bb88';g.lineWidth=.49;g.stroke()
  return points
 }
 return {draw,at}
})();
