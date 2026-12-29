// Canvas layers, HUD, responsive controls and frame scheduling.
'use strict';
const sprite = [], shadow = [], glows = {};

function buffer(w, h) {
  let a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  return a
}

function assets() {
  for (let i = 0;i<9;i++) {
    let a = buffer(208, 208), b = buffer(208, 208), c = a.getContext('2d'), h = b.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(imgs[4], i%3*418, Math.floor(i/3)*418, 418, 418, 0, 0, 208, 208);
    sprite.push(a);
    h.drawImage(a, 0, 0);
    h.globalCompositeOperation = 'source-in';
    h.fillStyle = '#010513';
    h.fillRect(0, 0, 208, 208);
    shadow.push(b)
  }
}

function glow(x, y, r, c, o = .6, h = r) {
  if (!glows[c]) {
    let a = buffer(156, 156), z = a.getContext('2d'), l = z.createRadialGradient(78, 78, 0, 78, 78, 78);
    for (let [v, j] of [[0, 'ff'], [.11, 'ae'], [.33, '59'], [.7, '17'], [1, '00']])l.addColorStop(v, c+j);
    z.fillStyle = l;
    z.fillRect(0, 0, 156, 156);
    glows[c] = a
  }
  let a = g.globalAlpha;
  g.globalAlpha = a*cl(o, 0, 1);
  g.drawImage(glows[c], x-r, y-h, 2*r, h*2);
  g.globalAlpha = a
}

function line(x, y, X, Y, c, w = 1) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke()
}

function rect(x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h)
}

function ring(x, y, r, c, w = 1, a = 0, b = tau) {
  g.lineWidth = w;
  g.strokeStyle = c;
  g.beginPath();
  g.arc(x, y, r, a, b);
  g.stroke()
}

function label(s, x, y, h, c = '#fff', align = 'left', font = 'space') {
  g.font = h+'px '+font+',sans-serif';
  g.fillStyle = c;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(s, x, y)
}

function poly(points, c) {
  g.fillStyle = c;
  g.beginPath();
  for (let [x, y] of points)g.lineTo(x, y);
  g.closePath();
  g.fill()
}

function screenSpace() {
  g.setTransform(D, 0, 0, D, 0, 0)
}

function obj(i, x, y, size, a = 0, bias = 0, sh = false) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.drawImage((sh ? shadow: sprite)[i], -size/2, -size*(.5+bias), size, size);
  g.restore()
}
const rain = Array.from({length: 460}, () => [rand(), rand(), .18+rand()*.82, rand()]);

function weather(home) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0;i<(home ? 390: 260);
  i++) {
    let [u, v, q, z] = rain[i], s = clock*(q+.58), x = ((u-s*.105)%1+1)%1*W, y = (v+s*.7)%1*H;
    g.globalAlpha = (home ? .26: .34)*q*q;
    line(x, y, x-q*5, y+q*19, '#9cdaff', .45+q*.64);
    if (!home && i<115) {
      let l = (z+clock*.95)%1;
      if (l<.45) {
        g.globalAlpha = .23*(1-l/.45);
        ring(u*W, v*H, l*14+.5, '#b7ebff', .7)
      }
    }
    if (home && i<48) {
      g.globalAlpha = .65*q;
      let h = (1-(v+clock*.083*q)%1)*H;
      glow(u*W+sin(clock+z*76)*22, h, 9*q, '#ff672c', .86);
      line(u*W+sin(clock+z*76)*22, h, u*W+sin(clock+z*76)*22+2*q, h-3*q, '#ffac50', 1.5*q)
    }
  }
  g.restore()
}

function home() {
  screenSpace();
  let sc = Math.max(W/1672, H/941)*1.035, w = 1672*sc, h = 941*sc;
  g.drawImage(imgs[3], (W-w)*(W<H ? .796: .48)+sin(clock*.24)*5, (H-h)*.47+cos(clock*.31)*4, w, h);
  weather(true)
}

function light(x, y, r, c, q) {
  glow(x, y, r, c, q);
  glow(x, y+18, r*.26, c, q*.51, r*1.25)
}

function firePit(x, y, size) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  let a = .7+.15*sin(18*clock)+rand()*.12;
  light(x, y, 139*size, '#ff540c', a);
  for (let i = 0;i<29;i++) {
    let l = (rain[i][1]+clock*(.86+rain[i][3]))%1, f = rain[i][0], X = x+size*((f-.5)*40+sin(l*7+i)*7), Y = y-size*(l*42-6);
    glow(X, Y, size*(1-l)*20, i%3 ? '#ff5d05': '#ffb832', 1-l, size*(1-l)*33)
  }
  for (let i = 30;i<53;i++) {
    let l = (rain[i][0]+clock*rain[i][2]*.9)%1, X = x+(rain[i][1]-.5)*size*73+l*29, Y = y-l*149;
    g.globalAlpha = 1-l;
    line(X, Y, X+1, Y-4, '#ff9c39', 1.3)
  }
  g.restore()
}

function ground() {
  let w = W/zoom, h = H/zoom, l = cam.x-w/2, top = cam.y-h/2;
  g.drawImage(imgs[stage], 0, 0, 971, 1619);
  rect(0, 0, 971, 1619, ['#04136e26', '#0a1b3c1a', '#0c136121'][stage]);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0;i<34;i++) {
    let x = rain[i][0]*881+40, y = rain[i][1]*1610;
    if (Math.abs(y-cam.y)>h/2+80)continue;
    let a = .072+.039*sin(t*3.2+i*7);
    glow(x, y, 40, i%2 ? '#178dff': '#69caff', a, 129)
  }
  for (let i = 0;i<7;i++) {
    let y = 1480-230*i, x = i%2 ? 775: 181;
    light(x, y, 93, i%2 ? (stage === 1 ? '#28cfff': '#0066ff'): (stage === 1 ? '#ff260e': '#216dff'), .29+.05*sin(clock*4+i));
  }
  for (let k = 0;k<5;k++) {
    let y = 1390-k*315+(k%2)*100, x = (k%2 ? 245: 691), d = stage === 1;
    if (Math.abs(y-cam.y)>h/2+260)continue;
    let c = k%2 ? (d ? '#ff210b': '#0d66ff'): (d ? '#0bcaff': '#2348ff'), q = .34+.05*sin(clock*3+k)+.03*cos(clock*13);
    glow(x, y, 247, c, q, 258);
    glow(x, y, 62, c, q*.7, 197);
    for (let j = 0;j<57;j++) {
      let u = rain[j], v = (u[0]-.5)*290;
      glow(x+(u[1]-.5)*120, y+v, 6+u[2]*21, c, q*u[3]*(.68+.32*cos(t*7+j)), u[2]*3)
    }
  }
  g.restore();
  for (let m of marks) {
    glow(m.x, m.y, m.r, '#00030a', .96);
    if (m.k) {
      g.globalAlpha = .55;
      obj(m.k, m.x, m.y, 57, m.a, .17);
      g.globalAlpha = 1
    }
  }
  for (let w of waves)if (w.step)ring(w.x, w.y, w.r*(1-w.l/w.m), w.c+'46', w.l*3);
  let goal = targets[idx] || (cleared ? exit: null);
  if (goal) {
    let {x, y} = goal;
    g.save();
    g.globalCompositeOperation = 'lighter';
    light(x, y, 102, cy, .25);
    ring(x, y, 62, cy+'93', 1.4);
    ring(x, y, 46+(clock*.72%1)*16, '#5cfaff69', 1);
    for (let i = 0;i<4;i++)ring(x, y, 66, cy, 3, clock+i*pi/2, clock+i*pi/2+.48);
    ring(x, y, 58, '#ffffff', 5, -pi/2, -pi/2+tau*(goal.v ? goal.v/2.2: wait/.52));
    g.restore();
    let q = goal === exit ? 'EXTRACTION': dist(p, goal)<63 ? 'LINKING': 'ACTIVATE';
    let ly = (y-cam.y)*zoom+H/2-80*zoom<(W/U<740 ? 130: 80)*U ? y+82: y-80;
    rect(x-53, ly-11, 106, 21, '#001b24db');
    label(q, x, ly, 13, cy, 'center');
    for (let i = -1;i <= 1;i += 2)line(x+15*i, y+7, x, y-5, cy, 3)
  }
  for (let b of drops) {
    glow(b.x, b.y, 46, '#0ee598', .46);
    obj(8, b.x, b.y, 42+sin(t*3)*2);
    ring(b.x, b.y, 27, '#6effb85c', 1.2)
  }
  for (let b of boxes) {
    if (b.hp <= 0)continue;
    let s = b.w*(b.k === 5 ? 1.33: 1.18), dx = (b.x-cam.x)*.019, dy = (b.y-cam.y)*.02;
    glow(b.x+1, b.y+9, b.w*1.1, '#010511', .94);
    g.globalAlpha = .74;
    obj(b.k, b.x+5, b.y+10, s, 0, 0, true);
    g.globalAlpha = 1;
    for (let j = 0;j<3;j++)obj(b.k, b.x+dx*j/3, b.y+dy*j/3, s, 0, 0, true);
    obj(b.k, b.x+dx, b.y+dy, s);
    if (b.k === 7) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      glow(b.x+dx, b.y+dy, 46, '#ff2009', .28+.1*sin(5*t));
      g.restore()
    }
    else {
      rect(b.x+dx-b.w*.49, b.y+dy-b.w*.49, b.w*.98, b.w*.98, b.k === 5 ? '#001b474f': '#0a22821e');
      line(b.x+dx-b.w*.4, b.y+dy-b.w/2, b.x+dx+b.w*.36, b.y+dy-b.w/2, '#91eaff77', 1)
    }
  }
  if (stage === 0) {
    firePit(88, 1441, 1.32);
    firePit(802, 560, .73)
  }
  if (stage === 1) {
    firePit(858, 1090, 1);
    firePit(117, 510, 1.3)
  }
  if (stage === 2)firePit(829, 738, 1.08);
}

function actor(e) {
  let {x, y, k, a} = e, ally = k === 0, dr = k === 3, big = k === 4, c = ally ? cy: red;
  let size = [79, 69, 77, 60, 153][k], bias = big ? .025: k<3 ? .172: 0, rot = a+pi/2+(dr ? pi: 0), bob = sin(e.phase)*e.walking;
  if (Math.abs(y-cam.y)>H/zoom/2+size)return;
  glow(x+3, y+7, size*.62, '#00010a', .97);
  g.globalAlpha = .7;
  obj(k, x+7, y+(dr ? 19: 8), size, rot, bias, true);
  g.globalAlpha = 1;
  if (k<3) {
    g.save();
    g.translate(x, y);
    g.rotate(e.leg || a);
    for (let i of [-1, 1]) {
      let v = i*bob*24;
      line(0, i*8, v-5, i*10, '#040911', 13);
      line(v-4, i*10, v+6, i*10, '#1f2b3c', 9);
      line(v-2, i*10-4, v+4, i*10-4, '#51647d', 1.5)
    }
    g.restore()
  }
  if (e.lock) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    let q = 1-e.lock/(big ? .92: .6);
    g.globalAlpha = .4+q*.54;
    for (let i = big ? -1: 0;i <= (big ? 1: 0);
    i++) {
      let z = a+i*.24, s = 0;
      for (;s<525;s += 8)if (boxes.some(b => b.hp>0 && inside(x+s*cos(z), y+s*sin(z), b)))break;
      line(x, y, x+cos(z)*s, y+sin(z)*s, '#ff361f', 1.12+q);
      line(x, y, x+cos(z)*s, y+sin(z)*s, '#ff321922', 6)
    }
    light(x, y, 59, red, .65);
    g.restore()
  }
  let kick = e.flash*60;
  x += -cos(a)*kick+(dr ? sin(t*5)*2: bob*1.3);
  y += -sin(a)*kick+(dr ? cos(t*5)*3: Math.abs(bob)*2);
  obj(k, x, y, size, rot+bob*.035, bias);
  g.save();
  g.globalCompositeOperation = 'lighter';
  light(x, y, ally ? 60: big ? 83: 40, c, ally ? .23: .29);
  if (e.hurt>0 && !ally)glow(x, y, size*.6, '#ffb265', .75);
  if (ally) {
    glow(x, y, 10, cy, .87);
    ring(x, y, 30, '#8cfbffa6', 1.5, a+pi*.7, a+pi*1.3)
  }
  else glow(x, y, big ? 47: 16, '#ff1613', .7+sin(clock*5)*.14);
  if (e.stun) {
    glow(x, y, 53, cy, .62);
    ring(x, y, 31, cy, 2, t*9, t*9+3.6)
  }
  if (e.flash>0) {
    let r = big ? 61: dr ? 21: size*.644, X = x+cos(a)*r, Y = y+sin(a)*r, q = e.flash/.071;
    light(X, Y, 99, ally ? '#23bfff': '#ff2d09', q*.68);
    glow(X, Y, 26, '#ffffdf', q);
    g.translate(X, Y);
    g.rotate(a);
    g.globalAlpha = q;
    poly([[-4, 0], [7, -6], [22, -4], [15, -2], [40+rand()*14, 0], [9, 5]], '#fff9cb');
  }
  g.restore();
  if (!ally && !big) {
    let j = y+(dr ? 29: 32);
    rect(x-13, j, 26, 3, '#090c16');
    rect(x-13, j, 26*e.hp/e.max, 2.5, e.stun ? cy: red)
  }
  if (ally && e.reload)ring(x, y, 33, gold, 3, -pi/2, -pi/2+tau*(1-e.reload/1.08))
}

function effects() {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let b of shots) {
    let c = b.friendly ? '#38c5ff': '#ff3016', h = b.friendly ? 34: 21, x = b.x, y = b.y;
    light(x, y, 59, c, .48);
    g.save();
    g.translate(x, y);
    g.rotate(b.a);
    glow(-h/2, 0, h*1.3, c, .93, 10);
    line(-h, 0, 1, 0, c, 4.5);
    line(-h*.76, 0, 1, 0, '#fffcee', 2.2);
    g.restore()
  }
  for (let w of waves)if (!w.step) {
    let q = w.l/w.m, r = w.r*(1-q*q);
    g.globalAlpha = q;
    glow(w.x, w.y, w.r*2, w.c, q);
    ring(w.x, w.y, r, w.c, 1.6+q*3);
    ring(w.x, w.y, r*.88, w.c+'55', 7);
    g.globalAlpha = 1
  }
  for (let b of bits) {
    let q = b.l/b.m;
    g.globalAlpha = Math.min(1, q*2);
    if (b.type === 'fire') {
      glow(b.x, b.y, b.size*(1.8-q), q>.68 ? '#ffb237': '#ff450b', q)
    }
    else if (b.type === 'light')glow(b.x, b.y, b.size, b.c, q);
    else  {
      line(b.x, b.y, b.x-b.vx*.028, b.y-b.vy*.028, b.c, b.size);
      glow(b.x, b.y, 9, b.c, .43)
    }
  }
  g.restore();
  for (let b of bits)if (b.type === 'fire' && b.l/b.m<.57)glow(b.x, b.y, b.size*1.8, '#161421', .23*sin(pi*b.l/b.m/.57));
  for (let i = 0;i<10;i++) {
    let x = i%2 ? 814: 126, y = (i*389+clock*28)%1660;
    glow(x+sin(i+clock*.46)*64, y, 188, '#92bcf2', .14, 111)
  }
}

function pointerMark(o, c, r = 13) {
  let dx = (o.x-cam.x)*zoom, dy = (o.y-cam.y)*zoom, x = W/2+dx, y = H/2+dy;
  if (x>12 && x<W-12 && y>25 && y<H-15)return;
  let safe = dy<0 ? ((W/U<740 ? 129: 85)+(boss?.active ? 32: 0))*U: 55*U;
  let v = Math.min((W/2-26)/Math.abs(dx), (H/2-safe)/Math.abs(dy));
  g.save();
  g.translate(W/2+dx*v, H/2+dy*v);
  g.rotate(Math.atan2(dy, dx));
  poly([[r, 0], [-r*.5, -r*.66], [-r*.2, 0], [-r*.5, r*.66]], c);
  g.restore()
}

function hud() {
  let a = W/U, b = H/U, thin = a<740, short = b<550;
  g.save();
  g.scale(U, U);
  let vg = g.createRadialGradient(a/2, b/2, b*.14, a/2, b/2, len(a, b)*.53);
  vg.addColorStop(0, '#01091400');
  vg.addColorStop(1, p.hurt ? ('rgba(228,23,10,'+(.21+p.hurt)+')'): p.hp<26 ? '#93062777': '#01081a89');
  rect(0, 0, a, b, vg);
  if (flare>0) {
    g.globalAlpha = flare*.37;
    rect(0, 0, a, b, '#ffad4a');
    g.globalAlpha = 1
  }
  let x = thin ? 15: 28, y = short ? 14: 24;
  let w = thin ? 142: 204;
  poly([[x, y], [x+w, y], [x+w, y+46], [x+9, y+46], [x, y+37]], '#021221db');
  rect(x, y, 3, 34, cy);
  label('+', x+18, y+16, 24, cy, 'center', 'bar');
  label(p.hp, x+31, y+16, 22, 'white', 'left', 'bar');
  label('ARMOR', x+w-10, y+16, 11, '#aac9db', 'right');
  let c = p.hp>30 ? cy: red;
  for (let j = 0;j<20;j++)rect(x+12+j*(w-22)/20, y+31, (w-22)/20-1.5, 6, j<p.hp/5 ? c: '#344258');
  let m = thin ? a-214: x, q = thin ? y: y+50;
  if (thin && W >= 520)m = a-290;
  rect(m, q, 139, 34, '#031322e0');
  label(String(p.ammo).padStart(2, '0'), m+10, q+17, 24, p.reload ? gold: '#fff', 'left', 'bar');
  label(p.reload ? 'RELOADING': '/ 32   VX-9', m+44, q+17, 13, p.reload ? gold: '#bfe5ef');
  if (!p.reload)for (let i = 0;i<3;i++)rect(m+112+i*6, q+11, 3, 12, cy);
  let cx = a/2, yy = thin ? y+66: y+10;
  let s = objective();
  g.font = '14px space';
  let ww = Math.max(228, g.measureText(s).width+44);
  poly([[cx-ww/2, yy-13], [cx+ww/2, yy-13], [cx+ww/2-8, yy+34], [cx-ww/2+8, yy+34]], '#020e1dc9');
  label('0'+(stage+1)+'   /   '+maps[stage].toUpperCase(), cx, yy, 11, cy, 'center');
  label(s, cx, yy+20, 14, '#fff', 'center');
  if (boss && boss.active) {
    rect(cx-119, yy+42, 238, 22, '#100d1bdd');
    label('SENTINEL', cx-111, yy+53, 11, '#fff');
    rect(cx-36, yy+50, 145, 6, '#562230');
    rect(cx-36, yy+50, 145*boss.hp/boss.max, 6, red)
  }
  if (nt>0) {
    g.globalAlpha = cl(nt*3, 0, 1);
    let f = thin ? 13: 15;
    g.font = f+'px space';
    let L = g.measureText(notice).width+28;
    let ny = b-(touch ? (W<H ? 25: short ? 34: 67): a<950 ? 98: 53);
    rect(cx-L/2, ny-15, L, 30, '#000d1ae6');
    rect(cx-L/2, ny-15, 2, 30, cy);
    label(notice, cx, ny, f, '#ebfaff', 'center');
    g.globalAlpha = 1
  }
  if (!touch && a>680) {
    for (let [j, k, n, v, max] of [[0, 'SPACE', 'DASH', p.cd, 1.7], [1, 'E', 'EMP', p.emp, 8]]) {
      let xx = x+j*132;
      rect(xx, b-62, 121, 36, '#041423e0');
      rect(xx+6, b-56, 30, 20, '#193446');
      label(k, xx+21, b-46, 10, cy, 'center');
      label(v>0 ? v.toFixed(1)+' s': n, xx+45, b-46, 13, '#ebfaff');
      rect(xx, b-29, 121*(1-v/max), 3, cy)
    }
    label(time(total), a-30, b-44, 21, 'white', 'right', 'bar');
    label(kills+' KILLS', a-30, b-66, 11, cy, 'right')
  }
  g.restore();
  for (let e of foes)if (e.active || !targets[idx])pointerMark(e, red, 9);
  if (targets[idx] || cleared)pointerMark(targets[idx] || exit, cy);
  if (touch || W<520)drawControls();
  if (mouse.active && !touch) {
    let x = mouse.x, y = mouse.y;
    ring(x, y, 11, '#000b', 3);
    ring(x, y, 11, cy, 1.5);
    for (let i = 0;i<4;i++) {
      let a = pi*i/2;
      line(x+cos(a)*7, y+sin(a)*7, x+cos(a)*16, y+sin(a)*16, '#fff', 1.5)
    }
    rect(x-1, y-1, 2, 2, 'white')
  }
  if (hit>0) {
    let x = W/2+(p.x-cam.x+cos(p.a)*66)*zoom, y = H/2+(p.y-cam.y+sin(p.a)*66)*zoom;
    for (let i = 0;i<4;i++) {
      let a = pi*i/2+pi/4;
      line(x+cos(a)*4, y+sin(a)*4, x+cos(a)*10, y+sin(a)*10, hit>.11 ? red: '#fff', 2)
    }
  }
}

function drawControls() {
  if (W<520) {
    rect(W-48, 10, 36, 36, '#06101de0');
    rect(W-35, 21, 3, 14, '#fff');
    rect(W-28, 21, 3, 14, '#fff')
  }
  if (!touch)return;
  controls().forEach((z, i) => {
    let {x, y, r} = sticks[i] || z;
    g.save();
    g.translate(x, y);
    g.scale(r/50, r/50);
    g.fillStyle = '#02172973';
    g.beginPath();
    g.arc(0, 0, 50, 0, tau);
    g.fill();
    ring(0, 0, 49, '#c0faff92', 1.4);
    if (i<2) {
      let X = sticks[i]?.dx*37 || 0, Y = sticks[i]?.dy*37 || 0;
      ring(X, Y, 19, '#c6f8ffaf', 2);
      glow(X, Y, 21, cy, .37);
      if (i === 1)for (let j = 0;j<4;j++) {
        g.rotate(pi/2);
        if (!sticks[1])line(0, 11, 0, 26, 'white', 2)
      }
    }
    else {
      let d = i === 2 ? p.cd: p.emp;
      if (d>0) {
        label(d.toFixed(1), 0, 0, 23, 'white', 'center');
        ring(0, 0, 48, cy, 5, 0, tau*(1-d/(i === 2 ? 1.7: 8)))
      }
      else if (i === 2) {
        for (let s of [-17, 2]) {
          line(s, -18, s+17, 0, cy, 6);
          line(s, 18, s+17, 0, cy, 6)
        }
      }
      else poly([[6, -29], [-19, 4], [-3, 4], [-7, 29], [20, -6], [4, -6]], cy)
    }
    g.restore()
  })
}

function draw() {
  screenSpace();
  rect(0, 0, W, H, '#030814');
  g.save();
  g.translate(W/2+(rand()-.5)*shake, H/2+(rand()-.5)*shake);
  g.scale(zoom, zoom);
  g.translate(-cam.x, -cam.y);
  ground();
  for (let e of foes)actor(e);
  actor(p);
  effects();
  g.restore();
  weather(false);
  hud()
}

// Cap large frame gaps, then step the simulation at most 1/90 s at a time.
function frame(now) {
  let dt = cl((now-last)/1000, .0001, .075);
  clock += dt;
  last = now;
  if (mode === 'home' || (mode === 'help' && !p))home();
  else {
    if (mode === 'play') {
      let n = Math.ceil(dt*90);
      for (let i = 0;i<n && mode === 'play';i++)update(dt/n)
    }
    draw()
  }
  requestAnimationFrame(frame)
}
Promise.all([...imgs.map(i => i.decode()), document.fonts.ready]).then(() => {
  assets();
  ready = true;
  $('start').disabled = false;
  ui('home');
  requestAnimationFrame(frame)
}).catch (() => {
  $('status').textContent = 'Reopen the game in Chrome or Safari.'
})
