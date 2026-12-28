// Simulation in seconds. Each sector has its own relay and extraction gates.
'use strict';

function movement() {
  let a = sticks[0], x = +(keys.has('KeyD') || keys.has('ArrowRight'))-+(keys.has('KeyA') || keys.has('ArrowLeft')), y = +(keys.has('KeyS') || keys.has('ArrowDown'))-+(keys.has('KeyW') || keys.has('ArrowUp'));
  if (a) {
    x = a.dx*1.42;
    y = a.dy*1.42
  }
  let d = len(x, y);
  return d<.11 ? [0, 0]: [x/Math.max(d, 1), y/Math.max(d, 1)]
}

function dash() {
  if (p.cd>0)return;
  let [x, y] = movement(), a = x || y ? Math.atan2(y, x): p.a;
  p.dx = cos(a);
  p.dy = sin(a);
  p.cd = 1.7;
  p.dash = .16;
  p.inv = .27;
  fx(4700, 95, .34, .55, 'n')
}

function reload() {
  if (p.reload <= 0 && p.ammo<32) {
    p.reload = 1.08;
    fx(6000, 240, .16, .22, 'n');
    fx(4900, 500, .17, .26, 'n', .82);
    fx(850, 90, .1, .18, 'triangle', .92)
  }
}

function pulse() {
  if (p.emp>0)return;
  p.emp = 8;
  shake = 6;
  fx(1850, 50, .76, .45, 'triangle');
  fx(6100, 70, .8, .45, 'n');
  waves.push({x: p.x, y: p.y, c: cy, l: .52, m: .52, r: 250});
  sparks(p.x, p.y, 28, cy);
  shots = shots.filter(b => b.friendly || dist(b, p)>260);
  for (let e of foes)if (e.hp>0 && dist(e, p)<250) {
    e.stun = e.k === 4 ? 1: 2.3;
    e.burst = e.lock = 0;
    damage(e, 3)
  }
}

function bounds() {
  return [[183, 768], [176, 796], [196, 776]][stage]
}

function inside(x, y, b, r = 0) {
  return Math.abs(x-b.x)<b.w/2+r && Math.abs(y-b.y)<b.w/2+r
}

function collide(e) {
  let [l, h] = bounds(), r = e.r;
  e.x = cl(e.x, l+r, h-r);
  e.y = cl(e.y, 42+r, 1560-r);
  for (let b of boxes)if (b.hp>0 && inside(e.x, e.y, b, r)) {
    let dx = e.x-b.x, dy = e.y-b.y, m = b.w/2+r;
    if (Math.abs(dx)>Math.abs(dy))e.x = b.x+Math.sign(dx)*m;
    else e.y = b.y+(Math.sign(dy) || 1)*m
  }
}

function los(a, b, r = 0) {
  let dx = b.x-a.x, dy = b.y-a.y;
  for (let z of boxes) {
    if (z.hp <= 0)continue;
    let w = z.w/2+r, x = z.x-a.x, y = z.y-a.y, u = (x-w)/(dx || .001), v = (x+w)/(dx || .001), m = (y-w)/(dy || .001), n = (y+w)/(dy || .001);
    if (Math.max(Math.min(u, v), Math.min(m, n), 0)<Math.min(Math.max(u, v), Math.max(m, n), 1))return false
  }
  return true
}
const cols = 49, dirs = [-1, 1, -cols, cols], cell = e => Math.floor(e.x/20)+Math.floor(e.y/20)*cols;

function buildGrid() {
  let [l, h] = bounds();
  grid = new Uint8Array(cols*81);
  for (let i = 0;i<grid.length;i++) {
    let x = i%cols*20+10, y = Math.floor(i/cols)*20+10;
    grid[i] = x<l+19 || x>h-19 || y<65 || y>1540 || boxes.some(b => b.hp>0 && inside(x, y, b, 21)) ? 1: 0
  }
  lastGrid = -1
}

// Rebuild one shared distance field when the player enters a new grid cell.
function path() {
  let start = cell(p);
  if (start === lastGrid)return;
  lastGrid = start;
  flow = new Int16Array(grid.length);
  flow.fill(9999);
  flow[start] = 0;
  let q = [start];
  for (let j = 0;j<q.length;j++)for (let d of dirs) {
    let n = q[j]+d;
    if (flow[n] === 9999 && (!grid[n] || flow[q[j]]<2)) {
      flow[n] = flow[q[j]]+1;
      q.push(n)
    }
  }
}

function route(e) {
  let at = cell(e), best = Infinity, a = angle(e, p);
  for (let dx = -2;dx <= 2;dx++)for (let dy = -2;dy <= 2;dy++) {
    let i = at+dx+dy*cols, v = flow[i];
    if (v >= 9999 || grid[i])continue;
    let z = {x: i%cols*20+10, y: Math.floor(i/cols)*20+10}, c = v+dist(z, e)*.021;
    if (c<best && los(e, z, Math.min(e.r-1, 16))) {
      best = c;
      a = angle(e, z)
    }
  }
  return a
}

function spark(x, y, a, s, l, c, size, type = 'spark') {
  bits.push({x, y, vx: cos(a)*s, vy: sin(a)*s, l, m: l, c, size, type})
}

function sparks(x, y, n, c = gold) {
  for (let i = 0;i<n;i++)spark(x, y, rand()*tau, 60+rand()*345, .11+rand()*.44, c, rand()*1.9+.5)
}

function scorch(x, y, r) {
  marks.push({x, y, r, a: tau*rand()});
  if (marks.length>85)marks.shift()
}

function boom(x, y, r = 90) {
  shake = Math.max(shake, r/9);
  flare = .19;
  waves.push({x, y, c: '#ff802d', l: .39, m: .39, r: r*1.22});
  scorch(x, y, r*.69);
  sparks(x, y, 38);
  for (let i = 0;i<22;i++)spark(x, y, rand()*tau, rand()*r*2.2, .2+rand()*.78, '', r*(.23+rand()*.35), 'fire');
  fx(2700, 54, 1.35, .99, 'n');
  fx(112, 23, .77, .65);
  fx(6300, 120, .52, .42, 'n', .06)
}

function blast(z) {
  boom(z.x, z.y, 119);
  for (let e of foes)if (e.hp>0 && dist(z, e)<140)damage(e, 9);
  if (dist(p, z)<113)hurt(22);
  for (let b of boxes)if (b.hp>0 && b.k === 7 && dist(b, z)<122) {
    b.hp = 0;
    blast(b)
  }
  buildGrid()
}

function damage(e, n) {
  if (e.hp <= 0)return;
  e.hp -= n;
  e.hurt = .105;
  e.active = true;
  hit = .102;
  sparks(e.x, e.y, 5);
  if (e.hp>0) {
    fx(4400, 660, .08, .12, 'n');
    return
  }
  kills++;
  hit = .19;
  scorch(e.x, e.y, 32);
  sparks(e.x, e.y, 11, red);
  if (e.k >= 3 || e.k === 2)boom(e.x, e.y, e.k === 4 ? 158: e.k === 2 ? 65: 44);
  else {
    fx(1060, 55, .4, .4, 'n');
    marks.push({x: e.x, y: e.y, r: 26, k: 1, a: e.a+2})
  }
  if (e.k === 4) {
    boss = null;
    for (let i = 0;i<5;i++)spawn.push([t+.13*(i+1), e.x+rand()*110-55, e.y+rand()*110-55, -1])
  }
}

function hurt(n) {
  if (p.inv>0 || p.hp <= 0)return;
  p.hp = Math.max(0, p.hp-n);
  p.hurt = .42;
  p.inv = .32;
  shake = 7;
  fx(750, 80, .4, .55, 'n');
  fx(102, 29, .4, .4, 'triangle')
}

// Check the segment between body and muzzle before spawning the travelling round.
function fire(e, a, spread = 0, off = 0) {
  let ally = e === p, s = ally ? 930: e.k === 3 ? 242: e.k === 4 ? 262: 304, reach = ally ? 47: e.k === 4 ? 58: e.k === 2 ? 41: 35;
  a += (rand()-.5)*spread;
  let x = e.x+cos(a)*reach-sin(a)*off, y = e.y+sin(a)*reach+cos(a)*off;
  e.flash = .071;
  gun(e);
  if (ally) {
    shake = Math.max(shake, 1.65);
    p.ammo--;
    if (!p.ammo)reload();
    spark(e.x, e.y, a+1.55+rand()*.6, 84, .44, gold, 2, 'shell')
  }
  let b = {x: e.x, y: e.y, vx: cos(a)*s, vy: sin(a)*s, a, life: 1.7, friendly: ally, n: [1, 10, 13, 8, 13][e.k], speed: s};
  for (let i = 4;i <= reach;i += 5) {
    b.x = e.x+cos(a)*i;
    b.y = e.y+sin(a)*i;
    if (block(b))return;
    if (ally) {
      for (let o of foes)if (o.hp>0 && dist(o, b)<o.r+4) {
        damage(o, 1);
        return
      }
    }
    else if (dist(p, b)<p.r-1) {
      hurt(b.n);
      return
    }
  }
  b.x = x;
  b.y = y;
  shots.push(b)
}

function block(b) {
  for (let z of boxes)if (z.hp>0 && inside(b.x, b.y, z, 1)) {
    if (z.k === 7 && b.friendly && --z.hp === 0)blast(z);
    else  {
      sparks(b.x, b.y, 5);
      fx(5100, 2200, .09, .066, 'n')
    }
    return true
  }
  return false
}

function updateShots(dt) {
  for (let b of shots) {
    let n = Math.ceil(b.speed*dt/8);
    b.life -= dt;
    for (let k = 0;k<n && b.life>0;k++) {
      b.x += b.vx*dt/n;
      b.y += b.vy*dt/n;
      if (block(b)) {
        b.life = 0;
        break
      }
      if (b.friendly) {
        for (let e of foes)if (e.hp>0 && dist(e, b)<e.r+5) {
          damage(e, 1);
          b.life = 0;
          break
        }
      }
      else if (dist(p, b)<p.r-1) {
        hurt(b.n);
        b.life = 0
      }
      if (b.x<105 || b.x>855 || b.y<0 || b.y>1600)b.life = 0;
    }
  }
  shots = shots.filter(b => b.life>0)
}

function tickUnit(e, dt) {
  for (let k of ['delay', 'hurt', 'flash', 'stun'])e[k] = Math.max(0, e[k]-dt)
}

function player(dt) {
  tickUnit(p, dt);
  for (let k of ['cd', 'emp', 'inv', 'dash'])p[k] = Math.max(0, p[k]-dt);
  if (p.reload>0) {
    p.reload -= dt;
    if (p.reload <= 0) {
      p.ammo = 32;
      p.reload = 0
    }
  }
  let [x, y] = movement(), d = p.dash>0;
  p.vx = mix(p.vx, x*p.speed, 1-Math.exp(-dt*21));
  p.vy = mix(p.vy, y*p.speed, 1-Math.exp(-dt*21));
  p.x += (d ? p.dx*625: p.vx)*dt;
  p.y += (d ? p.dy*625: p.vy)*dt;
  collide(p);
  p.walking = len(p.vx, p.vy)/p.speed;
  p.phase += dt*15*p.walking;
  p.leg = Math.atan2(p.vy, p.vx);
  if (d)spark(p.x, p.y, rand()*tau, 36, .22, cy, 15, 'light');
  if (p.walking>.4 && t>stepTime) {
    stepTime = t+.21;
    fx(1100, 160, .135, .096, 'n');
    waves.push({x: p.x, y: p.y, c: '#97cfff', l: .38, m: .38, r: 21, step: true})
  }
  let j = sticks[1], auto = keys.has('KeyF') || (j && len(j.dx, j.dy)<.29), shoot = auto || j || mouse.down || mouse.tap, a = p.a;
  if (j && !auto)a = Math.atan2(j.dy, j.dx);
  else if (mouse.active && !auto)a = Math.atan2(mouse.y-H/2-(p.y-cam.y)*zoom, mouse.x-W/2-(p.x-cam.x)*zoom);
  let best = Infinity, target;
  for (let e of foes) {
    let h = dist(e, p), dif = Math.abs(turn(a, angle(p, e)));
    if (e.hp <= 0 || h>525 || Math.abs(e.y-cam.y)>H/zoom/2+8 || Math.abs(e.x-cam.x)>W/zoom/2+8 || !los(p, e))continue;
    if (!auto && dif>(j ? .29: .044))continue;
    let sc = auto ? h: dif*470+h*.08;
    if (sc<best) {
      best = sc;
      target = e
    }
  }
  if (target && (shoot || j))a = angle(p, target);
  else if (auto)shoot = false;
  if (!j && !mouse.active && !auto && p.walking>.5)a = p.leg;
  p.a += turn(p.a, a)*(1-Math.exp(-dt*38));
  if (shoot && !p.delay && !p.reload && !d && Math.abs(turn(p.a, a))<.32) {
    fire(p, a, .029);
    mouse.tap = false;
    p.delay = .094
  }
}

function enemy(e, dt) {
  tickUnit(e, dt);
  if (e.stun || e.hp <= 0)return;
  let h = dist(e, p), a = angle(e, p), heavy = e.k === 2, big = e.k === 4, dr = e.k === 3;
  if (h<(big ? 475: 375) || e.hurt)e.active = true;
  if (!e.active)return;
  let see = los(e, p, 2), shoot = see && h<(big ? 500: dr ? 278: 367), walk = !see || h>(big ? 265: dr ? 138: heavy ? 204: 223);
  if (!e.lock && !e.burst)e.a += turn(e.a, a)*Math.min(1, dt*7);
  let dir = walk ? (los(e, p, e.r) ? a: route(e)): a+e.side*pi/2;
  if (h<82)dir = a+pi;
  let speed = e.speed*(walk ? 1: .48)*(e.lock || e.burst ? .18: 1);
  if (big && e.y>560 && walk)speed = 0;
  let x = e.x, y = e.y;
  e.x += cos(dir)*speed*dt;
  e.y += sin(dir)*speed*dt;
  for (let o of foes)if (o !== e && o.hp>0) {
    let r = e.r+o.r+4, dd = dist(e, o);
    if (dd<r) {
      let z = angle(o, e);
      e.x += cos(z)*(r-dd)*dt*5;
      e.y += sin(z)*(r-dd)*dt*5
    }
  }
  collide(e);
  e.walking = cl(len(e.x-x, e.y-y)/(dt*80), 0, 1);
  e.phase += dt*11*e.walking;
  e.leg = dir;
  if (rand()<dt*.48)e.side *= -1;
  if (big && e.hp<44 && !e.reinforced) {
    e.reinforced = true;
    spawn.push([t+.7, 244, 144, 3], [t+1.3, 716, 160, 3]);
    say('Incoming drones!', 1.5)
  }
  if (e.lock) {
    e.lock = Math.max(0, e.lock-dt);
    if (!e.lock) {
      e.burst = big ? 5: heavy ? 4: dr ? 1: 2;
      e.delay = 0
    }
  }
  else if (e.burst && e.delay <= 0) {
    if (big) {
      for (let q = -1;q <= 1;q++)fire(e, e.a+q*.24+sin(e.burst*1.5)*.105, 0, e.burst%2 ? 10: -10)
    }
    else fire(e, e.a, heavy ? .22: .095);
    e.burst--;
    e.delay = e.burst ? (big ? .23: .16): (big ? .98: 1.1+rand()*.64);
  } else if (!e.burst && shoot && e.delay <= 0) {
    e.a = a;
    e.lock = big ? .92: dr ? .39: .6
  }
}

function camera(dt) {
  let w = W/zoom/2, h = H/zoom/2, q = 1-Math.exp(-dt*6);
  cam.x = cl(mix(cam.x, p.x+cos(p.a)*43, q), w, 971-w);
  cam.y = cl(mix(cam.y, p.y-33+sin(p.a)*64, q), h, 1619-h)
}

function update(dt) {
  t += dt;
  total += dt;
  nt -= dt;
  hit -= dt;
  shake *= Math.exp(-dt*12);
  flare -= dt;
  spawn = spawn.filter(([at, x, y, k]) => {
    if (t<at)return true;
    if (k === -1) {
      boom(x, y, 74);
      return false
    }
    let e = unit(x, y, k);
    if (k === 4)boss = e;
    foes.push(e);
    return false
  });
  player(dt);
  path();
  for (let e of foes)enemy(e, dt);
  updateShots(dt);
  foes = foes.filter(e => e.hp>0);
  camera(dt);
  for (let b of bits) {
    b.x += b.vx*dt;
    b.y += b.vy*dt;
    b.vx *= Math.exp(-dt*3);
    b.vy *= Math.exp(-dt*3);
    if (b.type === 'fire')b.vy -= dt*34;
    b.l -= dt
  }
  bits = bits.filter(b => b.l>0);
  for (let w of waves)w.l -= dt;
  waves = waves.filter(w => w.l>0);
  drops = drops.filter(b => {
    if (dist(p, b)<38 && p.hp<100) {
      p.hp = Math.min(100, p.hp+40);
      say('Armor repaired', 1.15);
      fx(490, 1450, .26, .18, 'triangle');
      return false
    }
    return true
  });
  let z = targets[idx];
  if (z && dist(p, z)<63) {
    z.v += dt;
    if (z.v >= 2.2) {
      idx++;
      fx(345, 1410, .48, .23, 'triangle');
      say('Link active. Reinforcements inbound.', 2);
      for (let [j, [x, y, k]] of (stage === 0 ? [[226, 470, 3], [696, 485, 1], [472, 204, 2]]: idx === 1 ? [[644, 968, 3], [444, 738, 1]]: [[276, 491, 3], [519, 164, 2], [700, 320, 1]]).entries())spawn.push([t+.38*j, x, y, k]);
      for (let e of foes)e.active = true
    }
  }
  if (!z && !foes.length && !spawn.length && !cleared) {
    cleared = true;
    say('Sector clear. Head to extraction.', 2);
    fx(540, 1390, .42, .16)
  }
  if (!p.hp)return finish(false);
  if (cleared && dist(p, exit)<62) {
    wait += dt;
    if (wait>.52)finish(true)
  }
  else wait = 0
}
