import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url));
const source = path => read(path).toString();
const scripts = () => [...source('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);

// Execute the shipped classic scripts with a clock we can step explicitly.
// The DOM shim records menu actions. It does not simulate layout or draw frames.
async function game(width = 1152, height = 648, touch = false) {
  const nodes = new Map();
  function element() {
    return {
      style: {}, classList: { add() {}, toggle() {} }, children: [],
      append(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      get firstChild() { return this.children[0]; },
      click() { this.onclick(); },
      setPointerCapture() {},
      getContext() { return { drawImage() {}, fillRect() {} }; }
    };
  }
  const context = vm.createContext({
    innerWidth: width, innerHeight: height, devicePixelRatio: 1,
    onresize: null, onkeydown: null, onkeyup: null, onblur: null, oncontextmenu: null,
    matchMedia: () => ({ matches: touch }), localStorage: {},
    Image: class { async decode() { read(this.src); } },
    requestAnimationFrame() {},
    document: {
      fonts: { ready: Promise.resolve() }, createElement: element,
      getElementById(id) {
        if (!nodes.has(id)) nodes.set(id, element());
        return nodes.get(id);
      }
    }
  });
  const run = code => vm.runInContext(code, context, { timeout: 5000 });
  run('let seed = 42; Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296');
  for (const file of scripts()) run(source(file));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(run('ready'), true);
  run(`
    function tick(n) {
      for (let i = 0; i < n && mode === 'play'; i++) update(0.01);
    }
    const key = code => onkeydown({ code, preventDefault() {} });
    $('start').click();
  `);
  return run;
}

test('S1 | English interface and offline asset closure', async () => {
  const html = source('index.html');
  assert.match(html, /lang="en"/);
  assert.match(html, /Start mission/);
  assert.deepEqual(scripts(), ['game.js', 'logic.js', 'render.js']);
  const app = [html, source('style.css'), ...scripts().map(source)].join('\n');
  assert.doesNotMatch(app, /https?:\/\/|\bfetch\s*\(|XMLHttpRequest|WebSocket|Iniciar misión|Mantén|Controles|Reintentar|Helipuerto/i);
  const files = new Set(app.match(/assets\/[\w.-]+\.(?:webp|woff)/g));
  assert.equal(files.size, 7);
  for (const file of files) {
    const bytes = read(file);
    assert.equal(bytes.subarray(0, 4).toString(), file.endsWith('.woff') ? 'wOFF' : 'RIFF');
    if (file.endsWith('.webp')) assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
  }
  assert.match(source('assets/FONT-LICENSES.txt'), /Barlow[\s\S]*Grotesk|Grotesk[\s\S]*Barlow/);
  const r = await game();
  assert.equal(r('objective()'), 'Hold the relay');
  assert.equal(r('maps.join("/")'), 'Rooftop 07/Cargo Terminal/Helipad');
  assert.match(r("help(); $('info').innerHTML"), /Hold F/);
});

test('S2 | keyboard, brief mouse click, reload, pause and resume', async () => {
  const r = await game();
  r("key('KeyW'); tick(40); onkeyup({code:'KeyW'})");
  assert.ok(r('p.y < 1400'));
  r(`canvas.onpointerdown({pointerType:'mouse',pointerId:1,clientX:570,clientY:50,button:0});
     canvas.onpointerup({pointerType:'mouse',pointerId:1}); tick(20)`);
  assert.equal(r('p.ammo'), 31);
  r("key('KeyR'); tick(120)");
  assert.equal(r('p.ammo'), 32);
  r("key('KeyF'); tick(45)");
  assert.ok(r('p.ammo < 32'));
  const elapsed = r("key('KeyP'); total");
  assert.equal(r('mode'), 'pause');
  assert.equal(r('tick(50); total'), elapsed);
  assert.ok(r("key('KeyP'); mode === 'play' && stage === 0"));
});

for (const [width, height] of [[390, 844], [844, 390]]) {
  test('S3 | multi-touch at ' + width + 'x' + height + ', dash and EMP', async () => {
    const r = await game(width, height, true);
    r(`const [left,right,jump,emp] = controls();
       const tap = (pointerId, pos, dy=0) => ({pointerId, pointerType:'touch',clientX:pos.x,clientY:pos.y+dy});
       canvas.onpointerdown(tap(1,left));
       canvas.onpointermove(tap(1,left,-left.r));
       canvas.onpointerdown(tap(2,right)); tick(90);`);
    assert.ok(r('p.y < 1330 && p.ammo < 32'));
    assert.ok(r('canvas.onpointerup(tap(1,left)); canvas.onpointerup(tap(2,right)); sticks.every(x => !x)'));
    r('canvas.onpointerdown(tap(3,jump)); canvas.onpointerdown(tap(4,emp)); tick(5)');
    assert.ok(r('p.dash > 0 && p.emp > 0'));
    const remaining = r('p.cd + p.emp');
    assert.equal(r('dash(); pulse(); p.cd + p.emp'), remaining);
  });
}

test('S4 | cover, close range collision and EMP', async () => {
  const r = await game();
  assert.equal(r('los({x:320,y:1180},{x:320,y:1360})'), false);
  r('foes = [unit(p.x,p.y-32,2), unit(p.x,p.y-90,1)]; fire(p,-pi/2)');
  assert.ok(r('foes[0].hp === 7 && foes[1].hp === 3'));
  r('shots.push({x:p.x,y:p.y-25,friendly:false}); pulse()');
  assert.ok(r('foes[0].hp === 4 && foes[0].stun > 0 && shots.length === 0'));
});

test('S5 | relay gate, reinforcements and checkpoint rollback', async () => {
  const r = await game();
  r('spawn=[]; foes=[]; tick(10)');
  assert.equal(r('cleared'), false);
  r('p.x=targets[0].x; p.y=targets[0].y; tick(225)');
  assert.ok(r('idx === 1 && foes.length + spawn.length === 3 && !cleared'));
  r('total=23; kills=9; load(1); kills++; tick(10); hurt(100); tick(1)');
  assert.equal(r('mode'), 'dead');
  assert.ok(r("$('choices').firstChild.click(); stage === 1 && kills === 9 && total === 23 && p.hp === 100"));
});

test('S6 | steer through all three sectors, defeat Sentinel and save the time', async () => {
  const r = await game();
  r(`function steer(x,y,steps) {
    keys.clear(); keys.add('KeyF');
    for(let i=0;i<steps && mode==='play';i++){
      const dx=x-p.x, dy=y-p.y;
      for(const [code,v] of [['KeyA',-dx],['KeyD',dx],['KeyS',dy],['KeyW',-dy]]) {
        if(v>4) keys.add(code); else keys.delete(code);
      }
      if(foes.filter(e=>dist(e,p)<170).length>=2) pulse();
      update(.01);
    }
  }`);
  const paths = [
    [[454,1115,240],[408,809,200],[500,770,500],[470,360,300],[485,112,400]],
    [[490,1098,240],[235,1025,460],[426,1007,140],[446,778,170],[641,646,500],[543,410,250],[460,110,500]],
    [[500,935,350],[434,678,300],[481,511,200],[651,540,150],[396,454,180],[535,433,200],[317,540,180],[568,539,200],[472,117,400]]
  ];
  for(const [i, path] of paths.entries()){
    assert.equal(r('stage'), i);
    if(i===2) assert.ok(r('spawn.some(entry => entry[3] === 4)'));
    for(const step of path) r('steer(' + step.join(',') + ')');
    assert.equal(r('mode'), 'win', 'sector ' + (i+1));
    assert.ok(r('cleared && foes.length === 0 && idx === targets.length'));
    if(i<2) r("$('choices').firstChild.click()");
  }
  assert.ok(r('!boss && localStorage.verticeRecord === total && total > 0'));
  assert.equal(r("$('title').textContent"), 'City back online');
});
