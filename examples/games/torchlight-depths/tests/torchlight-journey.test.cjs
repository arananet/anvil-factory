// Torchlight Depths: the filed replay, tests/torchlight-depths.journey.json, on
// the stepped clock. Real keys, clicks and touches, no state injection. It is
// partial coverage: the runner replays the same file in real time.
//
// What the replay asks of the page: ?seed=7 fixes the seed of the first run,
// #event-line reads "Key found" when the key is found, #death-card has an h2
// reading "You died", #hud-depth reads "Depth 2" at depth 2, the event line and
// the card are really hidden (not only transparent) when not in use, and no
// overlay catches a click in the middle of the canvas.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { open, close, DESKTOP, PHONE } = require("./helpers/game.cjs");
after(close);
const T = { timeout: 280000 };
const PHASES = ["changed", "failure", "recovery", "complete"];
const plan = require("./torchlight-depths.journey.json");
const tidy = (text) => text.split(/\s+/).join(" ").trim().toLowerCase();

test("S49 S50 S51 the filed journey: take over, find the key, die, recover, descend", T, async (t) => {
  for (const viewport of [DESKTOP, PHONE]) {
    const size = `${viewport.width}x${viewport.height}`, phone = viewport.width <= 600;
    const page = await open({ viewport, query: plan.query, context: { hasTouch: true } });
    let turn = 7;
    const vary = (ms) => { turn = (turn * 16807) % 2147483647; return Math.max(50, Math.min(1000, ms * (0.7 + 0.6 * (turn / 2147483647)))); };
    const wait = async (ms, seen) => {
      for (let left = ms / 1000; left > 1e-9; left -= 0.25) { await page.evaluate((s) => void window.__t.step(s), Math.min(left, 0.25)); if (seen && (await seen())) return; }
    };
    const act = async (action, scale, seen) => {
      const [[op, arg]] = Object.entries(action);
      if (op === "wait_ms") return wait(scale(arg), seen);
      if (op === "press") return page.keyboard.press(arg);
      if (op === "hold" && !phone) { for (const k of arg.keys) await page.keyboard.down(k); await wait(scale(arg.ms), seen); for (const k of arg.keys) await page.keyboard.up(k); return; }
      for (const target of op === "hold" ? arg.touch : [arg]) await (phone ? page.locator(target).tap({ timeout: 5000 }) : page.locator(target).click({ timeout: 5000 }));
    };
    assert.ok(await page.locator(plan.entry).isVisible(), `${size}: ${plan.entry} is visible on entry`);
    for (const phase of PHASES) {
      const { actions, visible, text } = plan[phase], target = page.locator(visible);
      const reached = async () => (await target.isVisible()) && tidy(await target.innerText()) === tidy(text);
      assert.equal(await target.isVisible(), false, `${size} ${phase}: ${visible} is visible before the input`);
      for (const action of actions) {
        if (!action.play) { await act(action, (ms) => ms); continue; }
        const clock = () => page.evaluate(() => window.__t.events().length && window.__t.st().time), { rules, max_ms: max } = action.play;
        let played = 0, last = await clock();
        while (!(await reached()) && played < max / 1000) {
          let rule; for (rule of rules) if (!rule.when || (await page.locator(rule.when).locator("visible=true").count())) break;
          for (const a of rule.do) { await act(a, vary, reached); if (await reached()) break; }
          const now = await clock(); played += now >= last ? now - last : now; last = now;
        }
        t.diagnostic(`${size} ${phase}: ${played.toFixed(0)} s of play`);
      }
      assert.ok(await reached(), `${size} ${phase}: ${visible} never read "${text}"; on screen: ${tidy(await page.locator("body").innerText()).slice(0, 200)}`);
    }
    assert.deepEqual(page.problems, []);
    await page.context().close();
  }
});

test("S45 the page query fixes the seed, and without it every load differs", T, async () => {
  const seed = async (query) => { const page = await open({ query }), s = await page.evaluate(() => window.__game.state().seed); await page.context().close(); return s; };
  assert.equal(await seed("seed=7"), 7); assert.equal(await seed("seed=8"), 8);
  assert.notEqual(await seed(""), await seed(""));
});
