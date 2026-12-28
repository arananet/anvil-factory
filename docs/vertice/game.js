// Menus, input, sound and sector setup.
'use strict';
const $ = s => document.getElementById(s), canvas = $('view'), g = canvas.getContext('2d', {alpha: false}), pi = Math.PI, tau = 2*pi, cos = Math.cos, sin = Math.sin, rand = Math.random, cl = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a+(b-a)*t, len = Math.hypot, dist = (a, b) => len(a.x-b.x, a.y-b.y), angle = (a, b) => Math.atan2(b.y-a.y, b.x-a.x), turn = (a, b) => Math.atan2(sin(b-a), cos(b-a)), pick = a => a[Math.floor(rand()*a.length)], cy = '#6dfafa', red = '#ff4e43', gold = '#ffbb57';
let W, H, D, U, zoom, cam, clock = 0, t = 0, touch = matchMedia('(pointer:coarse)').matches, mode = 'home', last = 0, stage = 0, ready = false, muted = false, record = 0;
try {
  record = +localStorage.verticeRecord || 0
} catch {
}
const imgs = [
"assets/rooftop.webp",
"assets/terminal.webp",
"assets/helipad.webp",
"assets/cover.webp",
"assets/sprites.webp"
].map(path => {
  const image = new Image();
  image.src = path;
  return image;
});
const maps = ['Rooftop 07', 'Cargo Terminal', 'Helipad'], intro = ['Capture the relay and hold your ground.', 'Activate both relays on the platform.', 'Destroy the Sentinel on the helipad.'];

function resize() {
  W = innerWidth;
  H = innerHeight;
  $('opts').classList.toggle('hide', mode === 'play' && W<520);
  D = Math.min(devicePixelRatio || 1, Math.sqrt(2400000/(W*H)), 2);
  U = cl(Math.min(W/1250, H/700), .78, 1.6);
  if (W<H)U = cl(W/500, .77, 1.2);
  canvas.width = W*D;
  canvas.height = H*D;
  zoom = Math.max(W/968, H/1050, Math.min(W/680, H/515));
  g.imageSmoothingEnabled = true;
}
onresize = resize;
resize();
let ac, bus, noise, wind;

function soundOn() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      bus = ac.createGain();
      bus.connect(ac.destination);
      bus.gain.value = muted ? 0: .68;
      noise = ac.createBuffer(1, ac.sampleRate*3, ac.sampleRate);
      let b = noise.getChannelData(0);
      for (let i = 0;i<b.length;i++)b[i] = rand()*2-1;
      let s = ac.createBufferSource(), f = ac.createBiquadFilter();
      s.buffer = noise;
      s.loop = true;
      wind = ac.createGain();
      wind.gain.value = .042;
      f.type = 'lowpass';
      f.frequency.value = 2100;
      s.connect(f);
      f.connect(wind);
      wind.connect(bus);
      s.start()
    }
    if (ac.state === 'suspended')ac.resume()
  } catch {
  }
}

function fx(f, end, d, v, type = 'sine', delay = 0, pan = 0) {
  if (!ac || muted || !noise)return;
  let a = ac.currentTime+delay, k = ac.createGain(), s, b;
  if (type === 'n') {
    s = ac.createBufferSource();
    s.buffer = noise;
    b = ac.createBiquadFilter();
    b.type = 'lowpass';
    s.connect(b);
    b.connect(k);
    s.start(a, rand())
  }
  else {
    s = ac.createOscillator();
    s.type = type;
    s.connect(k);
    b = s;
    s.start(a)
  }
  b.frequency.setValueAtTime(f, a);
  b.frequency.exponentialRampToValueAtTime(end, a+d);
  k.gain.setValueAtTime(.0001, a);
  k.gain.exponentialRampToValueAtTime(v, a+.003);
  k.gain.exponentialRampToValueAtTime(.0001, a+d);
  if (pan && ac.createStereoPanner) {
    let h = ac.createStereoPanner();
    h.pan.value = cl(pan, -1, 1);
    k.connect(h);
    h.connect(bus)
  } else k.connect(bus);
  s.stop(a+d+.01)
}

function click() {
  fx(1100, 610, .11, .12, 'triangle');
  fx(2400, 800, .06, .06, 'n')
}

function gun(e) {
  let a = e === p, q = cl((e.x-p.x)/400, -1, 1);
  fx(a ? 8500: 3200, 310, .32, a ? .58: .25, 'n', 0, q);
  fx(a ? 175: 330, 45, .18, a ? .39: .13, 'triangle', 0, q);
  fx(7800, 3000, .075, .09, 'n', .052, q)
}

function audioIcon() {
  $('audio').innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 9H7L13 4V20L7 15H3Z '+(muted ? 'M17 10l5 5m0-5-5 5': 'M16 8q4 4 0 8M19 5q6 7 0 14')+'"/></svg>';
  $('audio').title = muted ? 'Unmute': 'Mute'
}
audioIcon();
$('audio').onclick = () => {
  muted = !muted;
  soundOn();
  if (bus)bus.gain.value = muted ? 0: .68;
  audioIcon();
  click()
};
if (!document.fullscreenEnabled)$('full').classList.add('hide');
$('full').onclick = async() => {
  try {
    if (document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen()
  } catch {
  }
};
let p, foes, boxes, drops, shots, bits, marks, waves, targets, spawn, idx, shake, flare, hit, notice, nt, kills, total, baseKills, baseTime, wait, boss, order, cleared, stepTime, flow, grid, lastGrid;
const keys = new Set(), mouse = {x: 0, y: 0, down: false, active: false}, sticks = [null, null];

function resetInput() {
  keys.clear();
  mouse.tap = mouse.down = mouse.active = false;
  sticks.fill(null)
}

function ui(m) {
  mode = m;
  resetInput();
  $('screen').className = m === 'play' ? 'hide': m === 'home' ? '': 'panel';
  for (let a of ['intro', 'foot'])$(a).classList.toggle('hide', m !== 'home');
  $('dialog').classList.toggle('hide', m === 'home' || m === 'play');
  $('pause').classList.toggle('hide', m !== 'play');
  $('full').classList.toggle('hide', m === 'play' || !document.fullscreenEnabled);
  $('opts').classList.toggle('hide', m === 'play' && W<520);
  canvas.style.cursor = m === 'play' ? 'none': 'default';
  if (wind)wind.gain.value = m === 'play' ? .075: .035;
  if (m === 'home')p = null;
  if (m === 'home')$('status').textContent = record ? 'BEST TIME  /  '+time(record): 'CAMPAIGN  /  3 SECTORS';
}

function dialog(m, k, h, info, buttons) {
  ui(m);
  $('kicker').textContent = k;
  $('title').textContent = h;
  $('info').innerHTML = info;
  $('choices').replaceChildren();
  buttons.forEach(([l, f], i) => {
    let b = document.createElement('button');
    b.className = i ? 'alt': 'primary';
    b.textContent = l;
    b.onclick = () => {
      soundOn();
      click();
      f()
    };
    $('choices').append(b)
  })
}

function help() {
  let prev = mode;
  dialog('help', 'Field manual', 'Controls', '<div class="keys">'+(touch ? [['Move', 'Left stick'], ['Fire', 'Right stick'], ['Auto-aim', 'Hold crosshair'], ['Dash', 'Double arrow'], ['EMP', 'Lightning bolt'], ['Reload', 'Automatic']]: [['Move', 'W A S D / ↑↓←→'], ['Aim', 'Mouse'], ['Fire', 'Left click'], ['Auto-aim', 'Hold F'], ['Dash', 'Space'], ['EMP', 'E / Right click'], ['Reload', 'R'], ['Pause', 'Esc / P']]).map(a => '<div>'+a[0]+'<b>'+a[1]+'</b></div>').join('')+'</div><p>Stand in the cyan circles to activate the relays. Use crates for cover. Your EMP stuns nearby enemies and clears incoming fire.</p>', [['Back', () => prev === 'pause' ? pause(): ui('home')]])
}

function pause() {
  dialog('pause', '0'+(stage+1)+'  /  '+maps[stage], 'Pause', '<p>'+objective()+'</p>', [['Resume', () => ui('play')], ['Controls', help], ['Quit', () => ui('home')]])
}
$('pause').onclick = pause;
$('guide').onclick = help;
$('start').onclick = () => {
  soundOn();
  click();
  run()
};
$('start').disabled = true;

function run() {
  if (!ready)return;
  total = kills = 0;
  load(0)
}

function time(q) {
  return String(Math.floor(q/60)).padStart(2, '0')+':'+String(Math.floor(q%60)).padStart(2, '0')
}

function finish(win) {
  let end = stage === 2 && win, rec = end && (!record || total<record);
  if (rec) {
    record = total;
    try {
      localStorage.verticeRecord = total
    } catch {
    }
  }
  dialog(win ? 'win': 'dead', '0'+(stage+1)+'   /   '+maps[stage], end ? 'City back online': win ? 'Sector secured': 'Signal lost',
  '<p>'+(end ? 'The Sentinel is down. Communications are back online in Barcelona.': win ? 'Next sector · '+maps[stage+1]+'. '+intro[stage+1]: 'Try again from the start of this sector.')+'</p><div class="meta" style="margin-bottom:4vh">'+kills+' kills  /  '+time(total)+(rec ? '  /  New record': '')+'</div>',
  [[end ? 'Play again': win ? 'Next sector': 'Retry', () => {
    if (end)run();
    else {
      if (!win) {
        total = baseTime;
        kills = baseKills
      }
      load(stage+(win ? 1: 0))
    }
  }
  ], ['Menu', () => ui('home')]])
}

function say(s, d = 2.6) {
  notice = s;
  nt = d
}

function objective() {
  return idx<targets.length ? 'Hold '+targets[idx].name: foes.length || spawn.some(s => s[3]>0) ? 'Eliminate hostiles · '+(foes.length+spawn.filter(s => s[3]>0).length): 'Reach the extraction point'
}

// Unit indices: player, rifleman, heavy, drone, Sentinel.
function unit(x, y, k) {
  let hp = [100, 3, 8, 2, 86][k];
  return {x, y, k, hp, max: hp, r: [17, 17, 21, 15, 48][k], a: -pi/2, speed: [185, 72, 52, 125, 52][k], flash: 0, hurt: 0, stun: 0, delay: .45+rand()*.65, phase: rand()*6, walking: 0, active: false, burst: 0, lock: 0, side: rand()<.5 ? -1: 1}
}
const exit = {x: 485, y: 112};

// Box types 5 and 6 provide cover. Type 7 is an explosive drum.
// Each spawn tuple contains time, x, y and unit type.
function load(i) {
  ui('play');
  stage = i;
  t = idx = wait = shake = flare = hit = stepTime = lastGrid = 0;
  baseKills = kills;
  baseTime = total;
  boss = null;
  cleared = false;
  p = Object.assign(unit(485, 1450, 0), {ammo: 32, reload: 0, delay: 0, dash: 0, cd: 0, emp: 0, inv: 0, vx: 0, vy: 0});
  cam = {x: p.x, y: 1385};
  foes = [];
  shots = [];
  bits = [];
  marks = [];
  waves = [];
  spawn = [];
  drops = [];
  boxes = [];
  targets = [];
  const B = (x, y, w = 72, k = 6) => boxes.push({x, y, w, k, hp: k === 7 ? 2: 999}), barrel = (x, y) => B(x, y, 40, 7), heal = (x, y) => drops.push({x, y}), relay = (x, y, name) => targets.push({x, y, name, v: 0});
  if (i === 0) {
    B(320, 1270);
    B(393, 1270);
    B(667, 1170, 74, 5);
    barrel(622, 1128);
    B(245, 975, 90);
    B(495, 950);
    B(568, 950);
    barrel(270, 898);
    B(675, 715);
    B(355, 649, 76, 5);
    B(278, 649);
    barrel(422, 632);
    B(585, 480);
    B(585, 407);
    B(308, 315);
    barrel(360, 297);
    relay(500, 770, 'the relay');
    heal(711, 885);
    heal(242, 485);
    spawn = [[0, 559, 1152, 1], [0, 303, 838, 1], [0, 685, 625, 3], [0, 453, 508, 1], [0, 653, 276, 1], [0, 305, 174, 3]];
  } else if (i === 1) {
    B(625, 1305);
    B(625, 1232);
    B(350, 1170, 86, 5);
    barrel(400, 1110);
    B(517, 1000);
    B(590, 1000);
    B(735, 830);
    B(330, 865);
    B(257, 865);
    barrel(386, 831);
    B(432, 670);
    B(432, 597);
    B(685, 468, 83, 5);
    barrel(664, 393);
    B(388, 356);
    B(315, 356);
    B(574, 249);
    relay(245, 1045, 'Relay A');
    relay(648, 642, 'Relay B');
    heal(730, 1093);
    heal(244, 551);
    heal(725, 273);
    spawn = [[0, 525, 1120, 3], [0, 280, 948, 1], [0, 661, 905, 1], [0, 380, 690, 2], [0, 641, 532, 1], [0, 300, 175, 1], [0, 532, 310, 3]];
  } else {
    B(320, 1255);
    B(638, 1165);
    B(415, 1068);
    barrel(370, 1020);
    B(700, 900);
    B(262, 854, 80, 5);
    B(535, 785);
    B(608, 785);
    B(371, 605);
    B(260, 412);
    B(710, 410);
    barrel(675, 350);
    barrel(310, 370);
    heal(280, 724);
    heal(706, 604);
    heal(215, 210);
    spawn = [[0, 465, 1173, 1], [0, 697, 1004, 3], [0, 357, 910, 2], [0, 470, 660, 3], [0, 490, 302, 4]];
  }
  buildGrid();
  say(intro[i], 4);
  camera(1);
}

function controls() {
  let r = cl(Math.min(W, H)*.14, 43, 84), y = H-r-22, x = r+30;
  if (W<H) {
    r = cl(W*.124, 38, 72);
    y = H-r-40;
    x = r+22;
    return [{x, y, r}, {x: W-x, y, r}, {x: W-x+r*.35, y: y-r*1.65, r: r*.514}, {x: W-x+r*.35, y: y-r*2.84, r: r*.49}]
  }
  return [{x, y, r}, {x: W-x, y, r}, {x: W-x-r*1.49, y: y+r*.26, r: r*.49}, {x: W-x-r*1.03, y: y-r*1.19, r: r*.47}]
}

function pointer(e) {
  let a = sticks.find(s => s && s.id === e.pointerId);
  if (a) {
    let dx = e.clientX-a.x, dy = e.clientY-a.y, d = Math.max(a.r, len(dx, dy));
    a.dx = dx/d;
    a.dy = dy/d
  }
  else if (e.pointerType === 'mouse') {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true
  }
}
canvas.onpointerdown = e => {
  if (mode !== 'play')return;
  soundOn();
  canvas.setPointerCapture(e.pointerId);
  if (e.clientY<56 && e.clientX>W-56 && W<520) {
    pause();
    return
  }
  if (e.pointerType === 'mouse') {
    pointer(e);
    if (e.button === 2)pulse();
    else  {
      mouse.down = true;
      mouse.tap = true
    }
    return
  }
  touch = true;
  mouse.active = false;
  let v = {x: e.clientX, y: e.clientY}, c = controls();
  if (v.y<56 && v.x>W-56) {
    pause();
    return
  }
  if (dist(v, c[2])<c[2].r+7)return dash();
  if (dist(v, c[3])<c[3].r+7)return pulse();
  let i = v.x<W/2 ? 0: 1;
  sticks[i] = {...c[i], ...(dist(v, c[i])>c[i].r*1.2 ? v: {}), id: e.pointerId, dx: 0, dy: 0};
  pointer(e)
};
canvas.onpointermove = pointer;
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => {
  if (e.pointerType === 'mouse')mouse.down = false;
  sticks.forEach((s, i) => {
    if (s && s.id === e.pointerId)sticks[i] = null
  })
};
oncontextmenu = e => e.preventDefault();
onkeydown = e => {
  let k = e.code;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k))e.preventDefault();
  if (e.repeat)return;
  if (k === 'Escape' || k === 'KeyP') {
    if (mode === 'play')pause();
    else if (mode === 'pause')ui('play');
    else if (mode === 'help')$('choices').firstChild.click();
    return
  }
  if (k === 'Enter' && document.activeElement.tagName !== 'BUTTON') {
    if (mode === 'home')$('start').click();
    else if (mode !== 'play')$('choices').firstChild.click();
    return
  }
  if (mode !== 'play')return;
  keys.add(k);
  if (k === 'Space' || k === 'ShiftLeft')dash();
  if (k === 'KeyE')pulse();
  if (k === 'KeyR')reload()
};
onkeyup = e => keys.delete(e.code);
onblur = () => {
  if (mode === 'play')pause();
  resetInput()
};
document.onvisibilitychange = () => {
  if (document.hidden) {
    onblur();
    ac?.suspend()
  } else ac?.resume()
};
