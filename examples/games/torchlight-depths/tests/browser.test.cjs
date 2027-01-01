// Opens the delivered page in Chromium. node tests/browser.test.cjs
const { chromium } = require('playwright'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const page = fs.readFileSync(path.join(__dirname, '../public/index.html'));
assert(page.includes('Permission is hereby granted, free of charge') && page.includes('SIL OPEN FONT LICENSE'), 'both licences travel in the page');

const server = http
  .createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(page);
  })
  .listen(0, '127.0.0.1', async () => {
    const url = `http://127.0.0.1:${server.address().port}/`,
      browser = await chromium.launch();
    const open = async (query, size) => {
      const p = await browser.newPage({ viewport: size });
      p.errors = [];
      p.outside = [];
      await p.addInitScript(() => {
        const A = window.AudioContext;
        window.voices = 0;
        window.AudioContext = class extends A {
          constructor(...a) {
            super(...a);
            window.voices++;
          }
        };
      });
      p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
      p.on('pageerror', e => p.errors.push(e.message));
      p.on('request', r => {
        if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) p.outside.push(r.url());
      });
      await p.goto(url + query);
      await p.waitForFunction(() => window.__game && __game.state().frames > 3);
      return p;
    };
    const state = p => p.evaluate(() => __game.state());
    const fits = async (p, w, h, ids) => {
      const c = await p.locator('canvas').boundingBox();
      assert.deepEqual([c.width, c.height], [w, h]);
      for (const id of ids) {
        const r = await p.locator('#' + id).boundingBox();
        assert(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= w + 1 && r.y + r.height <= h + 1, `${id} fits ${w}x${h}`);
      }
    };
    const desk = async () => {
      const p = await open('?seed=3&qa&low', { width: 1280, height: 720 });
      const a = await state(p);
      assert.equal(a.mode, 'attract');
      await p.waitForTimeout(3500);
      const b = await state(p);
      assert(Math.hypot(a.hero.x - b.hero.x, a.hero.z - b.hero.z) > 0.2 || b.slain > a.slain, 'the hero plays alone');
      assert(await p.locator('#title').evaluate(e => e.classList.contains('gone')), 'the title leaves');
      assert.equal(await p.locator('#invite').innerText(), 'PRESS ANY KEY TO PLAY');
      // Light: the play area reads, the unlit edge stays dark and nothing is washed out.
      const png = (await p.screenshot()).toString('base64');
      const light = await p.evaluate(async b64 => {
        const i = new Image();
        i.src = 'data:image/png;base64,' + b64;
        await i.decode();
        const c = document.createElement('canvas');
        c.width = i.width;
        c.height = i.height;
        const g = c.getContext('2d');
        g.drawImage(i, 0, 0);
        const at = (x, y, w, h) => {
          const d = g.getImageData(x, y, w, h).data,
            v = [];
          let r = 0,
            b = 0;
          for (let k = 0; k < d.length; k += 4) {
            v.push(d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11);
            r += d[k];
            b += d[k + 2];
          }
          v.sort((a, b) => a - b);
          return {
            mean: v.reduce((a, b) => a + b) / v.length,
            p5: v[(v.length * 0.05) | 0],
            p95: v[(v.length * 0.95) | 0],
            warm: r / b,
          };
        };
        return at(440, 200, 400, 320);
      }, png);
      console.log('light', light);
      assert(light.mean > 40 && light.mean < 150);
      assert(light.p95 - light.p5 > 60, 'contrast where the action is');
      assert(light.warm > 1.15, 'firelight is warm');
      // Seed, key and answer in one go, so the demo cannot swing in between.
      const first = await p.evaluate(() => {
        __game.act('seed', { seed: 3 });
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
        return __game.act('step', { frames: 2 }).hero.action;
      });
      assert.notEqual(first, 'attack', 'the first key causes no blow');
      const c = await state(p);
      assert.equal(c.mode, 'player');
      assert(await p.locator('#you').isVisible());
      assert(await p.locator('#keys').isVisible(), 'the keys are named on takeover');
      assert.equal(await p.evaluate(() => voices), 0, 'silent before the click');
      await p.locator('#sound').click();
      assert.equal(await p.evaluate(() => voices), 1);
      assert.equal(await p.locator('#sound').innerText(), 'SOUND ON');
      await p.locator('#sound').click();
      await p.waitForFunction(() => document.querySelector('#sound').textContent === 'SOUND OFF');
      await p.waitForFunction(() => __game.state().mode === 'attract', null, { timeout: 30000 });
      await p.keyboard.press('KeyK');
      await p.locator('#dead').waitFor({ timeout: 20000 });
      assert.equal(await p.locator('#dead').innerText(), 'YOU DIED');
      assert.match(await p.locator('#carddepth').innerText(), /DEPTH REACHED 1/);
      assert.match(await p.locator('#cardslain').innerText(), /^MONSTERS SLAIN \d+$/);
      assert.equal(
        await p.evaluate(() => {
          const was = __game.state().runs;
          document.querySelector('#card').click();
          return __game.state().runs - was;
        }),
        1,
        'a click starts the new run at once',
      );
      // Keyboard: each key does its own thing.
      const was = await state(p);
      await p.keyboard.down('KeyD');
      await p.waitForTimeout(500);
      await p.keyboard.up('KeyD');
      const now = await state(p);
      assert.equal(now.mode, 'player');
      assert(Math.hypot(now.hero.x - was.hero.x, now.hero.z - was.hero.z) > 0.3, 'WASD walks');
      const rolls = (await state(p)).totals.dodges;
      await p.waitForTimeout(300);
      await p.keyboard.press('ShiftLeft');
      await p.waitForFunction(n => __game.state().totals.dodges > n, rolls);
      await p.setViewportSize({ width: 900, height: 900 });
      await p.waitForTimeout(400);
      assert.deepEqual(
        await p.evaluate(() => {
          const c = document.querySelector('canvas').getBoundingClientRect();
          return [c.width, c.height];
        }),
        [900, 900],
      );
      await p.setViewportSize({ width: 1280, height: 720 });
      await p.waitForTimeout(300);
      await fits(p, 1280, 720, ['hearts', 'potions', 'gold', 'slain', 'depth', 'sound']);
      for (let d = 1; d < 9; d++) {
        await p.evaluate(d => {
          __game.act('depth', { depth: d });
          __game.act('step', { frames: 120 });
        }, d);
        await p.waitForTimeout(250);
      }
      assert.deepEqual(p.errors, []);
      assert.deepEqual(p.outside, []);
      await p.close();
    };
    const phone = async () => {
      const p = await open('?seed=5&low', { width: 390, height: 844 });
      const b = await p.locator('#t-right').boundingBox();
      await p.mouse.move(b.x + 9, b.y + 9);
      await p.mouse.down();
      await p.evaluate(() => __game.act('gold', { amount: 888 }));
      await p.waitForTimeout(600);
      await fits(p, 390, 844, [
        'hearts',
        'potions',
        'gold',
        'slain',
        'depth',
        'you',
        'sound',
        't-up',
        't-down',
        't-left',
        't-right',
        't-attack',
        't-dodge',
        't-drink',
      ]);
      // Many hearts push the second row down instead of running into it.
      await p.evaluate(() => {
        for (let n = 0; n < 8; n++) {
          __game.act('gold', { amount: 900 });
          __game.act('buy', { kind: 'heart' });
        }
      });
      await p.waitForFunction(() => document.querySelectorAll('#hearts svg').length > 12);
      await p.waitForTimeout(200);
      const [left, right] = [await p.locator('#left').boundingBox(), await p.locator('#right').boundingBox()];
      assert(right.y >= left.y + left.height, 'the HUD rows do not overlap');
      // Every notice stays inside the window, the longest ones included.
      for (const t of ['STRIKE FOR BRIGHTER TORCH: 100 GOLD', 'DEPTH 10: FLOODED CELLS'])
        for (const id of ['line', 'arrive'])
          assert(
            await p.evaluate(
              ([id, t]) => {
                const e = document.getElementById(id).cloneNode();
                e.hidden = false;
                e.textContent = t;
                document.body.append(e);
                const r = e.getBoundingClientRect();
                e.remove();
                return r.width > 100 && r.left >= 0 && r.right <= innerWidth;
              },
              [id, t],
            ),
            `${id} fits: ${t}`,
          );
      await p.waitForTimeout(4800);
      assert.equal((await state(p)).mode, 'player', 'a held button keeps control');
      const up = await p.locator('#t-up').boundingBox(),
        from = await state(p);
      await p.mouse.move(up.x + 27, up.y + 27, { steps: 4 });
      await p.waitForTimeout(500);
      const to = await state(p);
      assert(
        from.phase !== 'play' || to.phase !== 'play' || to.runs !== from.runs || to.mode === 'player',
        'a sliding thumb keeps control',
      );
      await p.mouse.up();
      assert.deepEqual(p.errors, []);
      await p.close();
    };
    try {
      await Promise.all([desk(), phone()]);
      console.log('browser pass');
    } catch (e) {
      console.error(e);
      process.exitCode = 1;
    } finally {
      await browser.close();
      server.close();
    }
  });
