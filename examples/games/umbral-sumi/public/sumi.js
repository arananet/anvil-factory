'use strict';
// Mist pass. Integrate filtered light along the view ray through 14 slices of
// forest. The tree mask comes from the painted background before placing actors.
const forestLight=(()=>{
 const target=document.createElement('canvas');
 let gl,program,source,uniforms={},fallback,stamp=-1,stampCam=0,oldHome;
 const vertex=`
 attribute vec2 p;
 varying vec2 uv;
 void main(){gl_Position=vec4(p,0.,1.);uv=vec2(p.x*.5+.5,.5-p.y*.5);}`;
 const fragment=`
 precision highp float;
 varying vec2 uv;
 uniform sampler2D forest;
 uniform vec2 pixel;
 uniform float sun,clock,rain,aspect,home;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
 float lum(vec2 p){return texture2D(forest,p).g;}
 void main(){
   vec3 base=texture2D(forest,uv).rgb;
   float x=uv.x,y=uv.y;
   float tooth=hash(gl_FragCoord.xy)-.5;
   vec2 d=pixel*(1.1+.48*tooth);
   float wash=(lum(uv+vec2(d.x,0.))+lum(uv-vec2(d.x,0.))+
               lum(uv+vec2(0.,d.y))+lum(uv-vec2(0.,d.y)))*.25;
   float rim=max(0.,wash-base.g);
   float pigment=4.*base.g*(1.-base.g);
   vec3 ink=base-vec3(.54*rim+.033*pigment-tooth*.047*pigment);
   float shaft=0.,trans=1.;
   vec2 dir=vec2(sun-x,-.155-y);
   float line=(x-sun)*aspect/(.24+y);
   float cut=sin(line*17.+.45*sin(clock*.39))*.5+.5;
   float fan=.18+.55*pow(cut,3.)+.32*pow(.5+.5*sin(53.*line+clock*.16),6.);
   for(int i=0;i<14;i++){
     float z=(float(i)+.5+.65*tooth)/14.;
     vec2 q=uv+dir*z*.64;
     float l=lum(q+vec2(.009*sin(6.*z+clock*.31),0.));
     float density=.058+.024*sin(22.*z+7.*y+clock*.25);
     shaft+=trans*density*(.06+smoothstep(.12,.83,l));
     trans*=1.-density;
   }
   float mask=smoothstep(.02,.26,y)*(1.-smoothstep(.58,.84,y));
   float dist=abs(line+.40);
   float air=mask*(1.-.89*rain)*exp(-dist*1.75)*(.23+shaft*1.83)*fan;
   vec3 lit=mix(ink,vec3(1.,.977,.85),clamp(air*1.35,0.,.92));
   gl_FragColor=vec4(mix(lit,base,home*(1.-smoothstep(.04,.38,1.-base.g))),1.);
 }`;
 function init(){
  gl=target.getContext('webgl',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});
  if(!gl)return;
  const compile=(type,src)=>{
   const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s
  };
  program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc=gl.getAttribLocation(program,'p');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(loc);
  source=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,source);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
  for(const name of ['sun','clock','rain','pixel','aspect','home'])uniforms[name]=gl.getUniformLocation(program,name);
 }
 function start(){
  try{init()}catch(e){console.warn('Ink',e);gl=null}
  $('switch').dataset.renderer=gl?'WebGL':'Canvas';
 }
 target.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null;$('switch').dataset.renderer='Canvas'});
 target.addEventListener('webglcontextrestored',start);
 start();
 // Portable low-resolution scattering field for software-only devices.
 function mist(sun,time,rain,home){
  const h=123,w=Math.ceil(h*W/H);
  if(!fallback||fallback.canvas.width!==w){fallback=surface(w,h);stamp=-1}
  if(time-stamp>.075||stamp<0||abs(stampCam-sun)>.004||home!==oldHome){
   stamp=time;stampCam=sun;oldHome=home;
   const g=fallback,data=g.createImageData(w,h);
   const field=new Float32Array(4096);
   for(let i=0;i<4096;i++){
    const a=i/1024-2;
    const cut=.5+.5*sin(a*17+.45*sin(time*.39));
    field[i]=Math.exp(-abs(a+.4)*1.75)*(.18+.55*cut**3+.32*(.5+.5*sin(53*a+time*.16))**6)
   }
   for(let j=0;j<h;j++){
    const v=j/h,f=smooth((v-.02)/.24)*(1-smooth((v-.58)/.26));
    for(let i=0;i<w;i++){
     let a=(i-w*sun)/(h*(.24+v)),ii=floor((a+2)*1024);
     if(ii<0||ii>=4096)continue;
     const idx=(j*w+i)*4;
     data.data[idx]=255;data.data[idx+1]=246;data.data[idx+2]=209;
     data.data[idx+3]=(home?143:180)*f*field[ii]*(1-rain*.89)
    }
   }
   g.putImageData(data,0,0)
  }
  c.globalCompositeOperation='screen';c.drawImage(fallback.canvas,0,0,W,H)
 }
 return function(home=false,cam=0){
  const rain=home?0:squall(),clock=lessMotion?0:t,sun=(home?.80:.72)-.09*sin(cam/740)+.012*sin(clock*.23);
  c.save();
  if(gl&&!limited&&!gl.isContextLost()){
   const k=min(1,990/scene.width,660/scene.height),w=floor(scene.width*k),h=floor(scene.height*k);
   if(target.width!==w||target.height!==h){target.width=w;target.height=h;gl.viewport(0,0,w,h)}
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scene);
   gl.uniform2f(uniforms.pixel,1/scene.width,1/scene.height);
   for(const [key,x] of Object.entries({sun,clock,rain,aspect:W/H,home:Number(home)}))gl.uniform1f(uniforms[key],x);
   gl.drawArrays(gl.TRIANGLES,0,3);
   c.globalAlpha=k<.85?.57:.81;c.drawImage(target,0,0,W,H);c.globalAlpha=1
  }else{
   if($('switch').dataset.renderer!=='Canvas')$('switch').dataset.renderer='Canvas';
   mist(sun,clock,rain,home)
  }
  c.globalCompositeOperation='screen';
  const a=rng(191);
  for(let i=0;i<118;i++){
   let y=108+((a()*416+clock*8)%416),x=W*sun+(a()-.81)*(y+80)*.89+sin(clock*.62+i)*8;
   let flicker=.5+.5*sin(clock*1.31+i);
   c.globalAlpha=(1-rain)*(.17+flicker*.72);dot(c,x,y,a()*.98+.23,'#fffbe0')
  }
  c.restore()
 }
})();

function distantTemple(){
 const k=min(1,W/840),x=edgeX-W*.095,y=522,g=rng(102);
 c.save();c.globalAlpha=.52;
 moon(c,x-12*k,y-72*k,44*k,.68);
 pagoda(c,x,y-18*k,.46*k,'#748585');
 c.translate(x,y);c.scale(k,k);
 c.beginPath();c.moveTo(-97,10);
 for(let i=-96;i<=80;i+=3)c.lineTo(i,8-31*Math.exp(-i*i/2270)-g()*2.7);
 c.lineTo(87,13);c.fillStyle='#8f9f9d';c.fill();
 for(let i=0;i<33;i++){
  let a=(g()-.5)*143,b=8-31*Math.exp(-a*a/2270),h=g()*25;
  poly(c,[[a-4,b+3],[a,b-h],[a+3,b+2]],'#8b9a97')
 }
 c.fillStyle=wash(c,-24,14,'#eeefe900',paper);c.fillRect(-103,-26,208,41);c.restore()
}
function toro(x,y,s){
 c.save();c.translate(x,y);c.scale(s,s);
 const flame=.9+.08*sin(t*5.4)+.02*sin(t*7.3),light=c.createRadialGradient(0,-39,2,0,-39,41*flame);
 light.addColorStop(0,'#fff7c6eb');light.addColorStop(.36,'#ffedb552');light.addColorStop(1,'#fff1bc00');
 dot(c,0,-39,42,light);
 path(c,'M-13 0L-12 -4L-7 -6L-4 -10L-3 -25L-9 -28L-12 -32L12 -32L9 -28L3 -25L4 -9L7 -6L12 -4L13 0Z',ink);
 path(c,'M-8 -31V-43H-16Q-6 -47 -3 -53H3Q7 -47 16 -43H8V-31Z',ink);
 dot(c,0,-54,3,ink);dot(c,0,-58,1.23,ink);
 c.fillStyle='#fff3bf';c.fillRect(-6,-42,12,9);
 for(let v of [-3,3])stroke(c,v,-42,v,-32,.82,ink);
 stroke(c,-12,-44,11,-44,.52,'#f6f1e4');stroke(c,-2,-23,-3,-8,.57,'#bcc8b8');c.restore()
}
// A perspective camera with the collision line on z=0. The back of the
// bridge, its boards, railings and support columns recede into the painting.
function deck(l,cam,width,bottom,zoom){
 const {x,w,y,i,amp}=l,mid=cam+width*.5,focal=max(720,width*.68),horizon=540-(bottom-248)/zoom;
 const depth=amp?27:i===21?82:48;
 function project(u,v,z){
  let k=focal/(focal+z);
  return [mid+(x+u-mid)*k,horizon+(y+v-horizon)*k]
 }
 const p=(u,z)=>project(u,0,z),rand=rng(912+i);
 c.save();
 const left=p(0,depth),right=p(w,depth);
 if(!amp){
  for(let j of [19,w-19]){
   let u=p(j,depth*.72);
   const stop=540+24/zoom;
   let end=project(j,stop-y+40,depth*.72);
   stroke(c,...u,...end,11,'#334545');
   stroke(c,...u,...end,5,'#4a5c5a');
   for(let a=0;a<4;a++)stroke(c,u[0]-7,u[1]+16+a*2,u[0]+7,u[1]+15+a*2,.93,ink);
   stroke(c,...project(j,44,depth*.72),...p(j+(j>30?-37:37),depth*.72),4.8,'#263638')
  }
 }
 poly(c,[[x,y],left,right,[x+w,y]],'#7c8c86');
 stroke(c,...left,...right,1.5,black);
 const boards=Math.ceil(w/18);
 for(let j=0;j<boards;j++){
  let u=j*w/boards,v=(j+1)*w/boards;
  poly(c,[p(u,0),p(u,depth),p(v,depth),p(v,0)],'rgba(247,246,234,'+(.14+.47*rand())+')');
  stroke(c,...p(u,0),...p(u,depth),.8,'#314241');
  stroke(c,...p(u+1,0),...p(u+1,depth),.75,'#eef1dc');
  for(let j=0;j<4;j++){
   let a=u+(v-u)*rand(),z=depth*rand()*.66;
   stroke(c,...p(a,z),...p(a+.5,z+depth*.31*rand()),.62,'#35464797')
  }
  dot(c,...p(u+3,depth*.77),.8,ink)
 }
 if(!amp&&(i%4===0||i===21||i===7||i===18)){
  let pos=i===0?64:i===21?26:w-26;
  toro(...p(pos,depth),i===21?1.28:.93);
  if(i===21)toro(...p(w-23,depth),1.28)
 }
 if(!fall&&hero.x>x-4&&hero.x<x+w+4&&y-hero.y>=-2){
  const f=clamp(1-(y-hero.y)/168);
  c.save();c.translate(hero.x,y-2);c.scale(1,.15);
  const shadow=c.createRadialGradient(0,0,0,0,0,23);
  shadow.addColorStop(0,'#081012');shadow.addColorStop(1,'#0a141600');
  c.globalAlpha=f;dot(c,0,0,23,shadow);c.restore()
 }
 c.restore()
}
// Wind-driven foreground rushes move faster than Ren's plane.
function rushes(cam,zoom){
 c.save();
 const wind=lessMotion?0:t,d=cam*zoom*1.42;
 for(let n=floor(d/429);n*429<d+W+118;n++){
  let x=n*429-d,r=rng(340+n*771);
  for(let j=0;j<28;j++){
   let u=x+r()*115,b=H+1,h=(15+r()**2*86),a=sin(wind*1.23+j*.043+n)*9+(.6-r())*50;
   c.globalAlpha=(.42+r()*.55)*(portrait?1:.08+.92*smooth((abs(u/W-.5)-.19)/.18));c.beginPath();c.moveTo(u-3,b);c.quadraticCurveTo(u+.22*a,b-h*.71,u+a,b-h);c.quadraticCurveTo(u+a*.36,b-h*.68,u+2,b);c.fillStyle=ink;c.fill();
   if(j%4===0)for(let k=0;k<11;k++)stroke(c,u+a-k*.4,b-h+k*1.2,u+a-k*.45+6,b-h+k*1.3-4,r()*1.4,black)
  }
 }
 c.restore()
}
